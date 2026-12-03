import { useCallback, useEffect, useRef, useState } from "react";
import { SnapshotStore, advanceDriftSignals } from "../engine";
import type { BuildSignals, EventType, FaultType, RegionId, RebuildResult, DriftTickState, RegionalSignal } from "../engine";
import { buildFallbackRegionalSignal, fetchRegionalSignal } from "../adapters";
import HostPage from "./HostPage";
import SignalSimulator from "./SignalSimulator";
import RebuildInspector from "./RebuildInspector";

const initialRegion: RegionId = "tokyo";
const initialDrift: DriftTickState = { enabled: false, tickIndex: 0, intervalMs: 5000, seed: 17 };

export default function App() {
  const [store] = useState(() => new SnapshotStore());
  const [regionId, setRegionId] = useState<RegionId>(initialRegion);
  const [regional, setRegional] = useState<RegionalSignal>(() => buildFallbackRegionalSignal(initialRegion));
  const [event, setEvent] = useState<EventType>("normal-ops");
  const [drift, setDrift] = useState<DriftTickState>(initialDrift);
  const [result, setResult] = useState<RebuildResult>();
  const [, refresh] = useState(0);
  const signalsRef = useRef<BuildSignals>({ regional, event: { type: event, activatedAt: regional.fetchedAt }, drift });
  const rerender = () => refresh(value => value + 1);

  const rebuild = useCallback((next: BuildSignals) => {
    const persistentSignals = { regional: next.regional, event: next.event, drift: next.drift };
    signalsRef.current = persistentSignals;
    const nextResult = store.rebuildWithGuardrails(next);
    setResult(nextResult);
    rerender();
  }, []);

  useEffect(() => { let active = true; void fetchRegionalSignal(regionId).then(signal => { if (!active) return; setRegional(signal); const next = { ...signalsRef.current, regional: signal }; rebuild(next); }); return () => { active = false; }; }, [regionId, rebuild]);
  useEffect(() => { if (!drift.enabled) return; const timer = window.setInterval(() => { const now = new Date().toISOString(); const next = advanceDriftSignals({ ...signalsRef.current, drift: { ...signalsRef.current.drift, enabled: true, intervalMs: drift.intervalMs } }, now); setDrift(next.drift); setRegional(next.regional); rebuild(next); }, drift.intervalMs); return () => window.clearInterval(timer); }, [drift.enabled, drift.intervalMs, rebuild]);

  const updateEvent = (type: EventType, label?: string) => { setEvent(type); rebuild({ ...signalsRef.current, event: { type, activatedAt: new Date().toISOString(), ...(label ? { label } : {}) } }); };
  const updateDrift = (enabled: boolean, intervalMs: number) => { const next = { ...signalsRef.current.drift, enabled, intervalMs, ...(enabled && !signalsRef.current.drift.startedAt ? { startedAt: new Date().toISOString() } : {}) }; setDrift(next); signalsRef.current = { ...signalsRef.current, drift: next }; if (!enabled) rebuild({ ...signalsRef.current, drift: next }); };
  const injectFault = (fault: FaultType) => rebuild({ ...signalsRef.current, fault: { type: fault, requestedAt: new Date().toISOString() } });
  const rollback = () => { const history = store.history; const earlier = history.length > 1 ? history[history.length - 2] : history[0]; if (earlier) rebuild({ ...earlier.signals, fault: undefined }); };
  const onRefresh = () => { void fetchRegionalSignal(regionId).then(signal => { setRegional(signal); rebuild({ ...signalsRef.current, regional: signal, fault: undefined }); }); };
  const current = store.currentSnapshot;
  return <main className="app-shell"><header className="app-bar"><div className="brand-mark">◈</div><div><span className="eyebrow">PULSEMORPH / AUTONOMOUS WEB ENGINE</span><h1>Dyno-Dan <em>live portal</em></h1></div><div className="build-chip">{current ? `BUILD ${current.buildNumber}` : "BOOTING"}<span>● healthy</span></div></header><div className="workspace"><HostPage snapshot={current} /><aside><SignalSimulator regionId={regionId} regional={regional} event={event} drift={drift} onRegion={setRegionId} onEvent={updateEvent} onRefresh={onRefresh} onDrift={updateDrift} onFault={injectFault} /><RebuildInspector snapshot={current} audit={store.auditLog} result={result} onRollback={rollback} /></aside></div></main>;
}
