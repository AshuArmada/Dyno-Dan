import type { BanditPolicyState, MutationVariantArm } from "../engine";
import { assessContextPower, computeBaselineLiftReport } from "../engine/evolution";
import type { SDKLifecycleEvent } from "../sdk";

interface Props { arms: readonly MutationVariantArm[]; policy: BanditPolicyState; events: SDKLifecycleEvent[]; persisted: boolean; syncMode: "shared-server" | "local-fallback"; onResetPolicy: () => void; onClearStickiness: () => void }

/** What the engine has learned so far, per context bucket, plus the raw SDK event log behind it. */
export default function LearningBoard({ arms, policy, events, persisted, syncMode, onResetPolicy, onClearStickiness }: Props) {
  const lift = computeBaselineLiftReport(arms, policy);
  const rows = Object.entries(policy.contextPosteriors);
  return <section className="bench-band" id="learning" aria-labelledby="learning-title">
    <div className="band-head">
      <h2 id="learning-title">What it learned</h2>
      <p>{persisted ? `Persisted · ${arms.length} variants in the pool.` : `Not persisted yet · ${arms.length} starter variants.`} {syncMode === "shared-server" ? "Every visitor shares this learning through the policy server." : "The policy server is unreachable, so this browser keeps its own copy."}</p>
    </div>
    <div className="learning-grid">
      <div className="policy-board">
        <p className="fine">Baseline lift: {lift.summary} {lift.confident95 ? "The two-proportion test reached 95% confidence." : "The two-proportion test has not reached 95% confidence yet."}</p>
        <div className="table-scroll"><table className="data-table">
          <thead><tr><th scope="col">Context bucket</th><th scope="col">Best variant</th><th scope="col">Confidence</th><th scope="col">Conversion</th><th scope="col">α / β</th></tr></thead>
          <tbody>{rows.length ? rows.map(([key, posteriors]) => {
            const entries = Object.values(posteriors);
            const best = entries.reduce((a, b) => a.alpha / (a.alpha + a.beta) >= b.alpha / (b.alpha + b.beta) ? a : b);
            const power = assessContextPower(posteriors, { now: Date.now(), decayFactor: policy.decayFactor });
            return <tr key={key}><td><code>{key}</code></td><td><code>{best.armId}</code></td><td>{power.status}: {power.summary}</td><td>{((best.alpha / (best.alpha + best.beta)) * 100).toFixed(1)}%</td><td>{best.alpha.toFixed(1)} / {best.beta.toFixed(1)}</td></tr>;
          }) : <tr><td colSpan={5}>No context has its own evidence yet, so every visitor is served from the global priors. Record a conversion or bounce above to start one.</td></tr>}</tbody>
        </table></div>
        <div className="row-actions"><button type="button" className="house-light" onClick={onResetPolicy}>Reset policy</button><button type="button" className="house-light" onClick={onClearStickiness}>Clear session stickiness</button></div>
      </div>
      <div className="event-log" aria-labelledby="log-title">
        <h3 id="log-title">SDK event log · {events.length}</h3>
        {events.length ? <ol>{[...events].reverse().map((event, index) => <li key={`${event.timestamp}-${index}`}><code>{event.type}</code><small>{event.engagement?.sectionId ?? event.armId ?? event.reason ?? "runtime"} · {new Date(event.timestamp).toLocaleTimeString()}</small></li>)}</ol> : <p className="fine">Waiting for SDK activity. Interact with the page above.</p>}
      </div>
    </div>
  </section>;
}
