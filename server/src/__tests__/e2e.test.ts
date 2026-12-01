/**
 * End-to-end shared synchronization (section 25 D/E/F/G).
 * Requires DATABASE_URL pointing at a migrated + seeded PostgreSQL.
 */
import { describe, it, expect, beforeAll } from "vitest";
import type { Server } from "node:http";
import { createApp } from "../app";

const DB = process.env.DATABASE_URL;
const d = process.env.RUN_E2E === "1" && DB ? describe : describe.skip;

let server: Server;
let base = "";

async function login(email: string, password = "DemoPass123!"): Promise<string> {
  const res = await fetch(`${base}/api/v1/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
  const json = (await res.json()) as { ok: boolean; data: { accessToken: string }; error?: unknown };
  if (!json.ok) throw new Error("login failed: " + JSON.stringify(json));
  return json.data.accessToken;
}

d("E2E shared synchronization", () => {
  beforeAll(async () => {
    process.env.DATABASE_URL = DB!;
    const app = createApp();
    await new Promise<void>((resolve) => { server = app.listen(0, () => resolve()); });
    const addr = server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;
    base = `http://127.0.0.1:${port}`;
  });

  it("observer submit → admin review → approve → publish → public; no duplicates", async () => {
    const observerToken = await login("observer@demo.ewn.ng");
    const verifierToken = await login("verifier@demo.ewn.ng");
    const adminToken = await login("national@demo.ewn.ng");

    // assignments
    const assignRes = await fetch(`${base}/api/v1/observers/me/assignments`, { headers: { Authorization: `Bearer ${observerToken}` } });
    const assignments = ((await assignRes.json()) as { data: { electionId: string; contestId: string; pollingUnitId: string }[] }).data;
    if (!assignments.length) throw new Error("no seeded assignments");
    const a = assignments[0]!;

    // candidates
    const candRes = await fetch(`${base}/api/v1/elections/contests/${a.contestId}/candidates`);
    const cands = ((await candRes.json()) as { data: { candidate: { id: string } }[] }).data.map((x) => x.candidate.id);
    const candidateVotes = cands.map((candidateId: string, i: number) => ({ candidateId, votes: 10 + i }));
    const valid = candidateVotes.reduce((s: number, c: { votes: number }) => s + c.votes, 0);
    const clientId = crypto.randomUUID();

    const submitBody = { clientId, electionId: a.electionId, contestId: a.contestId, pollingUnitId: a.pollingUnitId, registeredVoters: 300, accreditedVoters: 250, totalBallotsCast: valid + 3, validVotes: valid, invalidVotes: 3, rejectedBallots: 1, candidateVotes, source: "OFFLINE_SYNC" };

    // offline-style sync
    const sync1 = await fetch(`${base}/api/v1/sync`, { method: "POST", headers: { Authorization: `Bearer ${observerToken}`, "Content-Type": "application/json" }, body: JSON.stringify({ deviceId: crypto.randomUUID(), items: [{ kind: "RESULT", payload: submitBody }] }) });
    const sync1j = (await sync1.json()) as { ok: boolean; data: { receipts: { accepted: boolean; serverId: string | null }[] } };
    expect(sync1j.ok).toBe(true);
    expect(sync1j.data.receipts[0]!.accepted).toBe(true);
    const serverId = sync1j.data.receipts[0]!.serverId;

    // duplicate replay must not create a second submission
    const sync2 = await fetch(`${base}/api/v1/sync`, { method: "POST", headers: { Authorization: `Bearer ${observerToken}`, "Content-Type": "application/json" }, body: JSON.stringify({ deviceId: crypto.randomUUID(), items: [{ kind: "RESULT", payload: submitBody }] }) });
    const sync2j = (await sync2.json()) as { data: { receipts: { duplicate: boolean }[] } };
    expect(sync2j.data.receipts[0]!.duplicate).toBe(true);

    // appears in admin review queue
    const queueRes = await fetch(`${base}/api/v1/results/queue/pending`, { headers: { Authorization: `Bearer ${verifierToken}` } });
    const queue = ((await queueRes.json()) as { data: { id: string }[] }).data;
    expect(queue.find((s: { id: string }) => s.id === serverId)).toBeTruthy();

    // approve
    const decRes = await fetch(`${base}/api/v1/verification/results/${serverId}/decision`, { method: "POST", headers: { Authorization: `Bearer ${verifierToken}`, "Content-Type": "application/json" }, body: JSON.stringify({ decision: "APPROVED", comments: "ok" }) });
    expect(((await decRes.json()) as { ok: boolean }).ok).toBe(true);

    // publish
    const pubRes = await fetch(`${base}/api/v1/verification/results/${serverId}/publish`, { method: "POST", headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" }, body: "{}" });
    expect(((await pubRes.json()) as { data: { status: string } }).data.status).toBe("PUBLISHED");

    // public sees published result
    const pub = await fetch(`${base}/api/v1/public/elections/${a.electionId}/results`);
    const pubj = (await pub.json()) as { ok: boolean };
    expect(pubj.ok).toBe(true);

    // history preserved
    const hist = await fetch(`${base}/api/v1/verification/results/${serverId}/history`, { headers: { Authorization: `Bearer ${verifierToken}` } });
    const histj = (await hist.json()) as { data: unknown[] };
    expect(histj.data.length).toBeGreaterThanOrEqual(2);
  }, 30_000);
});
