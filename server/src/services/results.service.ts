import { and, eq } from "drizzle-orm";
import { type ResultSubmissionInput } from "@ewn/contracts";
import { validateResultArithmetic } from "@ewn/domain";
import { db } from "../db";
import { contests, pollingUnits, resultCandidateVotes, resultSubmissionVersions, resultSubmissions, resultDiscrepancies, syncReceipts, observerAssignments } from "../db/schema";
import { badRequest, forbidden } from "../lib/errors";
import { emitOutbox } from "../lib/outbox";
import { writeAudit } from "../lib/audit";
import type { RequestActor } from "../lib/auth-context";

export interface CreateResultOutcome {
  id: string;
  duplicate: boolean;
  arithmeticOk: boolean;
}

/** Shared result creation used by web, /results, and mobile /sync. */
export async function createResultSubmission(actor: RequestActor, input: ResultSubmissionInput): Promise<CreateResultOutcome> {
  // idempotent replay
  const [dup] = await db.select().from(resultSubmissions).where(eq(resultSubmissions.clientId, input.clientId)).limit(1);
  if (dup) return { id: dup.id, duplicate: true, arithmeticOk: dup.arithmeticOk };

  const [contest] = await db.select().from(contests).where(eq(contests.id, input.contestId)).limit(1);
  if (!contest) throw badRequest("Unknown contest");
  const [pu] = await db.select().from(pollingUnits).where(eq(pollingUnits.id, input.pollingUnitId)).limit(1);
  if (!pu) throw badRequest("Unknown polling unit");

  if (actor.roles.includes("OBSERVER") && actor.observerId) {
    const [assigned] = await db
      .select()
      .from(observerAssignments)
      .where(and(eq(observerAssignments.observerId, actor.observerId), eq(observerAssignments.pollingUnitId, input.pollingUnitId), eq(observerAssignments.electionId, input.electionId)))
      .limit(1);
    if (!assigned) throw forbidden("You are not assigned to this polling unit for this election");
  }

  const validation = validateResultArithmetic({
    registeredVoters: input.registeredVoters,
    accreditedVoters: input.accreditedVoters,
    totalBallotsCast: input.totalBallotsCast,
    validVotes: input.validVotes,
    invalidVotes: input.invalidVotes,
    rejectedBallots: input.rejectedBallots,
    candidateVotes: input.candidateVotes,
  });

  const createdId = await db.transaction(async (tx) => {
    const [sub] = await tx
      .insert(resultSubmissions)
      .values({
        clientId: input.clientId,
        electionId: input.electionId,
        contestId: input.contestId,
        pollingUnitId: input.pollingUnitId,
        stateId: input.stateId ?? pu.stateId,
        lgaId: input.lgaId ?? pu.lgaId,
        wardId: input.wardId ?? pu.wardId,
        observerId: actor.observerId,
        submittedByUserId: actor.id,
        status: validation.ok ? "UNDER_REVIEW" : "VALIDATION_FAILED",
        syncState: "RECEIVED_BY_SERVER",
        version: 1,
        registeredVoters: input.registeredVoters,
        accreditedVoters: input.accreditedVoters,
        totalBallotsCast: input.totalBallotsCast,
        validVotes: input.validVotes,
        invalidVotes: input.invalidVotes,
        rejectedBallots: input.rejectedBallots,
        observerNotes: input.observerNotes ?? null,
        arithmeticOk: validation.ok,
        validationIssues: validation.issues,
        source: input.source,
        submittedAt: input.submittedAt ? new Date(input.submittedAt) : new Date(),
      })
      .returning();
    if (!sub) throw new Error("insert failed");
    if (input.candidateVotes.length) await tx.insert(resultCandidateVotes).values(input.candidateVotes.map((c) => ({ resultSubmissionId: sub.id, candidateId: c.candidateId, votes: c.votes })));
    await tx.insert(resultSubmissionVersions).values({ resultSubmissionId: sub.id, version: 1, snapshot: { ...sub, candidateVotes: input.candidateVotes } as unknown as object, status: sub.status, changeReason: "initial submission", createdBy: actor.id });
    if (validation.issues.length) await tx.insert(resultDiscrepancies).values(validation.issues.map((i: { code: string; message: string; severity: string }) => ({ resultSubmissionId: sub.id, code: i.code, message: i.message, severity: i.severity })));
    return sub.id;
  });

  await writeAudit({ actor, action: "result.submitted", targetType: "result_submission", targetId: createdId });
  await emitOutbox({ aggregateType: "result", aggregateId: createdId, eventType: "result.submitted", payload: { id: createdId } });
  return { id: createdId, duplicate: false, arithmeticOk: validation.ok };
}
