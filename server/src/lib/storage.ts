import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { loadServerEnv } from "@ewn/config";

/**
 * Evidence storage adapter. Private by default.
 * Local dev adapter stores under STORAGE_LOCAL_DIR and issues HMAC-signed,
 * short-lived URLs served only by the API. Production uses S3-compatible
 * private buckets + presigned URLs (S3StorageAdapter).
 */
export interface StorageAdapter {
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  signedUrl(key: string, expiresInSeconds?: number): Promise<string>;
}

const env = loadServerEnv();

export class LocalStorageAdapter implements StorageAdapter {
  constructor(private root: string, private baseUrl: string, private secret: string) {}

  private safe(key: string): string {
    const rootResolved = resolve(this.root);
    const targetResolved = resolve(join(rootResolved, key));
    if (!targetResolved.startsWith(rootResolved + sep)) throw new Error("Invalid storage key");
    return targetResolved;
  }

  async put(key: string, data: Buffer): Promise<void> {
    const p = this.safe(key);
    await mkdir(dirname(p), { recursive: true });
    await writeFile(p, data);
  }

  async get(key: string): Promise<Buffer> {
    return readFile(this.safe(key));
  }

  async signedUrl(key: string, expiresInSeconds = 300): Promise<string> {
    const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
    const sig = sign(this.secret, `${key}.${exp}`);
    const params = new URLSearchParams({ key, exp: String(exp), sig });
    return `${this.baseUrl}/api/v1/evidence/raw?${params.toString()}`;
  }
}

export function sign(secret: string, data: string): string {
  return createHmac("sha256", secret).update(data).digest("hex");
}

export function verifySignedUrl(secret: string, key: string, exp: string, sig: string): boolean {
  if (Number(exp) * 1000 < Date.now()) return false;
  const expected = sign(secret, `${key}.${exp}`);
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function newStorageKey(prefix: string, fileName: string): string {
  const safe = fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
  return `${prefix}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}-${safe}`;
}

let adapter: StorageAdapter | null = null;
export function getStorage(): StorageAdapter {
  if (adapter) return adapter;
  if (env.storageDriver === "s3") {
    throw new Error("STORAGE_DRIVER=s3 is configured, but no S3 SDK adapter is installed. Use STORAGE_DRIVER=local with a persistent volume or wire S3StorageAdapter.");
  }
  adapter = new LocalStorageAdapter(env.storageLocalDir, env.publicBaseUrl, env.jwtSecret);
  return adapter;
}
