import { beforeAll, describe, expect, it } from 'vitest';
import { anchorPoint, facingSide, nearestSide } from '../connectors/anchors';
import { computeRoute, pointAt, projectOnRoute } from '../connectors/route';
import { segmentHitsRect } from '../connectors/router';
import { boundEnd, createConnector, createShape, freeEnd } from '../model/defaults';
import { createDocument, deserialize, serialize } from '../model/document';
import { elementBounds } from '../model/geometry';
import type { ConnectorElement, ShapeElement } from '../model/types';
import { setMeasurer } from '../text/layout';
import { fontkitMeasurer } from '../text/testMeasurer';
import { addElements, cloneElements, deleteElements, moveElements, setPositions } from './commands';
import { createDocStore } from './docStore';
import { quickAdd, quickAddRect } from './quickAdd';

beforeAll(() => setMeasurer(fontkitMeasurer));

function shape(kind: ShapeElement['shape'], cx: number, cy: number) {
  return createShape(kind, cx, cy);
}

describe('anchors', () => {
  it('side midpoints of a rect lie on its box', () => {
    const r = shape('rect', 100, 100); // 160x80 → x 24..184? snapped
    const p = anchorPoint(r, 'right', 0.5);
    expect(p).toEqual({ x: r.x + r.w, y: r.y + r.h / 2 });
  });

  it('positions along an ellipse side are projected onto the ellipse', () => {
    const e = shape('ellipse', 0, 0);
    const p = anchorPoint(e, 'top', 0.1);
    const c = { x: e.x + e.w / 2, y: e.y + e.h / 2 };
    const v = ((p.x - c.x) / (e.w / 2)) ** 2 + ((p.y - c.y) / (e.h / 2)) ** 2;
    expect(v).toBeCloseTo(1, 6);
  });

  it('rotation moves anchors', () => {
    const r = { ...shape('rect', 0, 0), rotation: 90 };
    const p = anchorPoint(r, 'right', 0.5);
    expect(p.x).toBeCloseTo(r.x + r.w / 2);
    expect(p.y).toBeCloseTo(r.y + r.h / 2 + r.w / 2);
  });

  it('facing side and nearest side', () => {
    const r = shape('rect', 0, 0);
    expect(facingSide(r, { x: 500, y: 10 })).toBe('right');
    expect(facingSide(r, { x: 0, y: -400 })).toBe('top');
    const n = nearestSide(r, { x: r.x + r.w * 0.25, y: r.y + r.h + 2 });
    expect(n.side).toBe('bottom');
    expect(n.t).toBeCloseTo(0.25);
  });
});

describe('connector routes', () => {
  it('routes around a shape in between and follows moved shapes', () => {
    const store = createDocStore(createDocument());
    const a = shape('rect', 0, 0);
    const b = shape('rect', 600, 0);
    const blocker = shape('rect', 300, 0);
    const c = createConnector(boundEnd(a.id), boundEnd(b.id));
    addElements(store, [a, b, blocker, c]);
    const check = () => {
      const doc = store.getState().doc;
      const r = computeRoute(doc.elements[c.id] as ConnectorElement, doc);
      const box = elementBounds(doc.elements[blocker.id]!);
      for (let i = 1; i < r.points.length; i++) expect(segmentHitsRect(r.points[i - 1]!, r.points[i]!, box)).toBe(false);
      return r;
    };
    const r1 = check();
    expect(r1.points.length).toBeGreaterThan(2);
    moveElements(store, [b.id], 0, 240);
    const r2 = check();
    expect(r2.points[r2.points.length - 1]!.y).toBeGreaterThan(r1.points[r1.points.length - 1]!.y);
    // Cache: same doc → same object.
    const doc = store.getState().doc;
    expect(computeRoute(doc.elements[c.id] as ConnectorElement, doc)).toBe(computeRoute(doc.elements[c.id] as ConnectorElement, doc));
  });

  it('straight routes start on the outline toward the other shape', () => {
    const doc = createDocument();
    const a = shape('ellipse', 0, 0);
    const b = shape('rect', 400, 0);
    const c = createConnector(boundEnd(a.id), boundEnd(b.id), { routing: 'straight' });
    for (const e of [a, b, c]) doc.elements[e.id] = e;
    const r = computeRoute(c, doc);
    expect(r.points).toHaveLength(2);
    expect(r.points[0]!.x).toBeCloseTo(a.x + a.w, 0);
    expect(r.points[1]!.x).toBeCloseTo(b.x, 0);
  });

  it('curves have bezier controls and labels slide along the path', () => {
    const doc = createDocument();
    const c = createConnector(freeEnd(0, 0), freeEnd(200, 100), { routing: 'curve' });
    doc.elements[c.id] = c;
    const r = computeRoute(c, doc);
    expect(r.bezier).not.toBeNull();
    const mid = pointAt(r, 0.5).p;
    expect(projectOnRoute(r, mid).t).toBeCloseTo(0.5, 1);
  });
});

describe('connector commands', () => {
  it('deleting a shape removes attached connectors (undo restores both)', () => {
    const store = createDocStore(createDocument());
    const a = shape('rect', 0, 0);
    const b = shape('rect', 400, 0);
    const c = createConnector(boundEnd(a.id), boundEnd(b.id));
    addElements(store, [a, b, c]);
    deleteElements(store, [a.id]);
    expect(store.getState().doc.elements[c.id]).toBeUndefined();
    store.undo();
    expect(store.getState().doc.elements[c.id]).toBeDefined();
  });

  it('clone remaps bindings inside the set and frees the others', () => {
    const doc = createDocument();
    const a = shape('rect', 0, 0);
    const b = shape('rect', 400, 0);
    const c = createConnector(boundEnd(a.id), boundEnd(b.id));
    for (const e of [a, b, c]) doc.elements[e.id] = e;
    const [ca, cc] = cloneElements([a, c], 16, 16, doc) as [ShapeElement, ConnectorElement];
    expect(cc.start.elementId).toBe(ca.id);
    expect(cc.end.elementId).toBeNull();
    expect(cc.end.x).toBeCloseTo(b.x + 16);
  });

  it('moving a free connector moves its ends', () => {
    const store = createDocStore(createDocument());
    const c = createConnector(freeEnd(0, 0), freeEnd(100, 0));
    addElements(store, [c]);
    moveElements(store, [c.id], 10, 20);
    const m = store.getState().doc.elements[c.id] as ConnectorElement;
    expect([m.start.x, m.start.y, m.end.x, m.end.y]).toEqual([10, 20, 110, 20]);
  });

  it('manual waypoints follow when both shapes move together', () => {
    const store = createDocStore(createDocument());
    const a = shape('rect', 0, 0);
    const b = shape('rect', 400, 200);
    const c = createConnector(boundEnd(a.id), boundEnd(b.id), { waypoints: [{ x: 200, y: 0 }, { x: 200, y: 200 }] });
    addElements(store, [a, b, c]);
    setPositions(store, { [a.id]: { x: a.x + 8, y: a.y }, [b.id]: { x: b.x + 8, y: b.y } });
    expect((store.getState().doc.elements[c.id] as ConnectorElement).waypoints![0]!.x).toBe(208);
  });

  it('connectors survive a JSON round trip', () => {
    const doc = createDocument();
    const a = shape('rect', 0, 0);
    const c = createConnector(boundEnd(a.id, 'right', 0.3), freeEnd(300, 50), { text: 'Evet', endCap: 'triangle' });
    for (const e of [a, c]) doc.elements[e.id] = e;
    expect(deserialize(serialize(doc))).toEqual(doc);
  });
});

describe('quick add', () => {
  it('adds an aligned, connected copy to the right and selects it', () => {
    const store = createDocStore(createDocument());
    const a = shape('diamond', 0, 0);
    a.text = 'Karar';
    addElements(store, [a]);
    const id = quickAdd(store, a.id, 'right')!;
    const s = store.getState();
    const n = s.doc.elements[id] as ShapeElement;
    expect(n.shape).toBe('diamond');
    expect(n.text).toBe('');
    expect(n.y).toBe(a.y);
    expect(n.x).toBe(a.x + a.w + 64);
    const conn = Object.values(s.doc.elements).find((e) => e.type === 'connector') as ConnectorElement;
    expect(conn.start).toMatchObject({ elementId: a.id, side: 'right' });
    expect(conn.end).toMatchObject({ elementId: id, side: 'left' });
    expect(s.selection).toEqual([id]);
    expect(s.past).toHaveLength(2); // add + quick add
    store.undo();
    expect(Object.keys(store.getState().doc.elements)).toEqual([a.id]);
  });

  it('shifts sideways when the spot is taken', () => {
    const doc = createDocument();
    const a = shape('rect', 0, 0);
    const blocker = { ...shape('rect', 0, 0), x: a.x, y: a.y + a.h + 64 };
    for (const e of [a, blocker]) doc.elements[e.id] = e;
    const r = quickAddRect(doc, a, 'bottom');
    expect(r.y).toBe(a.y + a.h + 64);
    expect(r.x).not.toBe(a.x);
  });
});
