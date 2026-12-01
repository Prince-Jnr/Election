import { eq } from "drizzle-orm";
import { type ObservationInput } from "@ewn/contracts";
import { db } from "../db";
import { observationAnswers, observations, observationVersions, syncReceipts } from "../db/schema";
import { emitOutbox } from "../lib/outbox";
import { writeAudit } from "../lib/audit";
import type { RequestActor } from "../lib/auth-context";

export async function createObservation(actor: RequestActor, input: ObservationInput): Promise<{ id: string; duplicate: boolean }> {
  const [dup] = await db.select().from(observations).where(eq(observations.clientId, input.clientId)).limit(1);
  if (dup) return { id: dup.id, duplicate: true };

  const [row] = await db
    .insert(observations)
    .values({
      clientId: input.clientId,
      observerId: actor.observerId,
      submittedByUserId: actor.id,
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
  if (input.answers?.length) await db.insert(observationAnswers).values(input.answers.map((a) => ({ observationId: row.id, questionId: a.questionId, value: a.value as object })));
  await db.insert(observationVersions).values({ observationId: row.id, version: 1, snapshot: row as unknown as object });
  await writeAudit({ actor, action: "observation.created", targetType: "observation", targetId: row.id });
  await emitOutbox({ aggregateType: "observation", aggregateId: row.id, eventType: "observation.created", payload: { id: row.id } });
  return { id: row.id, duplicate: false };
}
