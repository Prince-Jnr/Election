import { Router } from "express";
import { eq } from "drizzle-orm";
import { observationSchema } from "@ewn/contracts";
import { db } from "../db";
import { observations, syncReceipts } from "../db/schema";
import { asyncHandler, authenticate, created, ok } from "../lib/http";
import { createObservation } from "../services/observations.service";

export const observationsRouter = Router();

observationsRouter.post(
  "/",
  authenticate,
  asyncHandler(async (req, res) => {
    const input = observationSchema.parse(req.body);
    const outcome = await createObservation(req.actor, input);
    if (!outcome.duplicate) {
      await db
        .insert(syncReceipts)
        .values({ clientId: input.clientId, kind: "OBSERVATION", userId: req.actor.id, accepted: true, duplicate: false, serverId: outcome.id, syncState: "RECEIVED_BY_SERVER" })
        .onConflictDoNothing();
    }
    const [observation] = await db.select().from(observations).where(eq(observations.id, outcome.id)).limit(1);
    if (outcome.duplicate) return ok(res, { duplicate: true, observation });
    created(res, { duplicate: false, observation });
  }),
);

observationsRouter.get(
  "/",
  authenticate,
  asyncHandler(async (req, res) => {
    const where = req.actor.agentId
      ? eq(observations.agentId, req.actor.agentId)
      : req.actor.observerId
        ? eq(observations.observerId, req.actor.observerId)
        : undefined;
    const rows = await db.select().from(observations).where(where).orderBy(observations.createdAt).limit(200);
    ok(res, rows);
  }),
);
