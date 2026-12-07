export type FaultKind = "contrast" | "cta" | "link" | "motion";
export interface FaultResult { accepted: boolean; codes: string[] }

const FAULTS: Array<{ id: FaultKind; label: string }> = [
  { id: "contrast", label: "Break contrast" },
  { id: "cta", label: "Remove main button" },
  { id: "link", label: "Inject unsafe link" },
  { id: "motion", label: "Ignore reduced motion" },
];

interface Props { results: Partial<Record<FaultKind, FaultResult>>; onFault: (fault: FaultKind) => void }

/** Sends deliberately broken variants to the Verification Gate and shows each verdict next to its button. */
export default function GuardrailLab({ results, onFault }: Props) {
  return <section className="rail-block" aria-labelledby="lab-title">
    <h2 id="lab-title">Try to break it</h2>
    <p className="fine">Each button sends a deliberately broken copy of the current variant to the safety gate. Nothing here reaches the page.</p>
    <ul className="fault-list">
      {FAULTS.map(fault => { const result = results[fault.id]; return <li key={fault.id} className={result ? (result.accepted ? "is-admitted" : "is-blocked") : undefined}>
        <button type="button" className="house-light" onClick={() => onFault(fault.id)}>{fault.label}</button>
        <span aria-live="polite">{result ? <><b>{result.accepted ? "Admitted" : "Blocked"}</b>{result.codes.length ? <> · <code>{result.codes.join(", ")}</code></> : null}</> : "Not tried yet"}</span>
      </li>; })}
    </ul>
  </section>;
}
