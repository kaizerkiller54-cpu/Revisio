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
      return res.status(400).json({ code: "INVALID_JSON", message: "Invalid request body (malformed JSON)." });
    }
    if (e.type === "entity.too.large") {
      return res.status(413).json({ code: "PAYLOAD_TOO_LARGE", message: "Request body is too large." });
    }
    if (e.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ code: "FILE_TOO_LARGE", message: "File is too large (maximum 15 MB)." });
    }
    if (e.code === "LIMIT_UNEXPECTED_FILE") {
      return res.status(400).json({ code: "INVALID_FILE_FIELD", message: "Invalid file field." });
    }
    if (e.code === "P2025") {
      return res.status(404).json({ code: "NOT_FOUND", message: "Resource not found." });
    }
    if (e.code === "P2023") {
      return res.status(400).json({ code: "INVALID_ID", message: "Invalid identifier." });
    }
    if (e.code === "P2002") {
      return res.status(409).json({ code: "CONFLICT", message: "Conflict: an identical resource already exists." });
    }
  }

  console.error("[EN] Server error:", err);
  return res.status(500).json({ code: "INTERNAL_ERROR", message: "Internal server error." });
}
