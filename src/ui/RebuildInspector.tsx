import type { BuildSnapshot, RebuildAuditEntry, RebuildResult } from "../engine";

interface Props { snapshot?: BuildSnapshot; audit: readonly RebuildAuditEntry[]; result?: RebuildResult; onRollback: () => void }
export default function RebuildInspector({ snapshot, audit, result, onRollback }: Props) {
  const last = result?.auditEntries[result.auditEntries.length - 1];
  const status = result?.outcome ?? (snapshot ? "promoted" : "idle");
  return <section className="inspector"><div className="panel-title"><div><span className="eyebrow">REBUILD INSPECTOR</span><h2>Guardrail console</h2></div><span className={`status ${status}`}>{status}</span></div>
    <div className="metric-grid"><div><small>CURRENT BUILD</small><strong>#{snapshot?.buildNumber ?? 0}</strong></div><div><small>HEALTHY SNAPSHOT</small><strong>{snapshot?.buildId ?? "—"}</strong></div><div><small>LAST DECISION</small><strong>{last?.outcome ?? "ready"}</strong></div></div>
    {result && <div className={`decision ${result.outcome}`}><strong>{result.outcome === "promoted" ? "Candidate promoted" : "Candidate rejected and rolled back"}</strong><span>{result.reason}</span></div>}
    {snapshot && <><div className="readout"><div><span>WCAG contrast</span><b>✓ verified</b></div><div><span>Complexity budget</span><b>{snapshot.page.designTokens.density === "compact" ? "surge · 12 pts" : "normal · 24 pts"}</b></div></div><div className="diff"><div className="section-heading"><h3>Structural diff</h3><button className="quiet" onClick={onRollback}>Rollback to earlier healthy</button></div>{result?.diff.humanReadableHighlights?.length ? result.diff.humanReadableHighlights.map(item => <p key={item}>↳ {item}</p>) : <p className="muted">No changes since the current build.</p>}</div></>}
    <div className="timeline"><div className="section-heading"><h3>Audit timeline</h3><span>{audit.length} entries</span></div>{audit.length === 0 ? <p className="muted">Your first rebuild will appear here.</p> : [...audit].reverse().map(entry => <div className="timeline-row" key={entry.id}><i className={entry.outcome}></i><div><strong>Build {entry.candidateBuildId.replace("build-", "#")} · {entry.outcome}</strong><span>{entry.reason}</span><small>{new Date(entry.timestamp).toLocaleTimeString()}</small></div></div>)}</div>
  </section>;
}
