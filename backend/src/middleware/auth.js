import crypto from "crypto";

export const SESSION_COOKIE_NAME = "gd_admin_session";
const DEFAULT_TTL_SECONDS = 2 * 60 * 60; // 2 hours

// Ephemeral fallback secret per process if SESSION_SECRET env var is not set (never hardcoded)
const EPHEMERAL_SECRET = crypto.randomBytes(32).toString("hex");

function getSessionSecret() {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : EPHEMERAL_SECRET;
}

export function getSessionTtlSeconds() {
  const parsed = Number(process.env.SESSION_TTL_SECONDS);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : DEFAULT_TTL_SECONDS;
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64UrlDecode(str) {
  const pad = str.length % 4 === 0 ? "" : "=".repeat(4 - (str.length % 4));
  const normalized = str.replace(/-/g, "+").replace(/_/g, "/") + pad;
  return Buffer.from(normalized, "base64").toString("utf8");
}

function signPayload(payloadB64) {
  return base64UrlEncode(
    crypto.createHmac("sha256", getSessionSecret()).update(payloadB64).digest()
  );
}

export function createSessionToken(username) {
  const now = Date.now();
  const ttlMs = getSessionTtlSeconds() * 1000;
  const payload = {
    u: username,
    role: "admin",
    iat: now,
    exp: now + ttlMs
  };
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const sigB64 = signPayload(payloadB64);
  return `${payloadB64}.${sigB64}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = signPayload(payloadB64);
  const sigBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);

  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const payload = JSON.parse(base64UrlDecode(payloadB64));
    if (!payload || payload.role !== "admin" || typeof payload.u !== "string") {
      return null;
    }
    if (typeof payload.exp !== "number" || Date.now() >= payload.exp) {
      return null;
    }
    return payload;
  } catch (_) {
    return null;
  }
}

export function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== "string") return cookies;
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch (_) {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

export function buildSessionCookie(req, token, maxAgeSeconds) {
  const host = (req.hostname || req.headers?.host || "").toLowerCase();
  const isLocalHost = host.startsWith("localhost") || host.startsWith("127.0.0.1");
  const isHttps =
    req.secure ||
    req.headers["x-forwarded-proto"] === "https" ||
    (process.env.NODE_ENV === "production" && !isLocalHost);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "HttpOnly",
    "Path=/",
    `Max-Age=${maxAgeSeconds}`,
    "SameSite=Lax"
  ];
  if (isHttps) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function requireAdmin(req, res, next) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  const session = verifySessionToken(token);

  if (!session) {
    return res.status(401).json({
      success: false,
      message: "Authentication required. Please sign in as administrator."
    });
  }

  req.admin = session;
  next();
}
