import type { BanditContext, MutationVariantArm, PersistedSiteState } from "../engine";

export interface RemoteSyncOptions { baseUrl?: string; timeoutMs?: number; fetch?: typeof fetch; keepalive?: boolean; adminToken?: string; endpoint?: string }
export interface RemotePolicy extends PersistedSiteState { sessionId?: string; sessionToken?: string; selectedArmId?: string; assignmentMode?: "holdout-control" | "bandit" }
export interface RemoteRewardResult { accepted: boolean; state?: PersistedSiteState }
const request = async <T>(path: string, init: RequestInit = {}, options: RemoteSyncOptions = {}): Promise<T | undefined> => {
  const controller = new AbortController(); const timer = globalThis.setTimeout(() => controller.abort(), options.timeoutMs ?? 1500);
  try { const headers = new Headers({ "content-type": "application/json", ...init.headers }); if (options.adminToken) headers.set("x-dyno-admin-token", options.adminToken); const response = await (options.fetch ?? globalThis.fetch)(`${options.baseUrl ?? ""}${path}`, { ...init, signal: controller.signal, headers, ...(options.keepalive ? { keepalive: true } : {}) }); if (!response.ok) return undefined; return await response.json() as T; }
  catch { return undefined; } finally { globalThis.clearTimeout(timer); }
};
export const fetchRemotePolicy = (siteId: string, options?: RemoteSyncOptions): Promise<RemotePolicy | undefined> => request(options?.endpoint ?? `/api/policy?siteId=${encodeURIComponent(siteId)}`, {}, options);
export const sendRemoteReward = async (payload: { siteId: string; context: BanditContext; armId: string; reward: 0 | 1; sessionId: string; sessionToken?: string; upgradeFromBounce?: boolean; goalName?: string; goalValue?: number; simulated?: boolean }, options: RemoteSyncOptions = {}): Promise<RemoteRewardResult> => {
  const result = await request<RemoteRewardResult>(options.endpoint ?? "/api/reward", { method: "POST", body: JSON.stringify(payload), headers: payload.sessionToken ? { "x-dyno-session-token": payload.sessionToken } : undefined }, options);
  if (result) return result;
  const sameOrigin = typeof location !== "undefined" && new URL(`${options.baseUrl ?? ""}/api/reward`, location.href).origin === location.origin;
  if (options.keepalive && sameOrigin && typeof navigator !== "undefined" && "sendBeacon" in navigator) { const accepted = navigator.sendBeacon("/api/reward", new Blob([JSON.stringify(payload)], { type: "application/json" })); return { accepted }; }
  return { accepted: false };
};
export const admitRemoteArm = (payload: { siteId: string; arm: MutationVariantArm; ast: unknown; environment: unknown }, options?: RemoteSyncOptions): Promise<boolean> => request<{ accepted: boolean }>("/api/arms/admit", { method: "POST", body: JSON.stringify(payload) }, options).then(result => result?.accepted ?? false);
export const resetRemotePolicy = (siteId: string, options?: RemoteSyncOptions): Promise<PersistedSiteState | undefined> => request(`/api/reset`, { method: "POST", body: JSON.stringify({ siteId }) }, options);
