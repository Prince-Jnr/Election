import { Router } from "express";
import { checkDatabase } from "../db";
import { hub } from "../realtime/hub";
import { asyncHandler, ok } from "../lib/http";

export const systemRouter = Router();

systemRouter.get("/health", asyncHandler(async (_req, res) => {
  const dbStatus = await checkDatabase();
  const healthy = dbStatus.ok;
  res.status(healthy ? 200 : 503).json({
    ok: healthy,
    data: {
      service: "election-watch-nigeria-api",
      version: "v1",
      status: healthy ? "healthy" : "degraded",
      database: dbStatus,
      realtimeConnections: hub.count(),
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
}));

systemRouter.get("/ready", asyncHandler(async (_req, res) => {
  const dbStatus = await checkDatabase();
  res.status(dbStatus.ok ? 200 : 503).json({ ok: dbStatus.ok, data: { ready: dbStatus.ok } });
}));

systemRouter.get("/version", asyncHandler(async (_req, res) => ok(res, { version: "1.0.0", api: "v1" })));
