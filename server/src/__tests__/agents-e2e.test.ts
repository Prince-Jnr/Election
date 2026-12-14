/**
 * Live Postgres + PostGIS integration test for Polling Unit Agents (Phase 2).
 * Self-contained: creates isolated test records and cleans them up in afterAll.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import { eq, inArray } from "drizzle-orm";
import { createApp } from "../app";
import { db } from "../db";
import { ensureDatabaseReady } from "../db/init";
import {
  candidateContestAssignments,
  candidates,
  contests,
  elections,
  lgas,
  politicalParties,
  pollingUnitAgents,
  pollingUnits,
  resultSubmissions,
  roles,
  states,
  submissionAnomalyFlags,
  syncReceipts,
  userRoles,
  users,
  wards,
} from "../db/schema";
import { hashPassword } from "../lib/password";
import { signAccessToken } from "../lib/jwt";

const DB = process.env.DATABASE_URL;
const d = process.env.RUN_E2E === "1" && DB ? describe : describe.skip;

describe("Polling Unit Agents Phase 2 integration", () => {
  if (!DB || process.env.RUN_E2E !== "1") {
    it.skip("requires RUN_E2E=1 and DATABASE_URL", () => {});
    return;
  }

  let server: Server;
  let base = "";

  const tag = randomUUID().slice(0, 8);
  const createdUserIds: string[] = [];
  let electionId = "";
  let contestId = "";
  let stateId = "";
  let lgaId = "";
  let wardId = "";
  let assignedPuId = "";
  let otherPuId = "";
  let partyId = "";
  let candidateId = "";
  let adminToken = "";
  let analystToken = "";
  let agentToken = "";
  let agentId = "";
  let agentCode = "";
  const agentPhoneRaw = `0809${String(Math.floor(1000000 + Math.random() * 8999999))}`;
  const agentPass = "AgentPass123!";

  beforeAll(async () => {
    await ensureDatabaseReady();

    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => resolve());
    });
    const addr = server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;
    base = `http://127.0.0.1:${port}`;

    // Create minimal isolated geography + election + party + candidate
    const [st] = await db.insert(states).values({ name: `Test State ${tag}`, code: `TS-${tag}` }).returning();
    stateId = st!.id;
    const [lga] = await db.insert(lgas).values({ stateId, name: `Test LGA ${tag}`, code: `TL-${tag}` }).returning();
    lgaId = lga!.id;
    const [ward] = await db.insert(wards).values({ lgaId, stateId, name: `Test Ward ${tag}`, code: `TW-${tag}` }).returning();
    wardId = ward!.id;

    const [pu1] = await db
      .insert(pollingUnits)
      .values({
        wardId,
        lgaId,
        stateId,
        code: `PU-${tag}-01`,
        name: "Test PU 01",
        registeredVoters: 500,
        location: { x: 3.3792, y: 6.5244 },
      })
      .returning();
    assignedPuId = pu1!.id;

    const [pu2] = await db
      .insert(pollingUnits)
      .values({
        wardId,
        lgaId,
        stateId,
        code: `PU-${tag}-02`,
        name: "Test PU 02",
        registeredVoters: 400,
        location: { x: 3.39, y: 6.53 },
      })
      .returning();
    otherPuId = pu2!.id;

    const [el] = await db
      .insert(elections)
      .values({ name: `Test Election ${tag}`, slug: `test-el-${tag}`, type: "PRESIDENTIAL", status: "ACTIVE" })
      .returning();
    electionId = el!.id;

    const [ct] = await db
      .insert(contests)
      .values({ electionId, name: `Presidential ${tag}`, type: "PRESIDENTIAL" })
      .returning();
    contestId = ct!.id;

    const [party] = await db
      .insert(politicalParties)
      .values({ name: `Unity Party ${tag}`, abbreviation: `UP${tag.slice(0, 3).toUpperCase()}`, slug: `up-${tag}` })
      .returning();
    partyId = party!.id;

    const [cand] = await db.insert(candidates).values({ fullName: `Candidate ${tag}` }).returning();
    candidateId = cand!.id;
    await db.insert(candidateContestAssignments).values({ candidateId, contestId, partyId });

    // Create temporary NATIONAL_COORDINATOR and ANALYST actors
    const roleRows = await db.select().from(roles);
    const roleByName = new Map(roleRows.map((r) => [r.name, r.id]));
    const pwdHash = await hashPassword("StaffPass123!");

    const [adminUser] = await db
      .insert(users)
      .values({ email: `admin-${tag}@test.local`, passwordHash: pwdHash, fullName: "Test Coordinator", status: "ACTIVE" })
      .returning();
    createdUserIds.push(adminUser!.id);
    await db.insert(userRoles).values({ userId: adminUser!.id, roleId: roleByName.get("NATIONAL_COORDINATOR")! });
    adminToken = signAccessToken({ sub: adminUser!.id, email: adminUser!.email, roles: ["NATIONAL_COORDINATOR"], permissions: [], sid: randomUUID() });

    const [analystUser] = await db
      .insert(users)
      .values({ email: `analyst-${tag}@test.local`, passwordHash: pwdHash, fullName: "Test Analyst", status: "ACTIVE" })
      .returning();
    createdUserIds.push(analystUser!.id);
    await db.insert(userRoles).values({ userId: analystUser!.id, roleId: roleByName.get("ANALYST")! });
    analystToken = signAccessToken({ sub: analystUser!.id, email: analystUser!.email, roles: ["ANALYST"], permissions: [], sid: randomUUID() });
  });

  afterAll(async () => {
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
    if (electionId) await db.delete(elections).where(eq(elections.id, electionId));
    if (candidateId) await db.delete(candidates).where(eq(candidates.id, candidateId));
    if (partyId) await db.delete(politicalParties).where(eq(politicalParties.id, partyId));
    if (stateId) await db.delete(states).where(eq(states.id, stateId));
    if (createdUserIds.length) {
      await db.delete(syncReceipts).where(inArray(syncReceipts.userId, createdUserIds));
      await db.delete(userRoles).where(inArray(userRoles.userId, createdUserIds));
      await db.delete(users).where(inArray(users.id, createdUserIds));
    }
  });

  it("creates invited agent, activates, enforces PU scope, detects anomalies, and masks PII for non-admin", async () => {
    // 1. Staff creates INVITED agent assigned to assignedPuId
    const createRes = await fetch(`${base}/api/v1/agents`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        fullName: "Agent Ground Zero",
        phone: agentPhoneRaw,
        electionId,
        pollingUnitId: assignedPuId,
        contestId,
      }),
    });
    const createJson = (await createRes.json()) as { ok: boolean; data: { agent: { id: string; userId: string; agentCode: string; status: string; phone: string } } };
    expect(createRes.status).toBe(201);
    expect(createJson.ok).toBe(true);
    expect(createJson.data.agent.status).toBe("INVITED");
    agentId = createJson.data.agent.id;
    agentCode = createJson.data.agent.agentCode;
    createdUserIds.push(createJson.data.agent.userId);

    // 2. Agent activates invite with phone + agentCode + password, then logs in via phone
    const actRes = await fetch(`${base}/api/v1/agents/activate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: agentPhoneRaw, agentCode, password: agentPass }),
    });
    expect(actRes.status).toBe(200);

    const loginRes = await fetch(`${base}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: agentPhoneRaw, password: agentPass, devicePlatform: "WEB" }),
    });
    const loginJson = (await loginRes.json()) as { ok: boolean; data: { accessToken: string; user: { roles: string[]; agentId: string } } };
    expect(loginRes.status).toBe(200);
    expect(loginJson.data.user.roles).toContain("POLLING_UNIT_AGENT");
    expect(loginJson.data.user.agentId).toBe(agentId);
    agentToken = loginJson.data.accessToken;

    // 3. Analyst sees masked phone, Coordinator sees full E.164 phone
    const analystListRes = await fetch(`${base}/api/v1/agents`, { headers: { Authorization: `Bearer ${analystToken}` } });
    const analystList = ((await analystListRes.json()) as { data: { id: string; phone: string }[] }).data;
    const analystView = analystList.find((a) => a.id === agentId)!;
    expect(analystView.phone).toBe(`***${agentPhoneRaw.slice(-4)}`);

    // 4. Agent check-in with far GPS (>500m) succeeds and flags GPS_FAR_FROM_PU
    const checkInRes = await fetch(`${base}/api/v1/agents/check-in`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${agentToken}` },
      body: JSON.stringify({
        clientId: randomUUID(),
        type: "CHECK_IN",
        latitude: 6.62,
        longitude: 3.47,
      }),
    });
    const checkInJson = (await checkInRes.json()) as { data: { isSuspiciousGps: boolean } };
    expect(checkInRes.status).toBe(201);
    expect(checkInJson.data.isSuspiciousGps).toBe(true);

    // 5. Checkpoint logging works
    const cpRes = await fetch(`${base}/api/v1/agents/checkpoints`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${agentToken}` },
      body: JSON.stringify({ clientId: randomUUID(), checkpointType: "VOTING_STARTED" }),
    });
    expect(cpRes.status).toBe(201);

    // 6. Agent cannot submit result for unassigned polling unit (403)
    const forbidRes = await fetch(`${base}/api/v1/agents/results`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${agentToken}` },
      body: JSON.stringify({
        clientId: randomUUID(),
        electionId,
        pollingUnitId: otherPuId,
        accreditedVoters: 100,
        totalBallotsCast: 100,
        validVotes: 100,
        invalidVotes: 0,
        partyVotes: [{ partyId, votes: 100 }],
      }),
    });
    expect(forbidRes.status).toBe(403);

    // 7. Agent submits valid party-by-party result -> enters verification queue (never PUBLISHED)
    const subRes = await fetch(`${base}/api/v1/agents/results`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${agentToken}` },
      body: JSON.stringify({
        clientId: randomUUID(),
        accreditedVoters: 120,
        totalBallotsCast: 100,
        validVotes: 95,
        invalidVotes: 5,
        rejectedBallots: 0,
        partyVotes: [{ partyId, votes: 95 }],
        latitude: 6.62,
        longitude: 3.47,
      }),
    });
    const subJson = (await subRes.json()) as { data: { id: string; arithmeticOk: boolean; suspiciousFlagsCount: number } };
    expect(subRes.status).toBe(201);
    expect(subJson.data.arithmeticOk).toBe(true);
    expect(subJson.data.suspiciousFlagsCount).toBeGreaterThanOrEqual(1);

    const [savedSub] = await db.select().from(resultSubmissions).where(eq(resultSubmissions.id, subJson.data.id));
    expect(savedSub?.status).toBe("UNDER_REVIEW");
    expect(savedSub?.isFlaggedSuspicious).toBe(true);

    const flags = await db.select().from(submissionAnomalyFlags).where(eq(submissionAnomalyFlags.targetId, subJson.data.id));
    expect(flags.map((f) => f.flagType)).toContain("GPS_FAR_FROM_PU");

    // 8. Panic alert + staff reply + overview KPIs
    const panicRes = await fetch(`${base}/api/v1/agents/panic`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${agentToken}` },
      body: JSON.stringify({ body: "Tension at gate" }),
    });
    expect(panicRes.status).toBe(201);

    const overviewRes = await fetch(`${base}/api/v1/agents/control-room/overview?electionId=${electionId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const overview = ((await overviewRes.json()) as { data: { kpis: { pusWithAgent: number; checkedIn: number; resultsReceived: number; activePanicAlerts: number } } }).data;
    expect(overview.kpis.pusWithAgent).toBe(1);
    expect(overview.kpis.checkedIn).toBe(1);
    expect(overview.kpis.resultsReceived).toBe(1);
    expect(overview.kpis.activePanicAlerts).toBe(1);

    const replyRes = await fetch(`${base}/api/v1/agents/${agentId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ body: "Security team notified, stay safe." }),
    });
    expect(replyRes.status).toBe(201);

    // 9. Cleanly verify agent record exists in pollingUnitAgents
    const [ag] = await db.select().from(pollingUnitAgents).where(eq(pollingUnitAgents.id, agentId));
    expect(ag?.status).toBe("ACTIVE");
  });
});

void d;
