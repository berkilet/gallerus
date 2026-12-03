/**
 * Smart alignment (SPEC 6.4): edge/center alignment guides and equal-spacing snapping for a moving box.
 * Pure geometry; the canvas applies the returned delta and draws the guides.
 */
import type { Rect } from '../model/types';

export interface GuideLine {
  /** 'x' = vertical line at x = pos; 'y' = horizontal line at y = pos. */
  axis: 'x' | 'y';
  pos: number;
  from: number;
  to: number;
}

export interface GapMarker {
  axis: 'x' | 'y';
  /** Segment along the axis from a to b, drawn at cross-axis coordinate `at`. */
  a: number;
  b: number;
  at: number;
}

export interface SnapResult {
  dx: number;
  dy: number;
  guides: GuideLine[];
  gaps: GapMarker[];
}

type Axis = 'x' | 'y';
const lo = (r: Rect, ax: Axis) => (ax === 'x' ? r.x : r.y);
const size = (r: Rect, ax: Axis) => (ax === 'x' ? r.w : r.h);
const hi = (r: Rect, ax: Axis) => lo(r, ax) + size(r, ax);
const mid = (r: Rect, ax: Axis) => lo(r, ax) + size(r, ax) / 2;
const other = (ax: Axis): Axis => (ax === 'x' ? 'y' : 'x');
const shift = (r: Rect, ax: Axis, d: number): Rect => (ax === 'x' ? { ...r, x: r.x + d } : { ...r, y: r.y + d });

interface Candidate {
  d: number;
  kind: 'align' | 'gap';
}

function axisCandidates(m: Rect, others: Rect[], ax: Axis, thr: number): Candidate[] {
  const out: Candidate[] = [];
  const mv = [lo(m, ax), mid(m, ax), hi(m, ax)];
  for (const o of others) {
    for (const ov of [lo(o, ax), mid(o, ax), hi(o, ax)]) {
      for (const v of mv) if (Math.abs(ov - v) <= thr) out.push({ d: ov - v, kind: 'align' });
    }
  }
  // Equal spacing among boxes that overlap on the cross axis.
  const ox = other(ax);
  const row = others.filter((o) => lo(o, ox) < hi(m, ox) && hi(o, ox) > lo(m, ox));
  const before = row.filter((o) => hi(o, ax) <= lo(m, ax) + thr).sort((a, b) => hi(b, ax) - hi(a, ax));
  const after = row.filter((o) => lo(o, ax) >= hi(m, ax) - thr).sort((a, b) => lo(a, ax) - lo(b, ax));
  const A = before[0];
  const B = after[0];
  if (A && B) {
    const gl = lo(m, ax) - hi(A, ax);
    const gr = lo(B, ax) - hi(m, ax);
    if (Math.abs(gl - gr) <= 2 * thr) out.push({ d: (gr - gl) / 2, kind: 'gap' });
  }
  if (A && before[1]) {
    const g = lo(A, ax) - hi(before[1], ax);
    const gl = lo(m, ax) - hi(A, ax);
    if (g > 0 && Math.abs(gl - g) <= thr) out.push({ d: g - gl, kind: 'gap' });
  }
  if (B && after[1]) {
    const g = lo(after[1], ax) - hi(B, ax);
    const gr = lo(B, ax) - hi(m, ax);
    if (g > 0 && Math.abs(gr - g) <= thr) out.push({ d: gr - g, kind: 'gap' });
  }
  return out;
}

function best(cands: Candidate[]): Candidate | null {
  let b: Candidate | null = null;
  for (const c of cands) {
    if (!b || Math.abs(c.d) < Math.abs(b.d) - 0.01 || (Math.abs(Math.abs(c.d) - Math.abs(b.d)) <= 0.01 && c.kind === 'align' && b.kind === 'gap')) b = c;
  }
  return b;
}

function guidesFor(m: Rect, others: Rect[], ax: Axis): GuideLine[] {
  const ox = other(ax);
  const out: GuideLine[] = [];
  const seen = new Set<number>();
  for (const v of [lo(m, ax), mid(m, ax), hi(m, ax)]) {
    const matches = others.filter((o) => [lo(o, ax), mid(o, ax), hi(o, ax)].some((ov) => Math.abs(ov - v) < 0.5));
    if (!matches.length || seen.has(Math.round(v * 2))) continue;
    seen.add(Math.round(v * 2));
    const from = Math.min(lo(m, ox), ...matches.map((o) => lo(o, ox)));
    const to = Math.max(hi(m, ox), ...matches.map((o) => hi(o, ox)));
    out.push({ axis: ax, pos: v, from, to });
  }
  return out;
}

function gapsFor(m: Rect, others: Rect[], ax: Axis): GapMarker[] {
  const ox = other(ax);
  const row = [...others.filter((o) => lo(o, ox) < hi(m, ox) && hi(o, ox) > lo(m, ox)), m].sort((a, b) => lo(a, ax) - lo(b, ax));
  const i = row.indexOf(m);
  const gap = (a: Rect, b: Rect) => lo(b, ax) - hi(a, ax);
  const markers: GapMarker[] = [];
  const near = (g1: number, g2: number) => Math.abs(g1 - g2) < 0.5 && g1 > 0;
  const at = (a: Rect, b: Rect) => (Math.max(lo(a, ox), lo(b, ox)) + Math.min(hi(a, ox), hi(b, ox))) / 2;
  const L = row[i - 1], R = row[i + 1], L2 = row[i - 2], R2 = row[i + 2];
  const add = (a: Rect, b: Rect) => markers.push({ axis: ax, a: hi(a, ax), b: lo(b, ax), at: at(a, b) });
  if (L && R && near(gap(L, m), gap(m, R))) (add(L, m), add(m, R));
  if (L && L2 && near(gap(L2, L), gap(L, m))) (add(L2, L), add(L, m));
  if (R && R2 && near(gap(m, R), gap(R, R2))) (add(m, R), add(R, R2));
  return markers;
}

/** Snaps `moving` to the other boxes; threshold is in world units (use pixels / zoom). */
export function computeSnap(moving: Rect, others: Rect[], threshold: number): SnapResult {
  const bx = best(axisCandidates(moving, others, 'x', threshold));
  const by = best(axisCandidates(moving, others, 'y', threshold));
  const dx = bx?.d ?? 0;
  const dy = by?.d ?? 0;
  const snapped = shift(shift(moving, 'x', dx), 'y', dy);
  const guides = [...(bx ? guidesFor(snapped, others, 'x') : []), ...(by ? guidesFor(snapped, others, 'y') : [])];
  const gaps = [...(bx ? gapsFor(snapped, others, 'x') : []), ...(by ? gapsFor(snapped, others, 'y') : [])];
  return { dx, dy, guides, gaps };
}
