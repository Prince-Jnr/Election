import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { PERMISSIONS, ROLE_PERMISSIONS } from "@ewn/permissions";
import { pool } from "./index";
import { hashPassword } from "../lib/password";

const CORE_ROLES = [
  "PLATFORM_OWNER",
  "NATIONAL_COORDINATOR",
  "VERIFICATION_OFFICER",
  "OBSERVER",
  "POLLING_UNIT_AGENT",
  "ANALYST",
] as const;

function resolveMigrationsDir(): string {
  if (process.env.MIGRATIONS_DIR) return process.env.MIGRATIONS_DIR;
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(here, "../../../drizzle"),
    path.resolve(process.cwd(), "drizzle"),
    path.resolve(process.cwd(), "../drizzle"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return candidates[0]!;
}

function describeDbTarget(): string {
  const raw = process.env.DATABASE_URL ?? "";
  try {
    const u = new URL(raw);
    return `${u.hostname}:${u.port || "5432"}${u.pathname} (ssl=${process.env.DATABASE_SSL === "true" || /sslmode=require|\.render\.com/i.test(raw)})`;
  } catch {
    return raw ? "<invalid DATABASE_URL>" : "<unset DATABASE_URL>";
  }
}

/**
 * Automatically ensures PostgreSQL + PostGIS migrations, core 5 RBAC roles,
 * and an initial Platform Owner (when ADMIN_EMAIL + ADMIN_PASSWORD are provided)
 * are ready on startup — idempotent and safe to run on every boot.
 */
export async function ensureDatabaseReady(): Promise<void> {
  if (process.env.AUTO_MIGRATE === "false") return;

  // Retry briefly in case DB container / private DNS is still warming up
  let connected = false;
  let lastErr: unknown;
  for (let attempt = 1; attempt <= 10; attempt++) {
    try {
      await pool.query("SELECT 1");
      connected = true;
      break;
    } catch (err) {
      lastErr = err;
      if (attempt < 10) await new Promise((r) => setTimeout(r, 2000));
    }
  }
  if (!connected) {
    const errMsg = lastErr instanceof Error ? `${(lastErr as { code?: string }).code ?? "ERR"}: ${lastErr.message}` : String(lastErr);
    // eslint-disable-next-line no-console
    console.warn(`[db:init] database unreachable at startup (${describeDbTarget()}) -> ${errMsg}`);
    return;
  }

  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis");
  const migrationsFolder = resolveMigrationsDir();
  if (fs.existsSync(migrationsFolder)) {
    await migrate(drizzle(pool), { migrationsFolder });
    // eslint-disable-next-line no-console
    console.log("[db:init] migrations up to date");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const p of PERMISSIONS) {
      await client.query(`INSERT INTO permissions (key) VALUES ($1) ON CONFLICT (key) DO NOTHING`, [p]);
    }
    for (const r of CORE_ROLES) {
      const ins = await client.query(
        `INSERT INTO roles (name, is_system) VALUES ($1, true) ON CONFLICT (name) DO UPDATE SET name=EXCLUDED.name RETURNING id`,
        [r],
      );
      const roleId = ins.rows[0].id as string;
      const perms = r === "PLATFORM_OWNER" ? PERMISSIONS : ROLE_PERMISSIONS[r];
      for (const p of perms) {
        await client.query(
          `INSERT INTO role_permissions (role_id, permission_id) SELECT $1, id FROM permissions WHERE key=$2 ON CONFLICT DO NOTHING`,
          [roleId, p],
        );
      }
    }

    const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD;
    const adminName = process.env.ADMIN_NAME?.trim() || "Platform Owner";

    if (adminEmail && adminPassword && adminPassword.length >= 8) {
      const existingOwner = await client.query(
        `SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE r.name='PLATFORM_OWNER' LIMIT 1`,
      );
      if (existingOwner.rowCount === 0 || process.env.ADMIN_SYNC === "true") {
        const passwordHash = await hashPassword(adminPassword);
        const userRes = await client.query(
          `INSERT INTO users (email, password_hash, full_name, status, email_verified_at)
           VALUES ($1, $2, $3, 'ACTIVE', now())
           ON CONFLICT (email) DO UPDATE SET password_hash=EXCLUDED.password_hash, full_name=EXCLUDED.full_name, status='ACTIVE'
           RETURNING id`,
          [adminEmail, passwordHash, adminName],
        );
        const uid = userRes.rows[0].id as string;
        const roleRes = await client.query(`SELECT id FROM roles WHERE name='PLATFORM_OWNER'`);
        await client.query(
          `INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [uid, roleRes.rows[0].id],
        );
        await client.query(`INSERT INTO user_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING`, [uid]);
        // eslint-disable-next-line no-console
        console.log(`[db:init] Platform Owner ready: ${adminEmail}`);
      }
    }

    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}
