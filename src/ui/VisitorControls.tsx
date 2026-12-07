import type { BanditContext } from "../engine";
import { COMPARISON_PERSONAS, type VisitorOrigin } from "../adapters";

interface Props { siteId: string; context: BanditContext; origin: VisitorOrigin; customHtml: string; warnings: string[]; errors: string[]; surgeMode: boolean; onSurgeMode: (surge: boolean) => void; onSite: (id: string) => void; onHtml: (html: string) => void; onContext: (context: BanditContext) => void; onNewVisit: () => void; onDetect: () => void; }

const SITES = [["cloud-saas", "Cloud SaaS"], ["online-store", "Online Store"], ["motion-studio", "Motion & Parallax Studio"], ["custom-html", "Custom HTML"]] as const;
const PERSONAS = [["userA", "User A · RU desktop"], ["userB", "User B · IN mobile"], ["userC", "User C · returning"]] as const;
const FIELDS = [
  { key: "region", label: "Region", options: [["RU", "RU"], ["IN", "IN"], ["US", "US"], ["DE", "DE"], ["JP", "JP"]] },
  { key: "device", label: "Device", options: [["desktop", "Desktop"], ["mobile", "Phone"]] },
  { key: "timeBucket", label: "Time of day", options: [["day", "Day"], ["night", "Night"]] },
  { key: "visitorType", label: "Visitor", options: [["new", "New"], ["returning", "Returning"]] },
  { key: "network", label: "Network", options: [["fast", "Fast"], ["slow", "Slow 3G"]] },
] as const;

export default function VisitorControls({ siteId, context, origin, customHtml, warnings, errors, surgeMode, onSurgeMode, onSite, onHtml, onContext, onNewVisit, onDetect }: Props) {
  const update = <K extends keyof BanditContext>(key: K, value: BanditContext[K]) => onContext({ ...context, [key]: value });
  const samePersona = (id: (typeof PERSONAS)[number][0]) => (Object.keys(COMPARISON_PERSONAS[id]) as Array<keyof BanditContext>).every(key => COMPARISON_PERSONAS[id][key] === context[key]);
  return <section className="rail-block" aria-labelledby="visitor-title">
    <h2 id="visitor-title">Visitor</h2>
    <fieldset className="toggle-row"><legend>Target site</legend>{SITES.map(([id, label]) => <button type="button" aria-pressed={siteId === id} key={id} onClick={() => onSite(id)}>{label}</button>)}</fieldset>
    {siteId === "custom-html" && <div className="custom-editor"><label htmlFor="custom-html">Safe HTML editor</label><textarea id="custom-html" value={customHtml} onChange={event => onHtml(event.target.value)} spellCheck={false} />{(errors.length > 0 || warnings.length > 0) && <ul className="parse-messages">{errors.map(error => <li className="is-error" key={error}>Error: {error}</li>)}{warnings.map(warning => <li key={warning}>Note: {warning}</li>)}</ul>}</div>}
    <fieldset className="toggle-row"><legend>Personas</legend>{PERSONAS.map(([id, label]) => <button type="button" aria-pressed={samePersona(id)} key={id} onClick={() => onContext(COMPARISON_PERSONAS[id])}>{label}</button>)}</fieldset>
    <div className="field-grid">
      {FIELDS.map(field => <label key={field.key}>{field.label}<select value={context[field.key]} onChange={event => update(field.key, event.target.value as never)}>{field.options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>)}
      <label>Reduced motion<select value={String(context.reducedMotionPref)} onChange={event => update("reducedMotionPref", event.target.value === "true")}><option value="false">Off</option><option value="true">On</option></select></label>
      <label>Traffic surge<select value={String(surgeMode)} onChange={event => onSurgeMode(event.target.value === "true")}><option value="false">Off</option><option value="true">On</option></select></label>
    </div>
    <div className="row-actions"><button type="button" className="house-light" onClick={onNewVisit}>New visit</button><button type="button" className="house-light" onClick={onDetect}>Detect my location</button></div>
    <p className="fine">Detected {origin.countryCode} · {origin.timeZone} · {origin.locale}{origin.city ? ` · ${origin.city}` : ""} ({origin.source}). Detect my location sends your IP address to ipwho.is.</p>
  </section>;
}
