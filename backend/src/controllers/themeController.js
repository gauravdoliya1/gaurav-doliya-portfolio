import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const backendDataFile = path.resolve(__dirname, "../../data/theme.json");
const frontendDataFile = path.resolve(__dirname, "../../../frontend/src/data/theme.json");

const HEX_COLOR_REGEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

const defaultTheme = {
  primaryColor: "#7C3AED",
  heroColor: "#de4528",
  backgroundColor: "#0c0706",
  textColor: "#ffffff",
  grayColor: "#58687e"
};

const getThemeData = () => {
  try {
    if (fs.existsSync(backendDataFile)) {
      const raw = fs.readFileSync(backendDataFile, "utf-8");
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error("Error reading backend theme.json:", err);
  }
  return defaultTheme;
};

function validateOptionalHex(value, fieldName) {
  if (value === undefined) return { valid: true, value: undefined };
  if (typeof value !== "string") {
    return { valid: false, message: `${fieldName} must be a hex color string` };
  }
  const trimmed = value.trim();
  if (!HEX_COLOR_REGEX.test(trimmed)) {
    return { valid: false, message: `Invalid hex color for ${fieldName}` };
  }
  return { valid: true, value: trimmed };
}

export const getTheme = (req, res) => {
  const data = getThemeData();
  return res.status(200).json({
    success: true,
    data
  });
};

export const updateTheme = (req, res) => {
  const body = req.body || {};
  const allowedFields = ["primaryColor", "heroColor", "backgroundColor", "textColor", "grayColor"];

  for (const key of Object.keys(body)) {
    if (!allowedFields.includes(key)) {
      return res.status(400).json({
        success: false,
        message: `Unexpected field: ${key}`
      });
    }
  }

  for (const field of allowedFields) {
    const check = validateOptionalHex(body[field], field);
    if (!check.valid) {
      return res.status(400).json({
        success: false,
        message: check.message
      });
    }
  }

  const current = getThemeData();
  const effectiveHero = body.heroColor ? body.heroColor.trim() : (current.heroColor || "#de4528");
  const effectivePrimary = body.primaryColor ? body.primaryColor.trim() : (current.primaryColor || "#7C3AED");

  const updated = {
    primaryColor: effectivePrimary,
    heroColor: effectiveHero,
    experienceColor: effectivePrimary,
    backgroundColor: body.backgroundColor ? body.backgroundColor.trim() : current.backgroundColor,
    textColor: body.textColor ? body.textColor.trim() : current.textColor,
    grayColor: body.grayColor ? body.grayColor.trim() : (current.grayColor || "#58687e")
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

    return res.status(200).json({
      success: true,
      message: "Website colors updated successfully!",
      data: updated
    });
  } catch (err) {
    console.error("Failed to save theme colors:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to save theme colors on server"
    });
  }
};
