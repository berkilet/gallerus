/**
 * Where a document opens (POLISH 2.6): fit it when that stays readable (≥ 80 %, never above 100 %),
 * otherwise open at 80 % on the start of the flow. Pure: model + view size in, viewport out.
 */
import { boundsOf } from '../connectors/route';
import { framePages } from '../export/pages';
import { unionRects } from '../model/geometry';
import type { Element, Rect, TaslakDocument } from '../model/types';
import { FRAME_TITLE } from '../shapes/outline';
import { isContainerKind } from '../model/defaults';

export interface Pad {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Room for the tool rail (left) and the zoom bar (bottom), shared with "fit all". */
export const FIT_PAD: Pad = { top: 40, right: 40, bottom: 80, left: 88 };
export const READABLE_ZOOM = 0.8;
export const MAX_OPEN_ZOOM = 1;

export type FlowStart = 'mindmap' | 'kanban' | 'wireframe' | 'down' | 'right' | 'topLeft';

export interface OpeningView {
  x: number;
  y: number;
  zoom: number;
  /** Zoom was held at the readable minimum: part of the content is off screen. */
  clamped: boolean;
  start: FlowStart;
}

const isShape = (e: Element, kind: string) => e.type === 'shape' && e.shape === kind;
const center = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** The main direction of the connected flow: sum of |dx| vs |dy| between connected shapes. */
function flowDirection(doc: TaslakDocument): 'down' | 'right' | null {
  let dx = 0;
  let dy = 0;
  for (const e of Object.values(doc.elements)) {
    if (e.type !== 'connector' || !e.start.elementId || !e.end.elementId) continue;
    const a = doc.elements[e.start.elementId];
    const b = doc.elements[e.end.elementId];
    if (!a || !b || a.type === 'connector' || b.type === 'connector') continue;
    const ca = center(boundsOf(a, doc));
    const cb = center(boundsOf(b, doc));
    dx += Math.abs(cb.x - ca.x);
    dy += Math.abs(cb.y - ca.y);
  }
  if (!dx && !dy) return null;
  return dy >= dx ? 'down' : 'right';
}

/** Keeps a 1-D window [pos, pos + size) inside [lo, hi] when the content is larger than the window. */
function clampWindow(pos: number, size: number, lo: number, hi: number): number {
  if (hi - lo <= size) return lo + (hi - lo - size) / 2;
  return Math.min(Math.max(pos, lo), hi - size);
}

export function openingView(doc: TaslakDocument, view: { w: number; h: number }, pad: Pad = FIT_PAD): OpeningView | null {
  const els = Object.values(doc.elements);
  const b = unionRects(els.map((e) => boundsOf(e, doc)));
  if (!b) return null;
  const aw = Math.max(1, view.w - pad.left - pad.right);
  const ah = Math.max(1, view.h - pad.top - pad.bottom);
  const fit = Math.min(aw / Math.max(1, b.w), ah / Math.max(1, b.h));

  /** Viewport that shows flow rect `win` (in document units) at the top-left of the available area. */
  const place = (zoom: number, left: number, top: number) => ({ x: pad.left - left * zoom, y: pad.top - top * zoom, zoom });

  if (fit >= READABLE_ZOOM) {
    const zoom = Math.min(fit, MAX_OPEN_ZOOM);
    const v = place(zoom, b.x + b.w / 2 - aw / zoom / 2, b.y + b.h / 2 - ah / zoom / 2);
    return { ...v, clamped: false, start: 'topLeft' };
  }

  const zoom = READABLE_ZOOM;
  const ww = aw / zoom; // window size in document units
  const wh = ah / zoom;
  const box = (e: Element) => boundsOf(e, doc);
  // Steps of the flow: shapes that are not containers (a pool or frame is the stage, not a step).
  const steps = els.filter((e) => e.type !== 'connector' && !(e.type === 'shape' && isContainerKind(e.shape))).map(box);
  let start: FlowStart = 'topLeft';
  let left = b.x;
  let top = b.y;

  const root = els.find((e) => isShape(e, 'mindRoot'));
  const columns = els.filter((e) => isShape(e, 'column'));
  const frames = framePages(doc);
  const dir = flowDirection(doc);
  if (root) {
    start = 'mindmap';
    const c = center(box(root));
    left = c.x - ww / 2;
    top = c.y - wh / 2;
  } else if (columns.length) {
    // Columns from the left; anything placed before them (a meeting note, a legend) stays in view too.
    start = 'kanban';
  } else if (frames.length) {
    start = 'wireframe';
    const f = doc.elements[frames[0]!.frameId]!;
    const r = box(f);
    left = r.x;
    // The frame's title sits above it.
    top = r.y - (isShape(f, 'frame') ? FRAME_TITLE : 0);
  } else if (dir === 'down') {
    start = 'down';
    // The first step: the topmost shape. Centre the content across, or that step when it is wider than the view.
    const first = steps.sort((p, q) => p.y - q.y || p.x - q.x)[0] ?? b;
    left = clampWindow(center(first).x - ww / 2, ww, b.x, b.x + b.w);
    top = b.y;
  } else if (dir === 'right') {
    start = 'right';
    const first = steps.sort((p, q) => p.x - q.x || p.y - q.y)[0] ?? b;
    left = b.x;
    top = clampWindow(center(first).y - wh / 2, wh, b.y, b.y + b.h);
  }
  return { ...place(zoom, left, top), clamped: true, start };
}
