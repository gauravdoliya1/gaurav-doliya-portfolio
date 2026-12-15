import express from "express";
import { getSessionStatus, loginAdmin, logoutAdmin } from "../controllers/authController.js";
import { requireAdmin } from "../middleware/auth.js";
import { loginRateLimiter } from "../middleware/rateLimit.js";

const router = express.Router();

router.post("/login", loginRateLimiter, loginAdmin);
router.post("/logout", logoutAdmin);
router.get("/me", requireAdmin, getSessionStatus);

export default router;
