/**
 * Arrows that share a stretch of path (document settings "junction dots" and "separate opposite arrows").
 * Pure post-processing of the router's results: the router itself is untouched, so arrows heading the same way
 * still share a trunk. Computed once per document version (cached on the elements record) and used by the screen,
 * the exporter, clipboard images and thumbnails alike.
 *
 * - Junction: the point where two arrows that ran along the same line in the SAME direction split up.
 *   A crossing shares no stretch, so it never makes one; neither does a merge (two arrows joining).
 * - Opposite: a stretch that two arrows run along in OPPOSITE directions. With the setting on, every arrow on such
 *   a stretch moves half the gap to its own right-hand side, so the two directions separate and arrows heading the
 *   same way stay together. Short ramps join the shifted part to the rest of the route.
 *
 * Curves are left out (they never share a straight stretch in practice).
 */
import type { Point } from '../model/geometry';
import type { ConnectorElement, Element, TaslakDocument } from '../model/types';
import { computeRoute, type Route } from './route';

/** Distance between two opposite arrows on a shared stretch. */
export const OPPOSITE_GAP = 7;
/** Length of the ramp that joins a shifted stretch to the main route. */
const RAMP = 10;
/** Stretches shorter than this are not "shared". */
const MIN_SHARED = 4;
const EPS = 0.5;
/** How far past a candidate junction the two routes are compared. */
const PROBE = 2;

export interface Overlaps {
  /** Connectors that share a stretch with an arrow going the opposite way (on the router's routes). */
  opposite: Set<string>;
  /** Junction points per connector (on the drawn routes). */
  junctions: Map<string, Point[]>;
  /** Drawn routes of connectors shifted apart (only with the "separate" setting on). */
  shifted: Map<string, Route>;
}

interface Seg {
  id: string;
  /** Index of the segment in its route. */
  i: number;
  a: Point;
  u: Point;
  len: number;
  /** Arc length of the route at `a`. */
  arc0: number;
  /** Interval along the line's canonical direction. */
  s0: number;
  s1: number;
  /** +1 when travelling along the canonical direction. */
  sign: 1 | -1;
  /** Position of `a` along the canonical direction. */
  sa: number;
}

const routable = (c: ConnectorElement) => c.routing !== 'curve';

/** Segments grouped by the infinite line they lie on. */
function lines(routes: Map<string, Point[]>): Map<string, Seg[]> {
  const out = new Map<string, Seg[]>();
  for (const [id, pts] of routes) {
    let arc = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]!;
      const b = pts[i]!;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < EPS) continue;
      const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
      const forward = u.x > 1e-9 || (Math.abs(u.x) <= 1e-9 && u.y > 0);
      const c = forward ? u : { x: -u.x, y: -u.y };
      const angle = Math.round(Math.atan2(c.y, c.x) * 2000);
      const r = Math.round((c.x * a.y - c.y * a.x) * 2);
      const sa = c.x * a.x + c.y * a.y;
      const sb = c.x * b.x + c.y * b.y;
      const key = `${angle}:${r}`;
      const seg: Seg = { id, i: i - 1, a, u, len, arc0: arc, s0: Math.min(sa, sb), s1: Math.max(sa, sb), sign: forward ? 1 : -1, sa };
      const list = out.get(key);
      if (list) list.push(seg);
      else out.set(key, [seg]);
      arc += len;
    }
  }
  return out;
}

/** Union of intervals, merging those closer than `gap`. */
function union(iv: [number, number][], gap = EPS): [number, number][] {
  const s = [...iv].sort((p, q) => p[0] - q[0]);
  const out: [number, number][] = [];
  for (const [a, b] of s) {
    const last = out[out.length - 1];
    if (last && a <= last[1] + gap) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

function intersect(p: [number, number][], q: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const [a0, a1] of p)
    for (const [b0, b1] of q) {
      const lo = Math.max(a0, b0);
      const hi = Math.min(a1, b1);
      if (hi - lo >= MIN_SHARED) out.push([lo, hi]);
    }
  return out;
}

/** Stretches of each line used in both directions; per segment, the arc-length intervals (from the segment start) inside them. */
function oppositeMarks(byLine: Map<string, Seg[]>): Map<string, Map<number, [number, number][]>> {
  const marks = new Map<string, Map<number, [number, number][]>>();
  for (const segs of byLine.values()) {
    if (segs.length < 2) continue;
    const fwd = union(segs.filter((s) => s.sign > 0).map((s) => [s.s0, s.s1]));
    const back = union(segs.filter((s) => s.sign < 0).map((s) => [s.s0, s.s1]));
    if (!fwd.length || !back.length) continue;
    const both = intersect(fwd, back);
    if (!both.length) continue;
    for (const s of segs) {
      for (const [lo, hi] of both) {
        const a = Math.max(lo, s.s0);
        const b = Math.min(hi, s.s1);
        if (b - a < EPS) continue;
        // Convert to arc length from the segment start.
        const t0 = s.sign > 0 ? a - s.sa : s.sa - b;
        const t1 = s.sign > 0 ? b - s.sa : s.sa - a;
        let bySeg = marks.get(s.id);
        if (!bySeg) marks.set(s.id, (bySeg = new Map()));
        const list = bySeg.get(s.i) ?? [];
        list.push([Math.max(0, t0), Math.min(s.len, t1)]);
        bySeg.set(s.i, list);
      }
    }
  }
  return marks;
}

interface Piece {
  i: number;
  a: Point;
  u: Point;
  n: Point;
  t0: number;
  t1: number;
  off: number;
}

const at = (p: Piece, t: number, off: number): Point => ({ x: p.a.x + p.u.x * t + p.n.x * off, y: p.a.y + p.u.y * t + p.n.y * off });

/** Corner between two pieces on different segments: where their (shifted) lines meet. */
function corner(p: Piece, q: Piece): Point[] {
  const a1 = at(p, p.t1, p.off);
  const a2 = at(q, q.t0, q.off);
  const cross = p.u.x * q.u.y - p.u.y * q.u.x;
  if (Math.abs(cross) < 1e-6) return Math.hypot(a2.x - a1.x, a2.y - a1.y) < 1e-6 ? [a1] : [a1, a2];
  const lambda = ((a2.x - a1.x) * q.u.y - (a2.y - a1.y) * q.u.x) / cross;
  return [{ x: a1.x + p.u.x * lambda, y: a1.y + p.u.y * lambda }];
}

/**
 * The polyline with the marked stretches moved `d` to the right of the direction of travel. Pure; exported for tests.
 * `marks` maps segment index → arc-length intervals measured from that segment's start.
 */
export function shiftPolyline(pts: Point[], marks: Map<number, [number, number][]>, d: number): Point[] {
  const pieces: Piece[] = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < EPS) continue;
    const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
    const n = { x: -u.y, y: u.x };
    // Close gaps too short for two ramps, drop slivers.
    const iv = union(marks.get(i - 1) ?? [], 2 * RAMP).filter(([p, q]) => q - p >= MIN_SHARED || (p <= EPS && q >= len - EPS));
    let t = 0;
    for (let [p, q] of iv) {
      if (p < 2 * EPS) p = 0;
      if (q > len - 2 * EPS) q = len;
      if (p > t) pieces.push({ i, a, u, n, t0: t, t1: p, off: 0 });
      pieces.push({ i, a, u, n, t0: p, t1: q, off: d });
      t = q;
    }
    if (t < len) pieces.push({ i, a, u, n, t0: t, t1: len, off: 0 });
  }
  if (!pieces.length) return pts;
  const out: Point[] = [at(pieces[0]!, pieces[0]!.t0, pieces[0]!.off)];
  for (let k = 1; k < pieces.length; k++) {
    const p = pieces[k - 1]!;
    const q = pieces[k]!;
    if (p.i !== q.i) {
      out.push(...corner(p, q));
      continue;
    }
    // Same segment, the offset changes: a ramp on the unshifted side.
    if (p.off === 0) {
      const r = Math.min(RAMP, p.t1 - p.t0);
      out.push(at(p, p.t1 - r, 0), at(q, q.t0, q.off));
    } else {
      const r = Math.min(RAMP, q.t1 - q.t0);
      out.push(at(p, p.t1, p.off), at(q, q.t0 + r, 0));
    }
  }
  const last = pieces[pieces.length - 1]!;
  out.push(at(last, last.t1, last.off));
  return out;
}

function polyPoint(pts: Point[], arc: number): Point {
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (acc + len >= arc) {
      const u = len ? (arc - acc) / len : 0;
      return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
    }
    acc += len;
  }
  return pts[pts.length - 1]!;
}

function polyLength(pts: Point[]): number {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
  return l;
}

/** Points where two routes that ran together in the same direction split up. Pure; exported for tests. */
export function findJunctions(routes: Map<string, Point[]>): Map<string, Point[]> {
  const out = new Map<string, Point[]>();
  const lengths = new Map([...routes].map(([id, pts]) => [id, polyLength(pts)]));
  const add = (id: string, p: Point) => {
    const list = out.get(id) ?? [];
    if (!list.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 1)) list.push(p);
    out.set(id, list);
  };
  for (const segs of lines(routes).values()) {
    for (let x = 0; x < segs.length; x++)
      for (let y = x + 1; y < segs.length; y++) {
        const A = segs[x]!;
        const B = segs[y]!;
        if (A.id === B.id || A.sign !== B.sign) continue;
        const lo = Math.max(A.s0, B.s0);
        const hi = Math.min(A.s1, B.s1);
        if (hi - lo < MIN_SHARED) continue;
        // The end of the shared stretch in the direction of travel.
        const s = A.sign > 0 ? hi : lo;
        const arcA = A.arc0 + Math.abs(s - A.sa);
        const arcB = B.arc0 + Math.abs(s - B.sa);
        if (arcA > lengths.get(A.id)! - EPS || arcB > lengths.get(B.id)! - EPS) continue;
        const pa = polyPoint(routes.get(A.id)!, arcA + PROBE);
        const pb = polyPoint(routes.get(B.id)!, arcB + PROBE);
        if (Math.hypot(pa.x - pb.x, pa.y - pb.y) < EPS) continue; // still together: they turned the same way
        const p = { x: A.a.x + A.u.x * (arcA - A.arc0), y: A.a.y + A.u.y * (arcA - A.arc0) };
        add(A.id, p);
        add(B.id, p);
      }
  }
  return out;
}

/** Arrows in the same place sharing a stretch in opposite directions, and their shifted polylines. Pure; exported for tests. */
export function separateOpposite(routes: Map<string, Point[]>, gap = OPPOSITE_GAP): { opposite: Set<string>; shifted: Map<string, Point[]> } {
  const marks = oppositeMarks(lines(routes));
  const shifted = new Map<string, Point[]>();
  for (const [id, bySeg] of marks) shifted.set(id, shiftPolyline(routes.get(id)!, bySeg, gap / 2));
  return { opposite: new Set(marks.keys()), shifted };
}

const cache = new WeakMap<Record<string, Element>, { separate: boolean; result: Overlaps }>();

function boundsOfPoints(pts: Point[]) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Overlap analysis of a document; cached per document version and setting. */
export function overlaps(doc: TaslakDocument): Overlaps {
  const separate = !!doc.settings?.separateOpposite;
  const hit = cache.get(doc.elements);
  if (hit && hit.separate === separate) return hit.result;
  const raw = new Map<string, Point[]>();
  const routeOf = new Map<string, Route>();
  for (const e of Object.values(doc.elements)) {
    if (e.type !== 'connector' || !routable(e)) continue;
    const r = computeRoute(e, doc);
    routeOf.set(e.id, r);
    raw.set(e.id, r.points);
  }
  const opp = separateOpposite(raw);
  const shifted = new Map<string, Route>();
  const drawn = new Map(raw);
  if (separate)
    for (const [id, pts] of opp.shifted) {
      const r = routeOf.get(id)!;
      shifted.set(id, { ...r, points: pts, bounds: boundsOfPoints(pts), length: polyLength(pts) });
      drawn.set(id, pts);
    }
  const result: Overlaps = { opposite: opp.opposite, junctions: findJunctions(drawn), shifted };
  cache.set(doc.elements, { separate, result });
  return result;
}

/** The route as drawn: shifted apart from opposite arrows when that setting is on. */
export function drawnRoute(conn: ConnectorElement, doc: TaslakDocument): Route {
  if (doc.settings?.separateOpposite && routable(conn)) {
    const s = overlaps(doc).shifted.get(conn.id);
    if (s) return s;
  }
  return computeRoute(conn, doc);
}

/** Junction dots to draw on this connector (only with the setting on). */
export function junctionDots(conn: ConnectorElement, doc: TaslakDocument): Point[] | undefined {
  if (!doc.settings?.junctionDots || !routable(conn)) return undefined;
  return overlaps(doc).junctions.get(conn.id);
}

/** Dot diameter for a stroke width: S ≈ 5, M ≈ 6, L ≈ 8 px. */
export function junctionDiameter(strokeWidth: number): number {
  return strokeWidth <= 1.5 ? 3 + 2 * strokeWidth : 6 + (strokeWidth - 1.5) * 2;
}

/** Which of the two situations the given connectors (all when omitted) are part of. */
export function overlapSituations(doc: TaslakDocument, ids?: string[]): { junctions: boolean; opposite: boolean } {
  const o = overlaps(doc);
  if (!ids) return { junctions: o.junctions.size > 0, opposite: o.opposite.size > 0 };
  return { junctions: ids.some((id) => o.junctions.has(id)), opposite: ids.some((id) => o.opposite.has(id)) };
}
