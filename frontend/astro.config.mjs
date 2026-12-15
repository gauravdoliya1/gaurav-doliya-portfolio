// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const DEV_EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');
const HEX_COLOR_REGEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function verifyDevSession(req) {
  const cookieHeader = req.headers?.cookie || '';
  const match = cookieHeader.match(/(?:^|;\s*)gd_admin_session=([^;]+)/);
  if (!match) return false;
  let token;
  try {
    token = decodeURIComponent(match[1]);
  } catch (_) {
    return false;
  }
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  const secret =
    process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
      ? process.env.SESSION_SECRET.trim()
      : DEV_EPHEMERAL_SECRET;
  const expectedSig = Buffer.from(
    crypto.createHmac('sha256', secret).update(payloadB64).digest()
  )
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const sigBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }
  try {
    const pad = payloadB64.length % 4 === 0 ? '' : '='.repeat(4 - (payloadB64.length % 4));
    const payload = JSON.parse(
      Buffer.from(payloadB64.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64').toString('utf8')
    );
    return payload?.role === 'admin' && typeof payload?.exp === 'number' && Date.now() < payload.exp;
  } catch (_) {
    return false;
  }
}

function devApiPlugin() {
  return {
    name: 'dev-api-middleware',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url || '';
        if (!url.startsWith('/api/')) return next();

        const sendJson = (status, obj) => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          res.end(JSON.stringify(obj));
        };

        // Protect all mutating dev endpoints with server-verified session cookie
        if (req.method === 'POST' && !verifyDevSession(req)) {
          return sendJson(401, {
            success: false,
            message: 'Authentication required. Please sign in as administrator.'
          });
        }

        const parseBody = () => new Promise((resolve) => {
          let data = '';
          req.on('data', chunk => {
            data += chunk;
            if (data.length > 100 * 1024) {
              resolve(null);
            }
          });
          req.on('end', () => {
            try { resolve(JSON.parse(data)); } catch (_) { resolve({}); }
          });
        });

        const getPaths = (file) => {
          const cwd = process.cwd();
          return [
            path.resolve(cwd, 'src/data', file),
            path.resolve(cwd, 'frontend/src/data', file),
            path.resolve(cwd, 'backend/data', file),
            path.resolve(cwd, 'dist/data', file)
          ];
        };

        const readData = (file, fallback) => {
          for (const p of getPaths(file)) {
            try {
              if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf-8'));
            } catch (_) {}
          }
          return fallback;
        };

        const writeData = (file, data) => {
          const str = JSON.stringify(data, null, 2);
          for (const p of getPaths(file)) {
            try {
              const dir = path.dirname(p);
              if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
              fs.writeFileSync(p, str, 'utf-8');
            } catch (_) {}
          }
        };

        // 1. /api/redirect
        if (url.startsWith('/api/redirect')) {
          if (req.method === 'GET') {
            const data = readData('redirectConfig.json', { isActive: true, targetUrl: 'https://youtube.com/@gauravdoliya' });
            return sendJson(200, { success: true, data });
          }
          if (req.method === 'POST') {
            return parseBody().then((body) => {
              if (!body || typeof body.targetUrl !== 'string') {
                return sendJson(400, { success: false, message: 'targetUrl must be a string' });
              }
              const trimmed = body.targetUrl.trim();
              let safeUrl = '';
              if (trimmed) {
                try {
                  const parsed = new URL(trimmed);
                  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || !parsed.hostname) {
                    return sendJson(400, { success: false, message: 'Only https:// redirect URLs are allowed' });
                  }
                  safeUrl = parsed.href;
                } catch (_) {
                  return sendJson(400, { success: false, message: 'Malformed redirect URL' });
                }
              }
              const updated = { isActive: Boolean(safeUrl), targetUrl: safeUrl };
              writeData('redirectConfig.json', updated);
              return sendJson(200, {
                success: true,
                message: updated.targetUrl ? `Saved! /a is now redirecting to: ${updated.targetUrl}` : 'Saved! /a is now showing the Coming Soon page.',
                data: updated
              });
            });
          }
        }

        // 2. /api/theme
        if (url.startsWith('/api/theme')) {
          if (req.method === 'GET') {
            const data = readData('theme.json', { primaryColor: '#7c3aed', heroColor: '#de4528' });
            return sendJson(200, { success: true, data });
          }
          if (req.method === 'POST') {
            return parseBody().then((body) => {
              if (!body) return sendJson(400, { success: false, message: 'Invalid body' });
              const fields = ['primaryColor', 'heroColor', 'grayColor', 'backgroundColor', 'textColor'];
              for (const key of Object.keys(body)) {
                if (!fields.includes(key)) {
                  return sendJson(400, { success: false, message: `Unexpected field: ${key}` });
                }
              }
              for (const f of fields) {
                if (body[f] !== undefined && (typeof body[f] !== 'string' || !HEX_COLOR_REGEX.test(body[f].trim()))) {
                  return sendJson(400, { success: false, message: `Invalid hex color for ${f}` });
                }
              }
              const current = readData('theme.json', { primaryColor: '#7c3aed', heroColor: '#de4528' });
              const updated = {
                primaryColor: body.primaryColor ? body.primaryColor.trim() : current.primaryColor,
                heroColor: body.heroColor ? body.heroColor.trim() : current.heroColor,
                grayColor: body.grayColor ? body.grayColor.trim() : current.grayColor,
                backgroundColor: body.backgroundColor ? body.backgroundColor.trim() : current.backgroundColor,
                textColor: body.textColor ? body.textColor.trim() : current.textColor
              };
              writeData('theme.json', updated);
              return sendJson(200, { success: true, message: 'Website colors updated successfully!', data: updated });
            });
          }
        }

        // 3. /api/contact
        if (url.startsWith('/api/contact')) {
          if (req.method === 'GET') {
            const data = readData('contact.json', {});
            return sendJson(200, { success: true, data });
          }
          if (req.method === 'POST') {
            return parseBody().then((body) => {
              if (!body || typeof body.email !== 'string' || !EMAIL_REGEX.test(body.email.trim())) {
                return sendJson(400, { success: false, message: 'A valid email address is required' });
              }
              const current = readData('contact.json', {});
              const updated = {
                email: body.email.trim(),
                phone: body.phone !== undefined ? String(body.phone).trim() : current.phone,
                whatsapp: body.whatsapp !== undefined ? String(body.whatsapp).replace(/[^0-9]/g, '') : current.whatsapp,
                linkedin: body.linkedin !== undefined ? String(body.linkedin).trim() : current.linkedin,
                location: body.location !== undefined ? String(body.location).trim() : current.location
              };
              writeData('contact.json', updated);
              return sendJson(200, { success: true, message: 'Contact details updated successfully!', data: updated });
            });
          }
        }

        next();
      });
    }
  };
}

// https://astro.build/config
export default defineConfig({
  site: "https://gauravdoliya.in",
  vite: {
    plugins: [tailwindcss(), devApiPlugin()],
  },
});
