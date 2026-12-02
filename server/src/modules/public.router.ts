import { Router } from "express";
import { and, eq, sql } from "drizzle-orm";
import { db } from "../db";
import { candidateContestAssignments, candidates, contests, electionParties, elections, incidents, politicalParties } from "../db/schema";
import { asyncHandler, ok } from "../lib/http";

/**
 * Anonymous public portal API (section 17). Only approved/published info.
 * Never exposes restricted data; unverified allegations not shown as facts.
 */
export const publicRouter = Router();

publicRouter.get(
  "/elections",
  asyncHandler(async (_req, res) => {
    const rows = await db.select().from(elections).where(eq(elections.isPublished, true)).orderBy(elections.electionDate);
    ok(res, rows);
  }),
);

publicRouter.get(
  "/elections/:slug",
  asyncHandler(async (req, res) => {
    const [e] = await db.select().from(elections).where(and(eq(elections.slug, req.params.slug!), eq(elections.isPublished, true))).limit(1);
    if (!e) return ok(res, null);
    const parties = await db.select({ party: politicalParties }).from(electionParties).innerJoin(politicalParties, eq(politicalParties.id, electionParties.partyId)).where(eq(electionParties.electionId, e.id));
    ok(res, { election: e, parties: parties.map((p) => p.party) });
  }),
);

/** Live results for publication. Only PUBLISHED; missing units NOT zero. */
publicRouter.get(
  "/elections/:id/results",
  asyncHandler(async (req, res) => {
    const electionId = req.params.id!;
    const contestId = req.query.contestId ? String(req.query.contestId) : null;
    const scopeLevel = req.query.level ? String(req.query.level) : "COUNTRY";
    const scopeId = req.query.scopeId ? String(req.query.scopeId) : null;

    // aggregate published votes
    const votes = await db.execute(sql`
      SELECT rcv.candidate_id, c.full_name, p.abbreviation AS party, COALESCE(SUM(rcv.votes),0)::int AS votes
      FROM result_submissions rs
      JOIN result_candidate_votes rcv ON rcv.result_submission_id = rs.id
      JOIN candidates c ON c.id = rcv.candidate_id
      LEFT JOIN political_parties p ON p.id = c.party_id
      WHERE rs.election_id = ${electionId} AND rs.status='PUBLISHED'
      ${contestId ? sql`AND rs.contest_id = ${contestId}` : sql``}
      ${scopeId && scopeLevel==='STATE' ? sql`AND rs.state_id = ${scopeId}` : sql``}
      ${scopeId && scopeLevel==='LGA' ? sql`AND rs.lga_id = ${scopeId}` : sql``}
      ${scopeId && scopeLevel==='WARD' ? sql`AND rs.ward_id = ${scopeId}` : sql``}
      ${scopeId && scopeLevel==='POLLING_UNIT' ? sql`AND rs.polling_unit_id = ${scopeId}` : sql``}
      GROUP BY rcv.candidate_id, c.full_name, p.abbreviation
      ORDER BY votes DESC
    `);

    // totals from published submissions
    const totals = await db.execute(sql`
      SELECT
        COALESCE(SUM(valid_votes),0)::int AS valid_votes,
        COALESCE(SUM(invalid_votes),0)::int AS invalid_votes,
        COALESCE(SUM(accredited_voters),0)::int AS accredited,
        COALESCE(SUM(registered_voters),0)::int AS registered,
        count(DISTINCT polling_unit_id)::int AS reporting_units
      FROM result_submissions WHERE election_id=${electionId} AND status='PUBLISHED'
      ${contestId ? sql`AND contest_id = ${contestId}` : sql``}
    `);
    const totalUnits = await db.execute(sql`SELECT count(*)::int AS n FROM polling_units`);
    const tt = (totals.rows[0] ?? {}) as Record<string, number>;

    ok(res, {
      candidates: votes.rows,
      validVotes: tt.valid_votes ?? 0,
      invalidVotes: tt.invalid_votes ?? 0,
      accreditedVoters: tt.accredited ?? 0,
      registeredVoters: tt.registered ?? 0,
      reportingUnits: tt.reporting_units ?? 0,
      totalUnits: (totalUnits.rows[0] as { n: number })?.n ?? 0,
      reportingPercentage: ((totalUnits.rows[0] as { n: number })?.n ?? 0) > 0 ? +(((tt.reporting_units ?? 0) / (totalUnits.rows[0] as { n: number }).n) * 100).toFixed(1) : null,
      publicationStatus: "PUBLISHED_ONLY",
      coverageNote: "Totals cover polling units with published results; unreported units are not counted as zero. This is monitored information, not an official electoral declaration.",
      updatedAt: new Date().toISOString(),
    });
  }),
);

publicRouter.get(
  "/candidates/:id",
  asyncHandler(async (req, res) => {
    const [c] = await db.select().from(candidates).where(eq(candidates.id, req.params.id!)).limit(1);
    if (!c) return ok(res, null);
    const [party] = c.partyId ? await db.select().from(politicalParties).where(eq(politicalParties.id, c.partyId)).limit(1) : [null];
    const contestRows = await db.select().from(candidateContestAssignments).where(eq(candidateContestAssignments.candidateId, c.id));
    ok(res, { candidate: c, party, contests: contestRows });
  }),
);

publicRouter.get(
  "/parties",
  asyncHandler(async (_req, res) => ok(res, await db.select().from(politicalParties).orderBy(politicalParties.name))),
);

publicRouter.get(
  "/parties/:id",
  asyncHandler(async (req, res) => {
    const [p] = await db.select().from(politicalParties).where(eq(politicalParties.id, req.params.id!)).limit(1);
    ok(res, p ?? null);
  }),
);

publicRouter.get(
  "/incidents",
  asyncHandler(async (_req, res) => {
    // only explicitly published incidents; claim status clearly labelled
    const rows = await db.select().from(incidents).where(and(eq(incidents.isPublic, true))).orderBy(incidents.createdAt).limit(200);
    ok(res, rows.map((i) => ({ id: i.id, category: i.category, severity: i.severity, status: i.status, claimStatus: i.claimStatus, title: i.publicTitle ?? i.title, description: i.publicDescription, stateId: i.stateId, lgaId: i.lgaId, pollingUnitId: i.pollingUnitId, occurredAt: i.occurredAt, createdAt: i.createdAt })));
  }),
);

publicRouter.get(
  "/elections/:id/contests",
  asyncHandler(async (req, res) => ok(res, await db.select().from(contests).where(eq(contests.electionId, req.params.id!)))),
);
