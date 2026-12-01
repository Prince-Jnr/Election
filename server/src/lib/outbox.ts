import { db } from "../db";
import { outboxEvents } from "../db/schema";

/**
 * Reliable outbox (section 21). Business change + event are written together;
 * the worker drains outbox_events and broadcasts. Reconnecting clients
 * re-fetch authoritative state.
 */
export async function emitOutbox(input: {
  aggregateType: string;
  aggregateId: string;
  eventType: string;
  payload: Record<string, unknown>;
  isPublic?: boolean;
}): Promise<void> {
  await db.insert(outboxEvents).values({
    aggregateType: input.aggregateType,
    aggregateId: input.aggregateId,
    eventType: input.eventType,
    payload: input.payload,
    isPublic: input.isPublic ?? false,
  });
}
