import { useMemo, useState } from "react";
import type { BanditContext, BanditPolicyState, MutationVariantArm, Region, TargetSiteAST } from "../engine";
import { encodeContextKey, resolveRegionalEvent, simulateVisitorCohort } from "../engine";
import { assessContextPower } from "../engine/evolution";
import { proposeMutationVariants, type StrategistResult } from "../adapters";

interface Props { ast: TargetSiteAST; arms: readonly MutationVariantArm[]; policy: BanditPolicyState }
const ZONES = ["Asia/Kolkata", "America/New_York", "Europe/Berlin", "Asia/Tokyo", "Europe/Moscow", "UTC"];
const DEFAULT_ZONES: Record<Region, string> = { US: "America/New_York", IN: "Asia/Kolkata", DE: "Europe/Berlin", JP: "Asia/Tokyo", RU: "Europe/Moscow" };
const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1);
const monthName = (month: number) => new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, month - 1, 1)));
const fixed = (item: unknown): string => typeof item === "number" ? item.toFixed(2) : String(item ?? "—");
type PresetId = "diwali" | "golden" | "slow3g" | "holiday";
const PRESETS: Array<{ id: PresetId; label: string; region: Region; month: number; device: BanditContext["device"]; network: BanditContext["network"] }> = [
  { id: "diwali", label: "India · Diwali (phone)", region: "IN", month: 10, device: "mobile", network: "fast" },
  { id: "golden", label: "Japan · Golden Week", region: "JP", month: 5, device: "desktop", network: "fast" },
  { id: "slow3g", label: "Germany · slow 3G", region: "DE", month: 10, device: "mobile", network: "slow" },
  { id: "holiday", label: "US · holiday desktop", region: "US", month: 12, device: "desktop", network: "fast" },
];

/** A synthetic cohort run in a sandbox copy of the policy: nothing here writes saved or shared learning. */
export default function CohortTest({ ast, arms, policy }: Props) {
  const [region, setRegion] = useState<Region>("US"); const [timeZone, setTimeZone] = useState(DEFAULT_ZONES.US); const [month, setMonth] = useState(10);
  const [device, setDevice] = useState<BanditContext["device"]>("desktop"); const [timeBucket, setTimeBucket] = useState<BanditContext["timeBucket"]>("day"); const [visitorType, setVisitorType] = useState<BanditContext["visitorType"]>("new"); const [network, setNetwork] = useState<BanditContext["network"]>("fast"); const [reducedMotionPref, setReducedMotionPref] = useState(false);
  const [count, setCount] = useState(50); const [seed, setSeed] = useState(42);
  const [preset, setPreset] = useState<PresetId>();
  const [latest, setLatest] = useState<{ result: ReturnType<typeof simulateVisitorCohort>; power: ReturnType<typeof assessContextPower>; contextKey: string }>();
  const [brain, setBrain] = useState<StrategistResult>();
  const timestamp = useMemo(() => Date.UTC(2026, month - 1, 15, 12), [month]);
  const context: BanditContext = { region, device, timeBucket, visitorType, network, reducedMotionPref };
  const contextKey = encodeContextKey(context);
  const event = resolveRegionalEvent(region, timestamp, timeZone);
  const eventFor = (m: number) => resolveRegionalEvent(region, Date.UTC(2026, m - 1, 15, 12), timeZone)?.name ?? "no preset";
  const touch = () => setPreset(undefined);
  const apply = (id: PresetId) => { const p = PRESETS.find(item => item.id === id)!; setRegion(p.region); setTimeZone(DEFAULT_ZONES[p.region]); setMonth(p.month); setDevice(p.device); setNetwork(p.network); setPreset(id); };
  const run = () => {
    const result = simulateVisitorCohort(ast, arms, policy, count, { contexts: [context], seed, now: () => timestamp });
    const power = assessContextPower(result.policyState.contextPosteriors[contextKey] ?? {}, { now: timestamp, decayFactor: policy.decayFactor });
    setLatest({ result, power, contextKey }); setBrain(undefined);
  };
  const askBrain = () => { void proposeMutationVariants({ ast, policy: latest?.result.policyState ?? policy, existingArms: [...arms], environment: { context, prefersReducedMotion: reducedMotionPref, performanceTier: network === "slow" ? "constrained" : "standard", surgeMode: false }, now: timestamp }).then(setBrain); };
  const posteriors = latest?.result.policyState.contextPosteriors[contextKey] ?? {};
  const rows = arms.map(arm => ({ arm, selections: latest?.result.selections[arm.id] ?? 0, conversions: latest?.result.rewards[arm.id] ?? 0, posterior: posteriors[arm.id] }));
  const winner = rows.filter(row => row.selections).sort((a, b) => b.conversions / b.selections - a.conversions / a.selections || b.selections - a.selections)[0];

  return <section className="bench-band" id="cohort" aria-labelledby="cohort-title">
    <div className="band-head">
      <h2 id="cohort-title">Cohort test</h2>
      <p>Run a crowd of synthetic visitors from one place and season. It runs on a sandbox copy, so saved and shared learning never change. Regional presets are illustrative.</p>
    </div>
    <fieldset className="toggle-row"><legend>Presets</legend>{PRESETS.map(item => <button type="button" key={item.id} aria-pressed={preset === item.id} onClick={() => apply(item.id)}>{item.label}</button>)}</fieldset>
    <div className="field-grid four">
      <label>Location<select aria-label="Test location" value={region} onChange={e => { const next = e.target.value as Region; touch(); setRegion(next); setTimeZone(DEFAULT_ZONES[next]); }}>{(["US", "IN", "DE", "JP", "RU"] as const).map(item => <option key={item} value={item}>{item}</option>)}</select></label>
      <label>Month<select aria-label="Test event month" value={month} onChange={e => { touch(); setMonth(Number(e.target.value)); }}>{MONTHS.map(m => <option key={m} value={m}>{monthName(m)} ({eventFor(m)})</option>)}</select></label>
      <label>Device<select aria-label="Test device" value={device} onChange={e => { touch(); setDevice(e.target.value as BanditContext["device"]); }}><option value="desktop">Desktop</option><option value="mobile">Phone</option></select></label>
      <label>Visitors<select aria-label="Test sample count" value={count} onChange={e => setCount(Number(e.target.value))}>{[25, 50, 100, 200].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
    </div>
    <details className="more"><summary>More settings</summary><div className="field-grid four">
      <label>Timezone<select aria-label="Test timezone" value={timeZone} onChange={e => { touch(); setTimeZone(e.target.value); }}>{ZONES.map(zone => <option key={zone}>{zone}</option>)}</select></label>
      <label>Time of day<select aria-label="Test timeBucket" value={timeBucket} onChange={e => setTimeBucket(e.target.value as BanditContext["timeBucket"])}><option value="day">Day</option><option value="night">Night</option></select></label>
      <label>Visitor<select aria-label="Test visitorType" value={visitorType} onChange={e => setVisitorType(e.target.value as BanditContext["visitorType"])}><option value="new">New</option><option value="returning">Returning</option></select></label>
      <label>Network<select aria-label="Test network" value={network} onChange={e => { touch(); setNetwork(e.target.value as BanditContext["network"]); }}><option value="fast">Fast</option><option value="slow">Slow 3G</option></select></label>
      <label>Reduced motion<select aria-label="Test reducedMotionPref" value={String(reducedMotionPref)} onChange={e => setReducedMotionPref(e.target.value === "true")}><option value="false">Off</option><option value="true">On</option></select></label>
      <label>PRNG seed<input aria-label="Test seed" type="number" value={seed} onChange={e => setSeed(Number(e.target.value) || 0)} /></label>
    </div></details>
    <p className="test-preview" role="status">This cohort: <span>{event?.name ?? "No seasonal preset"} · {region} · {timeZone}</span> <code>{contextKey}</code></p>
    <div className="row-actions"><button type="button" className="house-light" onClick={run}>Run cohort test</button><button type="button" className="house-light" onClick={askBrain}>Ask Brain 1 about this cohort</button></div>
    {latest && <div className="cohort-results" aria-live="polite">
      <h3>Sandbox test results</h3>
      <dl className="readout">
        <div><dt>Visitors tested</dt><dd>{latest.result.events.length}</dd></div>
        <div><dt>Overall conversion</dt><dd>{(latest.result.conversionRate * 100).toFixed(1)}%</dd></div>
        <div><dt>Winning variant</dt><dd><code>{latest.power.bestArmId ?? winner?.arm.id ?? "No selections"}</code></dd></div>
        <div><dt>Statistical power</dt><dd>{latest.power.status}<small>{latest.power.summary}</small></dd></div>
      </dl>
      <h3>Arm selection breakdown</h3>
      <div className="table-scroll"><table className="data-table"><thead><tr><th scope="col">Variant</th><th scope="col">Selections</th><th scope="col">Conversions</th><th scope="col">Conversion rate</th><th scope="col">Posterior α / β</th></tr></thead><tbody>{rows.map(row => <tr key={row.arm.id}><td><code>{row.arm.id}</code></td><td>{row.selections}</td><td>{row.conversions}</td><td>{row.selections ? `${(row.conversions / row.selections * 100).toFixed(1)}%` : "—"}</td><td>{row.posterior ? `${fixed(row.posterior.alpha)} / ${fixed(row.posterior.beta)}` : "1.00 / 1.00"}</td></tr>)}</tbody></table></div>
    </div>}
    {brain && <div className="cohort-results" aria-live="polite"><h3>Brain 1 on this cohort · {event?.name ?? "no seasonal preset"}</h3><p>{brain.insight}</p><p>Accepted: <strong>{brain.acceptedArms.length}</strong> · Rejected: <strong>{brain.rejectedCandidates.length}</strong></p></div>}
  </section>;
}
