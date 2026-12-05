export class AppError extends Error {
  statusCode: number;
  details?: unknown;
  code: string;

  constructor(statusCode: number, message: string, details?: unknown, code?: string) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.details = details;
    this.code =
      code ||
      (statusCode === 400
        ? "BAD_REQUEST"
        : statusCode === 401
          ? "AUTH_UNAUTHORIZED"
          : statusCode === 403
            ? "AUTH_FORBIDDEN"
            : statusCode === 404
              ? "NOT_FOUND"
              : statusCode === 409
                ? "CONFLICT"
                : "INTERNAL_ERROR");
  }
}

export const badRequest = (message: string, details?: unknown, code = "BAD_REQUEST") =>
  new AppError(400, message, details, code);
export const unauthorized = (message = "Authentication required.", code = "AUTH_UNAUTHORIZED") =>
  new AppError(401, message, undefined, code);
export const forbidden = (message = "Access denied: insufficient privileges.", code = "AUTH_FORBIDDEN") =>
  new AppError(403, message, undefined, code);
export const notFound = (message = "Resource not found.", code = "NOT_FOUND") =>
  new AppError(404, message, undefined, code);
