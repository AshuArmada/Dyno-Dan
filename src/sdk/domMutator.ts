import type { MutationVariantArm, TargetSiteAST, VerificationEnvironment } from "../engine";
import { verificationGate } from "../engine";
import { resolveRegionalEvent } from "../engine";

export interface ApplyVariantResult { applied: boolean; reason?: string }
interface AttributeRecord { element: HTMLElement; name: string; existed: boolean; value: string | null }
interface StyleRecord { element: HTMLElement; property: string; value: string; priority: string }
interface TextRecord { element: HTMLElement; value: string }
interface DOMState { attributes: AttributeRecord[]; styles: StyleRecord[]; text: TextRecord[] }
const states = new WeakMap<HTMLElement, DOMState>();
function recordAttribute(state: DOMState, element: HTMLElement, name: string): void { if (!state.attributes.some(item => item.element === element && item.name === name)) state.attributes.push({ element, name, existed: element.hasAttribute(name), value: element.getAttribute(name) }); }
function recordStyle(state: DOMState, element: HTMLElement, property: string): void { if (!state.styles.some(item => item.element === element && item.property === property)) state.styles.push({ element, property, value: element.style.getPropertyValue(property), priority: element.style.getPropertyPriority(property) }); }
function setAttribute(state: DOMState, element: HTMLElement, name: string, value: string): void { recordAttribute(state, element, name); element.setAttribute(name, value); }
function setStyle(state: DOMState, element: HTMLElement, property: string, value: string): void { recordStyle(state, element, property); element.style.setProperty(property, value); }
function setText(state: DOMState, element: HTMLElement, value: string): void { if (!state.text.some(item => item.element === element)) state.text.push({ element, value: element.textContent ?? "" }); element.textContent = value; }

export function applyVariantToDOM(root: HTMLElement, arm: MutationVariantArm, ast: TargetSiteAST, env: VerificationEnvironment): ApplyVariantResult {
  const verified = verificationGate.verify(ast, arm, env);
  if (!verified.accepted) return { applied: false, reason: verified.issues.map(issue => issue.message).join(" ") };
  const state = states.get(root) ?? { attributes: [], styles: [], text: [] }; states.set(root, state);
  const p = arm.themePalette;
  for (const [property, value] of [["--dyno-bg", p.background], ["--dyno-fg", p.foreground], ["--dyno-accent", p.accent], ["--dyno-cta-bg", p.ctaBackground], ["--dyno-cta-fg", p.ctaForeground], ["--dyno-density", arm.density], ["--dyno-layout", arm.layoutMode]]) setStyle(state, root, property, value);
  setAttribute(state, root, "data-dyno-layout", arm.layoutMode); setAttribute(state, root, "data-dyno-motion", verified.effectiveMotionTier ?? arm.motionTier); setAttribute(state, root, "data-dyno-cta-placement", arm.ctaPlacement); setAttribute(state, root, "data-dyno-density", arm.density);
  const regionalEvent = resolveRegionalEvent(env.context.region, Date.now(), env.localTimeZone); if (regionalEvent) {
    setAttribute(state, root, "data-dyno-region-event", regionalEvent.id ?? `${regionalEvent.region}-${regionalEvent.month}`);
    setAttribute(state, root, "data-dyno-region-event-name", regionalEvent.name);
    const eventTheme = regionalEvent.theme;
    for (const [property, value] of [["--dyno-event-bg", eventTheme.background], ["--dyno-event-fg", eventTheme.foreground], ["--dyno-event-accent", eventTheme.accent], ["--dyno-event-cta-bg", eventTheme.ctaBackground], ["--dyno-event-cta-fg", eventTheme.ctaForeground]]) setStyle(state, root, property, value);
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

export function restoreDOMState(root: HTMLElement): void { const state = states.get(root); if (!state) return; for (const record of state.text) record.element.textContent = record.value; for (const record of state.styles) { if (record.value || record.priority) record.element.style.setProperty(record.property, record.value, record.priority); else record.element.style.removeProperty(record.property); } for (const record of state.attributes) { if (record.existed) record.element.setAttribute(record.name, record.value ?? ""); else record.element.removeAttribute(record.name); } states.delete(root); }
