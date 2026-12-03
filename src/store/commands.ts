/** Document commands. Each public command is one undo step (or part of an open gesture). */
import { unionRects } from '../model/geometry';
import { uid } from '../model/ids';
import type { ConnectorElement, DocumentSettings, Element, ElementStyle, Endpoint, Rect, TaslakDocument } from '../model/types';
import { boundsOf, computeRoute } from '../connectors/route';
import { isContainer } from '../model/defaults';
import { descendants, withDescendants } from './containers';
import { elementTextBox } from '../shapes/outline';
import { fontSpecOf } from '../shapes/ElementSvg';
import { layoutText } from '../text/layout';
import { tableRows } from '../shapes/special';
import { cardLayout } from '../shapes/card';
import type { DocStore } from './docStore';

export function maxZ(doc: TaslakDocument): number {
  let z = 0;
  for (const el of Object.values(doc.elements)) z = Math.max(z, el.z);
  return z;
}

export function addElements(store: DocStore, els: Element[], label = 'Ekle'): void {
  const doc = store.getState().doc;
  let z = maxZ(doc);
  // New containers are placed behind everything so they never hide content.
  let low = Math.min(0, ...Object.values(doc.elements).map((e) => e.z));
  store.apply(label, (d) => {
    for (const el of els) d.elements[el.id] = { ...el, z: isContainer(el) && !el.parentId ? --low : ++z } as Element;
  });
}

/** Ids plus every connector attached to any of them (deleting a shape removes its arrows). */
export function withAttachedConnectors(doc: TaslakDocument, ids: string[]): string[] {
  const set = new Set(ids);
  for (const el of Object.values(doc.elements)) {
    if (el.type === 'connector' && ((el.start.elementId && set.has(el.start.elementId)) || (el.end.elementId && set.has(el.end.elementId)))) set.add(el.id);
  }
  return [...set];
}

export function deleteElements(store: DocStore, ids: string[]): void {
  if (!ids.length) return;
  const doc = store.getState().doc;
  const all = withAttachedConnectors(doc, withDescendants(doc, ids));
  store.apply('Sil', (d) => {
    for (const id of all) delete d.elements[id];
  });
  store.setSelection([]);
}

type Draft = { elements: Record<string, Element> };

/**
 * Moves elements by per-element deltas. Connectors follow: their free ends move when the connector itself is
 * moved, and manual waypoints shift when both bound ends move by the same delta.
 */
function applyDeltas(d: Draft, deltas: Map<string, { dx: number; dy: number }>): void {
  // Children follow their container (unless they were moved explicitly too).
  for (const [id, delta] of [...deltas]) {
    const el = d.elements[id];
    if (!el || !isContainer(el)) continue;
    for (const c of descendants(d as TaslakDocument, id)) if (!deltas.has(c)) deltas.set(c, delta);
  }
  for (const [id, { dx, dy }] of deltas) {
    const el = d.elements[id];
    if (!el || el.locked) continue;
    if (el.type === 'connector') {
      for (const ep of [el.start, el.end]) if (!ep.elementId) ((ep.x += dx), (ep.y += dy));
      if (el.waypoints) for (const w of el.waypoints) ((w.x += dx), (w.y += dy));
      continue;
    }
    el.x += dx;
    el.y += dy;
  }
  for (const el of Object.values(d.elements)) {
    if (el.type !== 'connector' || !el.waypoints || deltas.has(el.id)) continue;
    const a = el.start.elementId ? deltas.get(el.start.elementId) : undefined;
    const b = el.end.elementId ? deltas.get(el.end.elementId) : undefined;
    if (a && b && a.dx === b.dx && a.dy === b.dy) for (const w of el.waypoints) ((w.x += a.dx), (w.y += a.dy));
  }
}

export function moveElements(store: DocStore, ids: string[], dx: number, dy: number, label = 'Taşı'): void {
  if (!ids.length || (dx === 0 && dy === 0)) return;
  store.apply(label, (d) => applyDeltas(d, new Map(ids.map((id) => [id, { dx, dy }]))));
}

/** Absolute positions for box elements (drag). Connectors in `positions` are moved by the delta of their bounds. */
export function setPositions(store: DocStore, positions: Record<string, { x: number; y: number }>): void {
  const doc = store.getState().doc;
  const deltas = new Map<string, { dx: number; dy: number }>();
  for (const [id, p] of Object.entries(positions)) {
    const el = doc.elements[id];
    if (!el || el.locked) continue;
    const origin = el.type === 'connector' ? connectorOrigin(el, doc) : el;
    const dx = p.x - origin.x;
    const dy = p.y - origin.y;
    if (dx || dy) deltas.set(id, { dx, dy });
  }
  if (deltas.size) store.apply('Taşı', (d) => applyDeltas(d, deltas));
}

/** Top-left of the node used for a connector (route bounds minus padding). */
export const CONNECTOR_PAD = 24;
export function connectorOrigin(conn: ConnectorElement, doc: TaslakDocument): { x: number; y: number } {
  const b = computeRoute(conn, doc).bounds;
  return { x: b.x - CONNECTOR_PAD, y: b.y - CONNECTOR_PAD };
}

export function setRect(store: DocStore, id: string, r: Partial<Rect> & { rotation?: number }, label = 'Boyutlandır'): void {
  store.apply(label, (d) => {
    const el = d.elements[id];
    if (!el) return;
    Object.assign(el, r);
    fitTextHeight(el);
  });
}

/** Grows (shapes) or fits (text elements) the height so the text never overflows (SPEC 6.2). */
export function fitTextHeight(el: Element): void {
  if (el.type === 'connector' || !el.autoGrow) return;
  const kind = el.type === 'shape' ? el.shape : 'text';
  const spec = fontSpecOf(el);
  if (kind === 'mind' || kind === 'mindRoot') {
    // Mind-map nodes size to their text: one line up to 240px, then wrap.
    const pad = kind === 'mind' ? 28 : 2 * Math.min(el.h / 2, 20);
    const one = layoutText(el.text || ' ', spec, 10000).width;
    el.w = Math.round(Math.max(kind === 'mind' ? 72 : 120, Math.min(240, one + pad + 2)));
    const lines = layoutText(el.text || ' ', spec, el.w - pad).height;
    el.h = Math.max(kind === 'mind' ? 36 : 56, Math.ceil(lines + (kind === 'mind' ? 14 : 18)));
    return;
  }
  if (kind === 'wf' && el.type === 'shape' && el.component === 'list') {
    // Lists: each item wraps on its own, with a small gap between items.
    const w = el.w - 18;
    const hs = el.text.split('\n').map((it) => layoutText(it || ' ', spec, w).height + 4);
    el.h = Math.max(spec.size * 1.4, Math.ceil(hs.reduce((a, b) => a + b, 0) - 4));
    return;
  }
  if (kind === 'wf' && el.type === 'shape' && (el.component === 'heading' || el.component === 'paragraph')) {
    el.h = Math.max(Math.ceil(spec.size * 1.4), Math.ceil(layoutText(el.text || ' ', spec, el.w).height));
    return;
  }
  if (kind === 'card' && el.type === 'shape') {
    el.h = cardLayout(el).height;
    return;
  }
  if (kind === 'table' && el.type === 'shape') {
    el.h = Math.ceil(tableRows(el).reduce((a, b) => a + b, 0));
    return;
  }
  const needed = (h: number) => layoutText(el.text, spec, elementTextBox(el, h).w).height;
  if (el.type === 'text') {
    const h = Math.max(spec.size * 1.4, needed(el.h));
    el.h = Math.ceil(h);
    return;
  }
  let h = el.h;
  for (let i = 0; i < 400 && elementTextBox(el, h).h < needed(h); i++) h += 8;
  el.h = h;
}

export function setText(store: DocStore, id: string, text: string): void {
  store.apply('Metin', (d) => {
    const el = d.elements[id];
    if (!el) return;
    el.text = text;
    fitTextHeight(el);
  });
}

export function updateStyle(store: DocStore, ids: string[], patch: Partial<ElementStyle>, label = 'Stil'): void {
  store.apply(label, (d) => {
    for (const id of ids) {
      const el = d.elements[id];
      if (!el) continue;
      Object.assign(el.style, patch);
      fitTextHeight(el);
    }
  });
}

/**
 * Copies elements with fresh ids, offset by (dx, dy). Connector bindings are remapped to the copies; ends bound to
 * elements outside the copied set become free ends at their current position (needs `doc`).
 */
export function cloneElements(els: Element[], dx: number, dy: number, doc?: TaslakDocument): Element[] {
  const groupMap = new Map<string, string>();
  const idMap = new Map(els.map((e) => [e.id, uid()]));
  return els.map((el) => {
    const copy = structuredClone(el);
    copy.id = idMap.get(el.id)!;
    if (copy.groupId) {
      if (!groupMap.has(copy.groupId)) groupMap.set(copy.groupId, uid());
      copy.groupId = groupMap.get(copy.groupId)!;
    }
    if (copy.parentId) copy.parentId = idMap.get(copy.parentId) ?? null;
    if (copy.type === 'connector') {
      const route = doc && el.type === 'connector' ? computeRoute(el, doc) : null;
      const fix = (ep: Endpoint, at: { x: number; y: number } | undefined) => {
        const mapped = ep.elementId ? idMap.get(ep.elementId) : undefined;
        if (mapped) ep.elementId = mapped;
        else {
          if (ep.elementId && at) ((ep.x = at.x), (ep.y = at.y));
          ep.elementId = null;
          ep.side = null;
          ep.x += dx;
          ep.y += dy;
        }
      };
      fix(copy.start, route?.points[0]);
      fix(copy.end, route?.points[route.points.length - 1]);
      if (copy.waypoints) copy.waypoints = copy.waypoints.map((w) => ({ x: w.x + dx, y: w.y + dy }));
      return copy;
    }
    copy.x += dx;
    copy.y += dy;
    return copy;
  });
}

export function duplicate(store: DocStore, ids0: string[]): string[] {
  const { doc } = store.getState();
  const ids = withDescendants(doc, ids0);
  const els = ids.map((id) => doc.elements[id]).filter((e): e is Element => !!e).sort((a, b) => a.z - b.z);
  const copies = cloneElements(els, 16, 16, doc);
  addElements(store, copies, 'Çoğalt');
  const top = new Set(ids0);
  const newIds = copies.filter((_, i) => top.has(els[i]!.id)).map((c) => c.id);
  store.setSelection(newIds);
  return newIds;
}

export function selectionBounds(doc: TaslakDocument, ids: string[]): Rect | null {
  return unionRects(ids.map((id) => doc.elements[id]).filter((e): e is Element => !!e).map((e) => boundsOf(e, doc)));
}

export function updateConnector(store: DocStore, ids: string[], patch: Partial<Pick<ConnectorElement, 'routing' | 'startCap' | 'endCap' | 'waypoints' | 'labelT'>>, label = 'Ok'): void {
  store.apply(label, (d) => {
    for (const id of ids) {
      const el = d.elements[id];
      if (el?.type !== 'connector') continue;
      Object.assign(el, patch);
      if (patch.routing && patch.routing !== 'orthogonal') el.waypoints = null;
    }
  });
}

export function bringToFront(store: DocStore, ids: string[]): void {
  let z = maxZ(store.getState().doc);
  store.apply('Öne getir', (d) => {
    for (const id of ids) if (d.elements[id]) d.elements[id]!.z = ++z;
  });
}

export function sendToBack(store: DocStore, ids: string[]): void {
  const doc = store.getState().doc;
  let z = Math.min(0, ...Object.values(doc.elements).map((e) => e.z)) - ids.length;
  store.apply('Arkaya gönder', (d) => {
    for (const id of ids) if (d.elements[id]) d.elements[id]!.z = z++;
  });
}

/** Turns a document setting on or off (one undo step); settings that are off are removed. */
export function toggleDocSetting(store: DocStore, key: keyof DocumentSettings, label: string) {
  store.apply(label, (d) => {
    const on = !d.settings?.[key];
    const next: DocumentSettings = { ...d.settings };
    if (on) next[key] = true;
    else delete next[key];
    if (Object.keys(next).length) d.settings = next;
    else delete d.settings;
  });
}
