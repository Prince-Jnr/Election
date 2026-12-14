import { Router } from "express";
import { eq } from "drizzle-orm";
import {
  syncBatchSchema,
  type AgentCheckInInput,
  type AgentCheckpointInput,
  type AgentMessageInput,
  type IncidentInput,
  type ObservationInput,
  type ResultSubmissionInput,
  type SyncReceipt,
} from "@ewn/contracts";
import { db } from "../db";
import { syncReceipts, syncFailures } from "../db/schema";
import { asyncHandler, authenticate, ok } from "../lib/http";
import { createResultSubmission } from "../services/results.service";
import { createObservation } from "../services/observations.service";
import { createIncident } from "../services/incidents.service";
import { createCheckIn } from "../services/checkins.service";
import { agentCheckIn, agentLogCheckpoint, agentSendMessage } from "../services/agents.service";
import type { RequestActor } from "../lib/auth-context";

export const syncRouter = Router();

/**
 * Mobile offline synchronization endpoint (section 12).
 * Each item has a unique clientId; backend enforces idempotency.
 * Replays return duplicate=true and are NOT re-applied.
 */
syncRouter.post(
  "/",
  authenticate,
  asyncHandler(async (req, res) => {
    const batch = syncBatchSchema.parse(req.body);
    const receipts: SyncReceipt[] = [];

    for (const item of batch.items) {
      const kind = item.kind;
      const clientId = item.payload.clientId;
      try {
        // fast-path idempotency check
        const [existing] = await db.select().from(syncReceipts).where(eq(syncReceipts.clientId, clientId)).limit(1);
        if (existing && existing.kind === kind) {
          receipts.push({ clientId, kind, accepted: existing.accepted, duplicate: true, syncState: existing.syncState, serverId: existing.serverId, error: existing.error, processedAt: new Date().toISOString() });
          continue;
        }

        const serverId = await applyItem(req.actor, kind, item.payload, batch.deviceId);
        await db
          .insert(syncReceipts)
          .values({ clientId, kind, deviceId: batch.deviceId, userId: req.actor.id, accepted: true, duplicate: false, serverId, syncState: "RECEIVED_BY_SERVER" })
          .onConflictDoNothing();
        receipts.push({ clientId, kind, accepted: true, duplicate: false, syncState: "RECEIVED_BY_SERVER", serverId, error: null, processedAt: new Date().toISOString() });
      } catch (e) {
        const message = e instanceof Error ? e.message : "unknown error";
        await db.insert(syncFailures).values({ clientId, kind, deviceId: batch.deviceId, userId: req.actor.id, error: message, payload: item.payload as object });
        receipts.push({ clientId, kind, accepted: false, duplicate: false, syncState: "FAILED", serverId: null, error: message, processedAt: new Date().toISOString() });
      }
    }

    ok(res, { receipts, serverTime: new Date().toISOString() });
  }),
);

async function applyItem(actor: RequestActor, kind: string, payload: Record<string, unknown>, _deviceId: string): Promise<string | null> {
  if (kind === "RESULT") {
    const out = await createResultSubmission(actor, payload as unknown as ResultSubmissionInput);
    return out.id;
  }
  if (kind === "OBSERVATION") {
    const out = await createObservation(actor, payload as unknown as ObservationInput);
    return out.id;
  }
  if (kind === "INCIDENT") {
    const out = await createIncident(actor, payload as unknown as IncidentInput);
    return out.id;
  }
  if (kind === "CHECK_IN") {
    const p = payload as { clientId: string; assignmentId: string; pollingUnitId: string; latitude?: number; longitude?: number };
    const out = await createCheckIn(actor, p);
    return out.id;
  }
  if (kind === "AGENT_CHECK_IN") {
    const out = await agentCheckIn(actor, { ...(payload as unknown as AgentCheckInInput), channel: "OFFLINE_SYNC" });
    return out.checkIn?.id ?? null;
  }
  if (kind === "AGENT_CHECKPOINT") {
    const out = await agentLogCheckpoint(actor, { ...(payload as unknown as AgentCheckpointInput), channel: "OFFLINE_SYNC" });
    return out.checkpoint?.id ?? null;
  }
  if (kind === "AGENT_MESSAGE") {
    const out = await agentSendMessage(actor, { ...(payload as unknown as AgentMessageInput), channel: "OFFLINE_SYNC" });
    return out.message?.id ?? null;
  }
  return null;
}

/** Sync history for a user. */
syncRouter.get(
  "/history",
  authenticate,
  asyncHandler(async (req, res) => {
    ok(res, await db.select().from(syncReceipts).where(eq(syncReceipts.userId, req.actor.id)).orderBy(syncReceipts.processedAt).limit(200));
  }),
);
