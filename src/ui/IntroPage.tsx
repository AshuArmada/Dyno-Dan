import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import "./intro.css";
import { assertSafeVariant } from "../guardrails";
import { inkOn, ratio } from "./gel";
import RigPlot from "./RigPlot";
import LearningStage from "./LearningStage";
import { resolveEffectiveMotionTier, resolveRegionalEvent, type BanditContext, type BanditPolicyState, type Device, type FestivalMotif, type MutationVariantArm, type Network, type RegionalEventPreset, type Region, type VerificationEnvironment } from "../engine";
import { computeBaselineLiftReport } from "../engine/evolution";
import { REGION_METADATA, type VisitorOrigin } from "../adapters";
import { BUILTIN_TARGETS } from "../engine";
import { SIMULATION_TIME_ZONE, buildSimulationUrl, simulatedEpoch } from "../sdk/simulation";

interface Props {
  origin: VisitorOrigin;
  context: BanditContext;
  arm: MutationVariantArm;
  arms?: readonly MutationVariantArm[];
  policy?: BanditPolicyState;
  syncMode?: "shared-server" | "local-fallback";
  persisted?: boolean;
  regionalEvent?: RegionalEventPreset;
  gitifyUrl?: string;
  onLaunchWorkbench: () => void;
  onOpenLearning: () => void;
}

interface Desk { region: Region; date: string; time: string; device: Device; network: Network; reducedMotion: boolean }
interface Preset { id: string; label: string; detail: string; desk: Omit<Desk, "reducedMotion"> & { reducedMotion?: boolean } }

const REGIONS: Region[] = ["IN", "US", "JP", "DE", "RU"];
const PRESETS: Preset[] = [
  { id: "diwali", label: "Diwali Night · IN", detail: "Oct 18, 21:00 · phone", desk: { region: "IN", date: "2026-10-18", time: "21:00", device: "mobile", network: "fast" } },
  { id: "sakura", label: "Sakura · JP", detail: "Apr 5, 14:00 · phone", desk: { region: "JP", date: "2026-04-05", time: "14:00", device: "mobile", network: "fast" } },
  { id: "oktoberfest", label: "Oktoberfest · DE", detail: "Oct 3, 18:00 · desktop", desk: { region: "DE", date: "2026-10-03", time: "18:00", device: "desktop", network: "fast" } },
  { id: "holiday", label: "Holiday Morning · US", detail: "Dec 20, 10:00 · desktop", desk: { region: "US", date: "2026-12-20", time: "10:00", device: "desktop", network: "fast" } },
  { id: "golden-week", label: "Golden Week · JP", detail: "May 3, 14:00 · slow 3G", desk: { region: "JP", date: "2026-05-03", time: "14:00", device: "mobile", network: "slow" } },
  { id: "winter", label: "Winter Night · RU", detail: "Jan 8, 22:00 · reduced motion", desk: { region: "RU", date: "2026-01-08", time: "22:00", device: "desktop", network: "fast", reducedMotion: true } },
];
const MIN_TEXT_CONTRAST = 4.5;

const env = (import.meta as ImportMeta & { env?: Record<string, string | boolean | undefined> }).env ?? {};
function safeHttpUrl(value: string | undefined): string | undefined {
  if (!value?.trim()) return undefined;
  try { const url = new URL(value.trim()); return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : undefined; }
  catch { return undefined; }
}
export function resolveDefaultGitifyUrl(): string {
  let queryOverride: string | undefined;
  try { queryOverride = typeof globalThis.location === "undefined" ? undefined : new URLSearchParams(globalThis.location.search).get("gitify") ?? undefined; }
  catch { queryOverride = undefined; }
  return safeHttpUrl(queryOverride) ?? safeHttpUrl(typeof env.VITE_GITIFY_URL === "string" ? env.VITE_GITIFY_URL : undefined) ?? "http://localhost:4173";
}
const DEFAULT_GITIFY_URL = resolveDefaultGitifyUrl();

const motifPaths: Record<FestivalMotif, string[]> = {
  diya: ["M8 25h24c-2 6-6 9-12 9S10 31 8 25Z", "M14 21c2-2 3-5 2-8 4 2 5 5 4 8", "M23 21c-1-3 0-6 3-9 0 4 1 6 3 9"],
  sakura: ["M20 7c3 4 3 6 0 8-3-2-3-4 0-8Z", "M33 17c-3 4-5 5-8 2 1-4 4-5 8-2Z", "M28 31c-5-1-7-2-6-6 4-1 6 1 6 6Z", "M12 31c0-5 1-7 5-7 2 4 0 6-5 7Z", "M7 17c4-3 6-3 8 0-2 4-4 3-8 0Z", "M20 14v12"],
  frost: ["M20 6v28", "M8 13l24 14", "M8 27l24-14", "M16 10l4 4 4-4", "M16 30l4-4 4 4"],
  lantern: ["M14 10h12l3 5v15H11V15l3-5Z", "M14 10c0-4 12-4 12 0", "M20 15v10", "M17 34h6"],
  market: ["M9 17h22l-2 17H11L9 17Z", "M8 17l3-9h18l3 9", "M15 17v17", "M24 17v17"],
  sun: ["M20 11a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z", "M20 4v3", "M20 33v3", "M4 20h3", "M33 20h3", "M9 9l2 2", "M29 29l2 2", "M31 9l-2 2", "M11 29l-2 2"],
};

function FestivalCardPreview({ event }: { event: RegionalEventPreset }) {
  return <div className="cue-festival" data-dyno-festival-preview="true" aria-label="Festival card preview" style={{ "--festival-bg": event.theme.background, "--festival-fg": event.theme.foreground, "--festival-accent": event.theme.accent } as CSSProperties}>
    <svg viewBox="0 0 40 40" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">{motifPaths[event.motif].map(path => <path key={path} d={path} />)}</g></svg>
    <span><small>Festival card preview</small><strong>{event.name}</strong><em>{event.callout}</em></span>
  </div>;
}

function nowInZone(timeZone: string): { date: string; time: string } {
  try {
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map(part => [part.type, part.value]));
    return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
  } catch { const iso = new Date().toISOString(); return { date: iso.slice(0, 10), time: iso.slice(11, 16) }; }
}
const prettyDate = (date: string, time: string): string => {
  const [y, m, d] = date.split("-").map(Number);
  const label = Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d) ? new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d))) : date;
  return `${label}, ${time}`;
};

function Arrow() {
  return <svg className="cue-arrow" viewBox="0 0 48 16" aria-hidden="true" focusable="false"><path d="M0 8h44M36 1l9 7-9 7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="miter" /></svg>;
}

export default function IntroPage({ origin, context, arm, arms, policy, syncMode = "local-fallback", persisted = false, regionalEvent, gitifyUrl = DEFAULT_GITIFY_URL, onLaunchWorkbench, onOpenLearning }: Props) {
  const ast = BUILTIN_TARGETS["cloud-saas"];
  const initialClock = useMemo(() => nowInZone(origin.timeZone), [origin.timeZone]);
  const [manualRegion, setManualRegion] = useState<Region>();
  const [desk, setDesk] = useState<Omit<Desk, "region">>(() => ({ ...initialClock, device: context.device, network: context.network, reducedMotion: context.reducedMotionPref }));
  const [activePreset, setActivePreset] = useState<string>();
  const [target, setTarget] = useState(gitifyUrl);
  const region = manualRegion ?? origin.region;
  const fieldRef = useRef<HTMLDivElement>(null);
  const aimFrame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(aimFrame.current), []);
  /** Moving-head lamps track the pointer across the gel field; one write per frame, no React render. */
  const aim = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse") return;
    const field = fieldRef.current; if (!field) return;
    const x = (event.clientX - field.getBoundingClientRect().left) / Math.max(1, field.clientWidth);
    cancelAnimationFrame(aimFrame.current);
    aimFrame.current = requestAnimationFrame(() => field.style.setProperty("--aim", Math.min(1, Math.max(0, x)).toFixed(3)));
  };
  const rest = () => { cancelAnimationFrame(aimFrame.current); fieldRef.current?.style.removeProperty("--aim"); };

  const update = (patch: Partial<Desk>) => {
    setActivePreset(undefined);
    if (patch.region) setManualRegion(patch.region);
    const next = { ...patch };
    delete next.region;
    setDesk(current => ({ ...current, ...next }));
  };
  const applyPreset = (preset: Preset) => {
    setManualRegion(preset.desk.region);
    setDesk({ date: preset.desk.date, time: preset.desk.time, device: preset.desk.device, network: preset.desk.network, reducedMotion: preset.desk.reducedMotion ?? false });
    setActivePreset(preset.id);
  };

  const scene = useMemo(() => {
    const simulatedNow = simulatedEpoch({ date: desk.date, time: desk.time });
    const hour = Number(desk.time.slice(0, 2));
    const sceneContext: BanditContext = { ...context, region, device: desk.device, network: desk.network, reducedMotionPref: desk.reducedMotion, timeBucket: hour >= 6 && hour < 18 ? "day" : "night" };
    const environment: VerificationEnvironment = { context: sceneContext, prefersReducedMotion: desk.reducedMotion, performanceTier: desk.network === "slow" ? "constrained" : "standard", surgeMode: false, localTimeZone: SIMULATION_TIME_ZONE, simulatedNow };
    const live = manualRegion === undefined && !activePreset && regionalEvent?.region === region ? regionalEvent : undefined;
    const event = live ?? resolveRegionalEvent(region, simulatedNow, SIMULATION_TIME_ZONE);
    const palette = event?.theme ?? arm.themePalette;
    const motion = resolveEffectiveMotionTier(arm.motionTier, environment);
    return { context: sceneContext, environment, event, palette, motion, simulatedNow };
  }, [activePreset, arm.motionTier, arm.themePalette, context, desk, manualRegion, region, regionalEvent]);

  const sceneLayout = desk.device === "mobile" || desk.network === "slow" ? "compact-stack" : desk.reducedMotion || region === "IN" || region === "DE" ? "two-col-fast" : "parallax-showcase";
  const sceneCta = desk.device === "mobile" ? "sticky-bottom" : desk.network === "slow" ? "full-width-fast" : "hero";
  const verifiedArm = useMemo<MutationVariantArm>(() => ({ ...arm, id: `${arm.id}-intro`, layoutMode: sceneLayout, ctaPlacement: sceneCta, sectionOrder: ast.sections.map(section => section.id), collapsedIds: [], themePalette: { ...arm.themePalette, ...scene.palette } }), [arm, ast.sections, scene.palette, sceneCta, sceneLayout]);
  const rawArm = useMemo<MutationVariantArm>(() => ({ ...verifiedArm, id: `${verifiedArm.id}-raw-llm`, collapsedIds: [ast.primaryCtaId], themePalette: { ...verifiedArm.themePalette, foreground: verifiedArm.themePalette.background === "#ffffff" ? "#cbd5e1" : verifiedArm.themePalette.background } }), [ast.primaryCtaId, verifiedArm]);
  const verified = assertSafeVariant(ast, verifiedArm, scene.environment);
  const raw = assertSafeVariant(ast, rawArm, scene.environment);

  const textContrast = ratio(scene.palette.foreground, scene.palette.background);
  const ctaContrast = ratio(scene.palette.ctaForeground, scene.palette.ctaBackground);
  const gel = scene.palette.accent;
  const gelInk = inkOn(gel);
  const regionLabel = REGION_METADATA[region].label;
  const downgraded = scene.motion !== arm.motionTier;
  const motionReason = !downgraded ? `that is the motion level the chosen variant asks for (${arm.motionTier})` : desk.reducedMotion ? `the visitor asked for reduced motion, so the variant's ${arm.motionTier} is toned down` : desk.network === "slow" ? `a slow network gets a lighter motion budget than the variant's ${arm.motionTier}` : `this device gets a lighter motion budget than the variant's ${arm.motionTier}`;
  const visitUrl = buildSimulationUrl(target.trim(), { region, date: desk.date, time: desk.time, device: desk.device, network: desk.network, reducedMotion: desk.reducedMotion });
  const deployedUrl = target.trim();
  const isLocalTarget = /^https?:\/\/(localhost|127\.0\.0\.1|\[\:\:1\])(?::|\/|$)/i.test(deployedUrl);
  const learning = useMemo(() => {
    if (!policy || !arms?.length) return undefined;
    const lift = computeBaselineLiftReport(arms, policy);
    const totalPulls = Object.values(policy.globalPriors).reduce((sum, item) => sum + Math.max(0, item.alpha + item.beta - 2), 0);
    const globalBest = Object.values(policy.globalPriors).sort((a, b) => (b.alpha / (b.alpha + b.beta)) - (a.alpha / (a.alpha + a.beta)))[0];
    return { lift, totalPulls, globalBest };
  }, [arms, policy]);
  const checks = [
    { label: "Text contrast", value: `${textContrast.toFixed(1)}:1`, pass: textContrast >= MIN_TEXT_CONTRAST },
    { label: "Button contrast", value: `${ctaContrast.toFixed(1)}:1`, pass: ctaContrast >= MIN_TEXT_CONTRAST },
    { label: "Main button", value: "visible", pass: true },
    { label: "Motion", value: scene.motion, pass: true },
  ];
  const passed = checks.filter(check => check.pass).length;
  /** Changes whenever the visitor changes: re-keys the lamps and the rig so their cue replays. */
  const cue = `${region}|${desk.date}|${desk.time}|${desk.device}|${desk.network}|${desk.reducedMotion}`;

  return <div className="stage" data-dyno-layout={sceneLayout} data-dyno-motion={scene.motion} data-dyno-region-event={scene.event?.id ?? "none"} style={{ "--gel": gel, "--gel-ink": gelInk, "--dyno-bg": scene.palette.background, "--dyno-fg": scene.palette.foreground, "--dyno-accent": scene.palette.accent, "--dyno-cta-bg": scene.palette.ctaBackground, "--dyno-cta-fg": scene.palette.ctaForeground } as CSSProperties}>
    <section className="proscenium" data-dyno-section="dyno-hero" data-dyno-kind="hero" aria-labelledby="stage-title">
      <div className="gel-field" ref={fieldRef} onPointerMove={aim} onPointerLeave={rest}>
        <svg className="batten" viewBox="0 0 400 170" preserveAspectRatio="xMinYMin meet" role="img" aria-label="Four lamps on a batten, gelled with this visitor's palette">
          <path d="M0 6H400" stroke="currentColor" strokeWidth="4" />
          {(["background", "foreground", "accent", "ctaBackground"] as const).map((key, index) => { const x = 40 + index * 100; return <g key={key} className="lamp" style={{ "--i": index, "--lx": (x / 400).toFixed(3), transformOrigin: `${x}px 10px` } as CSSProperties}>
            <polygon key={cue} className="beam" points={`${x - 34},170 ${x + 34},170 ${x + 9},34 ${x - 9},34`} fill={scene.palette[key]} opacity=".55" />
            <path d={`M${x} 6V14`} stroke="currentColor" strokeWidth="3" />
            <rect x={x - 12} y="14" width="24" height="20" fill="currentColor" />
            <rect x={x - 9} y="30" width="18" height="5" fill={scene.palette[key]} stroke="currentColor" strokeWidth="1.5" />
          </g>; })}
        </svg>
        <h1 id="stage-title">One page,<br />re-lit for every visitor.</h1>
        <p className="pitch">Dyno-Dan adapts a website’s layout, colours and motion to each visitor’s region, season, device and network. A math-based safety gate verifies every change before it renders, and a fast Contextual Thompson Sampling bandit learns which version converts best.</p>
        <p className="deploy-note"><strong>{isLocalTarget ? "Local test target:" : "Test target:"}</strong> <strong>Gitify</strong>{deployedUrl ? <> (<code>{deployedUrl}</code>)</> : null}</p>
        {visitUrl && <a className="follow-spot spot-early" href={visitUrl} target="_blank" rel="noopener noreferrer">Open Gitify as This Visitor →</a>}
        <p className="now-lit" aria-live="polite"><span>Now lit for</span> <strong key={cue}>{regionLabel} · {prettyDate(desk.date, desk.time)}</strong> <em>{scene.event ? `${scene.event.name}, illustrative preset` : "Standard lighting"}</em></p>
      </div>

      <form className="desk" data-dyno-lock="true" aria-labelledby="desk-title" onSubmit={event => event.preventDefault()}>
        <h2 id="desk-title">Lighting desk</h2>
        <p className="desk-lede">Pick a visitor. The stage re-lights, the safety gate re-checks, then open the real site as them.</p>
        <fieldset className="presets"><legend>Presets</legend>
          {PRESETS.map(preset => <button key={preset.id} type="button" aria-pressed={activePreset === preset.id} onClick={() => applyPreset(preset)}><b>{preset.label}</b><span>{preset.detail}</span></button>)}
        </fieldset>
        <div className="desk-grid">
          <label>Region<select id="intro-region" aria-label="Region" value={region} onChange={event => update({ region: event.target.value as Region })}>{REGIONS.map(item => <option key={item} value={item}>{item} · {REGION_METADATA[item].label}</option>)}</select></label>
          <label>Date<input type="date" aria-label="Date" value={desk.date} min="2000-01-01" max="2100-12-31" onChange={event => event.target.value && update({ date: event.target.value })} /></label>
          <label>Time<input type="time" aria-label="Time" value={desk.time} onChange={event => event.target.value && update({ time: event.target.value.slice(0, 5) })} /></label>
          <label>Device<select aria-label="Device" value={desk.device} onChange={event => update({ device: event.target.value as Device })}><option value="desktop">Desktop</option><option value="mobile">Phone</option></select></label>
          <label>Network<select aria-label="Network" value={desk.network} onChange={event => update({ network: event.target.value as Network })}><option value="fast">Fast</option><option value="slow">Slow 3G</option></select></label>
          <label className="check"><input type="checkbox" checked={desk.reducedMotion} onChange={event => update({ reducedMotion: event.target.checked })} />Prefers reduced motion</label>
        </div>

        <div className="desk-actions">
          {visitUrl ? <a className="follow-spot" data-dyno-cta="true" href={visitUrl} target="_blank" rel="noopener noreferrer">Open Gitify as This Visitor →</a> : <span className="follow-spot is-disabled" aria-disabled="true">Open Gitify as This Visitor →</span>}
          <button type="button" className="house-light" onClick={onLaunchWorkbench}>Launch Live Workbench</button>
        </div>
        <div className="cue-card" aria-live="polite">
          <h3>What this visitor gets</h3>
          {scene.event && <FestivalCardPreview event={scene.event} />}
          <ul>
            <li><b>Season.</b> {scene.event ? <>It is <strong>{scene.event.name}</strong> in {regionLabel}, so the page uses that palette.</> : <>No seasonal preset applies, so the page keeps its default palette.</>}</li>
            <li><b>Layout.</b> <strong>{sceneLayout}</strong> with <strong>{sceneCta}</strong> button placement.</li>
            <li><b>Motion.</b> <strong>{scene.motion}</strong>, because {motionReason}.</li>
            <li><b>Safety.</b> {passed} of {checks.length} checks pass, so the variant is {verified.ok ? <strong>admitted</strong> : <strong>blocked and the original page stays</strong>}.</li>
          </ul>
          <div className="gels" aria-label="Palette for this visitor">{(["background", "foreground", "accent", "ctaBackground"] as const).map(key => <span key={key}><i style={{ background: scene.palette[key] }} /><code>{scene.palette[key]}</code></span>)}</div>
        </div>

        <details className="target">
          <summary>Target site</summary>
          <label>Gitify URL<input type="url" inputMode="url" value={target} spellCheck={false} onChange={event => setTarget(event.target.value)} aria-invalid={!visitUrl} /></label>
          {!visitUrl && <p className="field-error" role="alert">Enter a full http:// or https:// address, for example http://localhost:4173.</p>}
        </details>
      </form>
    </section>

    <section className="contrast-pair" aria-labelledby="problem-title">
      <h2 id="problem-title">The problem it solves</h2>
      <div className="pair">
        <article className="side side-dark" aria-labelledby="without-title">
          <h3 id="without-title">Without Dyno-Dan</h3>
          <ul>
            <li>Every visitor gets the same page: a Diwali shopper at 9 pm and a commuter in Ohio at 10 am.</li>
            <li>A/B tests and AI-written tweaks can quietly hide the buy button or drop text below readable contrast.</li>
            <li>Heavy animation ships to slow phones and to people who asked for less motion.</li>
          </ul>
        </article>
        <article className="side side-lit" aria-labelledby="with-title">
          <h3 id="with-title">With Dyno-Dan</h3>
          <ul>
            <li>The page reads region, season, device and network, then picks a variant in under 2 ms.</li>
            <li>Every variant must pass the gate first: contrast of at least 4.5:1, main button visible, safe links, motion budget.</li>
            <li>It learns which variant works for each kind of visitor, live, and always keeps the original as a fallback.</li>
          </ul>
        </article>
      </div>
    </section>

    <section className="cue-sheet" aria-labelledby="cues-title">
      <h2 id="cues-title">How a visit plays out</h2>
      <ol className="cues">
        <li><span className="q">Q1</span><h3>User visits</h3><p>Someone opens the page. Nothing personal is read, only coarse signals.</p><output>{region} · {desk.device === "mobile" ? "phone" : "desktop"} · {desk.network}</output></li>
        <li aria-hidden="true" className="arrow"><Arrow /></li>
        <li><span className="q">Q2</span><h3>Engine reads context &amp; season</h3><p>Region, local date and time, device and network pick a seasonal palette and a candidate layout.</p><output>{scene.event?.name ?? "No seasonal preset"} · {scene.context.timeBucket}</output></li>
        <li aria-hidden="true" className="arrow"><Arrow /></li>
        <li><span className="q">Q3</span><h3>Safety check</h3><p>The Verification Gate does the maths: contrast, main button, links and motion. A failure means no change.</p><output className={verified.ok ? "state-pass" : "state-fail"}>{passed}/{checks.length} checks · {verified.ok ? "admitted" : "blocked"}</output></li>
        <li aria-hidden="true" className="arrow"><Arrow /></li>
        <li><span className="q">Q4</span><h3>Page adapts live</h3><p>The approved variant is applied in place. Forms, videos and canvases are never torn down.</p><output>{sceneLayout} · {scene.motion}</output></li>
      </ol>
      <RigPlot cue={cue} admitted={verified.ok} />
    </section>

    <section className="test-strip" id="gate-specimen" data-dyno-section="dyno-proof" data-dyno-kind="proof" aria-labelledby="gate-title">
      <div className="strip-head">
        <h2 id="gate-title">Q3 up close: the safety gate</h2>
        <p>An AI strategist proposes a change. Like a darkroom test strip, both exposures sit side by side: the raw proposal, and the version the gate approves.</p>
      </div>
      <ol className="strip">
        {([["raw", "Raw LLM proposal", rawArm, raw], ["verified", "Admitted candidate", verifiedArm, verified]] as const).map(([id, label, frameArm, result]) => {
          const contrast = ratio(frameArm.themePalette.foreground, frameArm.themePalette.background);
          const hasCta = !frameArm.collapsedIds.includes(ast.primaryCtaId);
          return <li key={id} className={`frame ${result.ok ? "is-admitted" : "is-blocked"}`}>
            <div className="frame-preview" style={{ background: frameArm.themePalette.background, color: frameArm.themePalette.foreground }}>
              {contrast >= MIN_TEXT_CONTRAST ? <strong>Deploy without breaking things</strong> : <strong className="ghost" data-flag={`Headline unreadable · ${contrast.toFixed(2)}:1`}>Deploy without breaking things</strong>}
              <span className={contrast >= MIN_TEXT_CONTRAST ? undefined : "ghost"} data-flag={contrast >= MIN_TEXT_CONTRAST ? undefined : "Body text unreadable"}>{label}, at its real colours.</span>
              {hasCta ? <i style={{ background: frameArm.themePalette.ctaBackground, color: frameArm.themePalette.ctaForeground }}>Start free trial</i> : <i className="missing">Main button removed</i>}
            </div>
            <div className="frame-caption">
              <span className="specimen-state">{result.ok ? "ADMITTED" : "BLOCKED"}</span>
              <span>Text {contrast.toFixed(2)}:1 {contrast >= MIN_TEXT_CONTRAST ? "passes" : "fails"} 4.5:1 · main button {hasCta ? "visible" : "missing"}</span>
              {result.ok ? <p><code>accepted</code> All live AST, contrast, CTA, link, and motion checks passed.</p> : <ul>{result.issues.map((issue, index) => <li key={`${issue.code}-${index}`}><code>{issue.code}</code> {issue.message}</li>)}</ul>}
            </div>
          </li>;
        })}
      </ol>
    </section>

    <LearningStage arms={arms} policy={policy} staticLite={scene.motion === "static-lite"}>
      <section className="learned-band" id="already-learned" aria-labelledby="learned-title">
        <div className="strip-head">
          <h2 id="learned-title">What Dyno-Dan has already learned</h2>
          <p>{syncMode === "shared-server" ? "Live state synced from the shared policy server." : "Local browser state (connect the policy server to share learning across visitors)."} {persisted ? "Saved evidence is loaded." : "No saved visits yet in this browser."}</p>
        </div>
        {learning ? <>
          <dl className="learned-stats">
            <div><dt>Variants in pool</dt><dd>{arms?.length ?? 0}</dd></div>
            <div><dt>Recorded visits</dt><dd>{Math.round(learning.totalPulls)}</dd></div>
            <div><dt>Baseline Δ (lift)</dt><dd>{learning.lift.absoluteLiftPp >= 0 ? "+" : ""}{learning.lift.absoluteLiftPp.toFixed(1)} pp</dd></div>
            <div><dt>Confidence</dt><dd>{learning.lift.confident95 ? "95% confident" : "Still learning"}</dd></div>
          </dl>
          <p className="learned-summary">{learning.lift.summary}{learning.globalBest ? <> Current global leader: <code>{learning.globalBest.armId}</code> ({((learning.globalBest.alpha / (learning.globalBest.alpha + learning.globalBest.beta)) * 100).toFixed(1)}%, α={learning.globalBest.alpha.toFixed(1)} / β={learning.globalBest.beta.toFixed(1)}).</> : null}</p>
        </> : <p className="learned-summary">No policy data is loaded yet. Open the Live Workbench or visit Gitify to start learning.</p>}
      </section>
    </LearningStage>

    <section className="curtain" data-dyno-section="dyno-cta" data-dyno-kind="cta" aria-labelledby="curtain-title">
      <h2 id="curtain-title">See the engine learn, visitor by visitor.</h2>
      <div className="curtain-actions"><button type="button" className="house-light" data-dyno-cta="true" onClick={onLaunchWorkbench}>Open Live Workbench <Arrow /></button><button type="button" className="house-light" onClick={onOpenLearning}>See what it has learned</button></div>
      <p className="fine-print">Regional presets are illustrative and resolved in the visitor’s timezone. Simulated visits count at a quarter of a real visit’s weight when the engine learns.</p>
    </section>
  </div>;
}
