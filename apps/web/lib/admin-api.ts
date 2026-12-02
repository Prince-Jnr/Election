"use client";

const getApi = () => {
  const raw = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000").trim().replace(/\/$/, "");
  const base = raw.startsWith("http://") || raw.startsWith("https://") ? raw : `https://${raw}`;
  return `${base}/api/v1`;
};

export async function adminFetch<T>(path: string, init?: RequestInit): Promise<T | null> {
  const token = typeof localStorage !== "undefined" ? localStorage.getItem("ewn.accessToken") : null;
  const API = getApi();
  try {
    const res = await fetch(`${API}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init?.headers as Record<string, string> | undefined),
      },
    });
    const json = await res.json();
    if (!res.ok || json.ok === false) return null;
    return json.data as T;
  } catch {
    return null;
  }
}

export async function adminMutate<T>(path: string, init: RequestInit): Promise<T> {
  const token = typeof localStorage !== "undefined" ? localStorage.getItem("ewn.accessToken") : null;
  const API = getApi();
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.ok === false) {
    if (res.status === 401) throw new Error("Session expired or not signed in. Please sign in at /auth.");
    throw new Error(json.error?.message ?? `Request failed (${res.status})`);
  }
  return json.data as T;
}
