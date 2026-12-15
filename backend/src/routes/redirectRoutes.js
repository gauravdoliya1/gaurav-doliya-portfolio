import express from "express";
import { getRedirect, updateRedirect } from "../controllers/redirectController.js";
import { requireAdmin } from "../middleware/auth.js";

const router = express.Router();

router.get("/", getRedirect);
router.post("/", requireAdmin, updateRedirect);

export default router;
