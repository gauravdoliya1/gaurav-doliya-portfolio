import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const backendDataFile = path.resolve(__dirname, "../../data/contact.json");
const frontendDataFile = path.resolve(__dirname, "../../../frontend/src/data/contact.json");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const defaultContact = {
  email: "gauravdoliya.fxwork@gmail.com",
  phone: "+91 83830 43341",
  whatsapp: "918383043341",
  linkedin: "https://www.linkedin.com/in/gauravdoliya",
  location: "New Delhi, India"
};

const getContactData = () => {
  try {
    if (fs.existsSync(backendDataFile)) {
      const raw = fs.readFileSync(backendDataFile, "utf-8");
      return JSON.parse(raw);
    }
  } catch (err) {
    console.error("Error reading backend contact.json:", err);
  }
  return defaultContact;
};

function validateLinkedInUrl(rawUrl) {
  if (typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    return parsed.protocol === "https:" && (host === "linkedin.com" || host.endsWith(".linkedin.com"));
  } catch (_) {
    return false;
  }
}

export const getContact = (req, res) => {
  const data = getContactData();
  return res.status(200).json({
    success: true,
    data
  });
};

export const updateContact = (req, res) => {
  const body = req.body || {};
  const allowedFields = ["email", "phone", "whatsapp", "linkedin", "location"];

  for (const key of Object.keys(body)) {
    if (!allowedFields.includes(key)) {
      return res.status(400).json({
        success: false,
        message: `Unexpected field: ${key}`
      });
    }
  }

  const { email, phone, whatsapp, linkedin, location } = body;

  if (typeof email !== "string" || !email.trim() || email.trim().length > 254 || !EMAIL_REGEX.test(email.trim())) {
    return res.status(400).json({
      success: false,
      message: "A valid email address is required"
    });
  }

  if (phone !== undefined && (typeof phone !== "string" || phone.trim().length > 40)) {
    return res.status(400).json({
      success: false,
      message: "Invalid phone number format"
    });
  }

  if (whatsapp !== undefined && (typeof whatsapp !== "string" || whatsapp.trim().length > 40)) {
    return res.status(400).json({
      success: false,
      message: "Invalid WhatsApp number format"
    });
  }

  if (linkedin !== undefined && !validateLinkedInUrl(linkedin)) {
    return res.status(400).json({
      success: false,
      message: "LinkedIn URL must be a valid https://linkedin.com URL"
    });
  }

  if (location !== undefined && (typeof location !== "string" || location.trim().length > 120)) {
    return res.status(400).json({
      success: false,
      message: "Invalid location format"
    });
  }

  const current = getContactData();
  const updated = {
    email: email.trim(),
    phone: phone !== undefined ? phone.trim() : current.phone,
    whatsapp: whatsapp !== undefined ? whatsapp.replace(/[^0-9]/g, "") : current.whatsapp,
    linkedin: linkedin !== undefined ? linkedin.trim() : current.linkedin,
    location: location !== undefined ? location.trim() : current.location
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
      message: "Contact details updated successfully!",
      data: updated
    });
  } catch (err) {
    console.error("Failed to save contact details:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to save contact details on server"
    });
  }
};
