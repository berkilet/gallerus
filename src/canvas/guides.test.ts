import { describe, expect, it } from 'vitest';
import { computeSnap } from './guides';

const R = (x: number, y: number, w = 100, h = 50) => ({ x, y, w, h });

describe('smart guides', () => {
  it('snaps left edges and reports a vertical guide', () => {
    const r = computeSnap(R(103, 200), [R(100, 0)], 6);
    expect(r.dx).toBe(-3);
    expect(r.guides.some((g) => g.axis === 'x' && g.pos === 100)).toBe(true);
  });

  it('snaps centers', () => {
    const r = computeSnap(R(0, 104, 100, 40), [R(300, 100, 100, 50)], 6);
    // moving center y = 124 → other center 125
    expect(r.dy).toBe(1);
  });

  it('does nothing outside the threshold', () => {
    const r = computeSnap(R(120, 300), [R(100, 0)], 6);
    expect(r).toEqual({ dx: 0, dy: 0, guides: [], gaps: [] });
  });

  it('centers between two neighbours (equal spacing) and shows gap markers', () => {
    // A [0..100], B [300..400]; moving width 100 at x=147 → equal gaps when x=150.
    const r = computeSnap(R(147, 0), [R(0, 0), R(300, 0)], 6);
    expect(r.dx).toBe(3);
    expect(r.gaps.filter((g) => g.axis === 'x')).toHaveLength(2);
  });

  it('continues a row with the same gap', () => {
    // A [0..100], B [150..250] → gap 50; moving should snap to x = 300.
    const r = computeSnap(R(304, 0), [R(0, 0), R(150, 0)], 6);
    expect(r.dx).toBe(-4);
    expect(r.gaps.length).toBeGreaterThanOrEqual(2);
  });
});
