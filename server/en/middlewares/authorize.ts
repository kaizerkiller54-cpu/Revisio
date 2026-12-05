import type { NextFunction, Request, Response } from "express";
import { forbidden } from "../utils/errors";

export const requireRole =
  (...roles: string[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || req.user.space !== "en" || !roles.includes(req.user.role)) {
      return next(forbidden("Access denied: insufficient privileges in the Inge1 EN space.", "AUTH_FORBIDDEN"));
    }
    next();
  };
