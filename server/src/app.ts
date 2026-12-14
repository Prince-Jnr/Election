import express, { type Express } from "express";
import cors from "cors";
import { apiPrefix } from "@ewn/contracts";
import { loadServerEnv } from "@ewn/config";
import { errorMiddleware, rateLimit } from "./lib/http";
import { authRouter } from "./modules/auth.router";
import { electionsRouter } from "./modules/elections.router";
import { geographyRouter } from "./modules/geography.router";
import { observersRouter } from "./modules/observers.router";
import { agentsRouter } from "./modules/agents.router";
import { observationsRouter } from "./modules/observations.router";
import { resultsRouter } from "./modules/results.router";
import { verificationRouter } from "./modules/verification.router";
import { incidentsRouter } from "./modules/incidents.router";
import { evidenceRouter } from "./modules/evidence.router";
import { analyticsRouter } from "./modules/analytics.router";
import { notificationsRouter } from "./modules/notifications.router";
import { adminRouter } from "./modules/admin.router";
import { publicRouter } from "./modules/public.router";
import { smsRouter } from "./modules/sms.router";
import { syncRouter } from "./modules/sync.router";
import { systemRouter } from "./modules/system.router";

const env = loadServerEnv();

export function createApp(): Express {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", true);

  // security headers (OWASP-aligned baseline)
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-XSS-Protection", "0");
    res.setHeader("Permissions-Policy", "camera=(self), microphone=(), geolocation=(self)");
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    next();
  });

  app.use(cors({ origin: env.corsOrigins, credentials: true }));
  app.use(
    express.json({
      limit: "25mb",
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: string }).rawBody = buf.toString("utf8");
      },
    }),
  );
  app.use(
    express.urlencoded({
      extended: true,
      limit: "25mb",
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: string }).rawBody = buf.toString("utf8");
      },
    }),
  );
  app.use(rateLimit({ windowMs: 60_000, max: 300, keyPrefix: "global" }));

  // request id
  app.use((req, _res, next) => { if (!req.headers["x-request-id"]) req.headers["x-request-id"] = crypto.randomUUID(); next(); });

  app.use(apiPrefix + "/system", systemRouter);
  app.use(apiPrefix + "/auth", authRouter);
  app.use(apiPrefix + "/elections", electionsRouter);
  app.use(apiPrefix + "/geography", geographyRouter);
  app.use(apiPrefix + "/observers", observersRouter);
  app.use(apiPrefix + "/agents", agentsRouter);
  app.use(apiPrefix + "/sms", smsRouter);
  app.use(apiPrefix + "/observations", observationsRouter);
  app.use(apiPrefix + "/results", resultsRouter);
  app.use(apiPrefix + "/verification", verificationRouter);
  app.use(apiPrefix + "/incidents", incidentsRouter);
  app.use(apiPrefix + "/evidence", evidenceRouter);
  app.use(apiPrefix + "/analytics", analyticsRouter);
  app.use(apiPrefix + "/notifications", notificationsRouter);
  app.use(apiPrefix + "/admin", adminRouter);
  app.use(apiPrefix + "/public", publicRouter);
  app.use(apiPrefix + "/sync", syncRouter);

  // convenience alias used by api-client
  app.use(apiPrefix + "/sync", syncRouter);

  app.get("/", (_req, res) => res.json({ ok: true, data: { service: "sems-api", name: "SEMS", api: apiPrefix, docs: "/docs/API.md", health: `${apiPrefix}/system/health` } }));

  app.use(errorMiddleware);
  return app;
}
