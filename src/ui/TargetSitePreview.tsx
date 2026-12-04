import { useEffect, useMemo, useRef, useState } from "react";
import { compileMutatedAST, resolveRegionalEvent, type BanditContext, type MutationVariantArm, type TargetSiteAST } from "../engine";
import { createDynoSDK, type SDKLifecycleEvent } from "../sdk";

interface Props { ast: TargetSiteAST; arm: MutationVariantArm; context: BanditContext; onReward: (reward: 0 | 1) => void; onSDKEvent?: (event: SDKLifecycleEvent) => void; surgeMode?: boolean; timeZone?: string; }

export default function TargetSitePreview({ ast, arm, context, onReward, onSDKEvent, surgeMode = false, timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [feedback, setFeedback] = useState("");
  const environment = useMemo(() => ({ context, prefersReducedMotion: context.reducedMotionPref, performanceTier: "standard" as const, surgeMode, localTimeZone: timeZone }), [context, surgeMode, timeZone]);
  const compiled = useMemo(() => compileMutatedAST(ast, arm, environment), [ast, arm, environment]);
  const regionalEvent = useMemo(() => resolveRegionalEvent(context.region, Date.now(), timeZone), [context.region, timeZone]);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const sdk = createDynoSDK({ root, ast, environment, onEvent: onSDKEvent });
    sdk.applyVariant(arm);
    sdk.startTracking();
    return () => { sdk.stop(); };
  }, [ast, arm, context, onSDKEvent]);
  const clickCta = () => { onReward(1); setFeedback("Primary CTA engaged · posterior updated"); };
  return <section className="preview-shell">
    <div className="preview-topline"><div><span className="eyebrow">LIVE TARGET PREVIEW</span><h2>{ast.title}</h2></div><span className="arm-badge">{arm.id}</span></div>
    <div ref={rootRef} className={`site-preview density-${arm.density} layout-${arm.layoutMode}`}>
      {regionalEvent && <div className="regional-event-banner" data-dyno-region-event={regionalEvent.id}><span className="regional-badge">REGIONAL PRESET · ILLUSTRATIVE</span><strong>{regionalEvent.name}</strong><span>shown in {timeZone}</span></div>}
      {compiled.sections.map(section => {
        const collapsed = arm.collapsedIds.includes(section.id);
        const heading = arm.copyOverrides?.[`${section.id}.heading`] ?? section.heading;
        const text = arm.copyOverrides?.[`${section.id}.text`] ?? section.text;
        const isCta = section.id === ast.primaryCtaId;
        const locked = section.locked || section.kind === "locked-scene";
        return <article key={locked ? `locked-${section.id}` : section.id} data-dyno-section={section.id} data-dyno-lock={locked ? "true" : undefined} className={`site-section kind-${section.kind} ${collapsed ? "is-collapsed" : ""} ${locked ? "is-locked" : ""}`}>
          <div className="section-kicker">{section.kind}{locked ? " · protected" : ""}</div>
          {heading && <h3>{heading}</h3>}
          {collapsed ? <p className="collapsed-summary">Summary · {text ?? "Details available on expansion."}</p> : <>{text && <p>{text}</p>}{section.links.length > 0 && <div className="safe-links">{section.links.map(link => <a key={`${section.id}-${link.href}`} href={link.href}>{link.label}</a>)}</div>}</>}
          {locked && <div className={`scene-treatment motion-${arm.motionTier}`} aria-label="Protected heavy scene"><span className="scene-orb" /><span>{arm.motionTier === "full-parallax" ? "Multi-layer parallax scene" : arm.motionTier === "reduced-motion" ? "Subtle motion scene" : "Static lightweight poster"}</span></div>}
          {isCta && <button className={`primary-cta cta-${arm.ctaPlacement}`} data-dyno-cta="true" onClick={clickCta}>{section.links[0]?.label ?? "Get started"}</button>}
        </article>;
      })}
    </div>
    <div className="preview-actions"><button onClick={clickCta}>Simulate Conversion (+1)</button><button onClick={() => { onReward(0); setFeedback("Bounce recorded · bandit received 0 reward"); }}>Simulate Bounce (0)</button>{feedback && <span role="status">{feedback}</span>}</div>
  </section>;
}
