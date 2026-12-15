import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const backendDataFile = path.resolve(__dirname, "../../data/redirectConfig.json");
const frontendDataFile = path.resolve(__dirname, "../../../frontend/src/data/redirectConfig.json");
const distDataFile = path.resolve(__dirname, "../../../dist/data/redirectConfig.json");

const defaultRedirect = {
  isActive: true,
  targetUrl: "https://youtube.com/@gauravdoliya"
};

export function validateRedirectUrl(rawUrl) {
  if (typeof rawUrl !== "string") {
    return { valid: false, message: "Redirect URL must be a string" };
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: true, url: "" };
  }

  if (trimmed.length > 2048) {
    return { valid: false, message: "Redirect URL is too long" };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch (_) {
    return { valid: false, message: "Malformed redirect URL" };
  }

  if (parsed.protocol !== "https:") {
    return { valid: false, message: "Only https:// redirect URLs are allowed" };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, message: "Redirect URL must not contain embedded credentials" };
  }

  if (!parsed.hostname) {
    return { valid: false, message: "Redirect URL must include a valid hostname" };
  }

  const allowlistRaw = process.env.ALLOWED_REDIRECT_DOMAINS;
  if (allowlistRaw && allowlistRaw.trim()) {
    const allowedDomains = allowlistRaw
      .split(",")
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean);
    const host = parsed.hostname.toLowerCase();
    const isAllowed = allowedDomains.some(
      (domain) => host === domain || host.endsWith(`.${domain}`)
    );
    if (!isAllowed) {
      return { valid: false, message: "Redirect domain is not in the approved allowlist" };
    }
  }

  return { valid: true, url: parsed.href };
}

export const getRedirectData = () => {
  try {
    if (fs.existsSync(backendDataFile)) {
      const raw = fs.readFileSync(backendDataFile, "utf-8");
      return JSON.parse(raw);
    }
    if (fs.existsSync(frontendDataFile)) {
      const raw = fs.readFileSync(frontendDataFile, "utf-8");
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error("Error reading redirectConfig.json:", err);
  }
  return defaultRedirect;
};

export const getRedirect = (req, res) => {
  const data = getRedirectData();
  return res.status(200).json({
    success: true,
    data
  });
};

export const updateRedirect = (req, res) => {
  const { targetUrl } = req.body || {};
  if (targetUrl === undefined) {
    return res.status(400).json({
      success: false,
      message: "targetUrl is required"
    });
  }

  const validation = validateRedirectUrl(targetUrl);
  if (!validation.valid) {
    return res.status(400).json({
      success: false,
      message: validation.message
    });
  }

  const updated = {
    isActive: Boolean(validation.url),
    targetUrl: validation.url
  };

  try {
    const jsonString = JSON.stringify(updated, null, 2);

    const backendDir = path.dirname(backendDataFile);
    if (!fs.existsSync(backendDir)) {
      fs.mkdirSync(backendDir, { recursive: true });
    }
    fs.writeFileSync(backendDataFile, jsonString, "utf-8");

    const frontendDir = path.dirname(frontendDataFile);
    if (fs.existsSync(frontendDir)) {
      fs.writeFileSync(frontendDataFile, jsonString, "utf-8");
    }

    const distDir = path.dirname(distDataFile);
    if (fs.existsSync(distDir)) {
      fs.writeFileSync(distDataFile, jsonString, "utf-8");
    }

    return res.status(200).json({
      success: true,
      message: updated.targetUrl
        ? `Saved! /a is now redirecting to: ${updated.targetUrl}`
        : "Saved! /a is now showing the Coming Soon page.",
      data: updated
    });
  } catch (err) {
    console.error("Failed to save redirect config:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to save redirection URL on server"
    });
  }
};
