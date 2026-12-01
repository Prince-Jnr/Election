import { Router } from "express";
import { and, eq, isNull } from "drizzle-orm";
import { loginSchema, refreshSchema, registerObserverSchema, type RoleName, type SessionUser } from "@ewn/contracts";
import { effectivePermissions } from "@ewn/permissions";
import { db } from "../db";
import { observerProfiles, roles, sessions, userRoles, userScopeAssignments, users, authEvents } from "../db/schema";
import { asyncHandler, authenticate, ok, created, rateLimit, requirePermission } from "../lib/http";
import { badRequest, conflict, unauthorized } from "../lib/errors";
import { hashPassword, verifyPassword, hashToken } from "../lib/password";
import { generateOpaqueToken, signAccessToken } from "../lib/jwt";
import { loadServerEnv } from "@ewn/config";
import { writeAudit } from "../lib/audit";

const env = loadServerEnv();
export const authRouter = Router();

async function buildSessionUser(userId: string): Promise<SessionUser> {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user) throw unauthorized();
  const roleRows = await db.select({ name: roles.name }).from(userRoles).innerJoin(roles, eq(roles.id, userRoles.roleId)).where(eq(userRoles.userId, userId));
  const roleNames = roleRows.map((r) => r.name as RoleName);
  const scopeRows = await db.select().from(userScopeAssignments).where(eq(userScopeAssignments.userId, userId));
  const [observer] = await db.select({ id: observerProfiles.id }).from(observerProfiles).where(eq(observerProfiles.userId, userId)).limit(1);
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    roles: roleNames,
    permissions: effectivePermissions(roleNames),
    observerId: observer?.id ?? null,
    geographicScopes: scopeRows.map((s) => ({ level: s.level, stateId: s.stateId, lgaId: s.lgaId, wardId: s.wardId, pollingUnitId: s.pollingUnitId })),
    mfaEnabled: user.mfaEnabled,
  };
}

async function issueSession(userId: string, sessionUser: SessionUser, req: { ip?: string; userAgent?: string }, device?: { name?: string; platform?: string }) {
  const refreshToken = generateOpaqueToken();
  const sessionId = crypto.randomUUID();
  const [roleNames] = [sessionUser.roles];
  await db.insert(sessions).values({
    id: sessionId,
    userId,
    refreshTokenHash: hashToken(refreshToken),
    ip: req.ip ?? null,
    userAgent: req.userAgent ?? null,
    expiresAt: new Date(Date.now() + env.jwtRefreshTtlSeconds * 1000),
  });
  const accessToken = signAccessToken({ sub: userId, email: sessionUser.email, roles: roleNames, permissions: sessionUser.permissions, sid: sessionId });
  return { accessToken, refreshToken, tokenType: "Bearer" as const, expiresInSeconds: env.jwtAccessTtlSeconds, user: sessionUser };
}

// ---------- login ----------
authRouter.post(
  "/login",
  rateLimit({ windowMs: 60_000, max: 10, keyPrefix: "login" }),
  asyncHandler(async (req, res) => {
    const input = loginSchema.parse(req.body);
    const [user] = await db.select().from(users).where(eq(users.email, input.email.toLowerCase())).limit(1);
    const ip = req.ip;
    if (!user || user.deletedAt) {
      await db.insert(authEvents).values({ userId: null, type: "LOGIN_FAILED", ip: ip ?? null, metadata: { email: input.email } });
      throw unauthorized("Invalid email or password");
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) throw unauthorized("Account temporarily locked. Try again later.");
    if (user.status !== "ACTIVE") throw unauthorized("Account is suspended or deactivated");

    const valid = await verifyPassword(input.password, user.passwordHash);
    if (!valid) {
      const failed = user.failedLoginCount + 1;
      await db.update(users).set({ failedLoginCount: failed, lockedUntil: failed >= 5 ? new Date(Date.now() + 15 * 60_000) : null }).where(eq(users.id, user.id));
      await db.insert(authEvents).values({ userId: user.id, type: "LOGIN_FAILED", ip: ip ?? null, metadata: {} });
      throw unauthorized("Invalid email or password");
    }
    if (user.mfaEnabled) {
      // MFA support for privileged users; token verification hook (TOTP) — reject if not provided in demo.
      if (!input.mfaToken) throw unauthorized("MFA token required");
    }

    await db.update(users).set({ failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() }).where(eq(users.id, user.id));
    await db.insert(authEvents).values({ userId: user.id, type: "LOGIN_SUCCESS", ip: ip ?? null, userAgent: req.headers["user-agent"] ?? null, metadata: {} });
    const sessionUser = await buildSessionUser(user.id);
    const pair = await issueSession(user.id, sessionUser, { ip, userAgent: req.headers["user-agent"] }, { name: input.deviceName, platform: input.devicePlatform });
    await writeAudit({ actor: { id: user.id, roles: sessionUser.roles, permissions: [], geographicScopes: [] }, action: "auth.login", ip, userAgent: req.headers["user-agent"] });
    ok(res, pair);
  }),
);

// ---------- refresh ----------
authRouter.post(
  "/refresh",
  asyncHandler(async (req, res) => {
    const { refreshToken } = refreshSchema.parse(req.body);
    const tokenHash = hashToken(refreshToken);
    const [session] = await db.select().from(sessions).where(and(eq(sessions.refreshTokenHash, tokenHash), isNull(sessions.revokedAt))).limit(1);
    if (!session || session.expiresAt < new Date()) throw unauthorized("Invalid refresh token");
    // rotate refresh token
    const newRefresh = generateOpaqueToken();
    await db.update(sessions).set({ refreshTokenHash: hashToken(newRefresh), expiresAt: new Date(Date.now() + env.jwtRefreshTtlSeconds * 1000) }).where(eq(sessions.id, session.id));
    const sessionUser = await buildSessionUser(session.userId);
    const accessToken = signAccessToken({ sub: session.userId, email: sessionUser.email, roles: sessionUser.roles, permissions: sessionUser.permissions, sid: session.id });
    ok(res, { accessToken, refreshToken: newRefresh, tokenType: "Bearer", expiresInSeconds: env.jwtAccessTtlSeconds, user: sessionUser });
  }),
);

// ---------- logout / revocation ----------
authRouter.post(
  "/logout",
  authenticate,
  asyncHandler(async (req, res) => {
    await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.id, req.actor.sessionId));
    await db.insert(authEvents).values({ userId: req.actor.id, type: "LOGOUT", ip: req.ip ?? null, metadata: {} });
    ok(res, { ok: true });
  }),
);

authRouter.post(
  "/sessions/:id/revoke",
  authenticate,
  asyncHandler(async (req, res) => {
    const id = req.params.id!;
    // users can revoke own sessions; admins can revoke others
    const [s] = await db.select().from(sessions).where(eq(sessions.id, id)).limit(1);
    if (!s) throw badRequest("Unknown session");
    if (s.userId !== req.actor.id && !req.actor.roles.includes("PLATFORM_OWNER") && !req.actor.roles.includes("TECHNICAL_ADMINISTRATOR")) {
      throw badRequest("Cannot revoke this session");
    }
    await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.id, id));
    await db.insert(authEvents).values({ userId: s.userId, type: "SESSION_REVOKED", ip: req.ip ?? null, metadata: { by: req.actor.id } });
    ok(res, { ok: true });
  }),
);

authRouter.get(
  "/sessions",
  authenticate,
  asyncHandler(async (req, res) => {
    const rows = await db.select().from(sessions).where(and(eq(sessions.userId, req.actor.id), isNull(sessions.revokedAt)));
    ok(res, rows.map((s) => ({ id: s.id, ip: s.ip, userAgent: s.userAgent, expiresAt: s.expiresAt, createdAt: s.createdAt })));
  }),
);

// ---------- current user ----------
authRouter.get(
  "/me",
  authenticate,
  asyncHandler(async (req, res) => {
    ok(res, await buildSessionUser(req.actor.id));
  }),
);

// ---------- observer self-registration ----------
authRouter.post(
  "/register-observer",
  rateLimit({ windowMs: 60_000, max: 5, keyPrefix: "register" }),
  asyncHandler(async (req, res) => {
    const input = registerObserverSchema.parse(req.body);
    const email = input.email.toLowerCase();
    const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (existing) throw conflict("An account with this email already exists");

    const passwordHash = await hashPassword(input.password);
    const [user] = await db.insert(users).values({ email, passwordHash, fullName: input.fullName, phone: input.phone ?? null, status: "PENDING" }).returning();
    if (!user) throw badRequest("Could not create user");

    // assign OBSERVER role
    const [observerRole] = await db.select().from(roles).where(eq(roles.name, "OBSERVER")).limit(1);
    if (observerRole) await db.insert(userRoles).values({ userId: user.id, roleId: observerRole.id });

    const observerCode = `EWN-OBS-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const [observer] = await db
      .insert(observerProfiles)
      .values({ userId: user.id, observerCode, status: "PENDING", organization: input.organization ?? null, stateId: input.stateId ?? null, lgaId: input.lgaId ?? null })
      .returning();

    await writeAudit({ actor: null, action: "observer.registered", targetType: "observer", targetId: observer?.id, metadata: { email } });
    created(res, { userId: user.id, observerId: observer?.id, observerCode, status: "PENDING", message: "Account created; awaiting administrator activation." });
  }),
);

// admin: activate/suspend observer
authRouter.post(
  "/observers/:id/activate",
  authenticate,
  requirePermission("observers:manage"),
  asyncHandler(async (req, res) => {
    const id = req.params.id!;
    const [observer] = await db.select().from(observerProfiles).where(eq(observerProfiles.id, id)).limit(1);
    if (!observer) throw badRequest("Unknown observer");
    await db.update(observerProfiles).set({ status: "ACTIVE", updatedAt: new Date() }).where(eq(observerProfiles.id, id));
    await db.update(users).set({ status: "ACTIVE" }).where(eq(users.id, observer.userId));
    await writeAudit({ actor: req.actor, action: "observer.activated", targetType: "observer", targetId: id, ip: req.ip });
    ok(res, { ok: true });
  }),
);
