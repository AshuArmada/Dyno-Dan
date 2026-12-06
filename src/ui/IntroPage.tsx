import { useMemo, useState, type CSSProperties } from "react";
import { assertSafeVariant, contrastRatio } from "../guardrails";
import { BUILTIN_ARM_CATALOG, BUILTIN_TARGETS, resolveEffectiveMotionTier, resolveRegionalEvent, type BanditContext, type MutationVariantArm, type RegionalEventPreset, type Region, type VerificationEnvironment } from "../engine";
import type { VisitorOrigin } from "../adapters";

interface Props {
  origin: VisitorOrigin;
  context: BanditContext;
  arm: MutationVariantArm;
  regionalEvent?: RegionalEventPreset;
  onLaunchWorkbench: () => void;
  onOpenControl: () => void;
}

const regions: Region[] = ["US", "IN", "DE", "JP", "RU"];
const profileOptions = ["fast", "slow", "reduced"] as const;
type Profile = typeof profileOptions[number];
const profileLabels: Record<Profile, string> = { fast: "Fast Desktop", slow: "Slow 3G Mobile", reduced: "Reduced Motion" };
const ratioLabel = (foreground: string, background: string): string => {
  const ratio = contrastRatio(foreground, background);
  return ratio === null ? "Invalid color" : `${ratio.toFixed(2)}:1`;
};

export default function IntroPage({ origin, context, arm, regionalEvent, onLaunchWorkbench, onOpenControl }: Props) {
  const ast = BUILTIN_TARGETS["cloud-saas"];
  const [verificationView, setVerificationView] = useState<"raw" | "verified">("raw");
  const [manualRegion, setManualRegion] = useState<Region>();
  const playgroundRegion = manualRegion ?? origin.region;
  const [profile, setProfile] = useState<Profile>("fast");
  const scene = useMemo(() => {
    const sceneContext: BanditContext = {
      ...context,
      region: playgroundRegion,
      device: profile === "slow" ? "mobile" : "desktop",
      network: profile === "slow" ? "slow" : "fast",
      reducedMotionPref: profile === "reduced",
    };
    const environment: VerificationEnvironment = {
      context: sceneContext,
      prefersReducedMotion: sceneContext.reducedMotionPref,
      performanceTier: sceneContext.network === "slow" ? "constrained" : "standard",
      surgeMode: false,
    };
    const event = resolveRegionalEvent(playgroundRegion, Date.now(), origin.timeZone);
    const palette = event?.theme ?? arm.themePalette;
    return { context: sceneContext, environment, event, palette, motion: resolveEffectiveMotionTier(arm.motionTier, environment) };
  }, [arm.motionTier, arm.themePalette, context, origin.timeZone, playgroundRegion, profile]);
  const sampleArm = useMemo<MutationVariantArm>(() => ({
    ...(BUILTIN_ARM_CATALOG[ast.siteId]?.[0] ?? arm),
    ...arm,
    id: `${arm.id}-intro-specimen`,
    sectionOrder: ast.sections.map(section => section.id),
    collapsedIds: [],
    themePalette: { background: "#ffffff", foreground: "#111318", accent: "#0f4c81", ctaBackground: "#0f4c81", ctaForeground: "#ffffff" },
  }), [arm, ast.sections]);
  const unsafeArm = useMemo<MutationVariantArm>(() => ({
    ...sampleArm,
    id: `${sampleArm.id}-raw-llm`,
    collapsedIds: [ast.primaryCtaId],
    themePalette: { ...sampleArm.themePalette, background: "#ffffff", foreground: "#cbd5e1" },
  }), [ast.primaryCtaId, sampleArm]);
  const verifiedArm = useMemo<MutationVariantArm>(() => ({
    ...sampleArm,
    themePalette: { ...sampleArm.themePalette, ...scene.palette },
  }), [sampleArm, scene.palette]);
  const unsafeResult = assertSafeVariant(ast, unsafeArm, scene.environment);
  const verifiedResult = assertSafeVariant(ast, verifiedArm, scene.environment);
  const activeResult = verificationView === "raw" ? unsafeResult : verifiedResult;
  const activeArm = verificationView === "raw" ? unsafeArm : verifiedArm;
  const activeContrast = ratioLabel(activeArm.themePalette.foreground, activeArm.themePalette.background);
  const issues = activeResult.ok ? [] : activeResult.issues;
  const activeEvent = manualRegion === undefined && regionalEvent?.region === origin.region ? regionalEvent : scene.event;

  return <div className="intro-fullpage" data-dyno-layout={arm.layoutMode} data-dyno-motion={scene.motion} data-dyno-cta-placement={arm.ctaPlacement} data-dyno-region-event={scene.event?.id ?? "none"} style={{ "--dyno-bg": scene.palette.background, "--dyno-fg": scene.palette.foreground, "--dyno-accent": scene.palette.accent, "--dyno-cta-bg": scene.palette.ctaBackground, "--dyno-cta-fg": scene.palette.ctaForeground, "--dyno-event-accent": scene.palette.accent } as CSSProperties}>
    <header className="intro-specimen-bar">
      <div className="intro-specimen-brand"><span className="intro-monogram">DYNO-DAN <b>// V2.0</b></span><span className="intro-brand-description">Two-Brain Adaptation &amp; Guardrail Engine</span><span className="intro-spec-stamp">Apache-2.0 · dyno-dan/guardrails</span></div>
      <div className="dyno-status-pill" aria-label="Live adaptation status"><span className="intro-live-dot" />LIVE <b>{arm.layoutMode}</b><b>{resolveEffectiveMotionTier(arm.motionTier, { context, prefersReducedMotion: context.reducedMotionPref, performanceTier: context.network === "slow" ? "constrained" : "standard", surgeMode: false })}</b><span>{activeEvent?.name ?? "Standard regional mode"}</span></div>
    </header>

    <section className="intro-band intro-hero" data-dyno-section="dyno-hero" data-dyno-kind="hero">
      <div className="intro-hero-copy">
        <span className="intro-kicker">GUARDRAILS FIRST · TWO-BRAIN RUNTIME</span>
        {activeEvent && <span className="dyno-region-badge">{activeEvent.region} / {activeEvent.name} · illustrative preset</span>}
        <h1>Ship adaptive pages that cannot break accessibility.</h1>
        <p>Contextual Thompson sampling and async LLM strategies propose UI adaptations, while a zero-dependency Verification Gate enforces WCAG contrast, CTA presence, and motion limits before rendering.</p>
        <div className="intro-action-row"><button className="cta-button" data-dyno-cta="true" onClick={onLaunchWorkbench}>Launch Live Workbench →</button><a href="#gate-specimen" className="intro-secondary-link">Inspect Verification Diff</a></div>
      </div>
      <div className="intro-hero-specimen" id="gate-specimen" data-dyno-lock="true" aria-labelledby="gate-specimen-title">
        <div className="specimen-heading"><div><span className="intro-index">FIG. 01 / VERIFICATION GATE</span><h2 id="gate-specimen-title">Live Guardrail Diff</h2></div><span className={`specimen-state ${activeResult.ok ? "is-admitted" : "is-blocked"}`}>{activeResult.ok ? "ADMITTED" : "BLOCKED"}</span></div>
        <div className="specimen-toggle" role="group" aria-label="Verification candidate">
          <button type="button" aria-pressed={verificationView === "raw"} className={verificationView === "raw" ? "selected" : ""} onClick={() => setVerificationView("raw")}>Raw LLM Proposal (Unsafe)</button>
          <button type="button" aria-pressed={verificationView === "verified"} className={verificationView === "verified" ? "selected" : ""} onClick={() => setVerificationView("verified")}>Verified Candidate (Admitted)</button>
        </div>
        <div className="specimen-metrics">
          <div><span>TEXT CONTRAST</span><strong>{activeContrast}</strong><small>{Number.parseFloat(activeContrast) >= 4.5 ? "WCAG AA PASS · ≥ 4.5:1" : "WCAG AA FAIL · ≥ 4.5:1"}</small></div>
          <div><span>PRIMARY CTA</span><strong>{activeArm.collapsedIds.includes(ast.primaryCtaId) ? "MISSING" : "VISIBLE"}</strong><small>{activeArm.collapsedIds.includes(ast.primaryCtaId) ? "Required CTA collapsed" : `AST reference · ${ast.primaryCtaId}`}</small></div>
          <div><span>MOTION TIER</span><strong>{activeResult.ok ? "PASS" : "BLOCKED"}</strong><small>{activeResult.ok && activeResult.effectiveMotionTier ? activeResult.effectiveMotionTier : scene.motion}</small></div>
        </div>
        <div className="specimen-diff" aria-live="polite"><span className="intro-index">VERIFICATION OUTPUT</span>{issues.length ? <ul>{issues.map((issue, index) => <li key={`${issue.code}-${index}`}><code>{issue.code}</code><span>{issue.message}</span></li>)}</ul> : <p><code>accepted</code><span>All live AST, contrast, CTA, link, and motion checks passed.</span></p>}</div>
      </div>
    </section>

    <section className="intro-band intro-ledger" data-dyno-section="dyno-proof" data-dyno-kind="proof" aria-label="Technical specification ledger">
      <div className="intro-ledger-row"><span className="intro-index">01 // REAL-TIME BANDIT &amp; HOLDOUT</span><p>&lt; 2ms contextual Thompson sampling across 6 signals with configurable baseline holdout &amp; two-proportion z-test lift.</p></div>
      <div className="intro-ledger-row"><span className="intro-index">02 // ZERO-DEP VERIFICATION GATE</span><p>Standalone dyno-dan/guardrails validator gates every candidate for WCAG ≥ 4.5:1 contrast, visible CTA, safe links, and [data-dyno-lock] preservation.</p></div>
      <div className="intro-ledger-row"><span className="intro-index">03 // ANTI-FLICKER &amp; SIGNED GOALS</span><p>Synchronous cached sticky pre-apply prevents flash while trackGoal() + signed session tokens prevent duplicate reward inflation.</p></div>
    </section>

    <section className="intro-band intro-playground" data-dyno-section="dyno-scene" data-dyno-kind="locked-scene" data-dyno-lock="true">
      <div className="intro-playground-heading"><div><span className="intro-index">FIG. 02 / CONTEXT PLAYGROUND</span><h2>Regional palette &amp; motion budget</h2></div><span className="intro-index">LOCKED SCENE · LIVE COMPUTATION</span></div>
      <div className="intro-playground-grid">
        <div className="intro-controls"><label htmlFor="intro-region">Region</label><select id="intro-region" value={playgroundRegion} onChange={event => setManualRegion(event.target.value as Region)}>{regions.map(item => <option key={item} value={item}>{item}</option>)}</select><span className="intro-index profile-label">VISITOR PROFILE</span><div className="intro-profile-options" role="group" aria-label="Visitor profile">{profileOptions.map(item => <button key={item} type="button" aria-pressed={profile === item} className={profile === item ? "selected" : ""} onClick={() => setProfile(item)}>{profileLabels[item]}</button>)}</div></div>
        <div className="intro-live-output" aria-live="polite"><div className="intro-output-title"><span>REGIONAL PRESET</span><strong>{scene.event?.name ?? "No regional preset"}</strong><small>{scene.event ? `${scene.event.region} · ${scene.event.id} · illustrative` : playgroundRegion}</small></div><div className="intro-swatch-row" aria-label="Regional palette swatches">{(["background", "foreground", "accent", "ctaBackground"] as const).map(key => <div key={key}><i style={{ backgroundColor: scene.palette[key] }} /><span>{key === "ctaBackground" ? "CTA BG" : key.toUpperCase()}</span><code>{scene.palette[key]}</code></div>)}</div><div className="intro-output-stats"><div><span>TEXT / BACKGROUND</span><b>{ratioLabel(scene.palette.foreground, scene.palette.background)}</b></div><div><span>CTA CONTRAST</span><b>{ratioLabel(scene.palette.ctaForeground, scene.palette.ctaBackground)}</b></div><div><span>EFFECTIVE MOTION</span><b>{scene.motion}</b></div></div></div>
      </div>
    </section>

    <section className="intro-band intro-footer-cta" data-dyno-section="dyno-cta" data-dyno-kind="cta">
      <div><span className="intro-index">DYNO-DAN / READY STATE</span><h2>Ready to inspect live cohort convergence and guardrails?</h2></div><div className="intro-footer-actions"><button className="cta-button" data-dyno-cta="true" onClick={onLaunchWorkbench}>Open Live Workbench →</button><button type="button" className="intro-secondary-btn" onClick={onOpenControl}>Open Control Page</button></div>
    </section>
  </div>;
}
