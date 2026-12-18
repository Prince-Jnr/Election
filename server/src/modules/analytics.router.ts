import { Router } from "express";
import { sql } from "drizzle-orm";
import { db } from "../db";
import { badRequest } from "../lib/errors";
import { asyncHandler, authenticate, ok, requirePermission } from "../lib/http";

export const analyticsRouter = Router();

analyticsRouter.use(authenticate, requirePermission("analytics:read"));

/** National command center metrics (section 7). All from persisted data. */
analyticsRouter.get(
  "/dashboard",
  asyncHandler(async (req, res) => {
    const electionId = req.query.electionId ? String(req.query.electionId) : null;
    const contestId = req.query.contestId ? String(req.query.contestId) : null;
    if ((electionId && !contestId) || (!electionId && contestId)) {
      throw badRequest("Select both an election and contest to load dashboard results.");
    }

    const scope = sql`
      ${electionId ? sql`AND election_id = ${electionId}` : sql``}
      ${contestId ? sql`AND contest_id = ${contestId}` : sql``}
    `;

    const totals = await db.execute(sql`
      WITH latest_submissions AS (
        SELECT DISTINCT ON (polling_unit_id) id, polling_unit_id, status
        FROM result_submissions
        WHERE status NOT IN ('DRAFT','SUPERSEDED') ${scope}
        ORDER BY polling_unit_id, submitted_at DESC, created_at DESC
      )
      SELECT
        (SELECT count(*) FROM polling_units) AS total_units,
        count(*) AS reporting_units,
        count(*) FILTER (WHERE status IN ('PUBLISHED','VERIFIED')) AS validated_published,
        count(*) FILTER (WHERE status IN ('SUBMITTED','RECEIVED','UNDER_REVIEW','CORRECTION_REQUESTED')) AS pending,
        count(*) FILTER (WHERE status='FLAGGED') AS flagged,
        count(*) FILTER (WHERE status IN ('VALIDATION_FAILED','REJECTED')) AS failed
      FROM latest_submissions
    `);
    const t = (totals.rows[0] ?? {}) as Record<string, string>;
    const totalUnits = Number(t.total_units ?? 0);
    const reportingUnits = Number(t.reporting_units ?? 0);

    const stateScope = sql`
      ${electionId ? sql`AND rs.election_id = ${electionId}` : sql``}
      ${contestId ? sql`AND rs.contest_id = ${contestId}` : sql``}
    `;
    const stateProgress = await db.execute(sql`
      SELECT s.id AS state_id, s.name AS state_name, count(DISTINCT pu.id) AS total_units,
             count(DISTINCT rs.polling_unit_id) AS reporting_units
      FROM states s
      LEFT JOIN polling_units pu ON pu.state_id = s.id
      LEFT JOIN result_submissions rs ON rs.polling_unit_id = pu.id AND rs.status IN ('PUBLISHED','VERIFIED','UNDER_REVIEW','RECEIVED')
      ${stateScope}
      GROUP BY s.id, s.name ORDER BY s.name
    `);

    const candidatePerformance = await db.execute(sql`
      SELECT c.id AS candidate_id, c.full_name, COALESCE(SUM(rcv.votes),0) AS votes
      FROM candidates c
      LEFT JOIN result_candidate_votes rcv ON rcv.candidate_id = c.id
      LEFT JOIN result_submissions rs ON rs.id = rcv.result_submission_id AND rs.status='PUBLISHED'
        ${stateScope}
      GROUP BY c.id, c.full_name ORDER BY votes DESC LIMIT 20
    `);

    const recentActivity = await db.execute(sql`
      SELECT action, target_type, target_id, created_at FROM audit_events ORDER BY created_at DESC LIMIT 15
    `);

    const recentResults = await db.execute(sql`
      WITH latest_submissions AS (
        SELECT DISTINCT ON (rs.polling_unit_id)
          rs.id, rs.polling_unit_id, rs.status, rs.total_ballots_cast, rs.observer_id,
          rs.validation_issues, rs.observer_notes, rs.submitted_at, rs.lga_id
        FROM result_submissions rs
        WHERE rs.status NOT IN ('DRAFT','SUPERSEDED')
          ${electionId ? sql`AND rs.election_id = ${electionId}` : sql``}
          ${contestId ? sql`AND rs.contest_id = ${contestId}` : sql``}
        ORDER BY rs.polling_unit_id, rs.submitted_at DESC, rs.created_at DESC
      )
      SELECT
        latest.id,
        pu.code AS "pollingUnitId",
        latest.total_ballots_cast AS "totalBallotsCast",
        COALESCE(observer_user.full_name, 'Observer') AS observer,
        CASE WHEN latest.status IN ('PUBLISHED','VERIFIED') THEN 'Verified' ELSE 'Pending review' END AS verifier,
        latest.submitted_at AS "submittedAt",
        CASE
          WHEN jsonb_typeof(latest.validation_issues) = 'array' THEN jsonb_array_length(latest.validation_issues)
          ELSE 0
        END AS issues,
        COALESCE(latest.observer_notes, CASE latest.status
          WHEN 'FLAGGED' THEN 'Flagged for review'
          WHEN 'VALIDATION_FAILED' THEN 'Validation failed'
          WHEN 'REJECTED' THEN 'Submission rejected'
          WHEN 'UNDER_REVIEW' THEN 'Awaiting verification'
          ELSE 'Result submission'
        END) AS note,
        COALESCE(lgas.name, '—') AS lga
      FROM latest_submissions latest
      JOIN polling_units pu ON pu.id = latest.polling_unit_id
      LEFT JOIN observer_profiles observer ON observer.id = latest.observer_id
      LEFT JOIN users observer_user ON observer_user.id = observer.user_id
      LEFT JOIN lgas ON lgas.id = COALESCE(latest.lga_id, pu.lga_id)
      ORDER BY latest.submitted_at DESC
      LIMIT 10
    `);

    const hourlySeries = await db.execute(sql`
      WITH hours AS (SELECT generate_series(0, 15) AS bucket)
      SELECT
        hours.bucket,
        count(rs.id) FILTER (
          WHERE rs.submitted_at >= date_trunc('hour', now()) - (15 - hours.bucket) * interval '1 hour'
            AND rs.submitted_at < date_trunc('hour', now()) - (14 - hours.bucket) * interval '1 hour'
        ) AS current_count,
        count(rs.id) FILTER (
          WHERE rs.submitted_at >= date_trunc('hour', now()) - (31 - hours.bucket) * interval '1 hour'
            AND rs.submitted_at < date_trunc('hour', now()) - (30 - hours.bucket) * interval '1 hour'
        ) AS previous_count
      FROM hours
      LEFT JOIN result_submissions rs
        ON rs.status NOT IN ('DRAFT','SUPERSEDED')
        AND rs.submitted_at >= date_trunc('hour', now()) - interval '32 hours'
        AND rs.submitted_at < date_trunc('hour', now()) + interval '1 hour'
        ${scope}
      GROUP BY hours.bucket
      ORDER BY hours.bucket
    `);

    const dailySeries = await db.execute(sql`
      WITH days AS (SELECT generate_series(0, 6) AS bucket)
      SELECT days.bucket, count(rs.id) AS verified_count
      FROM days
      LEFT JOIN result_submissions rs
        ON rs.status IN ('PUBLISHED','VERIFIED')
        AND rs.submitted_at >= date_trunc('day', now()) - (6 - days.bucket) * interval '1 day'
        AND rs.submitted_at < date_trunc('day', now()) - (5 - days.bucket) * interval '1 day'
        ${scope}
      GROUP BY days.bucket
      ORDER BY days.bucket
    `);

    const incidents = await db.execute(sql`
      SELECT count(*) AS open_incidents
      FROM incidents
      WHERE status NOT IN ('RESOLVED','DISMISSED')
      ${electionId ? sql`AND election_id = ${electionId}` : sql``}
    `);

    const hourlyRows = hourlySeries.rows as Array<{ current_count: string; previous_count: string }>;
    const dailyRows = dailySeries.rows as Array<{ verified_count: string }>;
    const recentRows = recentResults.rows as Array<Record<string, unknown>>;

    // Missing polling units must NOT be treated as zero votes.
    ok(res, {
      totalPollingUnits: totalUnits,
      reportingPollingUnits: reportingUnits,
      pendingPollingUnits: Math.max(0, totalUnits - reportingUnits),
      validatedSubmissions: Number(t.validated_published ?? 0),
      pendingSubmissions: Number(t.pending ?? 0),
      flaggedSubmissions: Number(t.flagged ?? 0),
      failedSubmissions: Number(t.failed ?? 0),
      openIncidents: Number((incidents.rows[0] as { open_incidents?: string } | undefined)?.open_incidents ?? 0),
      hourlyResults: hourlyRows.map((row) => Number(row.current_count ?? 0)),
      previousHourlyResults: hourlyRows.map((row) => Number(row.previous_count ?? 0)),
      verifiedPerDay: dailyRows.map((row) => Number(row.verified_count ?? 0)),
      recentResults: recentRows.map((row) => ({
        ...row,
        totalBallotsCast: Number(row.totalBallotsCast ?? 0),
        issues: Number(row.issues ?? 0),
      })),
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
