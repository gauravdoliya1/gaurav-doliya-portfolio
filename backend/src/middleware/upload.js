import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const uploadPath = path.resolve(__dirname, "../../uploads");

if (!fs.existsSync(uploadPath)) {
  fs.mkdirSync(uploadPath, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadPath);
  },
  // Hardcoded safe filename prevents path traversal and unsafe filenames
  filename: (req, file, cb) => {
    cb(null, "resume.pdf");
  }
});

const fileFilter = (req, file, cb) => {
  const extension = path.extname(file.originalname || "").toLowerCase();
  const validMimes = ["application/pdf", "application/x-pdf"];

  if (extension === ".pdf" && validMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Only valid PDF files are allowed"));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1
  }
});

export function validatePdfMagicBytes(req, res, next) {
  if (!req.file || !req.file.path) {
    return res.status(400).json({
      success: false,
      message: "Please upload a PDF file"
    });
  }

  let fd;
  try {
    fd = fs.openSync(req.file.path, "r");
    const header = Buffer.alloc(5);
    const bytesRead = fs.readSync(fd, header, 0, 5, 0);
    fs.closeSync(fd);
    fd = undefined;

    if (bytesRead < 5 || header.toString("ascii") !== "%PDF-") {
      try {
        fs.unlinkSync(req.file.path);
      } catch (_) {}
      return res.status(400).json({
        success: false,
        message: "Invalid PDF file: file signature does not match %PDF-"
      });
    }

    return next();
  } catch (err) {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch (_) {}
    }
    try {
      fs.unlinkSync(req.file.path);
    } catch (_) {}
    return res.status(400).json({
      success: false,
      message: "Failed to validate uploaded PDF file"
    });
  }
}

export default upload;
