import Constants from "expo-constants";
import { ElectionWatchClient } from "@ewn/api-client";
import { getAccessToken, getRefreshToken, setTokens, getUser } from "./secure-store";

export const API_BASE_URL =
  (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined) ??
  process.env.EXPO_PUBLIC_API_BASE_URL ??
  "http://localhost:4000";

export const client = new ElectionWatchClient({
  baseUrl: API_BASE_URL,
  getAccessToken,
  refreshToken: getRefreshToken,
  onTokenRefresh: async (pair) => { await setTokens(pair.accessToken, pair.refreshToken); await (await import("./secure-store")).setUser(pair.user); },
});

export { getUser };
