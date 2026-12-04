export function parseHexColor(color: string): [number, number, number] | null {
  const value = color.trim().replace(/^#/, "");
  if (/^[\da-f]{3}$/i.test(value)) return [...value].map(c => parseInt(c + c, 16)) as [number, number, number];
  if (/^[\da-f]{6}$/i.test(value)) return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
  if (/^[\da-f]{8}$/i.test(value)) return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
  return null;
}
export function linearizeSrgbChannel(channel: number): number {
  const srgb = Math.min(255, Math.max(0, channel)) / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}
export function relativeLuminance(color: string): number | null {
  const rgb = parseHexColor(color); if (!rgb) return null;
  return 0.2126 * linearizeSrgbChannel(rgb[0]) + 0.7152 * linearizeSrgbChannel(rgb[1]) + 0.0722 * linearizeSrgbChannel(rgb[2]);
}
export function contrastRatio(foreground: string, background: string): number | null {
  const fg = parseHexColor(foreground); const bg = parseHexColor(background);
  if (!fg || !bg) return null;
  const alpha = (color: string) => { const value = color.trim().replace(/^#/, ""); return value.length === 8 ? parseInt(value.slice(6, 8), 16) / 255 : 1; };
  const blend = (top: [number, number, number], bottom: [number, number, number], opacity: number): [number, number, number] => top.map((channel, index) => channel * opacity + bottom[index] * (1 - opacity)) as [number, number, number];
  const opaqueBg = blend(bg, [255, 255, 255], alpha(background)); const opaqueFg = blend(fg, opaqueBg, alpha(foreground));
  const luminance = (rgb: [number, number, number]) => 0.2126 * linearizeSrgbChannel(rgb[0]) + 0.7152 * linearizeSrgbChannel(rgb[1]) + 0.0722 * linearizeSrgbChannel(rgb[2]);
  const f = luminance(opaqueFg); const b = luminance(opaqueBg);
  return (Math.max(f, b) + 0.05) / (Math.min(f, b) + 0.05);
}
export function meetsContrastThreshold(foreground: string, background: string, textSize: "normal" | "large" = "normal"): boolean {
  const ratio = contrastRatio(foreground, background); return ratio !== null && ratio >= (textSize === "large" ? 3 : 4.5);
}
