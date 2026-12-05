import http from "http";
import express from "express";
import path from "path";
import type { ViteDevServer } from "vite";
import { createApp } from "./server/app";
import { env as envFr } from "./server/fr/config/env";
import { prisma as prismaFr } from "./server/fr/prisma/client";
import { prisma as prismaEn } from "./server/en/prisma/client";
import { ensureSearchIndexes as ensureFrSearchIndexes } from "./server/fr/services/search.service";
import { ensureSearchIndexes as ensureEnSearchIndexes } from "./server/en/services/search.service";

async function startServer() {
  ensureFrSearchIndexes().catch(() => undefined);
  ensureEnSearchIndexes().catch(() => undefined);

  const app = createApp();
  const httpServer = http.createServer(app);
  let vite: ViteDevServer | undefined;

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === "true" ? false : { server: httpServer },
        allowedHosts: true,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(envFr.port, "0.0.0.0", () => {
    console.log(
      `🚀 Serveur Revisio ISJ (Inge1 FR [/api/fr] & Inge1 EN [/api/en]) démarré sur http://0.0.0.0:${envFr.port}`
    );
  });

  const shutdown = async () => {
    try {
      if (vite) await vite.close();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
      await Promise.all([prismaFr.$disconnect(), prismaEn.$disconnect()]);
    } finally {
      process.exit(0);
    }
  };

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

startServer().catch((err) => {
  console.error("Erreur au démarrage du serveur:", err);
  process.exit(1);
});
