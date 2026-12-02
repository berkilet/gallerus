/**
 * Connector geometry: resolves endpoints against the document and produces the route used by BOTH the screen
 * and the exporter. Results are cached per connector and invalidated by identity of the involved elements.
 */
import { isBox } from '../model/defaults';
import { center, elementBounds, unionRects, type Point } from '../model/geometry';
import type { BoxElement, ConnectorElement, Element, Endpoint, Rect, TaslakDocument } from '../model/types';
import { anchorPoint, facingSide, rayExit, sideNormal } from './anchors';
import { orthogonalize, orthogonalRoute, simplify, STUB } from './router';

export interface ResolvedEnd {
  p: Point;
  /** Outward axis direction (bound ends), null for free / straight auto ends. */
  dir: Point | null;
  el: BoxElement | null;
}

export interface Route {
  /** Polyline (straight / orthogonal) or sampled curve. */
  points: Point[];
  /** Cubic control points for curves: [p0, c1, c2, p3]. */
  bezier: [Point, Point, Point, Point] | null;
  routing: ConnectorElement['routing'];
  bounds: Rect;
  length: number;
}

const REGION_PAD = 240;
const MAX_OBSTACLES = 80;

function refPoint(ep: Endpoint, doc: TaslakDocument): Point {
  const el = ep.elementId ? doc.elements[ep.elementId] : undefined;
  if (isBox(el)) return ep.side ? anchorPoint(el, ep.side, ep.t) : center(el);
  return { x: ep.x, y: ep.y };
}

export function resolveEnd(ep: Endpoint, other: Endpoint, conn: ConnectorElement, doc: TaslakDocument): ResolvedEnd {
  const el = ep.elementId ? doc.elements[ep.elementId] : undefined;
  if (!isBox(el)) return { p: { x: ep.x, y: ep.y }, dir: null, el: null };
  if (ep.side) return { p: anchorPoint(el, ep.side, ep.t), dir: sideNormal(el, ep.side), el };
  const target = refPoint(other, doc);
  if (conn.routing === 'straight') {
    const c = center(el);
    const d = { x: target.x - c.x, y: target.y - c.y };
    const len = Math.hypot(d.x, d.y) || 1;
    return { p: rayExit(el, { x: d.x / len, y: d.y / len }), dir: null, el };
  }
  const side = facingSide(el, target);
  return { p: anchorPoint(el, side, 0.5), dir: sideNormal(el, side), el };
}

function polyLength(pts: Point[]): number {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
  return l;
}

export function bezierPoint(b: [Point, Point, Point, Point], t: number): Point {
  const u = 1 - t;
  const [p0, p1, p2, p3] = b;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

/** Obstacles near the connector (all box elements intersecting the region around its ends). */
export function nearbyObstacles(doc: TaslakDocument, a: Point, b: Point): BoxElement[] {
  const region = { x: Math.min(a.x, b.x) - REGION_PAD, y: Math.min(a.y, b.y) - REGION_PAD, w: Math.abs(a.x - b.x) + 2 * REGION_PAD, h: Math.abs(a.y - b.y) + 2 * REGION_PAD };
  const out: BoxElement[] = [];
  for (const el of Object.values(doc.elements)) {
    if (!isBox(el) || (el.type === 'text' && !el.text)) continue;
    const r = elementBounds(el);
    if (r.x < region.x + region.w && r.x + r.w > region.x && r.y < region.y + region.h && r.y + r.h > region.y) out.push(el);
    if (out.length >= MAX_OBSTACLES) break;
  }
  return out;
}

export function computeRouteUncached(conn: ConnectorElement, doc: TaslakDocument, obstacles?: BoxElement[]): Route {
  const s = resolveEnd(conn.start, conn.end, conn, doc);
  const e = resolveEnd(conn.end, conn.start, conn, doc);
  let points: Point[];
  let bezier: Route['bezier'] = null;
  if (conn.routing === 'straight') {
    points = [s.p, e.p];
  } else if (conn.routing === 'curve') {
    const dist = Math.hypot(e.p.x - s.p.x, e.p.y - s.p.y);
    const dirOf = (r: ResolvedEnd, toward: Point) => {
      if (r.dir) return r.dir;
      const dx = toward.x - r.p.x;
      const dy = toward.y - r.p.y;
      return Math.abs(dx) >= Math.abs(dy) ? { x: Math.sign(dx) || 1, y: 0 } : { x: 0, y: Math.sign(dy) || 1 };
    };
    const ds = dirOf(s, e.p);
    const de = dirOf(e, s.p);
    // Tangent length follows the distance along the leaving direction, so facing sides give a clean S-curve
    // that never overshoots past the target (mind maps with a tall fan of children).
    const along = (e.p.x - s.p.x) * ds.x + (e.p.y - s.p.y) * ds.y;
    const k = along > 20 && (ds.x === -de.x && ds.y === -de.y) ? Math.min(160, along * 0.5) : Math.max(30, Math.min(160, dist * 0.45));
    bezier = [s.p, { x: s.p.x + ds.x * k, y: s.p.y + ds.y * k }, { x: e.p.x + de.x * k, y: e.p.y + de.y * k }, e.p];
    points = Array.from({ length: 33 }, (_, i) => bezierPoint(bezier!, i / 32));
  } else if (conn.waypoints && conn.waypoints.length) {
    const s1 = s.dir ? { x: s.p.x + s.dir.x * STUB, y: s.p.y + s.dir.y * STUB } : s.p;
    const e1 = e.dir ? { x: e.p.x + e.dir.x * STUB, y: e.p.y + e.dir.y * STUB } : e.p;
    points = orthogonalize([s.p, s1, ...conn.waypoints, e1, e.p], s.dir ? s.dir.x !== 0 : true);
  } else {
    const obs = (obstacles ?? nearbyObstacles(doc, s.p, e.p)).map(elementBounds);
    points = orthogonalRoute({ start: s.p, startDir: s.dir, end: e.p, endDir: e.dir, obstacles: obs });
  }
  points = conn.routing === 'curve' ? points : simplify(points);
  const pts = bezier ? [...points, bezier[1], bezier[2]] : points;
  const bounds = unionRects(pts.map((p) => ({ x: p.x, y: p.y, w: 0, h: 0 })))!;
  return { points, bezier, routing: conn.routing, bounds, length: polyLength(points) };
}

interface CacheEntry {
  conn: ConnectorElement;
  deps: Element[];
  route: Route;
}
const cache = new Map<string, CacheEntry>();

/** Cached route: recomputed only when the connector, its ends or nearby obstacles change. */
export function computeRoute(conn: ConnectorElement, doc: TaslakDocument): Route {
  const s = refPoint(conn.start, doc);
  const e = refPoint(conn.end, doc);
  const obstacles = conn.routing === 'orthogonal' && !conn.waypoints ? nearbyObstacles(doc, s, e) : [];
  const deps: Element[] = [];
  for (const ep of [conn.start, conn.end]) {
    const el = ep.elementId ? doc.elements[ep.elementId] : undefined;
    if (el) deps.push(el);
  }
  deps.push(...obstacles);
  const hit = cache.get(conn.id);
  if (hit && hit.conn === conn && hit.deps.length === deps.length && hit.deps.every((d, i) => d === deps[i])) return hit.route;
  const route = computeRouteUncached(conn, doc, obstacles);
  if (cache.size > 5000) cache.clear();
  cache.set(conn.id, { conn, deps, route });
  return route;
}

/** Point and tangent angle at fraction t of the path length. */
export function pointAt(route: Route, t: number): { p: Point; angle: number } {
  const pts = route.points;
  const target = Math.max(0, Math.min(1, t)) * route.length;
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (acc + seg >= target || i === pts.length - 1) {
      const u = seg ? Math.min(1, (target - acc) / seg) : 0;
      return { p: { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }, angle: Math.atan2(b.y - a.y, b.x - a.x) };
    }
    acc += seg;
  }
  return { p: pts[0] ?? { x: 0, y: 0 }, angle: 0 };
}

/** Fraction along the path closest to p (used to slide labels). */
export function projectOnRoute(route: Route, p: Point): { t: number; dist: number } {
  const pts = route.points;
  let best = { t: 0, dist: Infinity };
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const seg2 = dx * dx + dy * dy;
    const u = seg2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / seg2)) : 0;
    const q = { x: a.x + dx * u, y: a.y + dy * u };
    const d = Math.hypot(p.x - q.x, p.y - q.y);
    const seg = Math.sqrt(seg2);
    if (d < best.dist) best = { t: route.length ? (acc + seg * u) / route.length : 0, dist: d };
    acc += seg;
  }
  return best;
}

/** Bounds of any element; connectors use their route. */
export function boundsOf(el: Element, doc: TaslakDocument): Rect {
  return el.type === 'connector' ? computeRoute(el, doc).bounds : elementBounds(el);
}
