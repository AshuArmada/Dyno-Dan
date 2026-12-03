import type { PageAST, SectionNode } from "./ast";

export interface PageDiff {
  addedSectionIds: string[];
  removedSectionIds: string[];
  changedSectionIds: string[];
  reorderedSectionIds: string[];
  highlights: string[];
  humanReadableHighlights: string[];
}

function stableSectionValue(section: SectionNode): string {
  return JSON.stringify({ ...section, content: { ...section.content, ctas: section.content.ctas ?? [] } });
}

export function computePageDiff(previous: PageAST | null | undefined, next: PageAST): PageDiff {
  const previousSections = previous?.sections ?? [];
  const previousById = new Map(previousSections.map(section => [section.id, section]));
  const nextById = new Map(next.sections.map(section => [section.id, section]));
  const addedSectionIds = next.sections.filter(section => !previousById.has(section.id)).map(section => section.id);
  const removedSectionIds = previousSections.filter(section => !nextById.has(section.id)).map(section => section.id);
  const changedSectionIds = next.sections.filter(section => {
    const earlier = previousById.get(section.id);
    return earlier !== undefined && stableSectionValue(earlier) !== stableSectionValue(section);
  }).map(section => section.id);
  const prevCommonOrder = previousSections.filter(section => nextById.has(section.id)).map(section => section.id);
  const nextCommonOrder = next.sections.filter(section => previousById.has(section.id)).map(section => section.id);
  const reorderedSectionIds = nextCommonOrder.filter((id, index) => prevCommonOrder[index] !== id);
  const highlights = [
    ...(addedSectionIds.length ? [`Added ${addedSectionIds.join(", ")}.`] : []),
    ...(removedSectionIds.length ? [`Removed ${removedSectionIds.join(", ")}.`] : []),
    ...(changedSectionIds.length ? [`Updated ${changedSectionIds.join(", ")}.`] : []),
    ...(reorderedSectionIds.length ? [`Reordered ${reorderedSectionIds.join(", ")}.`] : []),
    ...(!previous ? ["Created the initial page build."] : []),
  ];
  return { addedSectionIds, removedSectionIds, changedSectionIds, reorderedSectionIds, highlights, humanReadableHighlights: highlights };
}
