"use client";

import { isAdminDemoModeEnabled, withAdminDemoData } from "@/lib/admin-demo-data";

const API_PROXY = "/api/v1";

function proxyUrl(path: string): string {
  return `${API_PROXY}${path.startsWith("/") ? path : `/${path}`}`;
}

export async function adminFetch<T>(path: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(proxyUrl(path), {
      ...init,
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers as Record<string, string> | undefined),
      },
    });
    const json = await res.json();
    if (!res.ok || json.ok === false) return null;
    return withAdminDemoData(path, json.data as T);
  } catch {
    return null;
  }
}

export async function adminMutate<T>(path: string, init: RequestInit): Promise<T> {
  if (isAdminDemoModeEnabled()) {
    throw new Error("Changes cannot be saved from this screen.");
  }
  const res = await fetch(proxyUrl(path), {
    ...init,
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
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
