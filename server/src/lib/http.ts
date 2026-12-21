import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { HttpError, forbidden, unauthorized } from "./errors";
import { hasPermission, isWithinGeographicScope, type Permission, type GeoTarget } from "@ewn/permissions";
import { loadActor, loadPrototypeActor, type RequestActor } from "./auth-context";
import { loadServerEnv } from "@ewn/config";

const env = loadServerEnv();
import { verifyAccessToken } from "./jwt";

export type AuthedRequest = Request & { actor: RequestActor };

/** Async handler wrapper → error middleware. */
export function asyncHandler(fn: (req: AuthedRequest, res: Response, next: NextFunction) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req as AuthedRequest, res, next).catch(next);
  };
}

/** Require authentication; populates req.actor from Bearer token + DB reload. */
export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) throw unauthorized();
    const claims = verifyAccessToken(header.slice(7));
    const actor = await loadActor(claims.sub, claims.sid);
    (req as AuthedRequest).actor = actor;
    next();
  } catch (e) {
    if (env.authOpen) {
      try {
        const actor = await loadPrototypeActor();
        if (actor) {
          (req as AuthedRequest).actor = actor;
          return next();
        }
      } catch {
        // fall through to the normal auth error
      }
    }
    next(e instanceof HttpError ? e : unauthorized("Invalid or expired token"));
  }
}

export function requirePermission(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!hasPermission((req as AuthedRequest).actor, permission)) return next(forbidden(`Missing permission: ${permission}`));
    next();
  };
}

/** Server-side geographic authorization check. */
export function requireGeoAccess(req: AuthedRequest, target: GeoTarget): void {
  if (!isWithinGeographicScope(req.actor, target)) throw forbidden("Outside your geographic scope");
}

/** Consistent API envelope helpers. */
export function ok<T>(res: Response, data: T, status = 200): void {
  res.status(status).json({ ok: true, data });
}

export function created<T>(res: Response, data: T): void {
  ok(res, data, 201);
}

// ---------- rate limiting (in-memory; Redis in production) ----------
interface Bucket { count: number; resetAt: number }
const buckets = new Map<string, Bucket>();

export function rateLimit(opts: { windowMs: number; max: number; keyPrefix?: string }) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) {
        if (v.resetAt < now) buckets.delete(k);
      }
    }
    const key = `${opts.keyPrefix ?? "rl"}:${req.ip ?? "unknown"}:${req.path}`;
    const b = buckets.get(key);
    if (!b || b.resetAt < now) {
      buckets.set(key, { count: 1, resetAt: now + opts.windowMs });
      return next();
    }
    b.count += 1;
    if (b.count > opts.max) {
      res.status(429).json({ ok: false, error: { code: "RATE_LIMITED", message: "Too many requests, slow down." } });
      return;
    }
    next();
  };
}

/** Error middleware producing the standard ApiFailure envelope. */
export function errorMiddleware(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const requestId = (req.headers["x-request-id"] as string) ?? undefined;
  if (err instanceof ZodError) {
    res.status(400).json({ ok: false, error: { code: "VALIDATION_ERROR", message: "Invalid input", details: err.flatten(), requestId } });
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.status).json({ ok: false, error: { code: err.code, message: err.message, details: err.details, requestId } });
    return;
  }
  const pgCode = (err as { code?: string } | null)?.code;
  if (pgCode === "22P02") {
    res.status(400).json({ ok: false, error: { code: "BAD_REQUEST", message: "Invalid identifier format", requestId } });
    return;
  }
  if (pgCode === "23505") {
    res.status(409).json({ ok: false, error: { code: "CONFLICT", message: "A record with this identifier already exists", requestId } });
    return;
  }
  // eslint-disable-next-line no-console
  console.error("[unhandled]", err);
  res.status(500).json({ ok: false, error: { code: "INTERNAL", message: "Internal server error", requestId } });
}
