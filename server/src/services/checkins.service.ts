import { eq } from "drizzle-orm";
import { db } from "../db";
import { observerAssignments, observerCheckins } from "../db/schema";
import { emitOutbox } from "../lib/outbox";
import { forbidden } from "../lib/errors";

export async function createCheckIn(
  actor: { id: string; observerId: string | null },
  input: { clientId: string; assignmentId: string; pollingUnitId: string; latitude?: number; longitude?: number },
): Promise<{ id: string; duplicate: boolean }> {
  if (!actor.observerId) throw forbidden("Only observers can check in");
  const [dup] = await db.select().from(observerCheckins).where(eq(observerCheckins.clientId, input.clientId)).limit(1);
  if (dup) return { id: dup.id, duplicate: true };

  const [assignment] = await db.select().from(observerAssignments).where(eq(observerAssignments.id, input.assignmentId)).limit(1);
  if (assignment && assignment.observerId !== actor.observerId) throw forbidden("Assignment does not belong to you");

  const [row] = await db
    .insert(observerCheckins)
    .values({ clientId: input.clientId, observerId: actor.observerId, assignmentId: input.assignmentId, pollingUnitId: input.pollingUnitId, type: "CHECK_IN", location: input.latitude != null && input.longitude != null ? { x: input.longitude, y: input.latitude } : null })
    .returning();
  if (assignment && assignment.status === "ACCEPTED") await db.update(observerAssignments).set({ status: "ACTIVE" }).where(eq(observerAssignments.id, assignment.id));
  await emitOutbox({ aggregateType: "checkin", aggregateId: row!.id, eventType: "observer.checked_in", payload: { observerId: actor.observerId, pollingUnitId: input.pollingUnitId } });
  return { id: row!.id, duplicate: false };
}
