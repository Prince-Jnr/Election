import { Router } from "express";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { assignmentStatusSchema } from "@ewn/contracts";
import { db } from "../db";
import { observerAssignmentHistory, observerAssignments, observerCheckins, observerProfiles, observerTraining, users } from "../db/schema";
import { asyncHandler, authenticate, created, ok, requirePermission, requireGeoAccess } from "../lib/http";
import { notFound, forbidden, badRequest } from "../lib/errors";
import { writeAudit } from "../lib/audit";
import { emitOutbox } from "../lib/outbox";
import { checkInSchema } from "@ewn/contracts";

export const observersRouter = Router();

// list observers (admin; PII protected — minimal fields)
observersRouter.get(
  "/",
  authenticate,
  requirePermission("observers:read"),
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page ?? 1));
    const pageSize = Math.min(200, Math.max(1, Number(req.query.pageSize ?? 25)));
    const status = req.query.status ? String(req.query.status) : undefined;
    const where = status ? eq(observerProfiles.status, status as "ACTIVE") : undefined;
    const rows = await db
      .select({ observer: observerProfiles, user: { id: users.id, fullName: users.fullName, email: users.email, phone: users.phone, status: users.status } })
      .from(observerProfiles)
      .innerJoin(users, eq(users.id, observerProfiles.userId))
      .where(where)
      .limit(pageSize)
      .offset((page - 1) * pageSize);
    ok(res, rows);
  }),
);

observersRouter.get(
  "/me",
  authenticate,
  asyncHandler(async (req, res) => {
    if (!req.actor.observerId) throw notFound("Not an observer");
    const [row] = await db.select().from(observerProfiles).where(eq(observerProfiles.id, req.actor.observerId)).limit(1);
    ok(res, row);
  }),
);

// assignments for current observer
observersRouter.get(
  "/me/assignments",
  authenticate,
  asyncHandler(async (req, res) => {
    if (!req.actor.observerId) return ok(res, []);
    const rows = await db.select().from(observerAssignments).where(eq(observerAssignments.observerId, req.actor.observerId)).orderBy(observerAssignments.createdAt);
    ok(res, rows);
  }),
);

// admin assign
observersRouter.post(
  "/assignments",
  authenticate,
  requirePermission("observers:assign"),
  asyncHandler(async (req, res) => {
    const body = z.object({
      observerId: z.string().uuid(),
      electionId: z.string().uuid(),
      pollingUnitId: z.string().uuid(),
      contestId: z.string().uuid().optional(),
      startsAt: z.string().datetime().optional(),
      endsAt: z.string().datetime().optional(),
      notes: z.string().max(2000).optional(),
      stateId: z.string().uuid().optional(),
      lgaId: z.string().uuid().optional(),
      wardId: z.string().uuid().optional(),
    }).parse(req.body);
    requireGeoAccess(req, { stateId: body.stateId ?? null, lgaId: body.lgaId ?? null, wardId: body.wardId ?? null, pollingUnitId: body.pollingUnitId });
    const [row] = await db
      .insert(observerAssignments)
      .values({ observerId: body.observerId, electionId: body.electionId, pollingUnitId: body.pollingUnitId, contestId: body.contestId ?? null, assignedBy: req.actor.id, startsAt: body.startsAt ? new Date(body.startsAt) : null, endsAt: body.endsAt ? new Date(body.endsAt) : null, notes: body.notes ?? null, status: "PROPOSED" })
      .returning();
    if (!row) throw badRequest("Could not create assignment");
    await db.insert(observerAssignmentHistory).values({ assignmentId: row.id, fromStatus: null, toStatus: "PROPOSED", changedBy: req.actor.id });
    await writeAudit({ actor: req.actor, action: "assignment.created", targetType: "assignment", targetId: row.id, ip: req.ip });
    await emitOutbox({ aggregateType: "assignment", aggregateId: row.id, eventType: "assignment.created", payload: { id: row.id } });
    created(res, row);
  }),
);

// observer accept/reject; admin can move status
observersRouter.post(
  "/assignments/:id/status",
  authenticate,
  asyncHandler(async (req, res) => {
    const id = req.params.id!;
    const toStatus = assignmentStatusSchema.parse(req.body?.status);
    const [prev] = await db.select().from(observerAssignments).where(eq(observerAssignments.id, id)).limit(1);
    if (!prev) throw notFound("Assignment not found");
    const isOwn = req.actor.observerId === prev.observerId;
    const isAdmin = req.actor.roles.some((r) => ["PLATFORM_OWNER", "TECHNICAL_ADMINISTRATOR", "NATIONAL_COORDINATOR", "STATE_COORDINATOR", "LGA_COORDINATOR"].includes(r));
    if (!isOwn && !isAdmin) throw forbidden();
    if (isOwn && !isAdmin && !["ACCEPTED", "REJECTED"].includes(toStatus)) throw forbidden("Observers may only accept or reject");
    const [row] = await db.update(observerAssignments).set({ status: toStatus, updatedAt: new Date(), acceptedAt: toStatus === "ACCEPTED" ? new Date() : prev.acceptedAt }).where(eq(observerAssignments.id, id)).returning();
    await db.insert(observerAssignmentHistory).values({ assignmentId: id, fromStatus: prev.status, toStatus, changedBy: req.actor.id });
    await writeAudit({ actor: req.actor, action: "assignment.status_changed", targetType: "assignment", targetId: id, before: { status: prev.status }, after: { status: toStatus }, ip: req.ip });
    ok(res, row);
  }),
);

// check-in / check-out (idempotent via clientId)
observersRouter.post(
  "/check-in",
  authenticate,
  asyncHandler(async (req, res) => {
    const body = checkInSchema.parse(req.body);
    if (!req.actor.observerId) throw forbidden("Only observers can check in");
    const existing = await db.select().from(observerCheckins).where(eq(observerCheckins.clientId, body.clientId)).limit(1);
    if (existing.length) return ok(res, { duplicate: true, checkIn: existing[0] });
    const [assignment] = await db.select().from(observerAssignments).where(eq(observerAssignments.id, body.assignmentId)).limit(1);
    if (assignment && assignment.observerId !== req.actor.observerId) throw forbidden("Assignment does not belong to you");
    const [row] = await db
      .insert(observerCheckins)
      .values({ clientId: body.clientId, observerId: req.actor.observerId, assignmentId: body.assignmentId, pollingUnitId: body.pollingUnitId, type: "CHECK_IN", location: body.latitude != null && body.longitude != null ? { x: body.longitude, y: body.latitude } : null })
      .returning();
    if (assignment && assignment.status === "ACCEPTED") await db.update(observerAssignments).set({ status: "ACTIVE" }).where(eq(observerAssignments.id, assignment.id));
    await emitOutbox({ aggregateType: "checkin", aggregateId: row!.id, eventType: "observer.checked_in", payload: { observerId: req.actor.observerId, pollingUnitId: body.pollingUnitId } });
    created(res, { duplicate: false, checkIn: row });
  }),
);

// training records
observersRouter.post(
  "/me/training",
  authenticate,
  asyncHandler(async (req, res) => {
    if (!req.actor.observerId) throw forbidden();
    const body = z.object({ module: z.string().min(1), score: z.number().int().min(0).max(100).optional() }).parse(req.body);
    const [row] = await db.insert(observerTraining).values({ observerId: req.actor.observerId, module: body.module, score: body.score ?? null, completedAt: new Date() }).returning();
    await db.update(observerProfiles).set({ trainingCompletedAt: new Date(), trainingScore: body.score ?? null }).where(eq(observerProfiles.id, req.actor.observerId));
    created(res, row);
  }),
);

// register a single observer (admin)
observersRouter.post(
  "/register",
  authenticate,
  requirePermission("observers:manage"),
  asyncHandler(async (req, res) => {
    const body = z.object({
      email: z.string().email(),
      fullName: z.string().min(2),
      phone: z.string().nullable().optional(),
      organization: z.string().nullable().optional(),
      stateId: z.string().uuid().nullable().optional(),
      lgaId: z.string().uuid().nullable().optional(),
    }).parse(req.body);
    const [user] = await db.insert(users).values({
      email: body.email.toLowerCase(),
      passwordHash: "!disabled",
      fullName: body.fullName,
      phone: body.phone ?? null,
      status: "PENDING",
    }).returning();
    const [obs] = await db.insert(observerProfiles).values({
      userId: user!.id,
      observerCode: `EWN-OBS-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      status: "PENDING",
      organization: body.organization ?? null,
      stateId: body.stateId ?? null,
      lgaId: body.lgaId ?? null,
    }).returning();
    await writeAudit({ actor: req.actor, action: "observer.registered", targetType: "observer", targetId: obs!.id, ip: req.ip });
    created(res, { observer: obs, user: { id: user!.id, fullName: user!.fullName, email: user!.email, phone: user!.phone, status: user!.status } });
  }),
);

// update observer status / training (admin)
observersRouter.patch(
  "/:id",
  authenticate,
  requirePermission("observers:manage"),
  asyncHandler(async (req, res) => {
    const body = z.object({
      status: z.enum(["PENDING", "ACTIVE", "SUSPENDED", "DEACTIVATED"]).optional(),
      trainingCompleted: z.boolean().optional(),
    }).parse(req.body);
    const set: Record<string, unknown> = { updatedAt: new Date() };
    if (body.status !== undefined) set.status = body.status;
    if (body.trainingCompleted !== undefined) set.trainingCompletedAt = body.trainingCompleted ? new Date() : null;
    const [row] = await db.update(observerProfiles).set(set).where(eq(observerProfiles.id, req.params.id!)).returning();
    if (!row) throw notFound("Observer not found");
    if (body.status === "ACTIVE" || body.status === "SUSPENDED" || body.status === "DEACTIVATED") {
      await db.update(users).set({ status: body.status === "ACTIVE" ? "ACTIVE" : "SUSPENDED" }).where(eq(users.id, row.userId));
    }
    await writeAudit({ actor: req.actor, action: "observer.updated", targetType: "observer", targetId: row.id, after: body, ip: req.ip });
    ok(res, row);
  }),
);

// bulk import observers (admin)
observersRouter.post(
  "/bulk-import",
  authenticate,
  requirePermission("observers:manage"),
  asyncHandler(async (req, res) => {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    let imported = 0;
    const errors: { row: number; message: string }[] = [];
    for (let i = 0; i < rows.length; i++) {
      try {
        const r = z.object({ email: z.string().email(), fullName: z.string().min(2), phone: z.string().optional(), organization: z.string().optional(), stateId: z.string().uuid().optional(), lgaId: z.string().uuid().optional() }).parse(rows[i]);
        // create lightweight observer account (password set on activation flow)
        const [user] = await db.insert(users).values({ email: r.email.toLowerCase(), passwordHash: "!disabled", fullName: r.fullName, phone: r.phone ?? null, status: "PENDING" }).returning();
        await db.insert(observerProfiles).values({ userId: user!.id, observerCode: `EWN-OBS-${Math.random().toString(36).slice(2, 8).toUpperCase()}`, status: "PENDING", organization: r.organization ?? null, stateId: r.stateId ?? null, lgaId: r.lgaId ?? null });
        imported++;
      } catch (e) {
        errors.push({ row: i + 1, message: e instanceof Error ? e.message : "invalid" });
      }
    }
    ok(res, { imported, errorRows: errors.length, errors });
  }),
);
