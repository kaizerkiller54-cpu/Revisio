import type { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/errors";

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      code: err.code,
      message: err.message,
      details: err.details,
    });
  }

  if (err && typeof err === "object") {
    const e = err as { code?: string; type?: string; message?: string };

    if (e.type === "entity.parse.failed") {
      return res.status(400).json({ code: "INVALID_JSON", message: "Corps de requête invalide (JSON malformé)." });
    }
    if (e.type === "entity.too.large") {
      return res.status(413).json({ code: "PAYLOAD_TOO_LARGE", message: "Corps de requête trop volumineux." });
    }
    if (e.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ code: "FILE_TOO_LARGE", message: "Fichier trop volumineux (maximum 15 Mo)." });
    }
    if (e.code === "LIMIT_UNEXPECTED_FILE") {
      return res.status(400).json({ code: "INVALID_FILE_FIELD", message: "Champ de fichier invalide." });
    }
    if (e.code === "P2025") {
      return res.status(404).json({ code: "NOT_FOUND", message: "Ressource introuvable." });
    }
    if (e.code === "P2023") {
      return res.status(400).json({ code: "INVALID_ID", message: "Identifiant invalide." });
    }
    if (e.code === "P2002") {
      return res.status(409).json({ code: "CONFLICT", message: "Conflit : une ressource identique existe déjà." });
    }
  }

  console.error("[FR] Erreur serveur:", err);
  return res.status(500).json({ code: "INTERNAL_ERROR", message: "Erreur interne du serveur." });
}
