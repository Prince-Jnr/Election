import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { loadServerEnv } from "@ewn/config";
import { createApp } from "./app";
import { checkDatabase, pool } from "./db";
import { ensureDatabaseReady } from "./db/init";
import { hub } from "./realtime/hub";
import { actorFromToken } from "./lib/auth-context";

const env = loadServerEnv();
const app = createApp();
const server = createServer(app);

// ---------- realtime (WebSockets + polling fallback handled by clients) ----------
if (env.realtimeEnabled) {
  const wss = new WebSocketServer({ server, path: "/api/v1/realtime" });
  wss.on("connection", (ws, req) => {
    // auth via ?token= (browsers can't set headers on WS); public subscribers allowed read-only on public channels
    let userId: string | null = null;
    try {
      const url = new URL(req.url ?? "", "http://localhost");
      const token = url.searchParams.get("token");
      if (token) userId = actorFromToken(token).userId;
    } catch {
      userId = null;
    }
    const sub = hub.add(ws, userId);
    ws.send(JSON.stringify({ type: "connected", data: { authenticated: userId !== null }, at: new Date().toISOString() }));
    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { action?: string; channel?: string };
        if (msg.action === "subscribe" && msg.channel) hub.subscribe(sub, msg.channel);
        else if (msg.action === "unsubscribe" && msg.channel) hub.unsubscribe(sub, msg.channel);
      } catch { /* ignore */ }
    });
    ws.on("close", () => hub.remove(sub));
    ws.on("error", () => hub.remove(sub));
  });
}

async function main() {
  await ensureDatabaseReady().catch((err) => {
    // eslint-disable-next-line no-console
    console.error("[db:init] warning:", err);
  });
  const dbStatus = await checkDatabase();
  if (!dbStatus.ok) {
    // eslint-disable-next-line no-console
    console.warn("[warn] database not reachable at startup; will retry per-request");
  } else {
    // eslint-disable-next-line no-console
    console.log(`[db] connected; PostGIS=${dbStatus.postgis}`);
  }
  server.listen(env.port, () => {
    // eslint-disable-next-line no-console
    console.log(`[api] SEMS (Sandlip Electoral Monitoring System) listening on http://localhost:${env.port}${"/api/v1"}`);
    console.log(`[api] realtime ws at ws://localhost:${env.port}/api/v1/realtime`);
  });

  const shutdown = (signal: string) => {
    // eslint-disable-next-line no-console
    console.log(`[api] received ${signal}; shutting down gracefully`);
    server.close(() => {
      pool.end().then(() => process.exit(0)).catch(() => process.exit(1));
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("fatal", err);
  process.exit(1);
});
