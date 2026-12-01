import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { loadServerEnv } from "@ewn/config";
import * as schema from "./schema";

const env = loadServerEnv();

export const pool = new pg.Pool({
  connectionString: env.databaseUrl,
  max: 20,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

export const db = drizzle(pool, { schema });

export async function checkDatabase(): Promise<{ ok: boolean; postgis: string | null; latencyMs: number }> {
  const start = Date.now();
  try {
    const res = await pool.query("SELECT PostGIS_Version() AS v");
    return { ok: true, postgis: (res.rows[0]?.v as string) ?? null, latencyMs: Date.now() - start };
  } catch {
    return { ok: false, postgis: null, latencyMs: Date.now() - start };
  }
}

export { schema };
