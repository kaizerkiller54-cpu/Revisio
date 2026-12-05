import express from "express";
import { createFrRouter } from "./fr/index";
import { createEnRouter } from "./en/index";
import { errorHandler } from "./fr/middlewares/errorHandler";
import { securityHeaders, apiNotFound } from "./fr/middlewares/security";
import { env as envFr } from "./fr/config/env";
import { prisma as prismaFr } from "./fr/prisma/client";
import { prisma as prismaEn } from "./en/prisma/client";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");

  // Normalize URL on Vercel serverless (supports both direct paths and rewritten ?__path=... queries)
  if (process.env.VERCEL) {
    app.use((req, _res, next) => {
      try {
        const parsed = new URL(req.url || "/", "http://localhost");
        const rewrittenPath = parsed.searchParams.get("__path");
        if (
          rewrittenPath &&
          rewrittenPath.startsWith("/api/") &&
          !rewrittenPath.includes("..") &&
          !/[\r\n\0]/.test(rewrittenPath)
        ) {
          parsed.searchParams.delete("__path");
          const remainingQuery = parsed.searchParams.toString();
          req.url = remainingQuery ? `${rewrittenPath}?${remainingQuery}` : rewrittenPath;
        } else if (req.url && !req.url.startsWith("/api")) {
          req.url = `/api${req.url.startsWith("/") ? "" : "/"}${req.url}`;
        }
      } catch {
        if (req.url && !req.url.startsWith("/api")) {
          req.url = `/api${req.url.startsWith("/") ? "" : "/"}${req.url}`;
        }
      }
      next();
    });
  }

  if (envFr.trustProxy > 0) {
    app.set("trust proxy", envFr.trustProxy);
  }

  app.use(securityHeaders());
  const standardJsonParser = express.json({ limit: "1mb" });
  app.use((req, res, next) => {
    const isLargePdfJsonUpload =
      req.method === "POST" && /^\/api\/(fr\/|en\/)?(documents|contributions)\/?$/.test(req.path);
    if (isLargePdfJsonUpload) return next();
    return standardJsonParser(req, res, next);
  });

  const frRouter = createFrRouter();
  const enRouter = createEnRouter();

  // Strictly isolated API trees for Inge1 FR and Inge1 EN
  app.use("/api/fr", frRouter);
  app.use("/api/en", enRouter);

  // Root health & diagnostics endpoints
  app.get(["/api", "/api/health"], (_req, res) => {
    res.json({
      status: "ok",
      name: "Revisio ISJ API (Multi-Space Gateway)",
      spaces: {
        fr: "/api/fr",
        en: "/api/en",
      },
      message: "API opérationnelle / API operational",
      version: "2.0.0",
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/debug-env", async (_req, res) => {
    let frStatus = "unknown";
    let enStatus = "unknown";
    let frCounts = { matieres: 0, documents: 0, users: 0 };
    let enCounts = { matieres: 0, documents: 0, users: 0 };

    try {
      const [matCount, docCount, userCount] = await Promise.all([
        prismaFr.matiere.count().catch(() => 0),
        prismaFr.document.count().catch(() => 0),
        prismaFr.user.count().catch(() => 0),
      ]);
      frCounts = { matieres: matCount, documents: docCount, users: userCount };
      frStatus = "connected";
    } catch {
      frStatus = "error";
    }

    try {
      const [matCount, docCount, userCount] = await Promise.all([
        prismaEn.matiere.count().catch(() => 0),
        prismaEn.document.count().catch(() => 0),
        prismaEn.user.count().catch(() => 0),
      ]);
      enCounts = { matieres: matCount, documents: docCount, users: userCount };
      enStatus = "connected";
    } catch {
      enStatus = "error";
    }

    res.json({
      status: "ok",
      spaces: {
        fr: { schema: "fr", status: frStatus, counts: frCounts },
        en: { schema: "en", status: enStatus, counts: enCounts },
      },
      timestamp: new Date().toISOString(),
    });
  });

  // Legacy /api/* fallback routed to FR router for backward compatibility if needed
  app.use("/api", frRouter);
  app.use("/api", apiNotFound);
  app.use(errorHandler);

  return app;
}
