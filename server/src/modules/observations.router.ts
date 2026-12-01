import { Router } from "express";
import { eq } from "drizzle-orm";
import { observationSchema } from "@ewn/contracts";
import { db } from "../db";
import { observationAnswers, observations, observationVersions, syncReceipts } from "../db/schema";
import { asyncHandler, authenticate, created, ok } from "../lib/http";
import { writeAudit } from "../lib/audit";
import { emitOutbox } from "../lib/outbox";

export const observationsRouter = Router();

observationsRouter.post(
  "/",
  authenticate,
  asyncHandler(async (req, res) => {
    const input = observationSchema.parse(req.body);
    // idempotency
    const [dup] = await db.select().from(observations).where(eq(observations.clientId, input.clientId)).limit(1);
    if (dup) return ok(res, { duplicate: true, observation: dup });

    const [row] = await db
      .insert(observations)
      .values({
        clientId: input.clientId,
        observerId: req.actor.observerId,
        submittedByUserId: req.actor.id,
        electionId: input.electionId,
        assignmentId: input.assignmentId ?? null,
        pollingUnitId: input.pollingUnitId ?? null,
        templateId: input.templateId ?? null,
        title: input.title ?? null,
        description: input.description,
        occurredAt: input.occurredAt ? new Date(input.occurredAt) : null,
        location: input.latitude != null && input.longitude != null ? { x: input.longitude, y: input.latitude } : null,
        source: input.source,
        syncState: "RECEIVED_BY_SERVER",
      })
      .returning();
    if (!row) throw new Error("insert failed");

    if (input.answers?.length) {
      await db.insert(observationAnswers).values(input.answers.map((a) => ({ observationId: row.id, questionId: a.questionId, value: a.value as object })));
    }
    await db.insert(observationVersions).values({ observationId: row.id, version: 1, snapshot: row as unknown as object });
    await db.insert(syncReceipts).values({ clientId: input.clientId, kind: "OBSERVATION", userId: req.actor.id, accepted: true, duplicate: false, serverId: row.id, syncState: "RECEIVED_BY_SERVER" });
    await writeAudit({ actor: req.actor, action: "observation.created", targetType: "observation", targetId: row.id, ip: req.ip });
    await emitOutbox({ aggregateType: "observation", aggregateId: row.id, eventType: "observation.created", payload: { id: row.id } });
    created(res, { duplicate: false, observation: row });
  }),
);

observationsRouter.get(
  "/",
  authenticate,
  asyncHandler(async (req, res) => {
    const where = req.actor.observerId ? eq(observations.observerId, req.actor.observerId) : undefined;
    const rows = await db.select().from(observations).where(where).orderBy(observations.createdAt).limit(200);
    ok(res, rows);
  }),
);
