import { Router } from "express";
import authRoutes from "./routes/auth";
import documentRoutes from "./routes/documents";
import contributionRoutes from "./routes/contributions";
import matiereRoutes from "./routes/matieres";
import userRoutes from "./routes/users";
import activityRoutes from "./routes/activities";
import notificationRoutes from "./routes/notifications";
import statsRoutes from "./routes/stats";
import adminRoutes from "./routes/admin";
import contactRoutes from "./routes/contact";
import { errorHandler } from "./middlewares/errorHandler";
import { apiNotFound } from "./middlewares/security";
import { apiLimiter } from "./middlewares/rateLimit";

export function createFrRouter(): Router {
  const router = Router();

  router.use(apiLimiter);

  router.use("/contact", contactRoutes);
  router.use("/auth", authRoutes);
  router.use("/documents", documentRoutes);
  router.use("/contributions", contributionRoutes);
  router.use("/matieres", matiereRoutes);
  router.use("/subjects", matiereRoutes);
  router.use("/users", userRoutes);
  router.use("/admin/users", userRoutes);
  router.use("/admin", adminRoutes);
  router.use("/admin", statsRoutes);
  router.use("/stats", statsRoutes);
  router.use("/activities", activityRoutes);
  router.use("/notifications", notificationRoutes);

  router.get(["/", "/health"], (_req, res) => {
    res.json({
      status: "ok",
      space: "fr",
      name: "Revisio ISJ API — Inge1 FR",
      message: "API Inge1 FR opérationnelle",
      timestamp: new Date().toISOString(),
    });
  });

  router.use(apiNotFound);
  router.use(errorHandler);

  return router;
}
