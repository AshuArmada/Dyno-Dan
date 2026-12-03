import { describe, expect, it } from "vitest";
import { SnapshotStore } from "../../src/engine";
import type { BuildSignals, FaultType } from "../../src/engine";

const at = "2026-01-02T12:00:00.000Z";
const base: BuildSignals = { regional: { regionId: "tokyo", source: "simulated", fetchedAt: at, localTime: "12:00", weather: { observedAt: at, temperatureC: 18, apparentTemperatureC: 18, relativeHumidityPercent: 50, precipitationMm: 0, precipitationProbabilityPercent: 0, weatherCode: 1, windSpeedKph: 10, windGustKph: 15, isDay: true } }, event: { type: "normal-ops", activatedAt: at }, drift: { enabled: false, tickIndex: 0, intervalMs: 5000, seed: 1 } };

describe("snapshot promotion and rollback", () => {
  it("promotes a valid build, rejects every fault, and preserves the healthy page", () => {
    const store = new SnapshotStore();
    const first = store.rebuildWithGuardrails(base, at);
    expect(first.outcome).toBe("promoted");
    const healthy = JSON.parse(JSON.stringify(store.currentSnapshot));
    const faults: FaultType[] = ["remove-primary-cta", "break-contrast", "invalidate-ast", "exceed-complexity-budget"];
    faults.forEach((type, index) => {
      const result = store.rebuildWithGuardrails({ ...base, fault: { type, requestedAt: at } }, at);
      expect(result).toMatchObject({ outcome: "rejected", buildNumber: index + 2 });
      expect(result.auditEntries.map(entry => entry.outcome)).toEqual(["rejected", "rolled-back"]);
      expect(result.reason).toContain(`Fault injection "${type}"`);
      expect(store.currentSnapshot).toEqual(healthy);
    });
    const promoted = store.rebuildWithGuardrails({ ...base, event: { type: "flash-drop", activatedAt: at } }, at);
    expect(promoted).toMatchObject({ outcome: "promoted", buildNumber: 6 });
  });
  it("records rejection before any healthy snapshot and continues build numbers", () => {
    const store = new SnapshotStore();
    const rejected = store.rebuildWithGuardrails({ ...base, fault: { type: "invalidate-ast", requestedAt: at } }, at);
    expect(rejected).toMatchObject({ outcome: "rejected", buildNumber: 1, rejectionCode: "invalid-ast" });
    expect(store.currentSnapshot).toBeUndefined();
    expect(rejected.auditEntries.map(entry => entry.outcome)).toEqual(["rejected"]);
    expect(store.rebuildWithGuardrails(base, at)).toMatchObject({ outcome: "promoted", buildNumber: 2 });
  });
});
