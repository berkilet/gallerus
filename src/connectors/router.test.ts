import { describe, expect, it } from 'vitest';
import type { Rect } from '../model/types';
import { orthogonalRoute, segmentHitsRect, simplify } from './router';

function check(points: { x: number; y: number }[], obstacles: Rect[]) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    // orthogonal
    expect(a.x === b.x || a.y === b.y).toBe(true);
    for (const o of obstacles) expect(segmentHitsRect(a, b, o), `segment ${JSON.stringify([a, b])} crosses ${JSON.stringify(o)}`).toBe(false);
  }
}

describe('orthogonal router', () => {
  it('connects facing sides with a straight line', () => {
    const r = orthogonalRoute({ start: { x: 100, y: 50 }, startDir: { x: 1, y: 0 }, end: { x: 300, y: 50 }, endDir: { x: -1, y: 0 }, obstacles: [] });
    expect(r).toEqual([{ x: 100, y: 50 }, { x: 300, y: 50 }]);
  });

  it('tight vertical gap: straight line, no loop', () => {
    const a: Rect = { x: 0, y: 0, w: 200, h: 80 };
    const b: Rect = { x: 0, y: 120, w: 200, h: 80 };
    const r = orthogonalRoute({ start: { x: 100, y: 80 }, startDir: { x: 0, y: 1 }, end: { x: 100, y: 120 }, endDir: { x: 0, y: -1 }, obstacles: [a, b] });
    expect(r).toEqual([{ x: 100, y: 80 }, { x: 100, y: 120 }]);
  });

  it('goes around an obstacle in between', () => {
    const blocker: Rect = { x: 180, y: 0, w: 60, h: 100 };
    const r = orthogonalRoute({ start: { x: 100, y: 50 }, startDir: { x: 1, y: 0 }, end: { x: 320, y: 50 }, endDir: { x: -1, y: 0 }, obstacles: [blocker] });
    check(r, [blocker]);
    expect(r[0]).toEqual({ x: 100, y: 50 });
    expect(r[r.length - 1]).toEqual({ x: 320, y: 50 });
    expect(r.length).toBeGreaterThan(2);
  });

  it('never crosses source or target shapes and leaves along the side normal', () => {
    const a: Rect = { x: 0, y: 0, w: 100, h: 60 };
    const b: Rect = { x: 0, y: 200, w: 100, h: 60 };
    // From a's top to b's bottom: must wrap around both.
    const r = orthogonalRoute({ start: { x: 50, y: 0 }, startDir: { x: 0, y: -1 }, end: { x: 50, y: 260 }, endDir: { x: 0, y: 1 }, obstacles: [a, b] });
    check(r.slice(1, -1), [a, b]);
    expect(r[1]!.y).toBeLessThan(0);
    expect(r[r.length - 2]!.y).toBeGreaterThan(260);
  });

  it('prefers fewer bends', () => {
    const r = orthogonalRoute({ start: { x: 0, y: 0 }, startDir: { x: 1, y: 0 }, end: { x: 200, y: 200 }, endDir: { x: 0, y: -1 }, obstacles: [] });
    // A single elbow: right, then down.
    expect(r).toEqual([{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 200 }]);
  });

  it('handles a maze of obstacles', () => {
    const obs: Rect[] = [];
    for (let i = 0; i < 6; i++) obs.push({ x: 80 + i * 90, y: (i % 2) * 120 - 40, w: 40, h: 160 });
    const r = orthogonalRoute({ start: { x: 0, y: 40 }, startDir: { x: 1, y: 0 }, end: { x: 700, y: 40 }, endDir: { x: -1, y: 0 }, obstacles: obs });
    check(r, obs);
  });

  it('works with free ends', () => {
    const r = orthogonalRoute({ start: { x: 0, y: 0 }, startDir: null, end: { x: 100, y: 80 }, endDir: null, obstacles: [] });
    check(r, []);
    expect(r[0]).toEqual({ x: 0, y: 0 });
    expect(r[r.length - 1]).toEqual({ x: 100, y: 80 });
  });

  it('simplify drops duplicates and collinear points', () => {
    expect(simplify([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 5, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }])).toEqual([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }]);
  });
});
