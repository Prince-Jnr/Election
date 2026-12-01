/**
 * Clean production bootstrap:
 *  1. Seeds the 9 RBAC roles and all permissions into PostgreSQL.
 *  2. If ADMIN_EMAIL and ADMIN_PASSWORD are set, creates (or updates) the initial Platform Owner account.
 *  3. Leaves elections, candidates, parties, geography, observers, and results completely empty.
 *
 * Usage:
 *   ADMIN_EMAIL=admin@example.org ADMIN_PASSWORD='YourStrongPassword!' pnpm db:bootstrap
 */
import pg from "pg";
import { loadServerEnv } from "@ewn/config";
import { PERMISSIONS, ROLE_PERMISSIONS } from "@ewn/permissions";
import { hashPassword } from "../src/lib/password";

const env = loadServerEnv();
const pool = new pg.Pool({ connectionString: env.databaseUrl });

const ROLES = [
  "PLATFORM_OWNER",
  "NATIONAL_COORDINATOR",
  "VERIFICATION_OFFICER",
  "OBSERVER",
  "ANALYST",
] as const;

async function main() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    for (const p of PERMISSIONS) {
      await client.query(`INSERT INTO permissions (key) VALUES ($1) ON CONFLICT (key) DO NOTHING`, [p]);
    }
    for (const r of ROLES) {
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

    if (adminEmail && adminPassword) {
      if (adminPassword.length < 8) {
        throw new Error("ADMIN_PASSWORD must be at least 8 characters.");
      }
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
      console.log(`Bootstrap complete. Platform Owner ready: ${adminEmail}`);
    } else {
      console.log("Bootstrap complete (roles & permissions seeded). Set ADMIN_EMAIL and ADMIN_PASSWORD to create the initial Platform Owner.");
    }

    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
