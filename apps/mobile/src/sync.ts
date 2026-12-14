/**
 * Foreground synchronization (section 12). Background sync is best-effort and
 * subject to OS limits; we never promise uninterrupted background synchronization.
 * Never marks a submission synchronized before server acknowledgement.
 * Idempotent clientIds prevent duplicates. Conflicts surface for review.
 */
import { client } from "./api";
import { getOrCreateDeviceId, getUser } from "./secure-store";
import { listPending, setQueueState, markFailed, logSync, updateQueuePayload } from "./db";
import type { SyncItem } from "@ewn/contracts";

export interface SyncSummary { attempted: number; received: number; duplicate: number; failed: number; }

interface OfflineEvidence {
  base64: string;
  fileName: string;
  mimeType: string;
  type: "IMAGE" | "RESULT_SHEET" | "AUDIO" | "OTHER";
  byteSize: number;
  capturedAt?: string;
}

let activeSync: Promise<SyncSummary> | null = null;

export function synchronize(): Promise<SyncSummary> {
  if (activeSync) return activeSync;
  activeSync = synchronizeQueue().finally(() => {
    activeSync = null;
  });
  return activeSync;
}

async function uploadQueuedEvidence(payload: Record<string, unknown>, clientId: string): Promise<Record<string, unknown>> {
  const localEvidence = payload.offlineEvidence;
  if (!Array.isArray(localEvidence) || localEvidence.length === 0) return payload;

  const evidenceIds = Array.isArray(payload.evidenceIds)
    ? payload.evidenceIds.filter((id): id is string => typeof id === "string")
    : [];
  for (const rawEvidence of localEvidence) {
    if (
      typeof rawEvidence !== "object" ||
      rawEvidence === null ||
      !("base64" in rawEvidence) ||
      typeof rawEvidence.base64 !== "string"
    ) {
      throw new Error("Queued evidence is invalid");
    }
    const evidence = rawEvidence as OfflineEvidence;
    const uploaded = await client.post<{ evidenceId: string }>("/evidence/upload", {
      metadata: {
        type: evidence.type,
        mimeType: evidence.mimeType,
        fileName: evidence.fileName,
        byteSize: evidence.byteSize,
        capturedAt: evidence.capturedAt,
      },
      dataBase64: evidence.base64,
    });
    evidenceIds.push(uploaded.evidenceId);
  }

  const updated: Record<string, unknown> = { ...payload, evidenceIds };
  delete updated.offlineEvidence;
  await updateQueuePayload(clientId, updated);
  return updated;
}

async function synchronizeQueue(): Promise<SyncSummary> {
  const summary: SyncSummary = { attempted: 0, received: 0, duplicate: 0, failed: 0 };
  const pending = await listPending();
  if (pending.length === 0) return summary;

  const deviceId = await getOrCreateDeviceId();
  const signedInUser = await getUser<{ id?: string }>();
  const items: SyncItem[] = [];
  for (const p of pending) {
    try {
      const payload = JSON.parse(p.payload) as Record<string, unknown>;
      if (typeof payload.agentOwnerUserId === "string") {
        if (!signedInUser?.id || payload.agentOwnerUserId !== signedInUser.id) {
          throw new Error("This queued agent submission belongs to another signed-in user.");
        }
      }
      const localPayload = await uploadQueuedEvidence(payload, p.clientId);
      const syncedPayload: Record<string, unknown> = { ...localPayload };
      delete syncedPayload.agentOwnerUserId;
      if (p.kind === "RESULT") items.push({ kind: "RESULT", payload: syncedPayload as never });
      else if (p.kind === "OBSERVATION") items.push({ kind: "OBSERVATION", payload: syncedPayload as never });
      else if (p.kind === "INCIDENT") items.push({ kind: "INCIDENT", payload: syncedPayload as never });
      else if (p.kind === "CHECK_IN") items.push({ kind: "CHECK_IN", payload: syncedPayload as never });
      else if (p.kind === "AGENT_CHECK_IN") items.push({ kind: "AGENT_CHECK_IN", payload: syncedPayload as never });
      else if (p.kind === "AGENT_CHECKPOINT") items.push({ kind: "AGENT_CHECKPOINT", payload: syncedPayload as never });
      else if (p.kind === "AGENT_MESSAGE") items.push({ kind: "AGENT_MESSAGE", payload: syncedPayload as never });
      await setQueueState(p.clientId, "SYNCHRONIZING");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "evidence upload failed";
      await markFailed(p.clientId, msg);
      await logSync(p.clientId, p.kind, `error:${msg}`);
      summary.failed++;
    }
  }

  summary.attempted = pending.length;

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
