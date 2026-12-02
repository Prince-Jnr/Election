/**
 * Secure local storage for auth tokens (Expo SecureStore — iOS Keychain / Android Keystore).
 * Never store raw tokens in plain storage; secure logout clears secrets.
 */
import * as SecureStore from "expo-secure-store";

const KEYS = { accessToken: "ewn.accessToken", refreshToken: "ewn.refreshToken", user: "ewn.user", deviceId: "ewn.deviceId" } as const;

export async function setTokens(accessToken: string, refreshToken: string): Promise<void> {
  await SecureStore.setItemAsync(KEYS.accessToken, accessToken);
  await SecureStore.setItemAsync(KEYS.refreshToken, refreshToken);
}
export async function getAccessToken(): Promise<string | null> { return SecureStore.getItemAsync(KEYS.accessToken); }
export async function getRefreshToken(): Promise<string | null> { return SecureStore.getItemAsync(KEYS.refreshToken); }
export async function setUser(user: unknown): Promise<void> { await SecureStore.setItemAsync(KEYS.user, JSON.stringify(user)); }
export async function getUser<T>(): Promise<T | null> { const s = await SecureStore.getItemAsync(KEYS.user); return s ? (JSON.parse(s) as T) : null; }
export async function clearSecure(): Promise<void> { await Promise.all(Object.values(KEYS).map((k) => SecureStore.deleteItemAsync(k))); }

export async function getOrCreateDeviceId(): Promise<string> {
  let id = await SecureStore.getItemAsync(KEYS.deviceId);
  if (!id) { id = randomUuid(); await SecureStore.setItemAsync(KEYS.deviceId, id); }
  return id;
}

function randomUuid(): string {
  // RFC4122 v4
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; const v = c === "x" ? r : (r & 0x3) | 0x8; return v.toString(16); });
}
