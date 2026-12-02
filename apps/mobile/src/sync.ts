/**
 * Foreground synchronization (section 12). Background sync is best-effort and
 * subject to OS limits; we never promise uninterrupted background synchronization.
 * Never marks a submission synchronized before server acknowledgement.
 * Idempotent clientIds prevent duplicates. Conflicts surface for review.
 */
import { client } from "./api";
import { getOrCreateDeviceId } from "./secure-store";
import { listPending, setQueueState, markFailed, logSync } from "./db";
import type { SyncItem } from "@ewn/contracts";

export interface SyncSummary { attempted: number; received: number; duplicate: number; failed: number; }

export async function synchronize(): Promise<SyncSummary> {
  const summary: SyncSummary = { attempted: 0, received: 0, duplicate: 0, failed: 0 };
  const pending = await listPending();
  if (pending.length === 0) return summary;

  const deviceId = await getOrCreateDeviceId();
  const items: SyncItem[] = [];
  for (const p of pending) {
    const payload = JSON.parse(p.payload) as Record<string, unknown>;
    if (p.kind === "RESULT") items.push({ kind: "RESULT", payload: payload as never });
    else if (p.kind === "OBSERVATION") items.push({ kind: "OBSERVATION", payload: payload as never });
    else if (p.kind === "INCIDENT") items.push({ kind: "INCIDENT", payload: payload as never });
    else if (p.kind === "CHECK_IN") items.push({ kind: "CHECK_IN", payload: payload as never });
    await setQueueState(p.clientId, "SYNCHRONIZING");
  }

  summary.attempted = items.length;

  // batch in chunks of 50
  for (let i = 0; i < items.length; i += 50) {
    const chunk = items.slice(i, i + 50);
    try {
      const res = await client.syncBatch({ deviceId, items: chunk });
      for (const r of res.receipts) {
        if (r.duplicate) { summary.duplicate++; await setQueueState(r.clientId, r.syncState === "REJECTED" ? "REJECTED" : "RECEIVED_BY_SERVER", { serverId: r.serverId }); await logSync(r.clientId, r.kind, "duplicate"); }
        else if (r.accepted) { summary.received++; await setQueueState(r.clientId, "RECEIVED_BY_SERVER", { serverId: r.serverId }); await logSync(r.clientId, r.kind, "received"); }
        else { summary.failed++; await markFailed(r.clientId, r.error ?? "server rejected"); await logSync(r.clientId, r.kind, `failed:${r.error ?? ""}`); }
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "network error";
      for (const it of chunk) { const cid = it.payload.clientId; await markFailed(cid, msg); summary.failed++; await logSync(cid, it.kind, `error:${msg}`); }
    }
  }

  return summary;
}
