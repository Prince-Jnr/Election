export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
    this.name = "HttpError";
  }
}

export const badRequest = (msg: string, details?: unknown) => new HttpError(400, "BAD_REQUEST", msg, details);
export const unauthorized = (msg = "Authentication required") => new HttpError(401, "UNAUTHORIZED", msg);
export const forbidden = (msg = "You do not have permission to perform this action") => new HttpError(403, "FORBIDDEN", msg);
export const notFound = (msg = "Resource not found") => new HttpError(404, "NOT_FOUND", msg);
export const conflict = (msg: string, details?: unknown) => new HttpError(409, "CONFLICT", msg, details);
export const tooManyRequests = (msg = "Rate limit exceeded") => new HttpError(429, "RATE_LIMITED", msg);
export const internal = (msg = "Internal server error") => new HttpError(500, "INTERNAL", msg);
