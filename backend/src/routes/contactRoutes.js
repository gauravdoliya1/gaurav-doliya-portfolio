import express from "express";
import { getContact, updateContact } from "../controllers/contactController.js";
import { requireAdmin } from "../middleware/auth.js";

const router = express.Router();

router.get("/", getContact);
router.post("/", requireAdmin, updateContact);

export default router;
