import { Router } from "express";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { verificationDecisionSchema, type ResultStatus } from "@ewn/contracts";
import { canTransition } from "@ewn/domain";
import { db } from "../db";
import { pollingUnits, resultSubmissions, resultSubmissionVersions, verificationDecisions, verificationHistory, verificationReviews, resultPublications, resultCorrections, outboxEvents } from "../db/schema";
import { asyncHandler, authenticate, created, ok, requirePermission } from "../lib/http";
import { notFound, badRequest } from "../lib/errors";
import { writeAudit } from "../lib/audit";
import { emitOutbox } from "../lib/outbox";
import { hub } from "../realtime/hub";

export const verificationRouter = Router();

const DECISION_TO_STATUS: Record<string, ResultStatus> = {
  APPROVED: "VERIFIED",
  REJECTED: "REJECTED",
  FLAGGED: "FLAGGED",
  ESCALATED: "FLAGGED",
  CORRECTION_REQUESTED: "CORRECTION_REQUESTED",
};

/** Reviewer decision with auditable record (section 14/15). */
verificationRouter.post(
  "/results/:id/decision",
  authenticate,
  requirePermission("verification:review"),
  asyncHandler(async (req, res) => {
    const id = req.params.id!;
    const body = z.object({ decision: verificationDecisionSchema, comments: z.string().max(4000).optional(), reason: z.string().max(4000).optional() }).parse(req.body);
    const [sub] = await db.select().from(resultSubmissions).where(eq(resultSubmissions.id, id)).limit(1);
    if (!sub) throw notFound("Result not found");

    const toStatus = DECISION_TO_STATUS[body.decision]!;
    if (!canTransition(sub.status, toStatus)) throw badRequest(`Cannot move from ${sub.status} to ${toStatus}`);

    // comments required for negative decisions (human verification discipline)
    if ((body.decision === "REJECTED" || body.decision === "CORRECTION_REQUESTED" || body.decision === "FLAGGED") && !body.comments && !body.reason) {
      throw badRequest("A reason is required for rejection, flagging or correction requests");
    }

    await db.transaction(async (tx) => {
      // review record
      const [review] = await tx.insert(verificationReviews).values({ resultSubmissionId: id, reviewerId: req.actor.id, status: body.decision }).returning();
      await tx.insert(verificationDecisions).values({ resultSubmissionId: id, reviewerId: req.actor.id, decision: body.decision, comments: body.comments ?? body.reason ?? null });
      await tx.insert(verificationHistory).values({ resultSubmissionId: id, action: body.decision, fromStatus: sub.status, toStatus, actorId: req.actor.id, notes: body.comments ?? body.reason ?? null });

      const newVersion = sub.version + 1;
      await tx.update(resultSubmissions).set({ status: toStatus, syncState: body.decision === "APPROVED" ? "APPROVED" : body.decision === "REJECTED" ? "REJECTED" : sub.syncState, version: newVersion, updatedAt: new Date() }).where(eq(resultSubmissions.id, id));

      // immutable new version snapshot
      const [updated] = await tx.select().from(resultSubmissions).where(eq(resultSubmissions.id, id)).limit(1);
      await tx.insert(resultSubmissionVersions).values({ resultSubmissionId: id, version: newVersion, snapshot: updated as unknown as object, status: toStatus, changeReason: `verification:${body.decision}`, createdBy: req.actor.id });

      if (body.decision === "CORRECTION_REQUESTED") {
        await tx.insert(resultCorrections).values({ resultSubmissionId: id, requestedBy: req.actor.id, reason: body.comments ?? body.reason ?? "Correction requested", status: "REQUESTED" });
      }

      await tx.insert(outboxEvents).values({ aggregateType: "result", aggregateId: id, eventType: `verification.${body.decision.toLowerCase()}`, payload: { id, status: toStatus }, isPublic: false });
    });

    await writeAudit({ actor: req.actor, action: `verification.${body.decision.toLowerCase()}`, targetType: "result_submission", targetId: id, before: { status: sub.status }, after: { status: toStatus }, ip: req.ip, metadata: { comments: body.comments ?? body.reason ?? null } });
    hub.broadcast(`election:${sub.electionId}`, { type: `verification.${body.decision.toLowerCase()}`, data: { id, status: toStatus }, at: new Date().toISOString() });
    ok(res, { id, decision: body.decision, status: toStatus });
  }),
);

/** Publish a verified result. Never silently overwrites; creates publication event + public outbox. */
verificationRouter.post(
  "/results/:id/publish",
  authenticate,
  requirePermission("results:publish"),
  asyncHandler(async (req, res) => {
    const id = req.params.id!;
    const [sub] = await db.select().from(resultSubmissions).where(eq(resultSubmissions.id, id)).limit(1);
    if (!sub) throw notFound("Result not found");
    if (sub.status !== "VERIFIED" && sub.status !== "PUBLISHED") throw badRequest("Only verified results can be published");
    if (!sub.arithmeticOk) throw badRequest("Cannot publish a result with unresolved arithmetic errors");

    const fromStatus = sub.status;
    await db.transaction(async (tx) => {
      await tx.update(resultSubmissions).set({ status: "PUBLISHED", syncState: "APPROVED", updatedAt: new Date() }).where(eq(resultSubmissions.id, id));
      await tx.insert(resultPublications).values({ resultSubmissionId: id, publishedBy: req.actor.id, notes: req.body?.notes ?? null });
      await tx.insert(verificationHistory).values({ resultSubmissionId: id, action: "PUBLISHED", fromStatus, toStatus: "PUBLISHED", actorId: req.actor.id });
      const newVersion = sub.version + 1;
      const [updated] = await tx.select().from(resultSubmissions).where(eq(resultSubmissions.id, id)).limit(1);
      await tx.insert(resultSubmissionVersions).values({ resultSubmissionId: id, version: newVersion, snapshot: updated as unknown as object, status: "PUBLISHED", changeReason: "publication", createdBy: req.actor.id });
      await tx.update(resultSubmissions).set({ version: newVersion }).where(eq(resultSubmissions.id, id));
      // public outbox event — no evidence, no PII
      await tx.insert(outboxEvents).values({ aggregateType: "result", aggregateId: id, eventType: "result.published", payload: { id, electionId: sub.electionId, contestId: sub.contestId, pollingUnitId: sub.pollingUnitId }, isPublic: true });
    });

    await writeAudit({ actor: req.actor, action: "result.published", targetType: "result_submission", targetId: id, before: { status: fromStatus }, after: { status: "PUBLISHED" }, ip: req.ip });
    hub.broadcast(`public:election:${sub.electionId}`, { type: "result.published", data: { id }, at: new Date().toISOString() });
    ok(res, { id, status: "PUBLISHED" });
  }),
);

// review queue + history
verificationRouter.get(
  "/queue",
  authenticate,
  requirePermission("verification:read"),
  asyncHandler(async (req, res) => {
    const status = (req.query.status as ResultStatus) ?? "UNDER_REVIEW";
    const rows = await db
      .select({
        submission: resultSubmissions,
        puName: pollingUnits.name,
        puCode: pollingUnits.code,
      })
      .from(resultSubmissions)
      .leftJoin(pollingUnits, eq(pollingUnits.id, resultSubmissions.pollingUnitId))
      .where(eq(resultSubmissions.status, status))
      .orderBy(desc(resultSubmissions.createdAt))
      .limit(200);
    ok(
      res,
      rows.map((r) => ({
        ...r.submission,
        pollingUnit: r.puName ? { name: r.puName, code: r.puCode ?? "" } : undefined,
      })),
    );
  }),
);

verificationRouter.get(
  "/results/:id/history",
  authenticate,
  requirePermission("verification:read"),
  asyncHandler(async (req, res) => {
    ok(res, await db.select().from(verificationHistory).where(eq(verificationHistory.resultSubmissionId, req.params.id!)).orderBy(verificationHistory.createdAt));
  }),
);

export { canTransition };
