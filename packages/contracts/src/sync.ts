import { z } from "zod";
import { resultSubmissionSchema } from "./results";
import { observationSchema } from "./observations";
import { incidentSchema } from "./incidents";
import { checkInSchema } from "./observations";
import { agentCheckInSchema, agentCheckpointSchema, agentMessageSchema } from "./agents";
import { syncStateSchema } from "./enums";

/** One item in a mobile offline sync batch. */
export const syncItemSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("RESULT"), payload: resultSubmissionSchema }),
  z.object({ kind: z.literal("OBSERVATION"), payload: observationSchema }),
  z.object({ kind: z.literal("INCIDENT"), payload: incidentSchema }),
  z.object({ kind: z.literal("CHECK_IN"), payload: checkInSchema }),
  z.object({ kind: z.literal("AGENT_CHECK_IN"), payload: agentCheckInSchema }),
  z.object({ kind: z.literal("AGENT_CHECKPOINT"), payload: agentCheckpointSchema }),
  z.object({ kind: z.literal("AGENT_MESSAGE"), payload: agentMessageSchema.extend({ clientId: z.string().uuid() }) }),
]);
export type SyncItem = z.infer<typeof syncItemSchema>;

export const syncBatchSchema = z.object({
  deviceId: z.string().uuid(),
  items: z.array(syncItemSchema).min(1).max(100),
});
export type SyncBatchInput = z.infer<typeof syncBatchSchema>;

export const syncReceiptSchema = z.object({
  clientId: z.string().uuid(),
  kind: z.string(),
  accepted: z.boolean(),
  /** Idempotent replays return duplicate=true and are NOT re-applied. */
  duplicate: z.boolean(),
  syncState: syncStateSchema,
  serverId: z.string().uuid().nullable(),
  error: z.string().nullable(),
  processedAt: z.string(),
});
export type SyncReceipt = z.infer<typeof syncReceiptSchema>;

export const syncBatchResponseSchema = z.object({
  receipts: z.array(syncReceiptSchema),
  serverTime: z.string(),
});
export type SyncBatchResponse = z.infer<typeof syncBatchResponseSchema>;
