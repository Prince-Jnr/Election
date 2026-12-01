import { Router } from "express";
import { eq } from "drizzle-orm";
import { incidentSchema, incidentReviewSchema } from "@ewn/contracts";
import { db } from "../db";
import { incidents, incidentVersions, incidentReviews, incidentEscalations, incidentPublications, syncReceipts } from "../db/schema";
import { asyncHandler, authenticate, created, ok, requirePermission } from "../lib/http";
import { notFound } from "../lib/errors";
import { writeAudit } from "../lib/audit";
import { emitOutbox } from "../lib/outbox";
import { hub } from "../realtime/hub";

export const incidentsRouter = Router();

incidentsRouter.post(
  "/",
  authenticate,
  asyncHandler(async (req, res) => {
    const input = incidentSchema.parse(req.body);
    // idempotent
    const [dup] = await db.select().from(incidents).where(eq(incidents.clientId, input.clientId)).limit(1);
    if (dup) return ok(res, { duplicate: true, incident: dup });

    const [row] = await db
      .insert(incidents)
      .values({
        clientId: input.clientId,
        electionId: input.electionId,
        category: input.category,
        severity: input.severity,
        title: input.title,
        description: input.description,
        reportedByUserId: req.actor.id,
        observerId: req.actor.observerId,
        stateId: input.stateId ?? null,
        lgaId: input.lgaId ?? null,
        wardId: input.wardId ?? null,
        pollingUnitId: input.pollingUnitId ?? null,
        location: input.latitude != null && input.longitude != null ? { x: input.longitude, y: input.latitude } : null,
        occurredAt: input.occurredAt ? new Date(input.occurredAt) : null,
        // never auto-publish; allegations distinct from verified findings
        isPublic: false,
        claimStatus: "ALLEGATION",
        source: input.source,
      })
      .returning();
    if (!row) throw new Error("insert failed");

    await db.insert(incidentVersions).values({ incidentId: row.id, version: 1, snapshot: row as unknown as object });
    await db.insert(syncReceipts).values({ clientId: input.clientId, kind: "INCIDENT", userId: req.actor.id, accepted: true, duplicate: false, serverId: row.id, syncState: "RECEIVED_BY_SERVER" });
    await writeAudit({ actor: req.actor, action: "incident.created", targetType: "incident", targetId: row.id, ip: req.ip });
    await emitOutbox({ aggregateType: "incident", aggregateId: row.id, eventType: "incident.created", payload: { id: row.id } });
    created(res, { duplicate: false, incident: row });
  }),
);

incidentsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const rows = await db.select().from(incidents).where(req.query.public === "true" ? eq(incidents.isPublic, true) : undefined).orderBy(incidents.createdAt).limit(200);
    ok(res, rows);
  }),
);

incidentsRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const [row] = await db.select().from(incidents).where(eq(incidents.id, req.params.id!)).limit(1);
    if (!row) throw notFound("Incident not found");
    ok(res, row);
  }),
);

incidentsRouter.post(
  "/:id/review",
  authenticate,
  requirePermission("incidents:review"),
  asyncHandler(async (req, res) => {
    const id = req.params.id!;
    const body = incidentReviewSchema.parse(req.body);
    const [prev] = await db.select().from(incidents).where(eq(incidents.id, id)).limit(1);
    if (!prev) throw notFound("Incident not found");
    const set: Record<string, unknown> = { updatedAt: new Date() };
    if (body.status) set.status = body.status;
    if (body.claimStatus) set.claimStatus = body.claimStatus;
    if (body.isPublic !== undefined) set.isPublic = body.isPublic;
    const [row] = await db.update(incidents).set(set).where(eq(incidents.id, id)).returning();
    await db.insert(incidentReviews).values({ incidentId: id, reviewerId: req.actor.id, notes: body.notes ?? null, investigationNotes: body.notes ?? null });
    await db.insert(incidentVersions).values({ incidentId: id, version: (prev ? 2 : 1), snapshot: row as unknown as object });
    await writeAudit({ actor: req.actor, action: "incident.reviewed", targetType: "incident", targetId: id, before: prev, after: row, ip: req.ip });
    ok(res, row);
  }),
);

incidentsRouter.post(
  "/:id/escalate",
  authenticate,
  requirePermission("incidents:escalate"),
  asyncHandler(async (req, res) => {
    const id = req.params.id!;
    await db.update(incidents).set({ status: "ESCALATED", updatedAt: new Date() }).where(eq(incidents.id, id));
    await db.insert(incidentEscalations).values({ incidentId: id, escalatedBy: req.actor.id, escalatedToUserId: req.body?.escalateToUserId ?? null, reason: req.body?.reason ?? null });
    await writeAudit({ actor: req.actor, action: "incident.escalated", targetType: "incident", targetId: id, ip: req.ip });
    await emitOutbox({ aggregateType: "incident", aggregateId: id, eventType: "incident.escalated", payload: { id } });
    ok(res, { ok: true });
  }),
);

incidentsRouter.post(
  "/:id/publish",
  authenticate,
  requirePermission("incidents:publish"),
  asyncHandler(async (req, res) => {
    const id = req.params.id!;
    const [row] = await db.select().from(incidents).where(eq(incidents.id, id)).limit(1);
    if (!row) throw notFound("Incident not found");
    // publication is a separate decision; unverified allegations cannot be auto-presented as facts
    await db.update(incidents).set({ isPublic: true, publicTitle: req.body?.publicTitle ?? row.title, publicDescription: req.body?.publicDescription ?? null, updatedAt: new Date() }).where(eq(incidents.id, id));
    await db.insert(incidentPublications).values({ incidentId: id, publishedBy: req.actor.id });
    await writeAudit({ actor: req.actor, action: "incident.published", targetType: "incident", targetId: id, ip: req.ip });
    await emitOutbox({ aggregateType: "incident", aggregateId: id, eventType: "incident.published", payload: { id }, isPublic: true });
    hub.broadcast("public:incidents", { type: "incident.published", data: { id }, at: new Date().toISOString() });
    ok(res, { ok: true });
  }),
);
