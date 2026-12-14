import { and, eq } from "drizzle-orm";
import { type ResultSubmissionInput } from "@ewn/contracts";
import { validateResultArithmetic } from "@ewn/domain";
import { db } from "../db";
import {
  agentPuAssignments,
  contests,
  evidenceLinks,
  observerAssignments,
  pollingUnits,
  resultCandidateVotes,
  resultDiscrepancies,
  resultSourceDocuments,
  resultSubmissionVersions,
  resultSubmissions,
} from "../db/schema";
import { badRequest, forbidden } from "../lib/errors";
import { emitOutbox } from "../lib/outbox";
import { writeAudit } from "../lib/audit";
import { hub } from "../realtime/hub";
import type { RequestActor } from "../lib/auth-context";
import { evaluateResultAnomalies } from "./anomaly.service";

export interface CreateResultOutcome {
  id: string;
  duplicate: boolean;
  arithmeticOk: boolean;
  suspiciousFlagsCount?: number;
}

/** Shared result creation used by web, /results, /agents/results, /sms, and mobile /sync. */
export async function createResultSubmission(actor: RequestActor, input: ResultSubmissionInput): Promise<CreateResultOutcome> {
  // idempotent replay
  const [dup] = await db.select().from(resultSubmissions).where(eq(resultSubmissions.clientId, input.clientId)).limit(1);
  if (dup) return { id: dup.id, duplicate: true, arithmeticOk: dup.arithmeticOk };

  const [contest] = await db.select().from(contests).where(eq(contests.id, input.contestId)).limit(1);
  if (!contest) throw badRequest("Unknown contest");
  const [pu] = await db.select().from(pollingUnits).where(eq(pollingUnits.id, input.pollingUnitId)).limit(1);
  if (!pu) throw badRequest("Unknown polling unit");

  const isAdminStaff = actor.roles.some((r) =>
    ["PLATFORM_OWNER", "TECHNICAL_ADMINISTRATOR", "NATIONAL_COORDINATOR", "STATE_COORDINATOR", "LGA_COORDINATOR"].includes(r),
  );

  // Observers keep existing assignment check untouched
  if (actor.roles.includes("OBSERVER") && actor.observerId && !isAdminStaff) {
    const [assigned] = await db
      .select()
      .from(observerAssignments)
      .where(and(eq(observerAssignments.observerId, actor.observerId), eq(observerAssignments.pollingUnitId, input.pollingUnitId), eq(observerAssignments.electionId, input.electionId)))
      .limit(1);
    if (!assigned) throw forbidden("You are not assigned to this polling unit for this election");
  }

  // Polling-unit agents must have an ACTIVE PU assignment for this exact election + polling unit
  if (actor.roles.includes("POLLING_UNIT_AGENT") && !isAdminStaff) {
    if (!actor.agentId) throw forbidden("Polling unit agent profile required");
    const [agentAssigned] = await db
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
    if (!agentAssigned) throw forbidden("Agent is not assigned to this polling unit for this election");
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

  const submittedAt = input.submittedAt ? new Date(input.submittedAt) : new Date();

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
        agentId: actor.agentId,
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
        submissionLocation: input.latitude != null && input.longitude != null ? { x: input.longitude, y: input.latitude } : null,
        source: input.source,
        submittedAt,
      })
      .returning();
    if (!sub) throw new Error("insert failed");
    if (input.candidateVotes.length) {
      await tx.insert(resultCandidateVotes).values(input.candidateVotes.map((c) => ({ resultSubmissionId: sub.id, candidateId: c.candidateId, votes: c.votes })));
    }
    await tx.insert(resultSubmissionVersions).values({
      resultSubmissionId: sub.id,
      version: 1,
      snapshot: { ...sub, candidateVotes: input.candidateVotes } as unknown as object,
      status: sub.status,
      changeReason: "initial submission",
      createdBy: actor.id,
    });
    if (validation.issues.length) {
      await tx.insert(resultDiscrepancies).values(
        validation.issues.map((i: { code: string; message: string; severity: string }) => ({
          resultSubmissionId: sub.id,
          code: i.code,
          message: i.message,
          severity: i.severity,
        })),
      );
    }
    if (input.evidenceIds?.length) {
      for (const evidenceId of input.evidenceIds) {
        await tx.insert(resultSourceDocuments).values({ resultSubmissionId: sub.id, evidenceId, kind: "RESULT_SHEET" });
        await tx.insert(evidenceLinks).values({ evidenceId, targetType: "RESULT", targetId: sub.id }).onConflictDoNothing();
      }
    }
    return sub.id;
  });

  const anomalies = await evaluateResultAnomalies({
    resultSubmissionId: createdId,
    electionId: input.electionId,
    contestId: input.contestId,
    pollingUnitId: input.pollingUnitId,
    agentId: actor.agentId,
    submittedAt,
    latitude: input.latitude,
    longitude: input.longitude,
    totalBallotsCast: input.totalBallotsCast,
    validVotes: input.validVotes,
    candidateVotes: input.candidateVotes,
    evidenceIds: input.evidenceIds,
  });

  await writeAudit({
    actor,
    action: "result.submitted",
    targetType: "result_submission",
    targetId: createdId,
    metadata: { source: input.source, agentId: actor.agentId, anomalies: anomalies.map((a) => a.flagType) },
  });
  await emitOutbox({
    aggregateType: "result",
    aggregateId: createdId,
    eventType: "result.submitted",
    payload: { id: createdId, electionId: input.electionId, pollingUnitId: input.pollingUnitId, agentId: actor.agentId },
  });
  hub.broadcast("admin:control-room", {
    type: "result.submitted",
    data: { id: createdId, electionId: input.electionId, pollingUnitId: input.pollingUnitId, agentId: actor.agentId, suspiciousCount: anomalies.length },
    at: new Date().toISOString(),
  });
  return { id: createdId, duplicate: false, arithmeticOk: validation.ok, suspiciousFlagsCount: anomalies.length };
}
