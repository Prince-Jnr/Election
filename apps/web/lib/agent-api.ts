export async function agentApi<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/v1${path.startsWith("/") ? path : `/${path}`}`, {
    ...init,
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers as Record<string, string> | undefined),
    },
    cache: "no-store",
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json || json.ok !== true) {
    throw new Error(json?.error?.message ?? `Request failed (${response.status})`);
  }
  return json.data as T;
}

export function bytesToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("Could not read the evidence file."));
        return;
      }
      resolve(reader.result.slice(reader.result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(new Error("Could not read the evidence file."));
    reader.readAsDataURL(blob);
  });
}
