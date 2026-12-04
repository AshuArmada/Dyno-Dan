import type { ContextKey } from "../engine";
export interface SessionSelection { armId: string; policyVersion: number; contextKey: ContextKey; rewarded?: boolean }
const key = "dyno-dan-selection";
function storage(): Storage | undefined { try { return globalThis.sessionStorage; } catch { return undefined; } }
export function readSessionSelection(): SessionSelection | undefined { try { const raw = storage()?.getItem(key); if (!raw) return undefined; const value: unknown = JSON.parse(raw); if (!value || typeof value !== "object") return undefined; const item = value as Partial<SessionSelection>; return typeof item.armId === "string" && typeof item.policyVersion === "number" && typeof item.contextKey === "string" ? { armId: item.armId, policyVersion: item.policyVersion, contextKey: item.contextKey, rewarded: Boolean(item.rewarded) } : undefined; } catch { return undefined; } }
export function writeSessionSelection(selection: SessionSelection): boolean { try { storage()?.setItem(key, JSON.stringify({ ...selection, rewarded: Boolean(selection.rewarded) })); return true; } catch { return false; } }
export function clearSessionSelection(): void { try { storage()?.removeItem(key); } catch { /* blocked storage is safe to ignore */ } }
export const getSessionSelection = readSessionSelection;
export const setSessionSelection = writeSessionSelection;
export const readStickySelection = readSessionSelection;
export const writeStickySelection = writeSessionSelection;
export const clearStickySelection = clearSessionSelection;
