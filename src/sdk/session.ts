import type { ContextKey } from "../engine";
export interface SessionSelection { armId: string; policyVersion: number; contextKey: ContextKey; sessionId?: string; rewardState?: "none" | "bounced" | "converted"; rewarded?: boolean }
const key = "dyno-dan-selection";
function storage(): Storage | undefined { try { return globalThis.sessionStorage; } catch { return undefined; } }
const newSessionId = (): string => globalThis.crypto?.randomUUID?.() ?? `session-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
export function readSessionSelection(): SessionSelection | undefined { try { const raw = storage()?.getItem(key); if (!raw) return undefined; const value: unknown = JSON.parse(raw); if (!value || typeof value !== "object") return undefined; const item = value as Partial<SessionSelection>; return typeof item.armId === "string" && typeof item.policyVersion === "number" && typeof item.contextKey === "string" ? { armId: item.armId, policyVersion: item.policyVersion, contextKey: item.contextKey, ...(typeof item.sessionId === "string" ? { sessionId: item.sessionId } : {}), rewardState: item.rewardState === "bounced" || item.rewardState === "converted" ? item.rewardState : item.rewarded ? "converted" : "none", rewarded: Boolean(item.rewarded) } : undefined; } catch { return undefined; } }
export function writeSessionSelection(selection: SessionSelection): boolean { try { const normalized = { ...selection, sessionId: selection.sessionId ?? newSessionId(), rewardState: selection.rewardState ?? (selection.rewarded ? "converted" : "none") }; storage()?.setItem(key, JSON.stringify({ ...normalized, rewarded: normalized.rewardState === "converted" })); return true; } catch { return false; } }
export function clearSessionSelection(): void { try { storage()?.removeItem(key); } catch { /* blocked storage is safe to ignore */ } }
export const getSessionSelection = readSessionSelection;
export const setSessionSelection = writeSessionSelection;
export const readStickySelection = readSessionSelection;
export const writeStickySelection = writeSessionSelection;
export const clearStickySelection = clearSessionSelection;
