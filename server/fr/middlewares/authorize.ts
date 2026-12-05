import type { NextFunction, Request, Response } from "express";
import { forbidden } from "../utils/errors";

export const requireRole =
  (...roles: string[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || req.user.space !== "fr" || !roles.includes(req.user.role)) {
      return next(forbidden("Accès refusé : privilèges insuffisants dans l'espace Inge1 FR.", "AUTH_FORBIDDEN"));
    }
    next();
  };
