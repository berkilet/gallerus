import type { Element, Rect } from './types';

export interface Point {
  x: number;
  y: number;
}

export function rotatePoint(p: Point, c: Point, deg: number): Point {
  const r = (deg * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos };
}

export function center(r: Rect): Point {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

/** Axis-aligned bounds of a (possibly rotated) element. */
export function elementBounds(el: Pick<Element, 'x' | 'y' | 'w' | 'h' | 'rotation'>): Rect {
  if (!el.rotation) return { x: el.x, y: el.y, w: el.w, h: el.h };
  const c = center(el);
  const pts = [
    { x: el.x, y: el.y },
    { x: el.x + el.w, y: el.y },
    { x: el.x + el.w, y: el.y + el.h },
    { x: el.x, y: el.y + el.h },
  ].map((p) => rotatePoint(p, c, el.rotation));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

export function unionRects(rects: Rect[]): Rect | null {
  if (rects.length === 0) return null;
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const r of rects) {
    x1 = Math.min(x1, r.x);
    y1 = Math.min(y1, r.y);
    x2 = Math.max(x2, r.x + r.w);
    y2 = Math.max(y2, r.y + r.h);
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

/** Hit test in world coordinates, respecting rotation (box test). */
export function hitTest(el: Pick<Element, 'x' | 'y' | 'w' | 'h' | 'rotation'>, p: Point): boolean {
  const local = el.rotation ? rotatePoint(p, center(el), -el.rotation) : p;
  return local.x >= el.x && local.x <= el.x + el.w && local.y >= el.y && local.y <= el.y + el.h;
}

export type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

export interface ResizeOptions {
  keepAspect?: boolean;
  /** Resize symmetrically around the center (Alt). */
  fromCenter?: boolean;
  minW?: number;
  minH?: number;
}

/**
 * Resizes a rotated rect by dragging `handle` by `delta` (world coordinates). The opposite edge/corner stays fixed
 * in world space. Returns the new unrotated rect (x, y, w, h) — rotation is unchanged.
 */
export function resizeRect(start: Rect & { rotation: number }, handle: Handle, delta: Point, opts: ResizeOptions = {}): Rect {
  const { minW = 8, minH = 8 } = opts;
  const local = rotatePoint(delta, { x: 0, y: 0 }, -start.rotation);
  const sx = handle.includes('e') ? 1 : handle.includes('w') ? -1 : 0;
  const sy = handle.includes('s') ? 1 : handle.includes('n') ? -1 : 0;
  const k = opts.fromCenter ? 2 : 1;
  let w = start.w + sx * local.x * k;
  let h = start.h + sy * local.y * k;
  if (opts.keepAspect && sx !== 0 && sy !== 0) {
    const ratio = start.w / start.h;
    if (w / h > ratio) h = w / ratio;
    else w = h * ratio;
  }
  w = Math.max(minW, w);
  h = Math.max(minH, h);
  // Anchor (local, relative to center) that must stay fixed.
  const c0 = center(start);
  if (opts.fromCenter) return { x: c0.x - w / 2, y: c0.y - h / 2, w, h };
  const anchorLocal = { x: (-sx * start.w) / 2, y: (-sy * start.h) / 2 };
  const anchorWorld = rotatePoint({ x: c0.x + anchorLocal.x, y: c0.y + anchorLocal.y }, c0, start.rotation);
  // New center = anchor + rotated offset from anchor to new center.
  const offset = rotatePoint({ x: (sx * w) / 2, y: (sy * h) / 2 }, { x: 0, y: 0 }, start.rotation);
  const cx = anchorWorld.x + offset.x;
  const cy = anchorWorld.y + offset.y;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

/** Angle (degrees, 0 = up, clockwise) from center to point. */
export function angleFromCenter(c: Point, p: Point): number {
  const deg = (Math.atan2(p.y - c.y, p.x - c.x) * 180) / Math.PI + 90;
  return normalizeAngle(deg);
}

export function normalizeAngle(deg: number): number {
  const d = deg % 360;
  return d < 0 ? d + 360 : d;
}
