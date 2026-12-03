/**
 * "Otomatik düzenle" (SPEC 7). Plans new positions for the selection or the whole page and applies them with a
 * short animation as ONE undo step.
 *  - flowcharts: elk `layered` (top→bottom or left→right)
 *  - organisation / ownership charts: elk `mrtree` (downwards)
 *  - mind maps: elk `mrtree` (to the right)
 *  - sequence diagrams: participants evenly spaced, messages evenly stacked and horizontal
 *  - swimlanes (and frames / group boxes): layered inside the container, every shape kept in its lane
 * Every connected group keeps its original top-left corner, so separate diagrams on a page do not collide.
 */
import type { ElkNode } from 'elkjs/lib/elk-api';
import { isLifeline } from '../connectors/anchors';
import { isBox, isContainer, snap } from '../model/defaults';
import { center, elementBounds, unionRects } from '../model/geometry';
import type { BoxElement, ConnectorElement, Rect, ShapeElement, TaslakDocument } from '../model/types';
import { LANE_HEADER, POOL_HEADER } from '../shapes/outline';
import { poolLanes } from '../shapes/pool';
import type { DocStore } from '../store/docStore';
import { withDescendants } from '../store/containers';
import { getElk } from './elk';

export type LayoutDirection = 'DOWN' | 'RIGHT';

export interface LayoutPlan {
  positions: Map<string, { x: number; y: number }>;
  sizes: Map<string, { w: number; h: number }>;
  /** New `t` for connector ends bound to lifelines (sequence messages). */
  ends: Map<string, { startT?: number; endT?: number }>;
}

const NODE_GAP = 48;
const LAYER_GAP = 72;
const CONTAINER_PAD = 40;

function connectorsBetween(doc: TaslakDocument, ids: Set<string>): ConnectorElement[] {
  return Object.values(doc.elements).filter(
    (c): c is ConnectorElement =>
      c.type === 'connector' && !!c.start.elementId && !!c.end.elementId && c.start.elementId !== c.end.elementId && ids.has(c.start.elementId) && ids.has(c.end.elementId),
  );
}

function components(ids: string[], edges: ConnectorElement[]): string[][] {
  const parent = new Map(ids.map((id) => [id, id]));
  const find = (x: string): string => (parent.get(x) === x ? x : (parent.set(x, find(parent.get(x)!)), parent.get(x)!));
  for (const e of edges) parent.set(find(e.start.elementId!), find(e.end.elementId!));
  const groups = new Map<string, string[]>();
  for (const id of ids) {
    const r = find(id);
    groups.set(r, [...(groups.get(r) ?? []), id]);
  }
  return [...groups.values()];
}

async function elkLayout(doc: TaslakDocument, ids: string[], edges: ConnectorElement[], algorithm: 'layered' | 'mrtree', direction: LayoutDirection) {
  const elk = await getElk();
  const order = [...ids].sort((a, b) => {
    const A = doc.elements[a] as BoxElement;
    const B = doc.elements[b] as BoxElement;
    return direction === 'DOWN' ? A.x - B.x || A.y - B.y : A.y - B.y || A.x - B.x;
  });
  const graph: ElkNode = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': algorithm,
      'elk.direction': direction,
      'elk.spacing.nodeNode': String(algorithm === 'mrtree' ? 40 : NODE_GAP),
      'elk.layered.spacing.nodeNodeBetweenLayers': String(LAYER_GAP),
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.mrtree.weighting': 'CONSTRAINT',
    },
    children: order.map((id) => {
      const el = doc.elements[id] as BoxElement;
      return { id, width: el.w, height: el.h };
    }),
    edges: edges.map((e) => ({ id: e.id, sources: [e.start.elementId!], targets: [e.end.elementId!] })),
  };
  const out = await elk.layout(graph);
  const pos = new Map<string, { x: number; y: number }>();
  for (const c of out.children ?? []) pos.set(c.id, { x: c.x ?? 0, y: c.y ?? 0 });
  return pos;
}

/** Moves a set of relative positions so their bounds start at `origin` (snapped to the grid). */
function anchorAt(doc: TaslakDocument, rel: Map<string, { x: number; y: number }>, origin: { x: number; y: number }) {
  const rects: Rect[] = [...rel].map(([id, p]) => ({ ...p, w: (doc.elements[id] as BoxElement).w, h: (doc.elements[id] as BoxElement).h }));
  const b = unionRects(rects)!;
  const out = new Map<string, { x: number; y: number }>();
  for (const [id, p] of rel) out.set(id, { x: snap(p.x - b.x + origin.x), y: snap(p.y - b.y + origin.y) });
  return out;
}

function groupKind(doc: TaslakDocument, ids: string[], edges: ConnectorElement[]): 'mind' | 'org' | 'flow' {
  const els = ids.map((id) => doc.elements[id] as ShapeElement);
  if (edges.some((e) => e.role === 'mind') || els.some((e) => e.shape === 'mindRoot' || e.shape === 'mind')) return 'mind';
  if (edges.some((e) => e.role === 'ownership') || els.some((e) => e.shape === 'person' || e.shape === 'company')) return 'org';
  return 'flow';
}

function sequenceLayout(doc: TaslakDocument, ids: string[], plan: LayoutPlan): void {
  const lifelines = ids.map((id) => doc.elements[id] as ShapeElement).sort((a, b) => a.x - b.x);
  if (!lifelines.length) return;
  const set = new Set(lifelines.map((l) => l.id));
  const messages = Object.values(doc.elements)
    .filter((c): c is ConnectorElement => c.type === 'connector' && !!c.start.elementId && !!c.end.elementId && set.has(c.start.elementId) && set.has(c.end.elementId))
    .map((c) => {
      const s = doc.elements[c.start.elementId!] as ShapeElement;
      const e = doc.elements[c.end.elementId!] as ShapeElement;
      return { c, y: (s.y + c.start.t * s.h + e.y + c.end.t * e.h) / 2 };
    })
    .sort((a, b) => a.y - b.y);
  const x0 = lifelines[0]!.x;
  const y0 = Math.min(...lifelines.map((l) => l.y));
  const STEP = 56;
  const FIRST = 96;
  const h = Math.max(...lifelines.map((l) => l.h), FIRST + messages.length * STEP + 48);
  let x = x0;
  for (const l of lifelines) {
    plan.positions.set(l.id, { x: snap(x), y: snap(y0) });
    if (l.h !== h) plan.sizes.set(l.id, { w: l.w, h });
    x += l.w + 88;
  }
  messages.forEach((m, i) => {
    const t = (FIRST + i * STEP) / h;
    plan.ends.set(m.c.id, { startT: t, endT: t });
  });
}

async function insideContainer(doc: TaslakDocument, c: ShapeElement, direction: LayoutDirection, plan: LayoutPlan): Promise<void> {
  const kids = Object.values(doc.elements).filter((e): e is BoxElement => isBox(e) && e.parentId === c.id && !isContainer(e));
  if (!kids.length) return;
  const ids = kids.map((k) => k.id);
  const edges = connectorsBetween(doc, new Set(ids));
  const isPool = c.shape === 'pool';
  const vertical = c.orientation === 'vertical';
  const dir: LayoutDirection = isPool ? (vertical ? 'DOWN' : 'RIGHT') : direction;
  // Frames, group boxes and device mock-ups are only re-arranged when their content forms a flow.
  if (!isPool && !edges.length) return;
  const rel = await elkLayout(doc, ids, edges, 'layered', dir);
  if (!isPool) {
    const top = c.shape === 'groupBox' ? 28 + 16 : CONTAINER_PAD;
    const pos = anchorAt(doc, rel, { x: c.x + CONTAINER_PAD, y: c.y + top });
    for (const [id, p] of pos) plan.positions.set(id, p);
    const b = unionRects([...pos].map(([id, p]) => ({ ...p, w: (doc.elements[id] as BoxElement).w, h: (doc.elements[id] as BoxElement).h })))!;
    const w = Math.max(c.w, b.x + b.w - c.x + CONTAINER_PAD);
    const h = Math.max(c.h, b.y + b.h - c.y + CONTAINER_PAD);
    if (w !== c.w || h !== c.h) plan.sizes.set(c.id, { w: snap(w), h: snap(h) });
    return;
  }
  // Pool: the flow axis comes from elk, the cross axis from each shape's lane.
  const lanes = poolLanes(c);
  const laneOf = (k: BoxElement) => {
    const p = center(elementBounds(k));
    const local = vertical ? p.x - c.x : p.y - c.y;
    let best = lanes[0]!;
    for (const l of lanes) {
      const a = vertical ? l.band.x : l.band.y;
      const size = vertical ? l.band.w : l.band.h;
      if (local >= a && local <= a + size) return l;
      if (Math.abs(local - (a + size / 2)) < Math.abs(local - ((vertical ? best.band.x : best.band.y) + (vertical ? best.band.w : best.band.h) / 2))) best = l;
    }
    return best;
  };
  const flowMin = Math.min(...[...rel.values()].map((p) => (vertical ? p.y : p.x)));
  const start = vertical ? c.y + POOL_HEADER + LANE_HEADER + CONTAINER_PAD : c.x + POOL_HEADER + LANE_HEADER + CONTAINER_PAD;
  // Stack shapes that end up at the same flow position in the same lane.
  const used = new Map<string, Rect[]>();
  let flowEnd = 0;
  for (const k of [...kids].sort((a, b) => (vertical ? rel.get(a.id)!.y - rel.get(b.id)!.y : rel.get(a.id)!.x - rel.get(b.id)!.x))) {
    const l = laneOf(k);
    const r = rel.get(k.id)!;
    const flow = snap(start + (vertical ? r.y : r.x) - flowMin);
    let cross = vertical ? c.x + l.body.x + (l.body.w - k.w) / 2 : c.y + l.body.y + (l.body.h - k.h) / 2;
    const taken = used.get(l.lane.id) ?? [];
    const rectAt = (cr: number): Rect => (vertical ? { x: cr, y: flow, w: k.w, h: k.h } : { x: flow, y: cr, w: k.w, h: k.h });
    const hit = (a: Rect) => taken.some((t) => a.x < t.x + t.w + 16 && a.x + a.w + 16 > t.x && a.y < t.y + t.h + 16 && a.y + a.h + 16 > t.y);
    for (let i = 1; hit(rectAt(cross)) && i < 20; i++) cross += (i % 2 ? 1 : -1) * i * ((vertical ? k.w : k.h) + 16);
    const rr = rectAt(snap(cross));
    taken.push(rr);
    used.set(l.lane.id, taken);
    plan.positions.set(k.id, { x: rr.x, y: rr.y });
    flowEnd = Math.max(flowEnd, vertical ? rr.y + rr.h : rr.x + rr.w);
  }
  if (vertical && flowEnd + CONTAINER_PAD > c.y + c.h) plan.sizes.set(c.id, { w: c.w, h: snap(flowEnd + CONTAINER_PAD - c.y) });
  if (!vertical && flowEnd + CONTAINER_PAD > c.x + c.w) plan.sizes.set(c.id, { w: snap(flowEnd + CONTAINER_PAD - c.x), h: c.h });
}

/** Computes the layout plan (pure, async). `ids` = selection; empty → whole page. */
export async function planLayout(doc: TaslakDocument, ids: string[] | null, direction: LayoutDirection): Promise<LayoutPlan> {
  const plan: LayoutPlan = { positions: new Map(), sizes: new Map(), ends: new Map() };
  const scopeIds = ids && ids.length > 1 ? withDescendants(doc, ids) : Object.keys(doc.elements);
  const scope = scopeIds.map((id) => doc.elements[id]).filter(isBox);
  const inScope = new Set(scope.map((e) => e.id));

  // 1. Containers lay out their own children.
  for (const c of scope) if (isContainer(c)) await insideContainer(doc, c, direction, plan);

  // 2. Top-level elements: sequence group, then connected groups.
  const top = scope.filter((e) => !isContainer(e) && !(e.parentId && inScope.has(e.parentId) && isContainer(doc.elements[e.parentId])));
  const lifelines = top.filter(isLifeline).map((e) => e.id);
  if (lifelines.length) sequenceLayout(doc, lifelines, plan);
  const rest = top.filter((e) => !isLifeline(e) && !(e.type === 'shape' && (e.shape === 'activation' || e.shape === 'fragment'))).map((e) => e.id);
  const edges = connectorsBetween(doc, new Set(rest));
  for (const group of components(rest, edges)) {
    if (group.length < 2) continue;
    const gset = new Set(group);
    const gEdges = edges.filter((e) => gset.has(e.start.elementId!));
    const kind = groupKind(doc, group, gEdges);
    const els = group.map((id) => doc.elements[id] as BoxElement);
    const before = unionRects(els.map(elementBounds))!;
    if (kind === 'mind') {
      const rel = await elkLayout(doc, group, gEdges, 'mrtree', 'RIGHT');
      const rootId = group.find((id) => !gEdges.some((e) => e.end.elementId === id)) ?? group[0]!;
      const root = doc.elements[rootId] as BoxElement;
      const r = rel.get(rootId)!;
      for (const [id, p] of rel) plan.positions.set(id, { x: snap(p.x - r.x + root.x), y: snap(p.y - r.y + root.y) });
      continue;
    }
    const rel = await elkLayout(doc, group, gEdges, kind === 'org' ? 'mrtree' : 'layered', kind === 'org' ? 'DOWN' : direction);
    for (const [id, p] of anchorAt(doc, rel, { x: before.x, y: before.y })) plan.positions.set(id, p);
  }

  // 3. Unconnected shapes that now sit under a re-arranged group move beside it.
  const placed = [...plan.positions].map(([id, p]) => ({ ...p, w: (doc.elements[id] as BoxElement).w, h: (doc.elements[id] as BoxElement).h }));
  const area = unionRects(placed);
  if (area) {
    let y = area.y;
    for (const id of rest) {
      if (plan.positions.has(id)) continue;
      const el = doc.elements[id] as BoxElement;
      const r = elementBounds(el);
      if (!placed.some((q) => r.x < q.x + q.w && r.x + r.w > q.x && r.y < q.y + q.h && r.y + r.h > q.y)) continue;
      const p = { x: snap(area.x + area.w + NODE_GAP), y: snap(y) };
      plan.positions.set(id, p);
      placed.push({ ...p, w: el.w, h: el.h });
      y += el.h + NODE_GAP / 2;
    }
  }
  return plan;
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** Plans and applies the layout; animates (~180ms) unless `animate` is false. One undo step. */
export async function runAutoLayout(store: DocStore, ids: string[] | null, direction: LayoutDirection, animate = true): Promise<number> {
  const doc = store.getState().doc;
  const plan = await planLayout(doc, ids, direction);
  if (!plan.positions.size && !plan.sizes.size && !plan.ends.size) return 0;
  const from = new Map([...plan.positions.keys()].map((id) => [id, { x: doc.elements[id]!.x, y: doc.elements[id]!.y }]));
  const moved = new Set(plan.positions.keys());
  store.beginGesture('Otomatik düzenle');
  store.apply('Otomatik düzenle', (d) => {
    for (const [id, s] of plan.sizes) {
      const el = d.elements[id];
      if (el) ((el.w = s.w), (el.h = s.h));
    }
    for (const [id, e] of plan.ends) {
      const c = d.elements[id];
      if (c?.type !== 'connector') continue;
      if (e.startT !== undefined) c.start.t = e.startT;
      if (e.endT !== undefined) c.end.t = e.endT;
      c.waypoints = null;
    }
    for (const c of Object.values(d.elements)) {
      if (c.type === 'connector' && c.waypoints && ((c.start.elementId && moved.has(c.start.elementId)) || (c.end.elementId && moved.has(c.end.elementId)))) c.waypoints = null;
    }
  });
  const setAt = (k: number) =>
    store.apply('Otomatik düzenle', (d) => {
      for (const [id, to] of plan.positions) {
        const el = d.elements[id];
        const f = from.get(id)!;
        if (!el) continue;
        el.x = Math.round(f.x + (to.x - f.x) * k);
        el.y = Math.round(f.y + (to.y - f.y) * k);
      }
    });
  if (animate && typeof requestAnimationFrame === 'function') {
    const DURATION = 180;
    const t0 = performance.now();
    await new Promise<void>((resolve) => {
      const step = (now: number) => {
        const k = Math.min(1, (now - t0) / DURATION);
        setAt(easeOut(k));
        if (k < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
  } else setAt(1);
  store.endGesture();
  return plan.positions.size;
}
