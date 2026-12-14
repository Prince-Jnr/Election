/**
 * Native offline persistence (section 12). Expo SQLite — NOT browser IndexedDB.
 * Survives app restarts. Persistent submission queue with idempotency keys.
 */
import * as SQLite from "expo-sqlite";

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export type SubmissionKind =
  | "RESULT"
  | "OBSERVATION"
  | "INCIDENT"
  | "CHECK_IN"
  | "AGENT_CHECK_IN"
  | "AGENT_CHECKPOINT"
  | "AGENT_MESSAGE";
export type LocalSyncState = "SAVED_LOCALLY" | "WAITING_TO_SYNCHRONIZE" | "SYNCHRONIZING" | "RECEIVED_BY_SERVER" | "UNDER_REVIEW" | "APPROVED" | "REJECTED" | "FAILED";

export interface QueueItem {
  clientId: string;
  kind: SubmissionKind;
  payload: string; // JSON
  syncState: LocalSyncState;
  retryCount: number;
  lastError: string | null;
  serverId: string | null;
  createdAt: number;
  updatedAt: number;
}

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync("ewn.db");
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT);
        CREATE TABLE IF NOT EXISTS assignments (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL, updatedAt INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS reference_data (key TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL, updatedAt INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS local_drafts (id TEXT PRIMARY KEY NOT NULL, kind TEXT NOT NULL, data TEXT NOT NULL, updatedAt INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS submission_queue (
          clientId TEXT PRIMARY KEY NOT NULL,
          kind TEXT NOT NULL,
          payload TEXT NOT NULL,
          syncState TEXT NOT NULL DEFAULT 'SAVED_LOCALLY',
          retryCount INTEGER NOT NULL DEFAULT 0,
          lastError TEXT,
          serverId TEXT,
          createdAt INTEGER NOT NULL,
          updatedAt INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS evidence_local (id TEXT PRIMARY KEY NOT NULL, uri TEXT NOT NULL, meta TEXT, uploaded INTEGER NOT NULL DEFAULT 0, createdAt INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS sync_history (id INTEGER PRIMARY KEY AUTOINCREMENT, clientId TEXT, kind TEXT, result TEXT, at INTEGER NOT NULL);
      `);
      return db;
    })();
  }
  return dbPromise;
}

// ---------- kv ----------
export async function kvSet(key: string, value: string): Promise<void> { const db = await getDb(); await db.runAsync(`INSERT INTO kv (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`, key, value); }
export async function kvGet(key: string): Promise<string | null> { const db = await getDb(); const r = await db.getFirstAsync<{ value: string }>(`SELECT value FROM kv WHERE key=?`, key); return r?.value ?? null; }
export async function kvDelete(key: string): Promise<void> { const db = await getDb(); await db.runAsync(`DELETE FROM kv WHERE key=?`, key); }

// ---------- reference data cache ----------
export async function cacheReference(key: string, data: unknown): Promise<void> { const db = await getDb(); await db.runAsync(`INSERT INTO reference_data (key,data,updatedAt) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt`, key, JSON.stringify(data), Date.now()); }
export async function getCachedReference<T>(key: string): Promise<T | null> { const db = await getDb(); const r = await db.getFirstAsync<{ data: string }>(`SELECT data FROM reference_data WHERE key=?`, key); return r ? (JSON.parse(r.data) as T) : null; }

// ---------- assignments ----------
export async function cacheAssignments(items: unknown[]): Promise<void> { const db = await getDb(); await db.runAsync(`DELETE FROM assignments`); for (const it of items as { id: string }[]) await db.runAsync(`INSERT INTO assignments (id,data,updatedAt) VALUES (?,?,?)`, it.id, JSON.stringify(it), Date.now()); }
export async function listCachedAssignments<T>(): Promise<T[]> { const db = await getDb(); const rows = await db.getAllAsync<{ data: string }>(`SELECT data FROM assignments ORDER BY updatedAt DESC`); return rows.map((r) => JSON.parse(r.data) as T); }

// ---------- drafts ----------
export async function saveDraft(id: string, kind: string, data: unknown): Promise<void> { const db = await getDb(); await db.runAsync(`INSERT INTO local_drafts (id,kind,data,updatedAt) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updatedAt=excluded.updatedAt`, id, kind, JSON.stringify(data), Date.now()); }
export async function getDraft<T>(id: string): Promise<T | null> { const db = await getDb(); const r = await db.getFirstAsync<{ data: string }>(`SELECT data FROM local_drafts WHERE id=?`, id); return r ? (JSON.parse(r.data) as T) : null; }
export async function listDrafts<T>(kind: string): Promise<T[]> { const db = await getDb(); const rows = await db.getAllAsync<{ data: string }>(`SELECT data FROM local_drafts WHERE kind=? ORDER BY updatedAt DESC`, kind); return rows.map((r) => JSON.parse(r.data) as T); }

// ---------- submission queue ----------
export async function enqueue(item: { clientId: string; kind: SubmissionKind; payload: unknown; syncState?: LocalSyncState }): Promise<void> {
  const db = await getDb(); const now = Date.now();
  await db.runAsync(
    `INSERT INTO submission_queue (clientId,kind,payload,syncState,retryCount,createdAt,updatedAt) VALUES (?,?,?,?,0,?,?)
     ON CONFLICT(clientId) DO UPDATE SET payload=excluded.payload, syncState=excluded.syncState, updatedAt=excluded.updatedAt`,
    item.clientId, item.kind, JSON.stringify(item.payload), item.syncState ?? "SAVED_LOCALLY", now, now,
  );
}

export async function updateQueuePayload(clientId: string, payload: unknown): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE submission_queue SET payload=?, updatedAt=? WHERE clientId=?`,
    JSON.stringify(payload),
    Date.now(),
    clientId,
  );
}

export async function setQueueState(clientId: string, syncState: LocalSyncState, extra?: { lastError?: string | null; serverId?: string | null }): Promise<void> {
  const db = await getDb();
  await db.runAsync(`UPDATE submission_queue SET syncState=?, lastError=?, serverId=COALESCE(?, serverId), updatedAt=? WHERE clientId=?`, syncState, extra?.lastError ?? null, extra?.serverId ?? null, Date.now(), clientId);
}

export async function markFailed(clientId: string, error: string): Promise<void> { const db = await getDb(); await db.runAsync(`UPDATE submission_queue SET syncState='FAILED', lastError=?, retryCount=retryCount+1, updatedAt=? WHERE clientId=?`, error, Date.now(), clientId); }

/** Items ready to send: SAVED_LOCALLY / WAITING / FAILED (retry) — never re-send SYNCHRONIZING-with-ack. */
export async function listPending(): Promise<QueueItem[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<QueueItem>(`SELECT * FROM submission_queue WHERE syncState IN ('SAVED_LOCALLY','WAITING_TO_SYNCHRONIZE','FAILED') ORDER BY createdAt ASC`);
  return rows;
}

export async function listQueue(): Promise<QueueItem[]> { const db = await getDb(); return db.getAllAsync<QueueItem>(`SELECT * FROM submission_queue ORDER BY createdAt DESC`); }
export async function pendingCount(): Promise<number> { const db = await getDb(); const r = await db.getFirstAsync<{ n: number }>(`SELECT count(*) as n FROM submission_queue WHERE syncState IN ('SAVED_LOCALLY','WAITING_TO_SYNCHRONIZE','FAILED','SYNCHRONIZING')`); return r?.n ?? 0; }
export async function removeFromQueue(clientId: string): Promise<void> { const db = await getDb(); await db.runAsync(`DELETE FROM submission_queue WHERE clientId=?`, clientId); }

export async function logSync(clientId: string, kind: string, result: string): Promise<void> { const db = await getDb(); await db.runAsync(`INSERT INTO sync_history (clientId,kind,result,at) VALUES (?,?,?,?)`, clientId, kind, result, Date.now()); }
export async function syncHistory<T>(limit = 50): Promise<T[]> { const db = await getDb(); return db.getAllAsync<T>(`SELECT * FROM sync_history ORDER BY at DESC LIMIT ?`, limit); }
