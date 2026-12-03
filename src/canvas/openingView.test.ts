import { describe, expect, it } from 'vitest';
import { boundsOf } from '../connectors/route';
import { boundEnd, createConnector, createShape } from '../model/defaults';
import { createDocument } from '../model/document';
import { unionRects } from '../model/geometry';
import type { Element, Rect, TaslakDocument } from '../model/types';
import { FIT_PAD, openingView, READABLE_ZOOM } from './openingView';

const VIEW = { w: 1100, h: 760 };
const AW = VIEW.w - FIT_PAD.left - FIT_PAD.right;
const AH = VIEW.h - FIT_PAD.top - FIT_PAD.bottom;

function doc(els: Element[]): TaslakDocument {
  const d = createDocument();
  els.forEach((e, i) => (d.elements[e.id] = { ...e, z: i }));
  return d;
}
/** A chain of boxes connected in order. */
function chain(points: [number, number][]): Element[] {
  const boxes = points.map(([x, y], i) => createShape('roundRect', x, y, { text: `Adım ${i + 1}` }));
  const conns = boxes.slice(1).map((b, i) => createConnector(boundEnd(boxes[i]!.id), boundEnd(b.id)));
  return [...boxes, ...conns];
}
const toScreen = (v: { x: number; y: number; zoom: number }, r: Rect) => ({ x: r.x * v.zoom + v.x, y: r.y * v.zoom + v.y, w: r.w * v.zoom, h: r.h * v.zoom });
const inView = (r: { x: number; y: number; w: number; h: number }) => r.x >= 0 && r.y >= 0 && r.x + r.w <= VIEW.w && r.y + r.h <= VIEW.h;
const contentOf = (d: TaslakDocument) => unionRects(Object.values(d.elements).map((e) => boundsOf(e, d)))!;

describe('opening view', () => {
  it('fits and centres a small diagram, never above 100 %', () => {
    const d = doc(chain([[0, 0], [0, 140], [0, 280]]));
    const v = openingView(d, VIEW)!;
    expect(v.clamped).toBe(false);
    expect(v.zoom).toBe(1);
    const s = toScreen(v, contentOf(d));
    expect(s.x - FIT_PAD.left).toBeCloseTo(AW - (s.x - FIT_PAD.left + s.w), 0);
    expect(s.y - FIT_PAD.top).toBeCloseTo(AH - (s.y - FIT_PAD.top + s.h), 0);
  });

  it('fits a medium diagram between 80 and 100 %', () => {
    const d = doc(chain(Array.from({ length: 5 }, (_, i) => [0, i * 160] as [number, number])));
    const v = openingView(d, VIEW)!;
    expect(v.clamped).toBe(false);
    expect(v.zoom).toBeGreaterThanOrEqual(READABLE_ZOOM);
    expect(v.zoom).toBeLessThan(1);
    expect(inView(toScreen(v, contentOf(d)))).toBe(true);
  });

  it('opens a long top-down flow at 80 % with its top edge in view, centred across', () => {
    const d = doc(chain(Array.from({ length: 14 }, (_, i) => [0, i * 140] as [number, number])));
    const v = openingView(d, VIEW)!;
    expect(v).toMatchObject({ clamped: true, start: 'down', zoom: READABLE_ZOOM });
    const s = toScreen(v, contentOf(d));
    expect(s.y).toBeCloseTo(FIT_PAD.top, 5);
    expect(s.x + s.w / 2).toBeCloseTo(FIT_PAD.left + AW / 2, 5);
  });

  it('keeps the first step visible when a top-down flow is also wider than the view', () => {
    // A root at the far left with eight branches spreading right, each running down.
    const root = createShape('roundRect', 0, 0, { text: 'Başla' });
    const els: Element[] = [root];
    for (let b = 0; b < 8; b++) {
      const branch = chain(Array.from({ length: 10 }, (_, i) => [b * 400, 300 + i * 140] as [number, number]));
      els.push(...branch, createConnector(boundEnd(root.id), boundEnd(branch[0]!.id)));
    }
    const d = doc(els);
    const v = openingView(d, VIEW)!;
    expect(v.start).toBe('down');
    expect(inView(toScreen(v, boundsOf(root, d)))).toBe(true);
  });

  it('opens a long left-to-right flow at its left edge, centred vertically', () => {
    const d = doc(chain(Array.from({ length: 12 }, (_, i) => [i * 240, 0] as [number, number])));
    const v = openingView(d, VIEW)!;
    expect(v).toMatchObject({ clamped: true, start: 'right' });
    const s = toScreen(v, contentOf(d));
    expect(s.x).toBeCloseTo(FIT_PAD.left, 5);
    expect(s.y + s.h / 2).toBeCloseTo(FIT_PAD.top + AH / 2, 5);
  });

  it('centres the root of a big mind map', () => {
    const root = createShape('mindRoot', 0, 0, { text: 'Merkez' });
    const kids = Array.from({ length: 16 }, (_, i) => createShape('mind', Math.cos(i) * 1400, Math.sin(i) * 900, { text: `Dal ${i}` }));
    const d = doc([root, ...kids]);
    const v = openingView(d, VIEW)!;
    expect(v.start).toBe('mindmap');
    const r = toScreen(v, boundsOf(root, d));
    expect(r.x + r.w / 2).toBeCloseTo(FIT_PAD.left + AW / 2, 5);
    expect(r.y + r.h / 2).toBeCloseTo(FIT_PAD.top + AH / 2, 5);
  });

  it('puts the first kanban column on the left', () => {
    const cols = Array.from({ length: 6 }, (_, i) => createShape('column', 200 + i * 320, 600, { w: 280, h: 1000 }));
    const d = doc(cols);
    const v = openingView(d, VIEW)!;
    expect(v.start).toBe('kanban');
    const r = toScreen(v, boundsOf(cols[0]!, d));
    expect(r.x).toBeCloseTo(FIT_PAD.left, 5);
    expect(r.y).toBeCloseTo(FIT_PAD.top, 5);
  });

  it('starts a wireframe at its first frame (reading order)', () => {
    const frames = [0, 1, 2, 3].map((i) => createShape('frame', 300 + (i % 2) * 1600, 400 + Math.floor(i / 2) * 1200, { w: 1440, h: 1000, text: `Ekran ${i + 1}` }));
    const d = doc([frames[3]!, frames[1]!, frames[0]!, frames[2]!]);
    const v = openingView(d, VIEW)!;
    expect(v.start).toBe('wireframe');
    const r = toScreen(v, boundsOf(frames[0]!, d));
    expect(r.x).toBeCloseTo(FIT_PAD.left, 5);
    expect(r.y).toBeGreaterThan(FIT_PAD.top);
    expect(r.y).toBeLessThan(FIT_PAD.top + 40);
  });

  it('falls back to the top-left corner and handles an empty page', () => {
    const scattered = Array.from({ length: 20 }, (_, i) => createShape('rect', (i % 5) * 900, Math.floor(i / 5) * 700));
    const d = doc(scattered);
    const v = openingView(d, VIEW)!;
    expect(v.start).toBe('topLeft');
    const s = toScreen(v, contentOf(d));
    expect(s.x).toBeCloseTo(FIT_PAD.left, 5);
    expect(s.y).toBeCloseTo(FIT_PAD.top, 5);
    expect(openingView(createDocument(), VIEW)).toBeNull();
  });
});
