import { Router } from "express";
import { sql } from "drizzle-orm";
import { db } from "../db";
import { asyncHandler, authenticate, ok, requirePermission } from "../lib/http";

export const analyticsRouter = Router();

analyticsRouter.use(authenticate, requirePermission("analytics:read"));

/** National command center metrics (section 7). All from persisted data. */
analyticsRouter.get(
  "/dashboard",
  asyncHandler(async (req, res) => {
    const electionId = req.query.electionId ? String(req.query.electionId) : null;

    const totals = await db.execute(sql`
      SELECT
        (SELECT count(*) FROM polling_units) AS total_units,
        (SELECT count(*) FROM polling_units WHERE id IN (
            SELECT DISTINCT polling_unit_id FROM result_submissions
            WHERE status IN ('PUBLISHED','VERIFIED','UNDER_REVIEW','RECEIVED','VALIDATION_FAILED','FLAGGED')
            ${electionId ? sql`AND election_id = ${electionId}` : sql``})) AS reporting_units,
        (SELECT count(*) FROM result_submissions WHERE status='PUBLISHED' ${electionId ? sql`AND election_id = ${electionId}` : sql``}) AS validated_published,
        (SELECT count(*) FROM result_submissions WHERE status IN ('UNDER_REVIEW','RECEIVED','VALIDATION_FAILED','FLAGGED') ${electionId ? sql`AND election_id = ${electionId}` : sql``}) AS pending
    `);
    const t = (totals.rows[0] ?? {}) as Record<string, string>;
    const totalUnits = Number(t.total_units ?? 0);
    const reportingUnits = Number(t.reporting_units ?? 0);

    const stateProgress = await db.execute(sql`
      SELECT s.id AS state_id, s.name AS state_name, count(DISTINCT pu.id) AS total_units,
             count(DISTINCT rs.polling_unit_id) AS reporting_units
      FROM states s
      LEFT JOIN polling_units pu ON pu.state_id = s.id
      LEFT JOIN result_submissions rs ON rs.polling_unit_id = pu.id AND rs.status IN ('PUBLISHED','VERIFIED','UNDER_REVIEW','RECEIVED')
      ${electionId ? sql`AND rs.election_id = ${electionId}` : sql``}
      GROUP BY s.id, s.name ORDER BY s.name
    `);

    const candidatePerformance = await db.execute(sql`
      SELECT c.id AS candidate_id, c.full_name, COALESCE(SUM(rcv.votes),0) AS votes
      FROM candidates c
      LEFT JOIN result_candidate_votes rcv ON rcv.candidate_id = c.id
      LEFT JOIN result_submissions rs ON rs.id = rcv.result_submission_id AND rs.status='PUBLISHED'
      ${electionId ? sql`AND rs.election_id = ${electionId}` : sql``}
      GROUP BY c.id, c.full_name ORDER BY votes DESC LIMIT 20
    `);

    const recentActivity = await db.execute(sql`
      SELECT action, target_type, target_id, created_at FROM audit_events ORDER BY created_at DESC LIMIT 15
    `);

    // Missing polling units must NOT be treated as zero votes.
    ok(res, {
      totalPollingUnits: totalUnits,
      reportingPollingUnits: reportingUnits,
      pendingPollingUnits: Math.max(0, totalUnits - reportingUnits),
      validatedSubmissions: Number(t.validated_published ?? 0),
      pendingSubmissions: Number(t.pending ?? 0),
      reportingPercentage: totalUnits > 0 ? +((reportingUnits / totalUnits) * 100).toFixed(1) : null,
      coverageNote: "Reporting % counts polling units with a submission; unreported units are NOT counted as zero votes.",
      stateProgress: stateProgress.rows,
      candidatePerformance: candidatePerformance.rows,
      recentActivity: recentActivity.rows,
    });
  }),
);

analyticsRouter.get(
  "/incidents",
  asyncHandler(async (_req, res) => {
    const byCategory = await db.execute(sql`SELECT category, count(*) FROM incidents GROUP BY category ORDER BY count DESC`);
    const bySeverity = await db.execute(sql`SELECT severity, count(*) FROM incidents GROUP BY severity ORDER BY count DESC`);
    const byState = await db.execute(sql`SELECT s.name AS state, count(*) FROM incidents i JOIN states s ON s.id=i.state_id GROUP BY s.name ORDER BY count DESC`);
    ok(res, { byCategory: byCategory.rows, bySeverity: bySeverity.rows, byState: byState.rows });
  }),
);

/** CSV export (section 18). Access already enforced. */
analyticsRouter.get(
  "/export/results.csv",
  asyncHandler(async (req, res) => {
    const electionId = req.query.electionId ? String(req.query.electionId) : null;
    const rows = await db.execute(sql`
      SELECT rs.id, rs.election_id, rs.contest_id, rs.polling_unit_id, rs.status,
             rs.registered_voters, rs.accredited_voters, rs.total_ballots_cast, rs.valid_votes, rs.invalid_votes, rs.rejected_ballots, rs.submitted_at
      FROM result_submissions rs WHERE rs.status='PUBLISHED' ${electionId ? sql`AND rs.election_id = ${electionId}` : sql``} ORDER BY rs.submitted_at
    `);
    const header = "id,election_id,contest_id,polling_unit_id,status,registered_voters,accredited_voters,total_ballots_cast,valid_votes,invalid_votes,rejected_ballots,submitted_at";
    const lines = (rows.rows as Record<string, unknown>[]).map((r) => [r.id, r.election_id, r.contest_id, r.polling_unit_id, r.status, r.registered_voters, r.accredited_voters, r.total_ballots_cast, r.valid_votes, r.invalid_votes, r.rejected_ballots, r.submitted_at].map(csvCell).join(","));
    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", "attachment; filename=published-results.csv");
    res.send([header, ...lines].join("\n"));
  }),
);

function csvCell(v: unknown): string {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
