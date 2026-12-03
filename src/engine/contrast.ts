import type { HexColor } from "./ast";

export const NORMAL_TEXT_CONTRAST_THRESHOLD = 4.5;
export const LARGE_TEXT_CONTRAST_THRESHOLD = 3;

export function parseHexColor(color: string): readonly [number, number, number] | null {
  if (!/^#[\da-fA-F]{6}$/.test(color)) return null;
  return [
    Number.parseInt(color.slice(1, 3), 16),
    Number.parseInt(color.slice(3, 5), 16),
    Number.parseInt(color.slice(5, 7), 16),
  ];
}

export function linearizeSrgbChannel(channel: number): number {
  const normalized = channel / 255;
  return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(color: string | HexColor): number | null {
  const channels = parseHexColor(color);
  if (!channels) return null;
  const [red, green, blue] = channels.map(linearizeSrgbChannel);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function contrastRatio(first: string | HexColor, second: string | HexColor): number | null {
  const firstLuminance = relativeLuminance(first);
  const secondLuminance = relativeLuminance(second);
  if (firstLuminance === null || secondLuminance === null) return null;
  const lighter = Math.max(firstLuminance, secondLuminance);
  const darker = Math.min(firstLuminance, secondLuminance);
  return (lighter + 0.05) / (darker + 0.05);
}

export function meetsContrastThreshold(foreground: string | HexColor, background: string | HexColor, size: "normal" | "large" = "normal"): boolean {
  const ratio = contrastRatio(foreground, background);
  return ratio !== null && ratio >= (size === "large" ? LARGE_TEXT_CONTRAST_THRESHOLD : NORMAL_TEXT_CONTRAST_THRESHOLD);
}
