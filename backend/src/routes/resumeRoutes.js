import express from "express";
import { uploadResume } from "../controllers/resumeController.js";
import { requireAdmin } from "../middleware/auth.js";
import { uploadRateLimiter } from "../middleware/rateLimit.js";
import upload, { validatePdfMagicBytes } from "../middleware/upload.js";

const router = express.Router();

router.post(
  "/upload",
  requireAdmin,
  uploadRateLimiter,
  upload.single("resume"),
  validatePdfMagicBytes,
  uploadResume
);

export default router;
