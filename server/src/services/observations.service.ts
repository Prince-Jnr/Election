import { and, eq } from "drizzle-orm";
import { type ObservationInput } from "@ewn/contracts";
import { db } from "../db";
import { agentPuAssignments, evidenceLinks, observationAnswers, observations, observationVersions } from "../db/schema";
import { forbidden } from "../lib/errors";
import { emitOutbox } from "../lib/outbox";
import { writeAudit } from "../lib/audit";
import type { RequestActor } from "../lib/auth-context";

export async function createObservation(actor: RequestActor, input: ObservationInput): Promise<{ id: string; duplicate: boolean }> {
  const [dup] = await db.select().from(observations).where(eq(observations.clientId, input.clientId)).limit(1);
  if (dup) return { id: dup.id, duplicate: true };

  const isAdminStaff = actor.roles.some((r) =>
    ["PLATFORM_OWNER", "TECHNICAL_ADMINISTRATOR", "NATIONAL_COORDINATOR", "STATE_COORDINATOR", "LGA_COORDINATOR"].includes(r),
  );
  if (actor.roles.includes("POLLING_UNIT_AGENT") && !isAdminStaff) {
    if (!actor.agentId || !input.pollingUnitId) throw forbidden("Assigned polling unit is required for agent observations");
    const [assigned] = await db
      .select()
      .from(agentPuAssignments)
      .where(
        and(
          eq(agentPuAssignments.agentId, actor.agentId),
          eq(agentPuAssignments.electionId, input.electionId),
          eq(agentPuAssignments.pollingUnitId, input.pollingUnitId),
          eq(agentPuAssignments.status, "ACTIVE"),
        ),
      )
      .limit(1);
    if (!assigned) throw forbidden("Agent is not assigned to this polling unit for this election");
  }

  const [row] = await db
    .insert(observations)
    .values({
      clientId: input.clientId,
      observerId: actor.observerId,
      agentId: actor.agentId,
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
  if (input.evidenceIds?.length) {
    for (const evidenceId of input.evidenceIds) {
      await db.insert(evidenceLinks).values({ evidenceId, targetType: "OBSERVATION", targetId: row.id }).onConflictDoNothing();
    }
  }
  await db.insert(observationVersions).values({ observationId: row.id, version: 1, snapshot: row as unknown as object });
  await writeAudit({ actor, action: "observation.created", targetType: "observation", targetId: row.id });
  await emitOutbox({ aggregateType: "observation", aggregateId: row.id, eventType: "observation.created", payload: { id: row.id } });
  return { id: row.id, duplicate: false };
}
