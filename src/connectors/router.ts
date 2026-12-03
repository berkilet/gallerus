/**
 * Orthogonal connector router (SPEC 5). Obstacles are inflated by a margin, a sparse grid is built from the
 * interesting x/y coordinates (obstacle borders, endpoint stubs, midpoints) and A* finds the shortest path with a
 * penalty per bend. Routes never cross the interior of an (inflated) obstacle.
 */
import type { Point } from '../model/geometry';
import type { Rect } from '../model/types';

export const MARGIN = 14;
export const STUB = 22;
export const BEND_PENALTY = 36;

export interface OrthoRequest {
  start: Point;
  /** Outward axis direction at the start (null = free end, any direction). */
  startDir: Point | null;
  end: Point;
  endDir: Point | null;
  obstacles: Rect[];
}

const inflate = (r: Rect, m: number): Rect => ({ x: r.x - m, y: r.y - m, w: r.w + 2 * m, h: r.h + 2 * m });
const strictlyInside = (p: Point, r: Rect, eps = 0.01) => p.x > r.x + eps && p.x < r.x + r.w - eps && p.y > r.y + eps && p.y < r.y + r.h - eps;

/** Does the axis-aligned segment a-b pass through the interior of r? */
export function segmentHitsRect(a: Point, b: Point, r: Rect, eps = 0.01): boolean {
  if (a.y === b.y) {
    if (a.y <= r.y + eps || a.y >= r.y + r.h - eps) return false;
    const x1 = Math.min(a.x, b.x);
    const x2 = Math.max(a.x, b.x);
    return x2 > r.x + eps && x1 < r.x + r.w - eps;
  }
  if (a.x === b.x) {
    if (a.x <= r.x + eps || a.x >= r.x + r.w - eps) return false;
    const y1 = Math.min(a.y, b.y);
    const y2 = Math.max(a.y, b.y);
    return y2 > r.y + eps && y1 < r.y + r.h - eps;
  }
  // Diagonal (should not happen in orthogonal routes): sample.
  for (let i = 1; i < 16; i++) {
    const t = i / 16;
    if (strictlyInside({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, r)) return true;
  }
  return false;
}

const DIRS: Point[] = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];
const dirIndex = (d: Point | null) => (d ? DIRS.findIndex((v) => v.x === Math.sign(d.x) && v.y === Math.sign(d.y)) : -1);

/** Removes duplicate and collinear points. */
export function simplify(points: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.x - p.x) < 0.01 && Math.abs(last.y - p.y) < 0.01) continue;
    out.push({ x: p.x, y: p.y });
    while (out.length >= 3) {
      const [a, b, c] = out.slice(-3) as [Point, Point, Point];
      const collinear = (Math.abs(a.x - b.x) < 0.01 && Math.abs(b.x - c.x) < 0.01) || (Math.abs(a.y - b.y) < 0.01 && Math.abs(b.y - c.y) < 0.01);
      if (!collinear) break;
      out.splice(out.length - 2, 1);
    }
  }
  return out;
}

/** Inserts elbows so consecutive points are axis aligned (used for manual waypoints and fallbacks). */
export function orthogonalize(points: Point[], firstHorizontal = true): Point[] {
  const out: Point[] = [points[0]!];
  let horizontal = firstHorizontal;
  for (let i = 1; i < points.length; i++) {
    const a = out[out.length - 1]!;
    const b = points[i]!;
    if (Math.abs(a.x - b.x) > 0.01 && Math.abs(a.y - b.y) > 0.01) {
      out.push(horizontal ? { x: b.x, y: a.y } : { x: a.x, y: b.y });
    }
    out.push(b);
    const c = out[out.length - 2]!;
    horizontal = Math.abs(c.y - b.y) < 0.01 ? false : true;
  }
  return simplify(out);
}

class Heap {
  private a: { k: number; v: number }[] = [];
  get size() {
    return this.a.length;
  }
  push(k: number, v: number) {
    const a = this.a;
    a.push({ k, v });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p]!.k <= a[i]!.k) break;
      [a[p], a[i]] = [a[i]!, a[p]!];
      i = p;
    }
  }
  pop(): number {
    const a = this.a;
    const top = a[0]!.v;
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l]!.k < a[m]!.k) m = l;
        if (r < a.length && a[r]!.k < a[m]!.k) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i]!, a[m]!];
        i = m;
      }
    }
    return top;
  }
}

export function orthogonalRoute(req: OrthoRequest): Point[] {
  const { start, end, startDir, endDir } = req;
  // Facing anchors closer than two stubs (tight layouts): shorten both stubs so they meet in the middle
  // instead of overshooting each other, which would force a loop.
  let stub = STUB;
  if (startDir && endDir && startDir.x === -endDir.x && startDir.y === -endDir.y) {
    const gap = (end.x - start.x) * startDir.x + (end.y - start.y) * startDir.y;
    if (gap > 0 && gap < 2 * STUB) stub = gap / 2;
  }
  const s1 = startDir ? { x: start.x + startDir.x * stub, y: start.y + startDir.y * stub } : { ...start };
  const e1 = endDir ? { x: end.x + endDir.x * stub, y: end.y + endDir.y * stub } : { ...end };

  // Obstacles: inflated; shrink/drop those that swallow the stub points (shapes placed very close together).
  const obstacles: Rect[] = [];
  for (const o of req.obstacles) {
    let r = inflate(o, MARGIN);
    if (strictlyInside(s1, r) || strictlyInside(e1, r)) r = o;
    if (strictlyInside(s1, r) || strictlyInside(e1, r)) continue;
    obstacles.push(r);
  }

  const xsSet = new Set<number>([s1.x, e1.x, (s1.x + e1.x) / 2]);
  const ysSet = new Set<number>([s1.y, e1.y, (s1.y + e1.y) / 2]);
  let minX = Math.min(s1.x, e1.x), maxX = Math.max(s1.x, e1.x), minY = Math.min(s1.y, e1.y), maxY = Math.max(s1.y, e1.y);
  for (const r of obstacles) {
    xsSet.add(r.x).add(r.x + r.w);
    ysSet.add(r.y).add(r.y + r.h);
    minX = Math.min(minX, r.x);
    maxX = Math.max(maxX, r.x + r.w);
    minY = Math.min(minY, r.y);
    maxY = Math.max(maxY, r.y + r.h);
  }
  xsSet.add(minX - 20).add(maxX + 20);
  ysSet.add(minY - 20).add(maxY + 20);
  const xs = [...xsSet].sort((a, b) => a - b);
  const ys = [...ysSet].sort((a, b) => a - b);
  const W = xs.length;
  const H = ys.length;
  const idx = (i: number, j: number) => j * W + i;
  const blocked = new Uint8Array(W * H);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const p = { x: xs[i]!, y: ys[j]! };
      if (obstacles.some((r) => strictlyInside(p, r))) blocked[idx(i, j)] = 1;
    }
  const si = idx(xs.indexOf(s1.x), ys.indexOf(s1.y));
  const ei = idx(xs.indexOf(e1.x), ys.indexOf(e1.y));
  blocked[si] = 0;
  blocked[ei] = 0;

  const canStep = (i: number, j: number, i2: number, j2: number) => {
    if (i2 < 0 || j2 < 0 || i2 >= W || j2 >= H || blocked[idx(i2, j2)]) return false;
    const a = { x: xs[i]!, y: ys[j]! };
    const b = { x: xs[i2]!, y: ys[j2]! };
    return !obstacles.some((r) => segmentHitsRect(a, b, r));
  };

  // A* over (node, incoming direction). Direction 4 = "no direction yet".
  const startD = dirIndex(startDir);
  const endD = endDir ? dirIndex({ x: -endDir.x, y: -endDir.y }) : -1;
  const N = W * H * 5;
  const g = new Float64Array(N).fill(Infinity);
  const prev = new Int32Array(N).fill(-1);
  const heap = new Heap();
  const ex = xs[ei % W]!, ey = ys[Math.floor(ei / W)]!;
  const hcost = (n: number) => Math.abs(xs[n % W]! - ex) + Math.abs(ys[Math.floor(n / W)]! - ey);
  const s0 = si * 5 + (startD >= 0 ? startD : 4);
  g[s0] = 0;
  heap.push(hcost(si), s0);
  let goal = -1;
  while (heap.size) {
    const st = heap.pop();
    const node = Math.floor(st / 5);
    const d = st % 5;
    if (node === ei) {
      goal = st;
      break;
    }
    const i = node % W;
    const j = Math.floor(node / W);
    for (let nd = 0; nd < 4; nd++) {
      if (d < 4 && (nd + 2) % 4 === d) continue; // no U-turns
      const dv = DIRS[nd]!;
      // Step to the next grid coordinate in that direction.
      const i2 = i + dv.x;
      const j2 = j + dv.y;
      if (!canStep(i, j, i2, j2)) continue;
      const n2 = idx(i2, j2);
      let cost = g[st]! + Math.abs(xs[i2]! - xs[i]!) + Math.abs(ys[j2]! - ys[j]!);
      if (d < 4 && d !== nd) cost += BEND_PENALTY;
      if (n2 === ei && endD >= 0 && nd !== endD) cost += BEND_PENALTY * 2;
      const s2 = n2 * 5 + nd;
      if (cost < g[s2]!) {
        g[s2] = cost;
        prev[s2] = st;
        heap.push(cost + hcost(n2), s2);
      }
    }
  }
  if (goal < 0) return fallback(start, s1, e1, end, startDir);
  const path: Point[] = [];
  for (let st = goal; st >= 0; st = prev[st]!) {
    const node = Math.floor(st / 5);
    path.push({ x: xs[node % W]!, y: ys[Math.floor(node / W)]! });
  }
  path.reverse();
  return simplify(orthogonalize([start, ...path, end], startDir ? startDir.x !== 0 : true));
}

function fallback(start: Point, s1: Point, e1: Point, end: Point, startDir: Point | null): Point[] {
  const mid = startDir && startDir.y !== 0 ? [{ x: s1.x, y: (s1.y + e1.y) / 2 }, { x: e1.x, y: (s1.y + e1.y) / 2 }] : [{ x: (s1.x + e1.x) / 2, y: s1.y }, { x: (s1.x + e1.x) / 2, y: e1.y }];
  return simplify(orthogonalize([start, s1, ...mid, e1, end], startDir ? startDir.x !== 0 : true));
}
