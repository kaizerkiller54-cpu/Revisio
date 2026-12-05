import { Router } from "express";
import { z } from "zod";
import { randomUUID } from "crypto";
import { asyncHandler } from "../utils/asyncHandler";
import { authRateLimiter } from "../middlewares/rateLimit";
import { authenticateJWT } from "../middlewares/authenticate";
import { requireRole } from "../middlewares/authorize";
import { validate } from "../middlewares/validate";
import {
  appendFeedback,
  feedbackFileExists,
  getFeedbackFilePath,
} from "../services/feedback.service";

const router = Router();

const contactSchema = z.object({
  nom: z.string().min(1, "Name is required.").max(100, "Name is too long."),
  email: z.string().email("Invalid email address.").max(200),
  sujet: z.string().max(150, "Subject is too long.").optional(),
  message: z.string().min(1, "Message is required.").max(2000, "Message is too long."),
  categorie: z.string().max(50, "Category is too long.").optional(),
});

router.post(
  "/",
  authRateLimiter,
  validate(contactSchema),
  asyncHandler(async (req, res) => {
    const { nom, email, sujet, message, categorie } = req.body;

    await appendFeedback({
      id: randomUUID(),
      nom: String(nom).trim(),
      email: String(email).trim().toLowerCase(),
      categorie: String(categorie ?? "").trim() || "General",
      sujet: String(sujet ?? "").trim(),
      message: String(message).trim(),
      date: new Date().toISOString(),
    });

    res.json({ message: "Message sent successfully. The ISJ (Inge1 EN) team will get back to you shortly." });
  })
);

router.get(
  "/feedback",
  authenticateJWT,
  requireRole("Administrateur", "SuperAdministrateur"),
  asyncHandler(async (_req, res) => {
    const file = getFeedbackFilePath();
    if (!(await feedbackFileExists())) {
      return res.status(404).json({ message: "No user feedback at this time." });
    }
    res.download(file, `user-feedback-en-${new Date().toISOString().slice(0, 10)}.json`);
  })
);

export default router;
