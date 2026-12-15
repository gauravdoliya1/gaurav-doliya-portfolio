import crypto from "crypto";
import {
  buildSessionCookie,
  createSessionToken,
  getSessionTtlSeconds
} from "../middleware/auth.js";

function timingSafeEqualString(a, b) {
  const hashA = crypto.createHash("sha256").update(String(a)).digest();
  const hashB = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function verifyScryptHash(password, storedHash) {
  // Expected format: scrypt$<saltHex>$<derivedKeyHex>
  const parts = String(storedHash).split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, saltHex, keyHex] = parts;
  if (!saltHex || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, "hex");
    const derived = crypto.scryptSync(String(password), saltHex, keyBuf.length);
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch (_) {
    return false;
  }
}

export const loginAdmin = (req, res) => {
  const { username, password } = req.body || {};

  const validUsername = process.env.ADMIN_USERNAME;
  const validPasswordHash = process.env.ADMIN_PASSWORD_HASH;
  const validPassword = process.env.ADMIN_PASSWORD;

  if (!validUsername || (!validPasswordHash && !validPassword)) {
    return res.status(503).json({
      success: false,
      message: "Admin authentication is not configured on the server."
    });
  }

  if (typeof username !== "string" || typeof password !== "string" || !username.trim() || !password) {
    return res.status(400).json({
      success: false,
      message: "Username and password are required"
    });
  }

  const userMatches = timingSafeEqualString(username.trim(), validUsername.trim());
  const passwordMatches = validPasswordHash
    ? verifyScryptHash(password, validPasswordHash)
    : timingSafeEqualString(password, validPassword);

  if (userMatches && passwordMatches) {
    const token = createSessionToken(validUsername.trim());
    res.setHeader("Set-Cookie", buildSessionCookie(req, token, getSessionTtlSeconds()));
    return res.status(200).json({
      success: true,
      message: "Login successful",
      user: {
        username: validUsername.trim(),
        role: "admin"
      }
    });
  }

  return res.status(401).json({
    success: false,
    message: "Invalid username or password"
  });
};

export const logoutAdmin = (req, res) => {
  res.setHeader("Set-Cookie", buildSessionCookie(req, "", 0));
  return res.status(200).json({
    success: true,
    message: "Logged out successfully"
  });
};

export const getSessionStatus = (req, res) => {
  return res.status(200).json({
    success: true,
    authenticated: true,
    user: {
      username: req.admin.u,
      role: req.admin.role
    }
  });
};
