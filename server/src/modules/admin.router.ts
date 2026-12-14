import { Router } from "express";
import { sql, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { auditEvents, observerProfiles, roles, permissions, userRoles, userProfiles, users, securityEvents } from "../db/schema";
import { asyncHandler, authenticate, created, ok, requirePermission } from "../lib/http";
import { effectivePermissions, PERMISSIONS, ROLE_PERMISSIONS } from "@ewn/permissions";
import type { RoleName } from "@ewn/contracts";
import { writeAudit } from "../lib/audit";
import { hashPassword } from "../lib/password";
import { badRequest, conflict, forbidden, notFound } from "../lib/errors";

/** Five core operational roles exposed to administration. */
export const CORE_ROLES: readonly RoleName[] = [
  "PLATFORM_OWNER",
  "NATIONAL_COORDINATOR",
  "VERIFICATION_OFFICER",
  "OBSERVER",
  "POLLING_UNIT_AGENT",
  "ANALYST",
];

export const adminRouter = Router();

adminRouter.use(authenticate);

// audit logs (admin)
adminRouter.get(
  "/audit",
  requirePermission("audit:read"),
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page ?? 1));
    const pageSize = Math.min(200, Math.max(1, Number(req.query.pageSize ?? 50)));
    const rows = await db.select().from(auditEvents).orderBy(sql`created_at desc`).limit(pageSize).offset((page - 1) * pageSize);
    ok(res, rows);
  }),
);

// roles & permissions matrix (capped at the 5 core roles)
adminRouter.get(
  "/roles",
  requirePermission("roles:manage"),
  asyncHandler(async (_req, res) => {
    const rows = await db.select().from(roles).where(inArray(roles.name, [...CORE_ROLES]));
    const order = new Map<string, number>(CORE_ROLES.map((r, i) => [r, i]));
    rows.sort((a, b) => (order.get(a.name) ?? 99) - (order.get(b.name) ?? 99));
    ok(res, rows);
  }),
);

adminRouter.get(
  "/permissions",
  requirePermission("roles:manage"),
  asyncHandler(async (_req, res) => ok(res, PERMISSIONS)),
);

adminRouter.get(
  "/roles/matrix",
  requirePermission("roles:manage"),
  asyncHandler(async (_req, res) => ok(res, ROLE_PERMISSIONS)),
);

// assign role to user (no unaudited privilege escalation)
adminRouter.post(
  "/users/:id/roles",
  requirePermission("roles:manage"),
  asyncHandler(async (req, res) => {
    const userId = req.params.id!;
    const roleName = String(req.body?.role ?? "");
    const [role] = await db.select().from(roles).where(eq(roles.name, roleName)).limit(1);
    if (!role) return res.status(400).json({ ok: false, error: { code: "BAD_REQUEST", message: "Unknown role" } });
    // only Platform Owner can grant Platform Owner
    if (roleName === "PLATFORM_OWNER" && !req.actor.roles.includes("PLATFORM_OWNER")) {
      return res.status(403).json({ ok: false, error: { code: "FORBIDDEN", message: "Only Platform Owner can grant Platform Owner" } });
    }
    await db.insert(userRoles).values({ userId, roleId: role.id, grantedBy: req.actor.id }).onConflictDoNothing();
    await writeAudit({ actor: req.actor, action: "role.granted", targetType: "user", targetId: userId, after: { role: roleName }, ip: req.ip });
    ok(res, { ok: true, permissions: effectivePermissions([roleName as RoleName]) });
  }),
);

// replace/set multiple roles for a user at once (no unaudited privilege escalation)
adminRouter.put(
  "/users/:id/roles",
  requirePermission("roles:manage"),
  asyncHandler(async (req, res) => {
    const userId = req.params.id!;
    const body = z.object({ roles: z.array(z.string()).min(1) }).parse(req.body);
    const allRoles = await db.select().from(roles);
    const roleMap = new Map(allRoles.map((r) => [r.name, r.id]));
    for (const rName of body.roles) {
      if (!roleMap.has(rName)) throw badRequest(`Unknown role: ${rName}`);
      if (rName === "PLATFORM_OWNER" && !req.actor.roles.includes("PLATFORM_OWNER")) {
        throw forbidden("Only Platform Owner can grant Platform Owner");
      }
    }
    await db.delete(userRoles).where(eq(userRoles.userId, userId));
    for (const rName of body.roles) {
      await db.insert(userRoles).values({ userId, roleId: roleMap.get(rName)!, grantedBy: req.actor.id }).onConflictDoNothing();
    }
    await writeAudit({ actor: req.actor, action: "roles.updated", targetType: "user", targetId: userId, after: { roles: body.roles }, ip: req.ip });
    ok(res, { ok: true, roles: body.roles, permissions: effectivePermissions(body.roles as RoleName[]) });
  }),
);

// suspend account
adminRouter.post(
  "/users/:id/suspend",
  requirePermission("users:manage"),
  asyncHandler(async (req, res) => {
    const userId = req.params.id!;
    await db.update(users).set({ status: "SUSPENDED" }).where(eq(users.id, userId));
    await writeAudit({ actor: req.actor, action: "user.suspended", targetType: "user", targetId: userId, ip: req.ip });
    ok(res, { ok: true });
  }),
);

// activate / accept account (also activates observer profile if present)
adminRouter.post(
  "/users/:id/activate",
  requirePermission("users:manage"),
  asyncHandler(async (req, res) => {
    const userId = req.params.id!;
    await db.update(users).set({ status: "ACTIVE" }).where(eq(users.id, userId));
    await db.update(observerProfiles).set({ status: "ACTIVE", updatedAt: new Date() }).where(eq(observerProfiles.userId, userId));
    await writeAudit({ actor: req.actor, action: "user.activated", targetType: "user", targetId: userId, ip: req.ip });
    ok(res, { ok: true });
  }),
);

// delete user account (Platform Owner full control)
adminRouter.delete(
  "/users/:id",
  requirePermission("users:manage"),
  asyncHandler(async (req, res) => {
    const userId = req.params.id!;
    if (!req.actor.roles.includes("PLATFORM_OWNER")) {
      throw forbidden("Only Platform Owner can remove user accounts");
    }
    if (userId === req.actor.id) {
      throw badRequest("You cannot delete your own account");
    }
    const [deleted] = await db.delete(users).where(eq(users.id, userId)).returning({ id: users.id, email: users.email });
    if (!deleted) throw notFound("User not found");
    await writeAudit({ actor: req.actor, action: "user.deleted", targetType: "user", targetId: userId, before: { email: deleted.email }, ip: req.ip });
    ok(res, { deleted: true });
  }),
);

// security events
adminRouter.get(
  "/security-events",
  requirePermission("system:admin"),
  asyncHandler(async (_req, res) => ok(res, await db.select().from(securityEvents).orderBy(sql`created_at desc`).limit(200))),
);

// create user with multiple roles
adminRouter.post(
  "/users",
  requirePermission("users:manage"),
  asyncHandler(async (req, res) => {
    const body = z.object({
      fullName: z.string().min(2).max(200),
      email: z.string().email(),
      password: z.string().min(8),
      roles: z.array(z.string()).min(1),
    }).parse(req.body);

    const allRoles = await db.select().from(roles);
    const roleMap = new Map(allRoles.map((r) => [r.name, r.id]));
    for (const rName of body.roles) {
      if (!roleMap.has(rName)) throw badRequest(`Unknown role: ${rName}`);
      if (rName === "PLATFORM_OWNER" && !req.actor.roles.includes("PLATFORM_OWNER")) {
        throw forbidden("Only Platform Owner can grant Platform Owner");
      }
    }

    const email = body.email.toLowerCase();
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing) throw conflict("An account with this email already exists");

    const passwordHash = await hashPassword(body.password);
    const [user] = await db.insert(users).values({
      email,
      passwordHash,
      fullName: body.fullName,
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
    }).returning({ id: users.id, email: users.email, fullName: users.fullName, status: users.status, createdAt: users.createdAt });

    await db.insert(userProfiles).values({ userId: user!.id }).onConflictDoNothing();
    for (const rName of body.roles) {
      await db.insert(userRoles).values({ userId: user!.id, roleId: roleMap.get(rName)!, grantedBy: req.actor.id }).onConflictDoNothing();
    }
    await writeAudit({ actor: req.actor, action: "user.created", targetType: "user", targetId: user!.id, after: { email: user!.email, roles: body.roles }, ip: req.ip });
    created(res, { ...user, roles: body.roles });
  }),
);

// list users with their assigned roles
adminRouter.get(
  "/users",
  requirePermission("users:manage"),
  asyncHandler(async (_req, res) => {
    const rows = await db
      .select({ id: users.id, email: users.email, fullName: users.fullName, status: users.status, mfaEnabled: users.mfaEnabled, createdAt: users.createdAt })
      .from(users)
      .orderBy(users.createdAt);

    const userIds = rows.map((r) => r.id);
    const roleRows = userIds.length
      ? await db
          .select({ userId: userRoles.userId, roleName: roles.name })
          .from(userRoles)
          .innerJoin(roles, eq(roles.id, userRoles.roleId))
          .where(inArray(userRoles.userId, userIds))
      : [];

    const byUser = new Map<string, string[]>();
    for (const rr of roleRows) {
      const arr = byUser.get(rr.userId) ?? [];
      arr.push(rr.roleName);
      byUser.set(rr.userId, arr);
    }

    ok(res, rows.map((u) => ({ ...u, roles: byUser.get(u.id) ?? [] })));
  }),
);
