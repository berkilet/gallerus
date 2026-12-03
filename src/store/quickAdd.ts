/**
 * Quick add (SPEC 6.4): creates a shape of the same type and style next to a source shape, aligned and connected.
 * Used by the "+" buttons and Ctrl+Arrow. One undo step.
 */
import { opposite } from '../connectors/anchors';
import { boundEnd, createConnector, createShape, isBox, snap } from '../model/defaults';
import { elementBounds, type Point } from '../model/geometry';
import { uid } from '../model/ids';
import type { BoxElement, Rect, Side, TaslakDocument } from '../model/types';
import { addElements, fitTextHeight } from './commands';
import type { DocStore } from './docStore';

export const QUICK_GAP = 64;
const CLEARANCE = 16;

function overlaps(a: Rect, b: Rect, pad: number): boolean {
  return a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;
}

/** Where the new shape goes: next to `src` on `side`, shifted sideways until it is free. */
export function quickAddRect(doc: TaslakDocument, src: BoxElement, side: Side, at?: Point): Rect {
  const w = src.w;
  const h = src.h;
  let r: Rect;
  if (at) r = { x: snap(at.x - w / 2), y: snap(at.y - h / 2), w, h };
  else if (side === 'right') r = { x: src.x + src.w + QUICK_GAP, y: src.y, w, h };
  else if (side === 'left') r = { x: src.x - QUICK_GAP - w, y: src.y, w, h };
  else if (side === 'bottom') r = { x: src.x, y: src.y + src.h + QUICK_GAP, w, h };
  else r = { x: src.x, y: src.y - QUICK_GAP - h, w, h };
  if (at) return r;
  const others = Object.values(doc.elements).filter((e) => isBox(e) && e.id !== src.id).map(elementBounds);
  const horizontal = side === 'left' || side === 'right';
  const step = horizontal ? h + QUICK_GAP / 2 : w + QUICK_GAP / 2;
  for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4]) {
    const cand = horizontal ? { ...r, y: r.y + k * step } : { ...r, x: r.x + k * step };
    if (!others.some((o) => overlaps(cand, o, CLEARANCE))) return cand;
  }
  return r;
}

/** Creates the connected copy and selects it. Returns the new element id (or null if the source is not a box). */
export function quickAdd(store: DocStore, sourceId: string, side: Side, at?: Point): string | null {
  const doc = store.getState().doc;
  const src = doc.elements[sourceId];
  if (!isBox(src)) return null;
  const r = quickAddRect(doc, src, side, at);
  const copy: BoxElement = { ...structuredClone(src), id: uid(), x: r.x, y: r.y, rotation: 0, text: '', groupId: null, locked: false };
  if (copy.type === 'text') copy.h = src.h;
  // A card's neighbour starts plain (KART.md 3.1): no labels, date, person, priority, strip or body.
  if (copy.type === 'shape' && copy.shape === 'card') {
    const plain = createShape('card', 0, 0);
    Object.assign(copy, { text: plain.text, body: [], labels: [], style: { ...copy.style, color: plain.style.color } });
    for (const k of ['due', 'assignee', 'priority', 'stripe'] as const) delete copy[k];
    fitTextHeight(copy);
  }
  // For a dragged "+" the entry side faces the source.
  let endSide = opposite(side);
  if (at) {
    const dx = at.x - (src.x + src.w / 2);
    const dy = at.y - (src.y + src.h / 2);
    endSide = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'left' : 'right') : dy > 0 ? 'top' : 'bottom';
  }
  const conn = createConnector(boundEnd(src.id, at ? null : side), boundEnd(copy.id, at ? null : endSide));
  store.beginGesture('Hızlı ekle');
  addElements(store, [conn, copy], 'Hızlı ekle');
  store.endGesture();
  store.setSelection([copy.id]);
  return copy.id;
}
