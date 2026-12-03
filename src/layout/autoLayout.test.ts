import { beforeAll, describe, expect, it } from 'vitest';
import { boundEnd, createConnector, createShape } from '../model/defaults';
import { createDocument } from '../model/document';
import { elementBounds } from '../model/geometry';
import type { BoxElement, ConnectorElement, Element, Rect, ShapeElement, TaslakDocument } from '../model/types';
import { poolLanes } from '../shapes/pool';
import { addElements } from '../store/commands';
import { reparentMoved } from '../store/containers';
import { createDocStore } from '../store/docStore';
import { addMindNode } from '../store/mindmap';
import { setMeasurer } from '../text/layout';
import { fontkitMeasurer } from '../text/testMeasurer';
import { planLayout, runAutoLayout } from './autoLayout';

beforeAll(() => setMeasurer(fontkitMeasurer));

const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
function noOverlaps(doc: TaslakDocument, ids: string[]) {
  const rects = ids.map((id) => elementBounds(doc.elements[id] as BoxElement));
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) expect(overlap(rects[i]!, rects[j]!), `${ids[i]} vs ${ids[j]}`).toBe(false);
}

function messy(kinds: ShapeElement['shape'][]): ShapeElement[] {
  // Deliberately piled up near each other.
  return kinds.map((k, i) => createShape(k, 100 + (i % 2) * 30, 100 + i * 10));
}

describe('auto layout', () => {
  it('flowchart: layered, top → bottom, no overlaps, one undo step', async () => {
    const store = createDocStore(createDocument());
    const s = messy(['pill', 'rect', 'diamond', 'rect', 'pill']);
    const c = [createConnector(boundEnd(s[0]!.id), boundEnd(s[1]!.id)), createConnector(boundEnd(s[1]!.id), boundEnd(s[2]!.id)), createConnector(boundEnd(s[2]!.id), boundEnd(s[3]!.id)), createConnector(boundEnd(s[3]!.id), boundEnd(s[4]!.id))];
    addElements(store, [...s, ...c]);
    const before = store.getState().past.length;
    await runAutoLayout(store, null, 'DOWN', false);
    const doc = store.getState().doc;
    noOverlaps(doc, s.map((x) => x.id));
    const ys = s.map((x) => doc.elements[x.id]!.y);
    for (let i = 1; i < ys.length; i++) expect(ys[i]!).toBeGreaterThan(ys[i - 1]!);
    expect(store.getState().past.length).toBe(before + 1);
    store.undo();
    expect(store.getState().doc.elements[s[4]!.id]!.y).toBe(s[4]!.y);
  });

  it('left → right direction', async () => {
    const doc = createDocument();
    const s = messy(['rect', 'rect', 'rect']);
    const c = [createConnector(boundEnd(s[0]!.id), boundEnd(s[1]!.id)), createConnector(boundEnd(s[1]!.id), boundEnd(s[2]!.id))];
    for (const e of [...s, ...c] as Element[]) doc.elements[e.id] = e;
    const plan = await planLayout(doc, null, 'RIGHT');
    const xs = s.map((x) => plan.positions.get(x.id)!.x);
    expect(xs[1]!).toBeGreaterThan(xs[0]!);
    expect(xs[2]!).toBeGreaterThan(xs[1]!);
  });

  it('org chart: mrtree downwards, children below their parent', async () => {
    const doc = createDocument();
    const [ceo, a, b, c] = messy(['person', 'person', 'company', 'person']) as ShapeElement[];
    const edges = [createConnector(boundEnd(ceo!.id), boundEnd(a!.id)), createConnector(boundEnd(ceo!.id), boundEnd(b!.id), { role: 'ownership', text: '%51' }), createConnector(boundEnd(a!.id), boundEnd(c!.id))];
    for (const e of [ceo, a, b, c, ...edges] as Element[]) doc.elements[e!.id] = e!;
    const plan = await planLayout(doc, null, 'DOWN');
    const P = (e: ShapeElement) => plan.positions.get(e.id)!;
    expect(P(a!).y).toBeGreaterThan(P(ceo!).y);
    expect(P(b!).y).toBeGreaterThan(P(ceo!).y);
    expect(P(c!).y).toBeGreaterThan(P(a!).y);
  });

  it('mind map: children to the right of the root, which stays in place', async () => {
    const store = createDocStore(createDocument());
    const root = createShape('mindRoot', 400, 400, { text: 'Proje' });
    addElements(store, [root]);
    const a = addMindNode(store, root.id, 'child')!;
    addMindNode(store, root.id, 'child');
    addMindNode(store, a, 'child');
    // scramble
    store.apply('x', (d) => {
      for (const el of Object.values(d.elements)) if (el.type === 'shape' && el.shape === 'mind') ((el.x = 0), (el.y = 0));
    });
    await runAutoLayout(store, null, 'DOWN', false);
    const doc = store.getState().doc;
    const r = doc.elements[root.id]!;
    expect([r.x, r.y]).toEqual([root.x, root.y]);
    const minds = Object.values(doc.elements).filter((e) => e.type === 'shape' && e.shape === 'mind');
    for (const m of minds) expect(m.x).toBeGreaterThan(r.x + r.w - 1);
    noOverlaps(doc, minds.map((m) => m.id));
  });

  it('mind map Tab/Enter builds a tidy tree with branch colors', () => {
    const store = createDocStore(createDocument());
    const root = createShape('mindRoot', 0, 0, { text: 'Merkez' });
    addElements(store, [root]);
    const a = addMindNode(store, root.id, 'child')!;
    const b = addMindNode(store, a, 'sibling')!;
    const a1 = addMindNode(store, a, 'child')!;
    const doc = store.getState().doc;
    const A = doc.elements[a] as ShapeElement;
    const B = doc.elements[b] as ShapeElement;
    expect(A.style.color).not.toBe(B.style.color);
    expect((doc.elements[a1] as ShapeElement).style.color).toBe(A.style.color);
    expect(B.y).toBeGreaterThan(A.y);
    noOverlaps(doc, [root.id, a, b, a1]);
    const conn = Object.values(doc.elements).find((e) => e.type === 'connector' && e.end.elementId === a1) as ConnectorElement;
    expect(conn.role).toBe('mind');
    expect(conn.routing).toBe('curve');
  });

  it('sequence: participants evenly spaced, messages horizontal and stacked', async () => {
    const doc = createDocument();
    const p = [createShape('actor', 100, 300), createShape('participant', 420, 330), createShape('participant', 260, 290)];
    const m = [
      createConnector(boundEnd(p[0]!.id, 'right', 0.5), boundEnd(p[1]!.id, 'left', 0.3), { routing: 'straight' }),
      createConnector(boundEnd(p[1]!.id, 'left', 0.2), boundEnd(p[2]!.id, 'right', 0.6), { routing: 'straight', endCap: 'arrow', style: { stroke: 'dashed' } as never }),
    ];
    for (const e of [...p, ...m] as Element[]) doc.elements[e.id] = e;
    const plan = await planLayout(doc, null, 'DOWN');
    const xs = p.map((x) => plan.positions.get(x.id)!.x).sort((a, b) => a - b);
    const ys = new Set(p.map((x) => plan.positions.get(x.id)!.y));
    expect(ys.size).toBe(1);
    expect(xs[1]! - xs[0]!).toBeGreaterThan(0);
    for (const c of m) {
      const e = plan.ends.get(c.id)!;
      expect(e.startT).toBe(e.endT);
    }
    // second message (originally higher: avg y smaller) comes first
    expect(plan.ends.get(m[1]!.id)!.startT!).toBeLessThan(plan.ends.get(m[0]!.id)!.startT!);
  });

  it('swimlane: shapes stay in their lanes and flow left → right', async () => {
    const store = createDocStore(createDocument());
    const pool = createShape('pool', 600, 300);
    addElements(store, [pool]);
    const P = store.getState().doc.elements[pool.id] as ShapeElement;
    const lanes = poolLanes(P);
    const inLane = (i: number, k: number) => createShape('rect', P.x + 300 + k * 7, P.y + lanes[i]!.band.y + lanes[i]!.band.h / 2 + k);
    const a = inLane(0, 0);
    const b = inLane(1, 1);
    const c = inLane(0, 2);
    const conns = [createConnector(boundEnd(a.id), boundEnd(b.id)), createConnector(boundEnd(b.id), boundEnd(c.id))];
    addElements(store, [a, b, c, ...conns]);
    reparentMoved(store, [a.id, b.id, c.id]);
    expect(store.getState().doc.elements[a.id]!.parentId).toBe(pool.id);
    await runAutoLayout(store, null, 'DOWN', false);
    const doc = store.getState().doc;
    const laneOf = (id: string) => {
      const el = doc.elements[id]!;
      const cy = el.y + el.h / 2 - P.y;
      return lanes.findIndex((l) => cy >= l.band.y && cy <= l.band.y + l.band.h);
    };
    expect([laneOf(a.id), laneOf(b.id), laneOf(c.id)]).toEqual([0, 1, 0]);
    expect(doc.elements[b.id]!.x).toBeGreaterThan(doc.elements[a.id]!.x);
    expect(doc.elements[c.id]!.x).toBeGreaterThan(doc.elements[b.id]!.x);
    noOverlaps(doc, [a.id, b.id, c.id]);
    // Children are inside the (possibly grown) pool.
    const poolNow = elementBounds(doc.elements[pool.id] as ShapeElement);
    for (const id of [a.id, b.id, c.id]) {
      const r = elementBounds(doc.elements[id] as ShapeElement);
      expect(r.x + r.w).toBeLessThanOrEqual(poolNow.x + poolNow.w);
    }
  });
});

describe('auto layout – unconnected shapes', () => {
  it('moves a lone shape out of the way of a re-arranged group', async () => {
    const doc = createDocument();
    const s = messy(['rect', 'rect', 'rect']);
    const lone = createShape('rect', 100, 160);
    const c = [createConnector(boundEnd(s[0]!.id), boundEnd(s[1]!.id)), createConnector(boundEnd(s[1]!.id), boundEnd(s[2]!.id))];
    for (const e of [...s, lone, ...c] as Element[]) doc.elements[e.id] = e;
    const plan = await planLayout(doc, null, 'DOWN');
    for (const [id, p] of plan.positions) doc.elements[id] = { ...doc.elements[id]!, ...p } as Element;
    noOverlaps(doc, [...s.map((x) => x.id), lone.id]);
  });
});
