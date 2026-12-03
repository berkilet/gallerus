/**
 * Where the context toolbar goes (POLISH 2.1). Pure: everything is in screen pixels.
 * Candidates in order: above, below, right, left of the selection (centred on it). A candidate must stay inside the
 * view (8 px margin) and must not touch the reserved area (selection + "+" buttons + rotation handle); among those
 * the first one that overlaps no other element wins, otherwise the one with the least overlapping area.
 */
import type { Rect } from '../model/types';

export type ToolbarSide = 'top' | 'bottom' | 'right' | 'left';
export const SIDE_ORDER: ToolbarSide[] = ['top', 'bottom', 'right', 'left'];

export interface PlacementInput {
  /** Selection plus its on-canvas controls ("+" buttons, rotation handle). */
  reserved: Rect;
  toolbar: { w: number; h: number };
  view: { w: number; h: number };
  /** Other visible elements (shapes, connector segments, labels). */
  obstacles: Rect[];
  gap?: number;
  margin?: number;
}

export interface Placement {
  side: ToolbarSide;
  x: number;
  y: number;
}

const clamp = (v: number, lo: number, hi: number) => (hi < lo ? lo : Math.min(hi, Math.max(lo, v)));

export function overlapArea(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/** Top-left corner of the toolbar on one side; slides along that side to stay inside the view. */
export function candidate(side: ToolbarSide, inp: PlacementInput): Rect {
  const { reserved: r, toolbar: t, view: v } = inp;
  const gap = inp.gap ?? 8;
  const m = inp.margin ?? 8;
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  switch (side) {
    case 'top':
      return { x: clamp(cx - t.w / 2, m, v.w - m - t.w), y: r.y - gap - t.h, w: t.w, h: t.h };
    case 'bottom':
      return { x: clamp(cx - t.w / 2, m, v.w - m - t.w), y: r.y + r.h + gap, w: t.w, h: t.h };
    case 'right':
      return { x: r.x + r.w + gap, y: clamp(cy - t.h / 2, m, v.h - m - t.h), w: t.w, h: t.h };
    case 'left':
      return { x: r.x - gap - t.w, y: clamp(cy - t.h / 2, m, v.h - m - t.h), w: t.w, h: t.h };
  }
}

const inside = (c: Rect, v: { w: number; h: number }, m: number) => c.x >= m && c.y >= m && c.x + c.w <= v.w - m && c.y + c.h <= v.h - m;

export function placeToolbar(inp: PlacementInput, prefer?: ToolbarSide): Placement {
  const m = inp.margin ?? 8;
  const order = prefer ? [prefer, ...SIDE_ORDER.filter((s) => s !== prefer)] : SIDE_ORDER;
  let best: { side: ToolbarSide; c: Rect; cost: number } | null = null;
  for (const side of order) {
    const c = candidate(side, inp);
    if (!inside(c, inp.view, m) || overlapArea(c, inp.reserved) > 0) continue;
    const cost = inp.obstacles.reduce((sum, o) => sum + overlapArea(c, o), 0);
    if (cost === 0) return { side, x: c.x, y: c.y };
    if (!best || cost < best.cost) best = { side, c, cost };
  }
  if (best) return { side: best.side, x: best.c.x, y: best.c.y };
  // Nothing fits (selection fills the view): keep the toolbar on screen at the top.
  const c = candidate('top', inp);
  return { side: 'top', x: c.x, y: clamp(c.y, m, inp.view.h - m - c.h) };
}
