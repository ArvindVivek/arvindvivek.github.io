// Pure Lobby wall layout (DESIGN.md §4), shared by the WebGL wall, the DOM fallback and hit tests.
// All values are CSS px relative to the top-left of the sticky stage.

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WallRect extends Rect {
  /** Position in the kept list; picks the tile (`tiles[index % tiles.length]`). */
  index: number;
  row: number;
  col: number;
  /** Seeded parallax depth, 0..1. */
  depth: number;
  /** Which way the tile moves when the wall parts: -1 up (above the text middle), +1 down. */
  dir: -1 | 1;
}

export interface WallLayout {
  rects: WallRect[];
  cols: number;
  rows: number;
  tileW: number;
  tileH: number;
  gap: number;
}

/** Keep-out margin around the text block, so no tile sits behind or against the words. */
export const TEXT_MARGIN = 24;
/** Max parallax shift (px) at depth 1; below TEXT_MARGIN so a drifting tile never reaches the text. */
export const PARALLAX = 14;

export function wallBreakpoint(w: number): { cols: number; gapVw: number } {
  if (w < 768) return { cols: 3, gapVw: 2.4 };
  if (w < 1200) return { cols: 6, gapVw: 1.6 };
  return { cols: 8, gapVw: 1.6 };
}

/** Deterministic 0..1 hash of two integers (no Math.random, so SSR, tests and GL agree). */
export function seeded(a: number, b: number): number {
  let h = (Math.imul(a + 0x9e37, 0x85ebca6b) ^ Math.imul(b + 0x7f4a, 0xc2b2ae35)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0x45d9f3b) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function intersects(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function grow(r: Rect, by: number): Rect {
  return { x: r.x - by, y: r.y - by, w: r.w + by * 2, h: r.h + by * 2 };
}

export function wallLayout(viewport: { w: number; h: number }, textRect: Rect | null): WallLayout {
  const { cols, gapVw } = wallBreakpoint(viewport.w);
  const gap = (viewport.w * gapVw) / 100;
  const tileW = (viewport.w - gap * (cols - 1)) / cols;
  const tileH = (tileW * 10) / 16;
  const pitchX = tileW + gap;
  const pitchY = tileH + gap;
  const keepOut = textRect ? grow(textRect, TEXT_MARGIN) : null;
  const textMid = textRect ? textRect.y + textRect.h / 2 : viewport.h / 2;

  const rects: WallRect[] = [];
  let row = 0;
  // Rows start one gutter down and continue until one bleeds off the bottom edge.
  for (let y = gap; y < viewport.h; y += pitchY, row++) {
    const odd = row % 2 === 1;
    const count = odd ? cols + 1 : cols;
    const x0 = odd ? -pitchX / 2 : 0;
    for (let col = 0; col < count; col++) {
      const r = { x: x0 + col * pitchX, y, w: tileW, h: tileH };
      if (keepOut && intersects(r, keepOut)) continue;
      const dir = y + tileH / 2 < textMid ? -1 : 1;
      rects.push({ ...r, index: rects.length, row, col, depth: seeded(row, col), dir });
    }
  }
  return { rects, cols, rows: row, tileW, tileH, gap };
}

/** The kept tile under a point (CSS px), or -1. `offset` adds per-rect motion (parallax, parting). */
export function hitTest(layout: WallLayout, x: number, y: number, offset?: (r: WallRect) => { dx: number; dy: number }): number {
  for (const r of layout.rects) {
    const o = offset ? offset(r) : { dx: 0, dy: 0 };
    if (x >= r.x + o.dx && x <= r.x + o.dx + r.w && y >= r.y + o.dy && y <= r.y + o.dy + r.h) return r.index;
  }
  return -1;
}
