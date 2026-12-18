import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import type { BanditPolicyState, MutationVariantArm } from "../engine";

interface Props { arms?: readonly MutationVariantArm[]; policy?: BanditPolicyState; children?: ReactNode; staticLite?: boolean }
interface CurveArm { id: string; alpha: number; beta: number; preview: boolean; isBaseline?: boolean }

const STARTERS: readonly CurveArm[] = [
  { id: "Baseline", alpha: 5, beta: 15, preview: true, isBaseline: true },
  { id: "Variant A", alpha: 8, beta: 12, preview: true },
  { id: "Variant B", alpha: 4, beta: 8, preview: true },
  { id: "Variant C", alpha: 3, beta: 9, preview: true },
];
const STROKE_DASHES = ["none", "8 4", "3 4", "10 3 2 3"] as const;

function logGamma(z: number): number {
  const c = [676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406, 12.507343278686905, -0.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - logGamma(1 - z);
  let x = 0.9999999999998099; const q = z - 1;
  c.forEach((v, i) => { x += v / (q + i + 1); });
  const t = q + c.length - 0.5;
  return 0.9189385332046727 + (q + 0.5) * Math.log(t) - t + Math.log(x);
}
function betaDensity(x: number, a: number, b: number): number {
  const safeX = Math.min(1 - 1e-6, Math.max(1e-6, x));
  const log = (a - 1) * Math.log(safeX) + (b - 1) * Math.log1p(-safeX) - (logGamma(a) + logGamma(b) - logGamma(a + b));
  return Math.min(30, Math.exp(Math.max(-40, Math.min(20, log))));
}
function curvePath(a: number, b: number, maxY: number): string {
  return Array.from({ length: 81 }, (_, i) => {
    const x = 0.01 + i * 0.98 / 80; const y = betaDensity(x, a, b);
    return `${i ? "L" : "M"}${(48 + x * 400).toFixed(1)},${(154 - Math.min(1, y / maxY) * 120).toFixed(1)}`;
  }).join(" ");
}
function betaSample(alpha: number, beta: number): number {
  // Small, local demo approximation: inverse CDF via a bounded grid and fresh local randomness.
  const target = Math.random(); let sum = 0; const values = Array.from({ length: 120 }, (_, i) => betaDensity((i + 0.5) / 120, alpha, beta));
  const total = values.reduce((a, b) => a + b, 0); const point = target * total;
  for (let i = 0; i < values.length; i++) { sum += values[i]; if (sum >= point) return (i + Math.random()) / values.length; }
  return 0.5;
}

export default function LearningStage({ arms, policy, children, staticLite = false }: Props) {
  const baselineArmId = arms?.[0]?.id;
  const recorded = useMemo<CurveArm[]>(() => {
    const validArms = arms?.length ? arms : [];
    if (!validArms.length) return [];
    const pulls = validArms.map(arm => {
      const posterior = policy?.globalPriors[arm.id];
      return { id: arm.id, alpha: posterior?.alpha ?? 1, beta: posterior?.beta ?? 1, preview: !posterior || posterior.alpha + posterior.beta <= 2, isBaseline: arm.id === baselineArmId };
    });
    const used = pulls.filter(arm => arm.alpha + arm.beta > 2);
    if (!used.length) return [];
    const baseline = pulls.find(arm => arm.id === baselineArmId);
    const topOthers = used.filter(arm => arm.id !== baselineArmId).sort((a, b) => (b.alpha + b.beta) - (a.alpha + a.beta)).slice(0, baseline ? 3 : 4);
    return baseline ? [baseline, ...topOthers] : topOthers;
  }, [arms, baselineArmId, policy]);

  const [demoArms, setDemoArms] = useState<CurveArm[]>([]);
  const [draws, setDraws] = useState<{ id: string; score: number }[]>([]);
  const [outcome, setOutcome] = useState<"conversion" | "bounce">();
  const [visits, setVisits] = useState(0);
  const [wins, setWins] = useState<Record<string, number>>({});

  const curves = demoArms.length ? demoArms : (recorded.length ? recorded : [...STARTERS]);
  const baseline = curves.find(arm => arm.isBaseline) ?? curves[0];
  const leader = [...curves].sort((a, b) => (b.alpha / (b.alpha + b.beta)) - (a.alpha / (a.alpha + a.beta)))[0];
  const delta = ((leader.alpha / (leader.alpha + leader.beta)) - (baseline.alpha / (baseline.alpha + baseline.beta))) * 100;
  const maxY = Math.max(1, ...curves.flatMap(arm => [0.2, 0.35, 0.5, 0.65, 0.8].map(x => betaDensity(x, arm.alpha, arm.beta))));
  const lastWinner = draws.length ? draws.reduce((a, b) => b.score > a.score ? b : a) : undefined;

  const draw = (count = 1) => {
    let next = [...(demoArms.length ? demoArms : curves.map(arm => ({ ...arm })))];
    let sampleReadout: { id: string; score: number }[] = [];
    const winCounts: Record<string, number> = {};
    for (let i = 0; i < count; i++) {
      const sampled = next.map(arm => ({ id: arm.id, score: betaSample(arm.alpha, arm.beta) }));
      const winner = sampled.reduce((a, b) => b.score > a.score ? b : a);
      const success = Math.random() < winner.score;
      setOutcome(success ? "conversion" : "bounce");
      next = next.map(arm => arm.id === winner.id ? { ...arm, alpha: arm.alpha + (success ? 1 : 0), beta: arm.beta + (success ? 0 : 1), preview: false } : arm);
      sampleReadout = sampled; winCounts[winner.id] = (winCounts[winner.id] ?? 0) + 1;
    }
    setDemoArms(next); setDraws(sampleReadout); setVisits(value => value + count); setWins(current => ({ ...current, ...Object.fromEntries(Object.entries(winCounts).map(([id, n]) => [id, (current[id] ?? 0) + n])) }));
  };
  const reset = () => { setDemoArms([]); setDraws([]); setOutcome(undefined); setVisits(0); setWins({}); };
  const motionClass = staticLite ? " is-static-lite" : "";
  const strokeFor = (armId: string, index: number) => ({
    stroke: armId === leader.id ? "var(--gel)" : index % 2 === 1 ? "var(--paper)" : "var(--paper-dim)",
    dash: STROKE_DASHES[index % STROKE_DASHES.length],
  });

  return <section className={`learning-stage${motionClass}`} aria-labelledby="explainer-title">
    <div className="strip-head"><h2 id="explainer-title">How it learns: Contextual Thompson Sampling &amp; Δ</h2><p>Each visit draws one sample from every variant’s Beta curve. The highest sample wins, and the outcome shifts that curve.</p></div>
    <article className="learning-panel curve-panel">
      <header><div><h3>Beta curve race</h3><p>One draw per variant; the leading curve uses the live regional accent, and the others use distinct line styles.</p></div><span className="preview-tag">{recorded.length ? "Live posteriors" : "Preview curves"}</span></header>
      <svg className="beta-chart" viewBox="0 0 480 180" role="img" aria-label="Beta probability density curves for baseline and leading variants">
        <path className="chart-grid" d="M48 34H448M48 74H448M48 114H448M48 154H448M48 34V154" />
        <path className="chart-axis" d="M48 154H448" />
        <text x="48" y="172">0%</text>
        <text x="238" y="172">conversion probability</text>
        <text x="420" y="172">100%</text>
        {curves.map((arm, i) => {
          const style = strokeFor(arm.id, i);
          return <path key={arm.id} className={`beta-curve${draws.some(sample => sample.id === arm.id) ? " has-draw" : ""}`} d={curvePath(arm.alpha, arm.beta, maxY)} strokeDasharray={style.dash === "none" ? undefined : style.dash} style={{ "--curve": style.stroke } as CSSProperties} />;
        })}
        {draws.map((sample, i) => {
          const isWinner = lastWinner?.id === sample.id;
          return <circle key={sample.id} className="sample-dot" cx={48 + sample.score * 400} cy={155 - (i % 2) * 9} r="5" style={{ "--curve": isWinner ? "var(--gel)" : "var(--paper)" } as CSSProperties}><title>{sample.id}: sample {Math.round(sample.score * 100)}%</title></circle>;
        })}
      </svg>
      <ul className="curve-legend">{curves.map((arm, i) => {
        const style = strokeFor(arm.id, i);
        return <li key={arm.id}><i style={{ borderTopColor: style.stroke, borderTopStyle: style.dash === "none" ? "solid" : style.dash.startsWith("3") ? "dotted" : "dashed" }} /> <b>{arm.id}{arm.isBaseline ? " (baseline)" : ""}</b><span>α {arm.alpha.toFixed(0)} · β {arm.beta.toFixed(0)}</span><small>{draws.length ? `wins ${wins[arm.id] ?? 0}` : `${(arm.alpha / (arm.alpha + arm.beta) * 100).toFixed(0)}% mean`}</small></li>;
      })}</ul>
      <div className="delta-readout">
        <div><span>Demo visits</span><strong aria-live="polite">{visits}</strong></div>
        <div><span>Last draw · outcome</span><strong aria-live="polite">{lastWinner ? `${lastWinner.id} · ${outcome === "conversion" ? "+1 conversion" : "0 bounce"}` : "Ready"}</strong></div>
        <div><span>Δ vs {baseline.id}</span><strong className={delta >= 0 ? "is-positive" : ""} aria-live="polite">{delta >= 0 ? "+" : ""}{delta.toFixed(1)} pp</strong></div>
      </div>
      <div className="delta-track" aria-label={`Demo delta ${delta.toFixed(1)} percentage points`}><span style={{ width: `${Math.min(100, Math.max(0, 50 + delta * 2))}%` }} /></div>
      <div className="learning-actions">
        <button type="button" onClick={() => draw()}>Draw 1 sample</button>
        <button type="button" onClick={() => draw(5)}>Run 5-visit demo</button>
        <button type="button" className="quiet-button" onClick={reset}>Reset demo</button>
      </div>
      <p className="local-note">{visits ? `Demo only · last winning draw: ${lastWinner?.id ?? "none"}; ${wins[leader.id] ?? 0} leader wins.` : "Sandbox preview only. Demo samples change local component state; live evidence below stays untouched."}</p>
    </article>
    {children}
  </section>;
}
