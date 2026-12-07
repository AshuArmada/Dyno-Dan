import { contrastRatio } from "../guardrails";

/** Stage floor colour shared by every Lit Stage view. */
const FLOOR = "#0c0b0a";

export const ratio = (fg: string, bg: string): number => contrastRatio(fg, bg) ?? 0;

/** The Computed Ink Rule: text on a gel field is whichever of floor or white reads better, never picked by eye. */
export const inkOn = (background: string): string => ratio(FLOOR, background) >= ratio("#ffffff", background) ? FLOOR : "#ffffff";
