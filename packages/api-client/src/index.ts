import {
  apiPrefix,
  type ApiResponse,
  type AuthTokenPair,
  type Page,
  type SyncBatchInput,
  type SyncBatchResponse,
} from "@ewn/contracts";

/** Re-export generated-style contract types for consumers. */
export type * from "@ewn/contracts";

export interface ApiClientOptions {
  baseUrl: string;
  getAccessToken?: () => string | null | undefined | Promise<string | null | undefined>;
  onTokenRefresh?: (pair: AuthTokenPair) => void | Promise<void>;
  refreshToken?: () => string | null | undefined | Promise<string | null | undefined>;
  fetchImpl?: typeof fetch;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/**
 * Typed REST client shared by web, Android and iOS (section 24).
 * Handles versioned prefix, envelope, bearer auth and refresh-on-401.
 */
export class ElectionWatchClient {
  constructor(private opts: ApiClientOptions) {}

  private async request<T>(method: string, path: string, body?: unknown, init?: RequestInit): Promise<T> {
    const doFetch = this.opts.fetchImpl ?? fetch;
    const token = await this.opts.getAccessToken?.();
    const url = `${this.opts.baseUrl.replace(/\/$/, "")}${apiPrefix}${path}`;
    const headers: Record<string, string> = { "Content-Type": "application/json", ...(init?.headers as Record<string, string> | undefined) };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    let res = await doFetch(url, { ...init, method, headers, body: body === undefined ? undefined : JSON.stringify(body) });

    if (res.status === 401 && this.opts.refreshToken && this.opts.onTokenRefresh) {
      const refreshToken = await this.opts.refreshToken();
      if (refreshToken) {
        const refreshRes = await doFetch(`${this.opts.baseUrl.replace(/\/$/, "")}${apiPrefix}/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        });
        const refreshJson = (await refreshRes.json()) as ApiResponse<AuthTokenPair>;
        if (refreshRes.ok && refreshJson.ok) {
          await this.opts.onTokenRefresh(refreshJson.data);
          headers["Authorization"] = `Bearer ${refreshJson.data.accessToken}`;
          res = await doFetch(url, { ...init, method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
        }
      }
    }

    const json = (await res.json().catch(() => null)) as ApiResponse<T> | null;
    if (!res.ok || !json || json.ok === false) {
      const err = json && json.ok === false ? json.error : { code: "HTTP_ERROR", message: `Request failed with status ${res.status}` };
      throw new ApiError(res.status, err.code, err.message, err.details);
    }
    return json.data;
  }

  get<T>(path: string): Promise<T> {
    return this.request<T>("GET", path);
  }
  post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>("POST", path, body);
  }
  patch<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>("PATCH", path, body);
  }
  put<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>("PUT", path, body);
  }
  delete<T>(path: string): Promise<T> {
    return this.request<T>("DELETE", path);
  }

  // ---- typed convenience wrappers ----
  login(body: { email?: string; phone?: string; password: string; mfaToken?: string; deviceName?: string; devicePlatform?: string }): Promise<AuthTokenPair> {
    return this.post<AuthTokenPair>("/auth/login", body);
  }
  refresh(refreshToken: string): Promise<AuthTokenPair> {
    return this.post<AuthTokenPair>("/auth/refresh", { refreshToken });
  }
  logout(): Promise<{ ok: true }> {
    return this.post<{ ok: true }>("/auth/logout");
  }
  me(): Promise<unknown> {
    return this.get("/auth/me");
  }
  syncBatch(body: SyncBatchInput): Promise<SyncBatchResponse> {
    return this.post<SyncBatchResponse>("/sync", body);
  }
  page<T>(path: string, page = 1, pageSize = 25): Promise<Page<T>> {
    const sep = path.includes("?") ? "&" : "?";
    return this.get<Page<T>>(`${path}${sep}page=${page}&pageSize=${pageSize}`);
  }
}

export type { SyncBatchResponse } from "@ewn/contracts";
