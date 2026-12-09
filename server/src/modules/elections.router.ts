import { Router } from "express";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { electionStatusSchema, electionTypeSchema } from "@ewn/contracts";
import { db } from "../db";
import { candidateContestAssignments, candidates, contests, electionParties, electionStatusHistory, elections, politicalParties, resultAggregateVersions } from "../db/schema";
import { asyncHandler, authenticate, created, ok, requirePermission } from "../lib/http";
import { notFound, badRequest } from "../lib/errors";
import { writeAudit } from "../lib/audit";
import { emitOutbox } from "../lib/outbox";

export const electionsRouter = Router();

const createElectionSchema = z.object({
  name: z.string().min(2).max(255),
  slug: z.string().min(2).max(120).regex(/^[a-z0-9-]+$/).optional(),
  type: electionTypeSchema,
  status: electionStatusSchema.optional(),
  isPublished: z.boolean().optional(),
  description: z.string().max(4000).nullable().optional(),
  electionDate: z.string().nullable().optional(),
  jurisdictionLevel: z.enum(["COUNTRY", "STATE", "LGA", "WARD", "POLLING_UNIT", "CONSTITUENCY"]).default("COUNTRY"),
  stateId: z.string().uuid().nullable().optional(),
  isDemo: z.boolean().default(false),
});

// ---- parties & candidates (must be before /:id) ----
electionsRouter.get(
  "/parties",
  asyncHandler(async (_req, res) => {
    ok(res, await db.select().from(politicalParties).orderBy(politicalParties.name));
  }),
);

electionsRouter.post(
  "/parties",
  authenticate,
  requirePermission("parties:manage"),
  asyncHandler(async (req, res) => {
    const body = z.object({
      name: z.string().min(2),
      shortName: z.string().nullable().optional(),
      abbreviation: z.string().nullable().optional(),
      slug: z.string().optional(),
      color: z.string().nullable().optional(),
      headquarters: z.string().nullable().optional(),
      headOffice: z.string().nullable().optional(),
      foundedYear: z.number().int().nullable().optional(),
      description: z.string().nullable().optional(),
      website: z.string().nullable().optional(),
    }).parse(req.body);
    const slug = body.slug ?? body.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    const [row] = await db.insert(politicalParties).values({
      name: body.name,
      shortName: body.shortName ?? body.abbreviation ?? null,
      abbreviation: body.abbreviation ?? null,
      slug,
      color: body.color ?? null,
      headquarters: body.headquarters ?? body.headOffice ?? null,
      foundedYear: body.foundedYear ?? null,
    }).returning();
    created(res, row);
  }),
);

electionsRouter.patch(
  "/parties/:id",
  authenticate,
  requirePermission("parties:manage"),
  asyncHandler(async (req, res) => {
    const body = z.object({
      name: z.string().min(2).optional(),
      shortName: z.string().nullable().optional(),
      abbreviation: z.string().nullable().optional(),
      color: z.string().nullable().optional(),
      headquarters: z.string().nullable().optional(),
      headOffice: z.string().nullable().optional(),
      foundedYear: z.number().int().nullable().optional(),
    }).parse(req.body);
    const set: Record<string, unknown> = {};
    if (body.name !== undefined) set.name = body.name;
    if (body.shortName !== undefined) set.shortName = body.shortName;
    if (body.abbreviation !== undefined) set.abbreviation = body.abbreviation;
    if (body.color !== undefined) set.color = body.color;
    if (body.headquarters !== undefined || body.headOffice !== undefined) set.headquarters = body.headquarters ?? body.headOffice;
    if (body.foundedYear !== undefined) set.foundedYear = body.foundedYear;
    const [row] = await db.update(politicalParties).set(set).where(eq(politicalParties.id, req.params.id!)).returning();
    if (!row) throw notFound("Party not found");
    ok(res, row);
  }),
);

electionsRouter.delete(
  "/parties/:id",
  authenticate,
  requirePermission("parties:manage"),
  asyncHandler(async (req, res) => {
    const [row] = await db.delete(politicalParties).where(eq(politicalParties.id, req.params.id!)).returning();
    if (!row) throw notFound("Party not found");
    ok(res, { deleted: true });
  }),
);

electionsRouter.get(
  "/candidates",
  asyncHandler(async (_req, res) => {
    const rows = await db
      .select({ candidate: candidates, party: politicalParties })
      .from(candidates)
      .leftJoin(politicalParties, eq(politicalParties.id, candidates.partyId))
      .orderBy(candidates.fullName);
    ok(res, rows.map((r) => ({ ...r.candidate, party: r.party ? { id: r.party.id, name: r.party.name, abbreviation: r.party.abbreviation ?? r.party.shortName ?? "" } : undefined })));
  }),
);

electionsRouter.post(
  "/candidates",
  authenticate,
  requirePermission("candidates:manage"),
  asyncHandler(async (req, res) => {
    const body = z.object({
      fullName: z.string().min(2),
      partyId: z.string().uuid().nullable().optional(),
      photoUrl: z.string().nullable().optional(),
      bio: z.string().nullable().optional(),
      biography: z.string().nullable().optional(),
      gender: z.string().nullable().optional(),
      homeStateId: z.string().uuid().nullable().optional(),
      slug: z.string().optional(),
    }).parse(req.body);
    const slug = body.slug ?? body.fullName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    const [row] = await db.insert(candidates).values({
      fullName: body.fullName,
      partyId: body.partyId ?? null,
      photoUrl: body.photoUrl ?? null,
      bio: body.bio ?? body.biography ?? null,
      gender: body.gender ?? null,
      homeStateId: body.homeStateId ?? null,
      slug,
    }).returning();
    created(res, row);
  }),
);

electionsRouter.patch(
  "/candidates/:id",
  authenticate,
  requirePermission("candidates:manage"),
  asyncHandler(async (req, res) => {
    const body = z.object({
      fullName: z.string().min(2).optional(),
      partyId: z.string().uuid().nullable().optional(),
      photoUrl: z.string().nullable().optional(),
      bio: z.string().nullable().optional(),
      biography: z.string().nullable().optional(),
      gender: z.string().nullable().optional(),
      homeStateId: z.string().uuid().nullable().optional(),
    }).parse(req.body);
    const set: Record<string, unknown> = {};
    if (body.fullName !== undefined) set.fullName = body.fullName;
    if (body.partyId !== undefined) set.partyId = body.partyId;
    if (body.photoUrl !== undefined) set.photoUrl = body.photoUrl;
    if (body.bio !== undefined || body.biography !== undefined) set.bio = body.bio ?? body.biography;
    if (body.gender !== undefined) set.gender = body.gender;
    if (body.homeStateId !== undefined) set.homeStateId = body.homeStateId;
    const [row] = await db.update(candidates).set(set).where(eq(candidates.id, req.params.id!)).returning();
    if (!row) throw notFound("Candidate not found");
    ok(res, row);
  }),
);

electionsRouter.delete(
  "/candidates/:id",
  authenticate,
  requirePermission("candidates:manage"),
  asyncHandler(async (req, res) => {
    const [row] = await db.delete(candidates).where(eq(candidates.id, req.params.id!)).returning();
    if (!row) throw notFound("Candidate not found");
    ok(res, { deleted: true });
  }),
);

// ---- public list/overview ----
electionsRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    const rows = await db.select().from(elections).orderBy(elections.createdAt);
    ok(res, rows);
  }),
);

electionsRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const [row] = await db.select().from(elections).where(eq(elections.id, req.params.id!)).limit(1);
    if (!row) throw notFound("Election not found");
    ok(res, row);
  }),
);

electionsRouter.get(
  "/slug/:slug",
  asyncHandler(async (req, res) => {
    const [row] = await db.select().from(elections).where(eq(elections.slug, req.params.slug!)).limit(1);
    if (!row) throw notFound("Election not found");
    ok(res, row);
  }),
);

electionsRouter.get(
  "/:id/contests",
  asyncHandler(async (req, res) => {
    ok(res, await db.select().from(contests).where(eq(contests.electionId, req.params.id!)));
  }),
);

electionsRouter.get(
  "/:id/parties",
  asyncHandler(async (req, res) => {
    const rows = await db
      .select({ party: politicalParties })
      .from(electionParties)
      .innerJoin(politicalParties, eq(politicalParties.id, electionParties.partyId))
      .where(eq(electionParties.electionId, req.params.id!));
    ok(res, rows.map((r) => r.party));
  }),
);

electionsRouter.get(
  "/contests/:contestId/candidates",
  asyncHandler(async (req, res) => {
    const rows = await db
      .select({ assignment: candidateContestAssignments, candidate: candidates, party: politicalParties })
      .from(candidateContestAssignments)
      .innerJoin(candidates, eq(candidates.id, candidateContestAssignments.candidateId))
      .leftJoin(politicalParties, eq(politicalParties.id, candidateContestAssignments.partyId))
      .where(eq(candidateContestAssignments.contestId, req.params.contestId!));
    ok(res, rows);
  }),
);

// ---- admin CRUD ----
electionsRouter.post(
  "/",
  authenticate,
  requirePermission("elections:create"),
  asyncHandler(async (req, res) => {
    const input = createElectionSchema.parse(req.body);
    const slug = input.slug ?? `${input.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}-${Date.now().toString(36)}`;
    const status = input.status ?? "DRAFT";
    const isPublished = input.isPublished ?? (status === "ACTIVE");
    const [row] = await db.insert(elections).values({
      ...input,
      slug,
      status,
      isPublished,
      electionDate: input.electionDate ? new Date(input.electionDate) : null,
      stateId: input.stateId ?? null,
      createdBy: req.actor.id,
    }).returning();
    if (!row) throw badRequest("Could not create election");
    await db.insert(electionStatusHistory).values({ electionId: row.id, fromStatus: null, toStatus: row.status, changedBy: req.actor.id });
    await writeAudit({ actor: req.actor, action: "election.created", targetType: "election", targetId: row.id, after: row, ip: req.ip });
    created(res, row);
  }),
);

electionsRouter.patch(
  "/:id",
  authenticate,
  requirePermission("elections:update"),
  asyncHandler(async (req, res) => {
    const id = req.params.id!;
    const patch = createElectionSchema.partial().parse(req.body);
    const set: Record<string, unknown> = { ...patch, updatedAt: new Date() };
    if (patch.electionDate !== undefined) set.electionDate = patch.electionDate ? new Date(patch.electionDate) : null;
    const [row] = await db.update(elections).set(set).where(eq(elections.id, id)).returning();
    if (!row) throw notFound("Election not found");
    await writeAudit({ actor: req.actor, action: "election.updated", targetType: "election", targetId: id, after: row, ip: req.ip });
    ok(res, row);
  }),
);

electionsRouter.delete(
  "/:id",
  authenticate,
  requirePermission("elections:delete"),
  asyncHandler(async (req, res) => {
    const id = req.params.id!;
    const deletedElection = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(elections).where(eq(elections.id, id)).limit(1);
      if (!existing) throw notFound("Election not found");

      await tx.delete(resultAggregateVersions).where(eq(resultAggregateVersions.electionId, id));
      const [deleted] = await tx.delete(elections).where(eq(elections.id, id)).returning();
      if (!deleted) throw notFound("Election not found");
      return existing;
    });

    await writeAudit({
      actor: req.actor,
      action: "election.deleted",
      targetType: "election",
      targetId: id,
      before: { name: deletedElection.name, slug: deletedElection.slug, status: deletedElection.status, isPublished: deletedElection.isPublished },
      ip: req.ip,
    });
    ok(res, { deleted: true });
  }),
);

electionsRouter.post(
  "/:id/status",
  authenticate,
  requirePermission("elections:update"),
  asyncHandler(async (req, res) => {
    const id = req.params.id!;
    const toStatus = electionStatusSchema.parse(req.body?.status);
    const [prev] = await db.select().from(elections).where(eq(elections.id, id)).limit(1);
    if (!prev) throw notFound("Election not found");
    const [row] = await db.update(elections).set({ status: toStatus, updatedAt: new Date(), archivedAt: toStatus === "ARCHIVED" ? new Date() : null }).where(eq(elections.id, id)).returning();
    await db.insert(electionStatusHistory).values({ electionId: id, fromStatus: prev.status, toStatus, changedBy: req.actor.id, reason: req.body?.reason ?? null });
    await writeAudit({ actor: req.actor, action: "election.status_changed", targetType: "election", targetId: id, before: { status: prev.status }, after: { status: toStatus }, ip: req.ip });
    await emitOutbox({ aggregateType: "election", aggregateId: id, eventType: "election.status_changed", payload: { id, status: toStatus }, isPublic: true });
    ok(res, row);
  }),
);

electionsRouter.post(
  "/:id/archive",
  authenticate,
  requirePermission("elections:archive"),
  asyncHandler(async (req, res) => {
    const id = req.params.id!;
    const [row] = await db.update(elections).set({ status: "ARCHIVED", archivedAt: new Date() }).where(eq(elections.id, id)).returning();
    if (!row) throw notFound("Election not found");
    await writeAudit({ actor: req.actor, action: "election.archived", targetType: "election", targetId: id, ip: req.ip });
    ok(res, row);
  }),
);

// contests
electionsRouter.post(
  "/:id/contests",
  authenticate,
  requirePermission("contests:manage"),
  asyncHandler(async (req, res) => {
    const body = z.object({ name: z.string().min(2), type: z.string(), constituencyId: z.string().uuid().optional(), stateId: z.string().uuid().optional(), lgaId: z.string().uuid().optional(), wardId: z.string().uuid().optional(), description: z.string().optional(), ballotOrder: z.number().int().optional() }).parse(req.body);
    const [row] = await db.insert(contests).values({ electionId: req.params.id!, ...body }).returning();
    created(res, row);
  }),
);

electionsRouter.post(
  "/contests/:contestId/candidates",
  authenticate,
  requirePermission("candidates:manage"),
  asyncHandler(async (req, res) => {
    const body = z.object({ candidateId: z.string().uuid(), partyId: z.string().uuid().optional(), ballotNumber: z.number().int().optional(), isIncumbent: z.boolean().optional() }).parse(req.body);
    const [row] = await db.insert(candidateContestAssignments).values({ contestId: req.params.contestId!, ...body }).returning();
    created(res, row);
  }),
);
