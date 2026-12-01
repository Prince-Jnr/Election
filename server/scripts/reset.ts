/** NON-PRODUCTION: drop schema, recreate, migrate, seed. */
import pg from "pg";
import { loadServerEnv } from "@ewn/config";

const env = loadServerEnv();
if (env.nodeEnv === "production") { console.error("refusing db:reset in production"); process.exit(1); }

const pool = new pg.Pool({ connectionString: env.databaseUrl });
const adminUrl = env.databaseUrl.replace(/\/[^/]*$/, "/postgres");

async function main() {
  const name = env.databaseUrl.split("/").pop()!.split("?")[0];
  const admin = new pg.Pool({ connectionString: adminUrl });
  await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  await admin.query(`CREATE DATABASE "${name}"`);
  await admin.end();
  console.log(`[reset] recreated ${name}`);
  await pool.end();
  // run migrate + seed
  await import("./migrate");
  await import("./seed");
}

main().catch((e) => { console.error(e); process.exit(1); });
