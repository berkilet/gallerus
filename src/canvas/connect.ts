/** Hit-testing for connector snapping (SPEC 5 "mıknatıs gibi yapışır"). */
import { anchorPoint, isLifeline, lifelineTop, nearestSide, SIDES } from '../connectors/anchors';
import { isBox } from '../model/defaults';
import { center, rotatePoint, type Point } from '../model/geometry';
import type { BoxElement, Endpoint, TaslakDocument } from '../model/types';
import type { ConnectTarget } from './interaction';

/** Finds the element (topmost first) a connector end dropped at `p` should attach to. Sizes are screen px. */
export function findConnectTarget(doc: TaslakDocument, p: Point, zoom: number, exclude: Set<string> = new Set()): ConnectTarget | null {
  const tol = 14 / zoom;
  const boxes = Object.values(doc.elements)
    .filter((e): e is BoxElement => isBox(e) && !exclude.has(e.id))
    .sort((a, b) => b.z - a.z);
  for (const el of boxes) {
    const c = center(el);
    const l = el.rotation ? rotatePoint(p, c, -el.rotation) : p;
    if (l.x < el.x - tol || l.x > el.x + el.w + tol || l.y < el.y - tol || l.y > el.y + el.h + tol) continue;
    if (isLifeline(el) && p.y > el.y + lifelineTop(el) && Math.abs(p.x - c.x) <= Math.max(tol, el.w / 2)) {
      // Messages attach to the lifeline at the pointer height.
      const t = (Math.round(p.y / 8) * 8 - el.y) / el.h;
      return { elementId: el.id, side: p.x < c.x ? 'left' : 'right', t, point: anchorPoint(el, 'left', t) };
    }
    for (const side of SIDES) {
      const a = anchorPoint(el, side, 0.5);
      if (Math.hypot(a.x - p.x, a.y - p.y) <= 16 / zoom) return { elementId: el.id, side, t: 0.5, point: a };
    }
    const n = nearestSide(el, p);
    const inside = l.x > el.x && l.x < el.x + el.w && l.y > el.y && l.y < el.y + el.h;
    if (n.dist <= 8 / zoom && el.type === 'shape' && ['rect', 'roundRect', 'sticky'].includes(el.shape)) {
      return { elementId: el.id, side: n.side, t: Math.round(n.t * 20) / 20, point: anchorPoint(el, n.side, n.t) };
    }
    if (inside || n.dist <= tol) return { elementId: el.id, side: null, t: 0.5, point: c };
  }
  return null;
}

export function endpointFor(target: ConnectTarget | null, p: Point): Endpoint {
  if (!target) return { elementId: null, side: null, t: 0.5, x: p.x, y: p.y };
  return { elementId: target.elementId, side: target.side, t: target.t, x: target.point.x, y: target.point.y };
}
