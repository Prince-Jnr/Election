import type { SyncItem, SyncReceipt } from "@ewn/contracts";
import { agentApi, bytesToBase64 } from "./agent-api";
import { getAgentDeviceId, listAgentQueue, saveAgentQueueItem, type AgentOfflineRecord } from "./agent-offline";

export interface AgentSyncSummary {
  attempted: number;
  received: number;
  duplicate: number;
  failed: number;
}

let pendingSync: Promise<AgentSyncSummary> | null = null;

export function synchronizeAgentQueue(): Promise<AgentSyncSummary> {
  if (pendingSync) return pendingSync;
  pendingSync = syncQueue().finally(() => {
    pendingSync = null;
  });
  return pendingSync;
}

async function syncQueue(): Promise<AgentSyncSummary> {
  const all = await listAgentQueue();
  const pending = all.filter((item) => item.state !== "RECEIVED_BY_SERVER");
  const summary: AgentSyncSummary = { attempted: pending.length, received: 0, duplicate: 0, failed: 0 };
  const deviceId = getAgentDeviceId();
  if (pending.length === 0) return summary;
  const currentUser = await agentApi<{ id: string }>("/auth/me");

  for (const record of pending) {
    record.state = "SYNCHRONIZING";
    record.error = undefined;
    record.updatedAt = Date.now();
    await saveAgentQueueItem(record);
    try {
      if (record.ownerUserId !== currentUser.id) {
        throw new Error("This queued agent submission belongs to another signed-in user.");
      }
      await uploadEvidence(record);
      const payload = { ...record.payload };
      if (record.evidenceId) {
        const existingIds = Array.isArray(payload.evidenceIds)
          ? payload.evidenceIds.filter((id): id is string => typeof id === "string")
          : [];
        payload.evidenceIds = [...existingIds, record.evidenceId];
      }

      const item = { kind: record.kind, payload } as SyncItem;
      const response = await agentApi<{ receipts: SyncReceipt[] }>("/sync", {
        method: "POST",
        body: JSON.stringify({ deviceId, items: [item] }),
      });
      const receipt = response.receipts[0];
      if (!receipt) throw new Error("Sync endpoint returned no receipt.");

      if (receipt.accepted || receipt.duplicate) {
        record.state = "RECEIVED_BY_SERVER";
        record.error = undefined;
        if (receipt.duplicate) summary.duplicate++;
        else summary.received++;
      } else {
        record.state = "FAILED";
        record.error = receipt.error ?? "Server rejected this item.";
        summary.failed++;
      }
    } catch (error) {
      record.state = "FAILED";
      record.error = error instanceof Error ? error.message : "Network or sync error";
      summary.failed++;
    }
    record.updatedAt = Date.now();
    await saveAgentQueueItem(record);
  }
  return summary;
}

async function uploadEvidence(record: AgentOfflineRecord): Promise<void> {
  if (!record.evidence || record.evidenceId || !record.evidenceMeta) return;
  const response = await agentApi<{ evidenceId: string }>("/evidence/upload", {
    method: "POST",
    body: JSON.stringify({
      metadata: {
        type: record.evidenceMeta.type,
        mimeType: record.evidenceMeta.mimeType,
        fileName: record.evidenceMeta.fileName,
        byteSize: record.evidence.size,
        capturedAt: record.evidenceMeta.capturedAt,
      },
      dataBase64: await bytesToBase64(record.evidence),
    }),
  });
  record.evidenceId = response.evidenceId;
  record.evidence = undefined;
  record.updatedAt = Date.now();
  await saveAgentQueueItem(record);
}
