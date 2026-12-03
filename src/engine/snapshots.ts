export interface Snapshot<T> { id: string; createdAt: number; value: T }
export interface SnapshotStore<T> { save(value: T): Snapshot<T>; get(id: string): Snapshot<T> | undefined; latest(): Snapshot<T> | undefined; rollback(id: string): T | undefined }
function clone<T>(value: T): T {
  if (typeof structuredClone === "function") return structuredClone(value);
  if (Array.isArray(value)) return value.map(item => clone(item)) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clone(item)])) as T;
  return value;
}
function freeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) { Object.freeze(value); for (const child of Object.values(value as Record<string, unknown>)) freeze(child); }
  return value;
}
export function createSnapshotStore<T>(dependencies: { now?: () => number; createId?: () => string } = {}): SnapshotStore<T> {
  const snapshots = new Map<string, Snapshot<T>>(); let sequence = 0;
  const now = dependencies.now ?? Date.now;
  return {
    save(value) { const id = dependencies.createId?.() ?? `snapshot-${now()}-${++sequence}`; const snapshot = freeze({ id, createdAt: now(), value: freeze(clone(value)) }); snapshots.set(id, snapshot); return snapshot; },
    get(id) { return snapshots.get(id); },
    latest() { let newest: Snapshot<T> | undefined; for (const item of snapshots.values()) if (!newest || item.createdAt >= newest.createdAt) newest = item; return newest; },
    rollback(id) { const snapshot = snapshots.get(id); return snapshot ? clone(snapshot.value) : undefined; },
  };
}
