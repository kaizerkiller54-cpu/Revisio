import rateLimit, { type RateLimitRequestHandler } from "express-rate-limit";
import type { NextFunction, Request, Response } from "express";

function buildLimiter(
  options: Parameters<typeof rateLimit>[0]
): RateLimitRequestHandler {
  const limiter = rateLimit(options);
  const wrapped = (req: Request, res: Response, next: NextFunction) => {
    if (process.env.RATE_LIMIT_ENABLED === "false") return next();
    return limiter(req, res, next);
  };
  return Object.assign(wrapped, limiter) as unknown as RateLimitRequestHandler;
}

export const apiLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: { code: "RATE_LIMITED", message: "Too many requests. Please try again in a few minutes." },
});

export const authRateLimiter = buildLimiter({
  windowMs: 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { code: "AUTH_RATE_LIMITED", message: "Too many sign-in attempts. Please try again in one minute." },
});

export const downloadRateLimiter = buildLimiter({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { code: "RATE_LIMITED", message: "Too many downloads. Please try again in one minute." },
});

export const searchRateLimiter = buildLimiter({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { code: "RATE_LIMITED", message: "Too many searches. Please try again in one minute." },
});

export const suggestRateLimiter = buildLimiter({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { code: "RATE_LIMITED", message: "Too many suggestion requests. Please try again in one minute." },
});

export const refreshRateLimiter = buildLimiter({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { code: "RATE_LIMITED", message: "Too many refresh attempts. Please try again in one minute." },
});
