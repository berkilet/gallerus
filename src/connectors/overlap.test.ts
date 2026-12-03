import { describe, expect, it } from 'vitest';
import { deserialize, serialize, createDocument } from '../model/document';
import type { Point } from '../model/geometry';
import { findJunctions, junctionDiameter, overlaps, separateOpposite, shiftPolyline, drawnRoute } from './overlap';
import { boundEnd, createConnector, createShape } from '../model/defaults';

const P = (x: number, y: number): Point => ({ x, y });
const routes = (r: Record<string, Point[]>) => new Map(Object.entries(r));

describe('junctions', () => {
  it('marks where two arrows from the same point split', () => {
    // Shared trunk down from (0,0) to (0,40), then one goes left, the other right.
    const j = findJunctions(routes({ a: [P(0, 0), P(0, 40), P(-100, 40)], b: [P(0, 0), P(0, 40), P(100, 40)] }));
    expect(j.get('a')).toEqual([P(0, 40)]);
    expect(j.get('b')).toEqual([P(0, 40)]);
  });

  it('marks where one arrow turns off while the other goes straight on', () => {
    const j = findJunctions(routes({ a: [P(0, 0), P(0, 100)], b: [P(0, 0), P(0, 40), P(80, 40)] }));
    expect(j.get('a')).toEqual([P(0, 40)]);
  });

  it('ignores crossings, merges, and arrows that turn together', () => {
    expect(findJunctions(routes({ a: [P(-50, 0), P(50, 0)], b: [P(0, -50), P(0, 50)] })).size).toBe(0);
    // Two arrows joining a trunk into the same target: no split.
    expect(findJunctions(routes({ a: [P(-50, 0), P(0, 0), P(0, 100)], b: [P(50, 0), P(0, 0), P(0, 100)] })).size).toBe(0);
    // Same path round a corner, then split later: one dot, at the split only.
    const j = findJunctions(routes({ a: [P(0, 0), P(0, 40), P(80, 40), P(80, 100)], b: [P(0, 0), P(0, 40), P(140, 40)] }));
    expect(j.get('a')).toEqual([P(80, 40)]);
  });

  it('does not treat opposite arrows as a split', () => {
    expect(findJunctions(routes({ a: [P(0, 0), P(0, 100)], b: [P(0, 100), P(0, 0)] })).size).toBe(0);
  });

  it('dot size follows the stroke width', () => {
    expect(junctionDiameter(1)).toBe(5);
    expect(junctionDiameter(1.5)).toBe(6);
    expect(junctionDiameter(2.5)).toBe(8);
  });
});

describe('opposite arrows', () => {
  it('moves both arrows apart over the whole shared stretch, each to its own right', () => {
    const { opposite, shifted } = separateOpposite(routes({ a: [P(0, 0), P(100, 0)], b: [P(100, 0), P(0, 0)] }), 7);
    expect([...opposite].sort()).toEqual(['a', 'b']);
    expect(shifted.get('a')).toEqual([P(0, 3.5), P(100, 3.5)]);
    expect(shifted.get('b')).toEqual([P(100, -3.5), P(0, -3.5)]);
  });

  it('leaves arrows going the same way alone', () => {
    const r = separateOpposite(routes({ a: [P(0, 0), P(100, 0)], b: [P(0, 0), P(100, 0)] }));
    expect(r.opposite.size).toBe(0);
  });

  it('shifts only the shared part, with ramps at both ends', () => {
    // a runs 0→300 on y=0; b runs back along 200→100 only.
    const { shifted } = separateOpposite(routes({ a: [P(0, 0), P(300, 0)], b: [P(200, -50), P(200, 0), P(100, 0), P(100, 50)] }), 8);
    const a = shifted.get('a')!;
    expect(a).toEqual([P(0, 0), P(90, 0), P(100, 4), P(200, 4), P(210, 0), P(300, 0)]);
    const b = shifted.get('b')!;
    // b turns into the stretch and out of it at its own corners, offset to its right (−y when heading left).
    expect(b).toEqual([P(200, -50), P(200, -4), P(100, -4), P(100, 50)]);
  });

  it('moves a whole corner when both segments are shifted', () => {
    const pts = [P(0, 0), P(100, 0), P(100, 100)];
    const out = shiftPolyline(pts, new Map([[0, [[0, 100]]], [1, [[0, 100]]]]), 4);
    // Right of "east" is +y, right of "south" is −x.
    expect(out).toEqual([P(0, 4), P(96, 4), P(96, 100)]);
  });
});

describe('document settings', () => {
  const doc = () => {
    const d = createDocument();
    const a = createShape('rect', 60, 30, { w: 120, h: 60 });
    const b = createShape('rect', 460, 30, { w: 120, h: 60 });
    d.elements[a.id] = a;
    d.elements[b.id] = b;
    const ab = createConnector(boundEnd(a.id, 'right'), boundEnd(b.id, 'left'));
    const ba = createConnector(boundEnd(b.id, 'left'), boundEnd(a.id, 'right'));
    d.elements[ab.id] = ab;
    d.elements[ba.id] = ba;
    return { d, ab, ba };
  };

  it('are off by default and only change the drawing when on', () => {
    const { d, ab } = doc();
    expect(overlaps(d).opposite.has(ab.id)).toBe(true);
    const plain = drawnRoute(d.elements[ab.id] as typeof ab, d);
    const y = plain.points[0]!.y;
    expect(plain.points.every((p) => p.y === y)).toBe(true);
    d.settings = { separateOpposite: true };
    const moved = drawnRoute(d.elements[ab.id] as typeof ab, { ...d, elements: { ...d.elements } });
    expect(moved.points.every((p) => p.y === y + 3.5)).toBe(true);
  });

  it('round-trip through the file only when on, and old files have none', () => {
    const { d } = doc();
    expect(JSON.parse(serialize(d)).settings).toBeUndefined();
    d.settings = { junctionDots: true, separateOpposite: false };
    expect(JSON.parse(serialize(d)).settings).toEqual({ junctionDots: true });
    expect(deserialize(serialize(d)).settings).toEqual({ junctionDots: true });
    expect(deserialize(JSON.stringify({ app: 'taslak', schemaVersion: 1, id: 'x', elements: [] })).settings).toBeUndefined();
  });
});
