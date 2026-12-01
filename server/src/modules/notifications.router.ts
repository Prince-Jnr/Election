import { Router } from "express";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "../db";
import { devices, notifications, notificationPreferences, notificationDeliveries } from "../db/schema";
import { asyncHandler, authenticate, created, ok } from "../lib/http";

export const notificationsRouter = Router();

notificationsRouter.get(
  "/",
  authenticate,
  asyncHandler(async (req, res) => {
    const rows = await db.select().from(notifications).where(eq(notifications.userId, req.actor.id)).orderBy(notifications.createdAt).limit(200);
    ok(res, rows);
  }),
);

notificationsRouter.get(
  "/unread-count",
  authenticate,
  asyncHandler(async (req, res) => {
    const rows = await db.select().from(notifications).where(and(eq(notifications.userId, req.actor.id), isNull(notifications.readAt)));
    ok(res, { count: rows.length });
  }),
);

notificationsRouter.post(
  "/:id/read",
  authenticate,
  asyncHandler(async (req, res) => {
    await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.id, req.params.id!), eq(notifications.userId, req.actor.id)));
    ok(res, { ok: true });
  }),
);

// preferences
notificationsRouter.get(
  "/preferences",
  authenticate,
  asyncHandler(async (req, res) => {
    const [p] = await db.select().from(notificationPreferences).where(eq(notificationPreferences.userId, req.actor.id)).limit(1);
    ok(res, p ?? { inApp: true, push: true, email: false, sms: false });
  }),
);

notificationsRouter.put(
  "/preferences",
  authenticate,
  asyncHandler(async (req, res) => {
    const body = { inApp: !!req.body?.inApp, push: !!req.body?.push, email: !!req.body?.email, sms: !!req.body?.sms };
    await db.insert(notificationPreferences).values({ userId: req.actor.id, ...body }).onConflictDoUpdate({ target: notificationPreferences.userId, set: body });
    ok(res, body);
  }),
);

// device registration for native push (Expo/FCM/APNs)
notificationsRouter.post(
  "/devices",
  authenticate,
  asyncHandler(async (req, res) => {
    const body = { name: String(req.body?.name ?? "device"), platform: String(req.body?.platform ?? "UNKNOWN"), pushToken: req.body?.pushToken ? String(req.body.pushToken) : null, pushProvider: req.body?.pushProvider ? String(req.body.pushProvider) : "expo", deviceUid: req.body?.deviceUid ? String(req.body.deviceUid) : null };
    const [row] = await db.insert(devices).values({ userId: req.actor.id, name: body.name, platform: body.platform, pushToken: body.pushToken, pushProvider: body.pushProvider, deviceUid: body.deviceUid, lastSeenAt: new Date() }).returning();
    created(res, row);
  }),
);

notificationsRouter.get(
  "/devices",
  authenticate,
  asyncHandler(async (req, res) => {
    ok(res, await db.select().from(devices).where(eq(devices.userId, req.actor.id)));
  }),
);

notificationsRouter.delete(
  "/devices/:id",
  authenticate,
  asyncHandler(async (req, res) => {
    // device revocation
    await db.update(devices).set({ revokedAt: new Date(), pushToken: null }).where(and(eq(devices.id, req.params.id!), eq(devices.userId, req.actor.id)));
    ok(res, { ok: true });
  }),
);

// admin: send operational announcement (no sensitive content in push)
notificationsRouter.post(
  "/announce",
  authenticate,
  asyncHandler(async (req, res) => {
    const { title, body, userId } = req.body ?? {};
    if (!req.actor.roles.some((r) => ["PLATFORM_OWNER", "TECHNICAL_ADMINISTRATOR", "NATIONAL_COORDINATOR"].includes(r))) {
      return res.status(403).json({ ok: false, error: { code: "FORBIDDEN", message: "not permitted" } });
    }
    const [row] = await db.insert(notifications).values({ userId, type: "OPERATIONAL_ANNOUNCEMENT", title, body: body ?? null, data: {} }).returning();
    await db.insert(notificationDeliveries).values({ notificationId: row!.id, channel: "IN_APP", status: "SENT" });
    created(res, row);
  }),
);
