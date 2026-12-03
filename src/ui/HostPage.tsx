import { useState } from "react";
import type { BuildSnapshot, SectionNode } from "../engine";

interface HostPageProps { snapshot?: BuildSnapshot }

export default function HostPage({ snapshot }: HostPageProps) {
  const [feedback, setFeedback] = useState("");
  if (!snapshot) return <section className="host empty"><span className="eyebrow">LIVE HOST</span><h2>Preparing the adaptive portal…</h2></section>;
  const { page, signals } = snapshot;
  const strings = page.localization.strings;
  const temperature = new Intl.NumberFormat(page.localization.locale, { style: "unit", unit: page.localization.temperatureUnit === "fahrenheit" ? "fahrenheit" : "celsius", maximumFractionDigits: 1 }).format(page.localization.temperatureUnit === "fahrenheit" ? signals.regional.weather.temperatureC * 9 / 5 + 32 : signals.regional.weather.temperatureC);
  const money = new Intl.NumberFormat(page.localization.locale, { style: "currency", currency: page.localization.currency, maximumFractionDigits: 0 }).format(89);
  const renderSection = (section: SectionNode) => {
    const heading = strings[section.content.headingKey] ?? section.content.headingKey;
    const body = section.content.bodyKey ? strings[section.content.bodyKey] : undefined;
    const isPrimary = section.id === "primary-cta" || section.kind === "ticket-inventory";
    return <article key={section.id} className={`host-card ${section.visibility} ${isPrimary ? "featured" : ""}`}>
      <div className="card-meta"><span>{section.slot}</span><span>{section.visibility}</span></div>
      <h3>{heading}</h3>{body && <p>{body}</p>}
      {section.id === "hero" && <p className="hero-detail">{page.eventType.replaceAll("-", " ")} · {page.localization.timeZone}</p>}
      {section.id === "tickets" && <p className="price">From {money}</p>}
      {section.id === "weather" && <p className="weather-line">{temperature} · {signals.regional.weather.precipitationProbabilityPercent}% rain chance</p>}
      {section.content.ctas?.map(cta => <button className="cta" key={cta.id} onClick={() => { if (cta.href.startsWith("/")) setFeedback(`${strings[cta.labelKey] ?? "Action"} is ready — safe same-origin action acknowledged.`); }}>{strings[cta.labelKey] ?? cta.labelKey}</button>)}
    </article>;
  };
  return <section className="host" style={{ "--page-bg": page.designTokens.pageBackground, "--surface": page.designTokens.surfaceBackground, "--ink": page.designTokens.primaryText, "--muted": page.designTokens.secondaryText, "--action": page.designTokens.primaryActionBackground, "--action-ink": page.designTokens.primaryActionText } as React.CSSProperties}>
    <header className="host-header"><div><span className="eyebrow">LIVE HOST · BUILD {snapshot.buildNumber}</span><h2>PulseMorph Festival</h2></div><div className="weather-badge">{temperature}<small>{signals.regional.source === "live" ? "LIVE WEATHER" : "OFFLINE FALLBACK"}</small></div></header>
    <div className="host-context"><span>{page.localization.locale}</span><span>{page.localization.currency}</span><span>{signals.regional.localTime}</span></div>
    <div className="host-grid">{page.sections.filter(section => section.visibility !== "hidden").map(renderSection)}</div>
    {feedback && <div className="toast" role="status">{feedback}<button onClick={() => setFeedback("")}>×</button></div>}
  </section>;
}
