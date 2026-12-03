import type { TargetSiteAST } from "./siteAst";
export type StructuralChangeKind = "added" | "removed" | "moved" | "collapsed" | "content-changed" | "lock-changed";
export interface StructuralChange { kind: StructuralChangeKind; sectionId: string; fromIndex?: number; toIndex?: number; field?: string }
export interface StructuralDiff { fromVersion: number; toVersion: number; changes: StructuralChange[] }
export function diffAST(before: TargetSiteAST, after: TargetSiteAST): StructuralDiff {
  const changes: StructuralChange[] = []; const a = new Map(before.sections.map((section, index) => [section.id, { section, index }])); const b = new Map(after.sections.map((section, index) => [section.id, { section, index }]));
  for (const [id, old] of a) {
    const next = b.get(id);
    if (!next) { changes.push({ kind: "removed", sectionId: id, fromIndex: old.index }); continue; }
    if (old.index !== next.index) changes.push({ kind: "moved", sectionId: id, fromIndex: old.index, toIndex: next.index });
    if (old.section.locked !== next.section.locked) changes.push({ kind: "lock-changed", sectionId: id });
    if (old.section.heading !== next.section.heading) changes.push({ kind: "content-changed", sectionId: id, field: "heading" });
    if (old.section.text !== next.section.text) changes.push({ kind: "content-changed", sectionId: id, field: "text" });
    if (old.section.kind !== next.section.kind) changes.push({ kind: "content-changed", sectionId: id, field: "kind" });
    if (old.section.metadata?.collapsed !== true && next.section.metadata?.collapsed === true) changes.push({ kind: "collapsed", sectionId: id, field: "collapsed" });
    if (old.section.links.length !== next.section.links.length || old.section.links.some((link, i) => link.href !== next.section.links[i]?.href || link.label !== next.section.links[i]?.label)) changes.push({ kind: "content-changed", sectionId: id, field: "links" });
  }
  for (const [id, next] of b) if (!a.has(id)) changes.push({ kind: "added", sectionId: id, toIndex: next.index });
  return { fromVersion: before.version, toVersion: after.version, changes };
}
