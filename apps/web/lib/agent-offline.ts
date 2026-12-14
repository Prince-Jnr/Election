export type AgentQueueKind = "AGENT_CHECK_IN" | "AGENT_CHECKPOINT" | "RESULT" | "INCIDENT" | "AGENT_MESSAGE";

export interface AgentOfflineRecord {
  clientId: string;
  ownerUserId: string;
  kind: AgentQueueKind;
  payload: Record<string, unknown>;
  state: "WAITING_TO_SYNCHRONIZE" | "SYNCHRONIZING" | "RECEIVED_BY_SERVER" | "FAILED";
  createdAt: number;
  updatedAt: number;
  evidence?: Blob;
  evidenceId?: string;
  evidenceMeta?: {
    fileName: string;
    mimeType: string;
    type: "RESULT_SHEET" | "IMAGE" | "AUDIO";
    capturedAt: string;
  };
  error?: string;
}

interface CachedValue<T> {
  key: string;
  value: T;
}

const DATABASE = "sems-agent-offline";
const VERSION = 1;
let databasePromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("Offline storage is unavailable in this browser."));
  if (!databasePromise) {
    databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE, VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("queue")) db.createObjectStore("queue", { keyPath: "clientId" });
        if (!db.objectStoreNames.contains("cache")) db.createObjectStore("cache", { keyPath: "key" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("Could not open offline storage."));
    });
  }
  return databasePromise;
}

async function transaction<T>(
  storeName: "queue" | "cache",
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const request = operation(tx.objectStore(storeName));
    let result: T;
    request.onsuccess = () => {
      result = request.result;
    };
    request.onerror = () => reject(request.error ?? new Error("Offline storage operation failed."));
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error ?? new Error("Offline storage transaction failed."));
    tx.onabort = () => reject(tx.error ?? new Error("Offline storage transaction aborted."));
  });
}

export function saveAgentQueueItem(item: AgentOfflineRecord): Promise<IDBValidKey> {
  return transaction("queue", "readwrite", (store) => store.put(item));
}

export async function listAgentQueue(): Promise<AgentOfflineRecord[]> {
  const records = await transaction<AgentOfflineRecord[]>("queue", "readonly", (store) => store.getAll());
  return records.sort((a, b) => a.createdAt - b.createdAt);
}

export function cacheAgentValue<T>(key: string, value: T): Promise<IDBValidKey> {
  return transaction("cache", "readwrite", (store) => store.put({ key, value } satisfies CachedValue<T>));
}

export async function getCachedAgentValue<T>(key: string): Promise<T | null> {
  const row = await transaction<CachedValue<T> | undefined>("cache", "readonly", (store) => store.get(key));
  return row?.value ?? null;
}

export function getAgentDeviceId(): string {
  const key = "sems.agent.deviceId";
  let value = localStorage.getItem(key);
  if (!value) {
    value = typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
          const r = (Math.random() * 16) | 0;
          return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
        });
    localStorage.setItem(key, value);
  }
  return value;
}
