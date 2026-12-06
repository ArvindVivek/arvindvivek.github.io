// Color math for accents (DESIGN.md §2: accents are never text; text on an accent fill uses readableOn).

type RGB = [number, number, number];

/** Parses "#rgb", "#rrggbb" or "rgb(r, g, b)" into 0-255 channels. Unknown input reads as black. */
export function parseColor(input: string): RGB {
  const s = input.trim();
  const rgb = s.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  let h = s.replace(/^#/, "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  if (!/^[0-9a-f]{6}$/i.test(h)) return [0, 0, 0];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function toHex([r, g, b]: RGB): string {
  return "#" + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(color: string): number {
  const [r, g, b] = parseColor(color).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two colors, 1 to 21. */
export function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Pure black or white, whichever contrasts more with the given fill (always at least 4.58:1). */
export function readableOn(color: string): "#000" | "#fff" {
  return contrast(color, "#000") >= contrast(color, "#fff") ? "#000" : "#fff";
}

/** Mixes toward white (pct > 0) or black (pct < 0). tint("#E8412A", 20) is 20% lighter. */
export function tint(color: string, pct: number): string {
  const t = Math.max(-100, Math.min(100, pct)) / 100;
  const target = t >= 0 ? 255 : 0;
  const k = Math.abs(t);
  return toHex(parseColor(color).map((v) => v + (target - v) * k) as RGB);
}
