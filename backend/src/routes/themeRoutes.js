import express from "express";
import { getTheme, updateTheme } from "../controllers/themeController.js";
import { requireAdmin } from "../middleware/auth.js";

const router = express.Router();

router.get("/", getTheme);
router.post("/", requireAdmin, updateTheme);

export default router;
