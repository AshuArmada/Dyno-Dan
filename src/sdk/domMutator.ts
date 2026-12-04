import type { MutationVariantArm, TargetSiteAST, VerificationEnvironment } from "../engine";
import { verificationGate } from "../engine";

export interface ApplyVariantResult { applied: boolean; reason?: string }
interface AttributeRecord { element: HTMLElement; name: string; existed: boolean; value: string | null }
interface StyleRecord { element: HTMLElement; property: string; value: string; priority: string }
interface DOMState { attributes: AttributeRecord[]; styles: StyleRecord[] }
const states = new WeakMap<HTMLElement, DOMState>();
function recordAttribute(state: DOMState, element: HTMLElement, name: string): void { if (!state.attributes.some(item => item.element === element && item.name === name)) state.attributes.push({ element, name, existed: element.hasAttribute(name), value: element.getAttribute(name) }); }
function recordStyle(state: DOMState, element: HTMLElement, property: string): void { if (!state.styles.some(item => item.element === element && item.property === property)) state.styles.push({ element, property, value: element.style.getPropertyValue(property), priority: element.style.getPropertyPriority(property) }); }
function setAttribute(state: DOMState, element: HTMLElement, name: string, value: string): void { recordAttribute(state, element, name); element.setAttribute(name, value); }
function setStyle(state: DOMState, element: HTMLElement, property: string, value: string): void { recordStyle(state, element, property); element.style.setProperty(property, value); }

export function applyVariantToDOM(root: HTMLElement, arm: MutationVariantArm, ast: TargetSiteAST, env: VerificationEnvironment): ApplyVariantResult {
  const verified = verificationGate.verify(ast, arm, env);
  if (!verified.accepted) return { applied: false, reason: verified.issues.map(issue => issue.message).join(" ") };
  const state = states.get(root) ?? { attributes: [], styles: [] }; states.set(root, state);
  const p = arm.themePalette;
  for (const [property, value] of [["--dyno-bg", p.background], ["--dyno-fg", p.foreground], ["--dyno-accent", p.accent], ["--dyno-cta-bg", p.ctaBackground], ["--dyno-cta-fg", p.ctaForeground], ["--dyno-density", arm.density], ["--dyno-layout", arm.layoutMode]]) setStyle(state, root, property, value);
  setAttribute(state, root, "data-dyno-layout", arm.layoutMode); setAttribute(state, root, "data-dyno-motion", verified.effectiveMotionTier ?? arm.motionTier); setAttribute(state, root, "data-dyno-cta-placement", arm.ctaPlacement);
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
    for (const node of nodes) { setAttribute(state, node, "data-dyno-motion", verified.effectiveMotionTier ?? arm.motionTier); setAttribute(state, node, "data-dyno-cta-placement", arm.ctaPlacement); if (order.has(section.id)) { recordStyle(state, node, "order"); node.style.order = String(order.get(section.id)); } }
  }
  return { applied: true };
}

export function restoreDOMState(root: HTMLElement): void { const state = states.get(root); if (!state) return; for (const record of state.styles) { if (record.value || record.priority) record.element.style.setProperty(record.property, record.value, record.priority); else record.element.style.removeProperty(record.property); } for (const record of state.attributes) { if (record.existed) record.element.setAttribute(record.name, record.value ?? ""); else record.element.removeAttribute(record.name); } states.delete(root); }
