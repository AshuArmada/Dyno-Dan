import type { BanditContext, MutationVariantArm } from "../engine";
import type { PersistedSiteState } from "./persistence";

export interface RemoteSyncOptions { baseUrl?: string; timeoutMs?: number; fetch?: typeof fetch }
const request = async <T>(path: string, init: RequestInit = {}, options: RemoteSyncOptions = {}): Promise<T | undefined> => {
  const controller = new AbortController(); const timer = globalThis.setTimeout(() => controller.abort(), options.timeoutMs ?? 1500);
  try { const response = await (options.fetch ?? globalThis.fetch)(`${options.baseUrl ?? ""}${path}`, { ...init, signal: controller.signal, headers: { "content-type": "application/json", ...init.headers } }); if (!response.ok) return undefined; return await response.json() as T; }
  catch { return undefined; } finally { globalThis.clearTimeout(timer); }
};
export const fetchRemotePolicy = (siteId: string, options?: RemoteSyncOptions): Promise<PersistedSiteState | undefined> => request(`/api/policy?siteId=${encodeURIComponent(siteId)}`, {}, options);
export const sendRemoteReward = (payload: { siteId: string; context: BanditContext; armId: string; reward: 0 | 1; sessionId: string; upgradeFromBounce?: boolean }, options?: RemoteSyncOptions): Promise<boolean> => request<{ accepted: boolean }>("/api/reward", { method: "POST", body: JSON.stringify(payload) }, options).then(result => result?.accepted ?? false);
export const admitRemoteArm = (payload: { siteId: string; arm: MutationVariantArm; ast: unknown; environment: unknown }, options?: RemoteSyncOptions): Promise<boolean> => request<{ accepted: boolean }>("/api/arms/admit", { method: "POST", body: JSON.stringify(payload) }, options).then(result => result?.accepted ?? false);
export const resetRemotePolicy = (siteId: string, options?: RemoteSyncOptions): Promise<PersistedSiteState | undefined> => request(`/api/reset`, { method: "POST", body: JSON.stringify({ siteId }) }, options);
