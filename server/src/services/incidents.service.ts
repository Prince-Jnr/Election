import { eq } from "drizzle-orm";
import { type IncidentInput } from "@ewn/contracts";
import { db } from "../db";
import { incidents, incidentVersions, syncReceipts } from "../db/schema";
import { emitOutbox } from "../lib/outbox";
import { writeAudit } from "../lib/audit";
import type { RequestActor } from "../lib/auth-context";

export async function createIncident(actor: RequestActor, input: IncidentInput): Promise<{ id: string; duplicate: boolean }> {
  const [dup] = await db.select().from(incidents).where(eq(incidents.clientId, input.clientId)).limit(1);
  if (dup) return { id: dup.id, duplicate: true };

  const [row] = await db
    .insert(incidents)
    .values({
      clientId: input.clientId,
      electionId: input.electionId,
      category: input.category,
      severity: input.severity,
      title: input.title,
      description: input.description,
      reportedByUserId: actor.id,
      observerId: actor.observerId,
      stateId: input.stateId ?? null,
      lgaId: input.lgaId ?? null,
      wardId: input.wardId ?? null,
      pollingUnitId: input.pollingUnitId ?? null,
      location: input.latitude != null && input.longitude != null ? { x: input.longitude, y: input.latitude } : null,
      occurredAt: input.occurredAt ? new Date(input.occurredAt) : null,
      isPublic: false,
      claimStatus: "ALLEGATION",
      source: input.source,
    })
    .returning();
  if (!row) throw new Error("insert failed");
  await db.insert(incidentVersions).values({ incidentId: row.id, version: 1, snapshot: row as unknown as object });
  await writeAudit({ actor, action: "incident.created", targetType: "incident", targetId: row.id });
  await emitOutbox({ aggregateType: "incident", aggregateId: row.id, eventType: "incident.created", payload: { id: row.id } });
  return { id: row.id, duplicate: false };
}
