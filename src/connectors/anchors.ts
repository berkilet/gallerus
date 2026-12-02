/**
 * Connection points on element outlines (SPEC 5): the four side midpoints plus any position along a side,
 * projected onto the real outline (ellipse, diamond, triangle…), respecting rotation.
 */
import { center, rotatePoint, type Point } from '../model/geometry';
import type { BoxElement, Side } from '../model/types';

export const SIDES: Side[] = ['top', 'right', 'bottom', 'left'];
export const SIDE_DIR: Record<Side, Point> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};

/** Point on the (unrotated) bounding box side, t ∈ [0,1] from top-left going clockwise-agnostic (left→right, top→bottom). */
export function sideBoxPoint(el: BoxElement, side: Side, t: number): Point {
  switch (side) {
    case 'top':
      return { x: el.x + el.w * t, y: el.y };
    case 'bottom':
      return { x: el.x + el.w * t, y: el.y + el.h };
    case 'left':
      return { x: el.x, y: el.y + el.h * t };
    case 'right':
      return { x: el.x + el.w, y: el.y + el.h * t };
  }
}

/** Scale factor k so that center + k·d lies on the shape outline (unrotated local direction d). */
function outlineScale(el: BoxElement, d: Point): number {
  const hw = el.w / 2;
  const hh = el.h / 2;
  const ax = Math.abs(d.x);
  const ay = Math.abs(d.y);
  if (ax < 1e-9 && ay < 1e-9) return 0;
  const kind = el.type === 'shape' ? el.shape : 'text';
  switch (kind) {
    case 'ellipse':
    case 'cloud':
    case 'star':
      return 1 / Math.sqrt((ax / hw) ** 2 + (ay / hh) ** 2);
    case 'diamond':
      return 1 / (ax / hw + ay / hh);
    case 'triangle': {
      // Apex at top-center, base at the bottom. Intersect the ray with the three edges.
      const pts: Point[] = [{ x: 0, y: -hh }, { x: hw, y: hh }, { x: -hw, y: hh }];
      let best = Infinity;
      for (let i = 0; i < 3; i++) {
        const k = raySegment(d, pts[i]!, pts[(i + 1) % 3]!);
        if (k !== null && k < best) best = k;
      }
      return Number.isFinite(best) ? best : Math.min(ax ? hw / ax : Infinity, ay ? hh / ay : Infinity);
    }
    case 'hexagon': {
      const i = Math.min(hh, hw / 2) * 0.9;
      const pts: Point[] = [{ x: -hw + i, y: -hh }, { x: hw - i, y: -hh }, { x: hw, y: 0 }, { x: hw - i, y: hh }, { x: -hw + i, y: hh }, { x: -hw, y: 0 }];
      let best = Infinity;
      for (let j = 0; j < 6; j++) {
        const k = raySegment(d, pts[j]!, pts[(j + 1) % 6]!);
        if (k !== null && k < best) best = k;
      }
      return best;
    }
    default:
      return Math.min(ax ? hw / ax : Infinity, ay ? hh / ay : Infinity);
  }
}

/** Ray from origin along d hits segment a-b at origin + k·d; returns k or null. */
function raySegment(d: Point, a: Point, b: Point): number | null {
  const ex = b.x - a.x;
  const ey = b.y - a.y;
  const den = d.x * ey - d.y * ex;
  if (Math.abs(den) < 1e-12) return null;
  const k = (a.x * ey - a.y * ex) / den;
  const u = (a.x * d.y - a.y * d.x) / den;
  return k > 0 && u >= -1e-9 && u <= 1 + 1e-9 ? k : null;
}

/** Where a ray from the element center in world direction `dir` leaves the outline. */
export function rayExit(el: BoxElement, dir: Point): Point {
  const c = center(el);
  const local = rotatePoint(dir, { x: 0, y: 0 }, -el.rotation);
  const k = outlineScale(el, local);
  return { x: c.x + dir.x * k, y: c.y + dir.y * k };
}

/** Sequence participants/actors: connectors attach to the lifeline (t = position along the element height). */
export function isLifeline(el: BoxElement): boolean {
  return el.type === 'shape' && (el.shape === 'participant' || el.shape === 'actor');
}

export function lifelineTop(el: BoxElement): number {
  return el.type === 'shape' && el.shape === 'actor' ? 92 : 48;
}

/** World point on the outline for side + t. */
export function anchorPoint(el: BoxElement, side: Side, t: number): Point {
  const c = center(el);
  if (isLifeline(el) && (side === 'left' || side === 'right')) {
    return { x: c.x, y: Math.max(el.y + lifelineTop(el), Math.min(el.y + el.h, el.y + t * el.h)) };
  }
  const b = sideBoxPoint(el, side, t);
  const d = { x: b.x - c.x, y: b.y - c.y };
  const k = outlineScale(el, d);
  const local = { x: c.x + d.x * k, y: c.y + d.y * k };
  return el.rotation ? rotatePoint(local, c, el.rotation) : local;
}

/** Outward normal of a side in world space, snapped to the nearest axis (orthogonal routing needs axis directions). */
export function sideNormal(el: BoxElement, side: Side): Point {
  const n = rotatePoint(SIDE_DIR[side], { x: 0, y: 0 }, el.rotation);
  return Math.abs(n.x) >= Math.abs(n.y) ? { x: Math.sign(n.x), y: 0 } : { x: 0, y: Math.sign(n.y) };
}

/** The side of `el` that faces point `p` (in the element's own frame). */
export function facingSide(el: BoxElement, p: Point): Side {
  const c = center(el);
  const local = el.rotation ? rotatePoint(p, c, -el.rotation) : p;
  const dx = (local.x - c.x) / Math.max(1, el.w);
  const dy = (local.y - c.y) / Math.max(1, el.h);
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'right' : 'left';
  return dy >= 0 ? 'bottom' : 'top';
}

export function opposite(side: Side): Side {
  return side === 'top' ? 'bottom' : side === 'bottom' ? 'top' : side === 'left' ? 'right' : 'left';
}

/** Projects a world point onto the nearest side; returns side and t. */
export function nearestSide(el: BoxElement, p: Point): { side: Side; t: number; dist: number } {
  const c = center(el);
  const l = el.rotation ? rotatePoint(p, c, -el.rotation) : p;
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  const cands: { side: Side; t: number; dist: number }[] = [
    { side: 'top', t: clamp((l.x - el.x) / el.w), dist: Math.abs(l.y - el.y) },
    { side: 'bottom', t: clamp((l.x - el.x) / el.w), dist: Math.abs(l.y - (el.y + el.h)) },
    { side: 'left', t: clamp((l.y - el.y) / el.h), dist: Math.abs(l.x - el.x) },
    { side: 'right', t: clamp((l.y - el.y) / el.h), dist: Math.abs(l.x - (el.x + el.w)) },
  ];
  return cands.reduce((a, b) => (b.dist < a.dist ? b : a));
}
