import type { MutationVariantArm, TargetSiteAST, VerificationEnvironment } from "../engine";
import { verificationGate } from "../engine";
import { resolveRegionalEvent } from "../engine";

export interface ApplyVariantResult { applied: boolean; reason?: string }
interface AttributeRecord { element: HTMLElement; name: string; existed: boolean; value: string | null }
interface StyleRecord { element: HTMLElement; property: string; value: string; priority: string }
interface TextRecord { element: HTMLElement; value: string }
interface DOMState { attributes: AttributeRecord[]; styles: StyleRecord[]; text: TextRecord[]; insertedNodes: HTMLElement[] }
const states = new WeakMap<HTMLElement, DOMState>();
function recordAttribute(state: DOMState, element: HTMLElement, name: string): void { if (!state.attributes.some(item => item.element === element && item.name === name)) state.attributes.push({ element, name, existed: element.hasAttribute(name), value: element.getAttribute(name) }); }
function recordStyle(state: DOMState, element: HTMLElement, property: string): void { if (!state.styles.some(item => item.element === element && item.property === property)) state.styles.push({ element, property, value: element.style.getPropertyValue(property), priority: element.style.getPropertyPriority(property) }); }
function setAttribute(state: DOMState, element: HTMLElement, name: string, value: string): void { recordAttribute(state, element, name); element.setAttribute(name, value); }
function setStyle(state: DOMState, element: HTMLElement, property: string, value: string): void { recordStyle(state, element, property); element.style.setProperty(property, value); }
function setText(state: DOMState, element: HTMLElement, value: string): void { if (!state.text.some(item => item.element === element)) state.text.push({ element, value: element.textContent ?? "" }); element.textContent = value; }

export function applyVariantToDOM(root: HTMLElement, arm: MutationVariantArm, ast: TargetSiteAST, env: VerificationEnvironment): ApplyVariantResult {
  const verified = verificationGate.verify(ast, arm, env);
  if (!verified.accepted) return { applied: false, reason: verified.issues.map(issue => issue.message).join(" ") };
  const state = states.get(root) ?? { attributes: [], styles: [], text: [], insertedNodes: [] }; states.set(root, state);
  const nowMs = env.simulatedNow ?? Date.now();
  const p = arm.themePalette;
  for (const [property, value] of [["--dyno-bg", p.background], ["--dyno-fg", p.foreground], ["--dyno-accent", p.accent], ["--dyno-cta-bg", p.ctaBackground], ["--dyno-cta-fg", p.ctaForeground], ["--dyno-density", arm.density], ["--dyno-layout", arm.layoutMode]]) setStyle(state, root, property, value);
  setAttribute(state, root, "data-dyno-layout", arm.layoutMode); setAttribute(state, root, "data-dyno-motion", verified.effectiveMotionTier ?? arm.motionTier); setAttribute(state, root, "data-dyno-cta-placement", arm.ctaPlacement); setAttribute(state, root, "data-dyno-density", arm.density);
  const regionalEvent = resolveRegionalEvent(env.context.region, nowMs, env.localTimeZone); if (regionalEvent) {
    setAttribute(state, root, "data-dyno-region-event", regionalEvent.id ?? `${regionalEvent.region}-${regionalEvent.month}`);
    setAttribute(state, root, "data-dyno-region-event-name", regionalEvent.name);
    const eventTheme = regionalEvent.theme;
    for (const [property, value] of [["--dyno-event-bg", eventTheme.background], ["--dyno-event-fg", eventTheme.foreground], ["--dyno-event-accent", eventTheme.accent], ["--dyno-event-cta-bg", eventTheme.ctaBackground], ["--dyno-event-cta-fg", eventTheme.ctaForeground]]) setStyle(state, root, property, value);
    const slot = root.querySelector<HTMLElement>("[data-dyno-festival-slot]");
    if (slot && !slot.querySelector("[data-dyno-festival-card]")) {
      const card = document.createElement("section"); card.setAttribute("data-dyno-festival-card", "true"); card.setAttribute("data-dyno-motif", regionalEvent.motif); card.setAttribute("data-dyno-motion", verified.effectiveMotionTier ?? arm.motionTier);
      card.style.cssText = "display:flex;align-items:center;gap:12px;padding:14px 16px;border:1px solid var(--dyno-event-accent,var(--dyno-accent));border-radius:12px;background:var(--dyno-event-bg,var(--dyno-bg));color:var(--dyno-event-fg,var(--dyno-fg));box-shadow:0 2px 8px rgb(0 0 0 / 8%);transition:opacity 160ms ease,transform 160ms ease";
      if (verified.effectiveMotionTier === "static-lite") card.style.transition = "none";
      const icon = document.createElement("span"); icon.setAttribute("aria-hidden", "true"); icon.style.cssText = "display:grid;place-items:center;width:36px;height:36px;flex:none;color:var(--dyno-event-accent)";
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.setAttribute("viewBox", "0 0 40 40"); svg.setAttribute("width", "32"); svg.setAttribute("height", "32"); svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor"); svg.setAttribute("stroke-width", "1.5"); svg.setAttribute("stroke-linecap", "round"); svg.setAttribute("stroke-linejoin", "round");
      const paths: Record<string, string[]> = { diya: ["M8 25h24c-2 6-6 9-12 9S10 31 8 25Z", "M14 21c2-2 3-5 2-8 4 2 5 5 4 8", "M23 21c-1-3 0-6 3-9 0 4 1 6 3 9"], sakura: ["M20 7c3 4 3 6 0 8-3-2-3-4 0-8Z", "M33 17c-3 4-5 5-8 2 1-4 4-5 8-2Z", "M28 31c-5-1-7-2-6-6 4-1 6 1 6 6Z", "M12 31c0-5 1-7 5-7 2 4 0 6-5 7Z", "M7 17c4-3 6-3 8 0-2 4-4 3-8 0Z", "M20 14v12"], frost: ["M20 6v28", "M8 13l24 14", "M8 27l24-14", "M16 10l4 4 4-4", "M16 30l4-4 4 4"], lantern: ["M14 10h12l3 5v15H11V15l3-5Z", "M14 10c0-4 12-4 12 0", "M20 15v10", "M17 34h6"], market: ["M9 17h22l-2 17H11L9 17Z", "M8 17l3-9h18l3 9", "M15 17v17", "M24 17v17"], sun: ["M20 11a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z", "M20 4v3", "M20 33v3", "M4 20h3", "M33 20h3", "M9 9l2 2", "M29 29l2 2", "M31 9l-2 2", "M11 29l-2 2"] };
      for (const d of paths[regionalEvent.motif]) { const path = document.createElementNS("http://www.w3.org/2000/svg", "path"); path.setAttribute("d", d); svg.appendChild(path); } icon.appendChild(svg);
      const copy = document.createElement("div"); const title = document.createElement("strong"); title.textContent = regionalEvent.name; title.style.cssText = "display:block;font-size:15px;line-height:1.35"; const detail = document.createElement("span"); detail.textContent = regionalEvent.callout; detail.style.cssText = "display:block;margin-top:3px;font-size:13px;line-height:1.45;opacity:.92"; copy.append(title, detail); card.append(icon, copy); slot.appendChild(card); state.insertedNodes.push(card);
    }
  }
  const firstSection = root.querySelector<HTMLElement>("[data-dyno-section]");
  const host = firstSection?.parentElement ?? root;
  if (!host.matches("[data-dyno-lock], form, canvas, video")) {
    const display = getComputedStyle(host).display || host.style.display;
    if (!["flex", "inline-flex", "grid", "inline-grid"].includes(display)) {
      setStyle(state, host, "display", "flex");
      setStyle(state, host, "flex-direction", "column");
    }
  }
  const order = new Map(arm.sectionOrder.map((id, index) => [id, index]));
  for (const section of ast.sections) {
    if (section.locked || section.kind === "locked-scene") continue;
    const selectorId = section.id.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    const nodes = root.querySelectorAll<HTMLElement>(`[data-dyno-section="${selectorId}"]`);
    for (const node of nodes) { setAttribute(state, node, "data-dyno-motion", verified.effectiveMotionTier ?? arm.motionTier); setAttribute(state, node, "data-dyno-cta-placement", arm.ctaPlacement); if (order.has(section.id)) { recordStyle(state, node, "order"); node.style.order = String(order.get(section.id)); } if (arm.collapsedIds.includes(section.id) && section.kind !== "cta" && !section.required) { setAttribute(state, node, "data-dyno-collapsed", "true"); setStyle(state, node, "display", "none"); } }
  }
  const firstSectionIndex = Array.from(host.children).findIndex(item => item instanceof HTMLElement && item.hasAttribute("data-dyno-section"));
  for (const [index, sibling] of Array.from(host.children).entries()) {
    if (!(sibling instanceof HTMLElement) || sibling.hasAttribute("data-dyno-section") || sibling.hasAttribute("data-dyno-lock")) continue;
    setStyle(state, sibling, "order", String(index < firstSectionIndex ? -1 : ast.sections.length + 1));
  }
  for (const [key, value] of Object.entries(arm.copyOverrides ?? {})) { const dot = key.lastIndexOf("."); const sectionId = key.slice(0, dot); const field = key.slice(dot + 1); if (field !== "heading" && field !== "text") continue; const section = ast.sections.find(item => item.id === sectionId); if (!section || section.locked || section.kind === "locked-scene") continue; const escapedId = sectionId.replace(/\\/g, "\\\\").replace(/"/g, '\\"'); const sectionEl = root.querySelector<HTMLElement>(`[data-dyno-section="${escapedId}"]`); const node = sectionEl?.querySelector<HTMLElement>(field === "heading" ? "h1,h2,h3,h4,h5,h6" : "p") ?? null; if (node) setText(state, node, value); }
  return { applied: true };
}

export function restoreDOMState(root: HTMLElement): void { const state = states.get(root); if (!state) return; for (const node of state.insertedNodes) node.remove(); for (const record of state.text) record.element.textContent = record.value; for (const record of state.styles) { if (record.value || record.priority) record.element.style.setProperty(record.property, record.value, record.priority); else record.element.style.removeProperty(record.property); } for (const record of state.attributes) { if (record.existed) record.element.setAttribute(record.name, record.value ?? ""); else record.element.removeAttribute(record.name); } states.delete(root); }
