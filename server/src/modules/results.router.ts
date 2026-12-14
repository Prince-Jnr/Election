import { Router } from "express";
import { desc, eq } from "drizzle-orm";
import { resultSubmissionSchema, type ResultStatus } from "@ewn/contracts";
import { db } from "../db";
import { evidenceLinks, pollingUnits, resultCandidateVotes, resultDiscrepancies, resultSubmissionVersions, resultSubmissions, submissionAnomalyFlags, syncReceipts, users } from "../db/schema";
import { asyncHandler, authenticate, created, ok, requirePermission } from "../lib/http";
import { notFound } from "../lib/errors";
import { createResultSubmission } from "../services/results.service";

export const resultsRouter = Router();

/** List all results (admin/verifier). */
resultsRouter.get(
  "/",
  authenticate,
  requirePermission("verification:read"),
  asyncHandler(async (_req, res) => {
    const rows = await db
      .select({
        submission: resultSubmissions,
        puName: pollingUnits.name,
        puCode: pollingUnits.code,
        submitterName: users.fullName,
      })
      .from(resultSubmissions)
      .leftJoin(pollingUnits, eq(pollingUnits.id, resultSubmissions.pollingUnitId))
      .leftJoin(users, eq(users.id, resultSubmissions.submittedByUserId))
      .orderBy(desc(resultSubmissions.createdAt))
      .limit(200);
    ok(res, rows.map((r) => ({
      ...r.submission,
      pollingUnit: r.puName ? { name: r.puName, code: r.puCode ?? "" } : undefined,
      submittedBy: r.submitterName ? { fullName: r.submitterName } : undefined,
    })));
  }),
);

/** Review queue for verification (section 14) — must be before /:id. */
resultsRouter.get(
  "/queue/pending",
  authenticate,
  requirePermission("verification:read"),
  asyncHandler(async (req, res) => {
    const status = (req.query.status as ResultStatus) ?? "UNDER_REVIEW";
    const rows = await db.select().from(resultSubmissions).where(eq(resultSubmissions.status, status)).orderBy(resultSubmissions.createdAt).limit(200);
    ok(res, rows);
  }),
);

/** Submit a result. Non-destructive arithmetic validation; idempotent on clientId. */
resultsRouter.post(
  "/",
  authenticate,
  asyncHandler(async (req, res) => {
    const input = resultSubmissionSchema.parse(req.body);
    const outcome = await createResultSubmission(req.actor, input);
    // record sync receipt for non-sync path (service no longer does)
    if (!outcome.duplicate) {
      await db.insert(syncReceipts).values({ clientId: input.clientId, kind: "RESULT", userId: req.actor.id, accepted: true, duplicate: false, serverId: outcome.id, syncState: "RECEIVED_BY_SERVER" }).onConflictDoNothing();
    }
    const submission = await loadFull(outcome.id);
    if (outcome.duplicate) return ok(res, { duplicate: true, submission });
    created(res, { duplicate: false, submission, arithmeticOk: outcome.arithmeticOk });
  }),
);

async function loadFull(id: string) {
  const [sub] = await db.select().from(resultSubmissions).where(eq(resultSubmissions.id, id)).limit(1);
  if (!sub) throw notFound("Result not found");
  const votes = await db.select().from(resultCandidateVotes).where(eq(resultCandidateVotes.resultSubmissionId, id));
  const anomalies = await db.select().from(submissionAnomalyFlags).where(eq(submissionAnomalyFlags.targetId, id));
  const discrepancies = await db.select().from(resultDiscrepancies).where(eq(resultDiscrepancies.resultSubmissionId, id));
  const evidence = await db.select().from(evidenceLinks).where(eq(evidenceLinks.targetId, id));
  return { ...sub, candidateVotes: votes, anomalyFlags: anomalies, discrepancies, evidenceLinks: evidence };
}

resultsRouter.get("/:id", authenticate, asyncHandler(async (req, res) => { ok(res, await loadFull(req.params.id!)); }));

resultsRouter.get(
  "/:id/versions",
  authenticate,
  asyncHandler(async (req, res) => { ok(res, await db.select().from(resultSubmissionVersions).where(eq(resultSubmissionVersions.resultSubmissionId, req.params.id!)).orderBy(resultSubmissionVersions.version)); }),
);
