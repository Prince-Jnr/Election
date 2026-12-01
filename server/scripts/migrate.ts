/** Apply generated Drizzle migrations (PostGIS enabled in 0000). */
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { loadServerEnv } from "@ewn/config";

const env = loadServerEnv();
const pool = new pg.Pool({ connectionString: env.databaseUrl });
const db = drizzle(pool);

const migrationsFolder = process.env.MIGRATIONS_DIR ?? new URL("../../drizzle", import.meta.url).pathname;

async function main() {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis");
  await migrate(db, { migrationsFolder });
  console.log("[migrate] applied migrations from", migrationsFolder);
  await pool.end();
}

main().catch((e) => { console.error("[migrate] failed", e); process.exit(1); });
