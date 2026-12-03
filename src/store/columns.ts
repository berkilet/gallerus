/**
 * Kanban columns (SPEC 4.3): cards inside a column are always stacked top to bottom in the order of their
 * vertical position, as wide as the column; the column grows with its cards. Runs as a document normaliser, so
 * every change (drop, add, delete, edit, undo) leaves columns tidy, within the same undo step.
 */
import { isBox } from '../model/defaults';
import type { Element, ShapeElement } from '../model/types';
import { COLUMN_FOOTER, COLUMN_GAP, COLUMN_HEADER, COLUMN_PAD } from '../shapes/card';
import { fitTextHeight } from './commands';

type Draft = { elements: Record<string, Element> };

export const COLUMN_MIN_H = 200;

export function isColumn(el: Element | undefined): el is ShapeElement {
  return !!el && el.type === 'shape' && el.shape === 'column';
}

export function normalizeColumns(d: Draft): void {
  const cols = Object.values(d.elements).filter(isColumn);
  if (!cols.length) return;
  const kids = new Map<string, (Element & { y: number })[]>();
  for (const el of Object.values(d.elements)) {
    if (el.parentId && isBox(el) && isColumn(d.elements[el.parentId])) {
      const list = kids.get(el.parentId) ?? [];
      list.push(el);
      kids.set(el.parentId, list);
    }
  }
  for (const col of cols) {
    // Order by the top edge: a tall card dropped just above another one lands before it.
    const list = (kids.get(col.id) ?? []).sort((a, b) => a.y - b.y || a.z - b.z);
    let y = col.y + COLUMN_HEADER;
    const w = col.w - 2 * COLUMN_PAD;
    for (const el of list) {
      if (!isBox(el)) continue;
      if (el.w !== w || el.rotation) {
        el.w = w;
        el.rotation = 0;
      }
      // Always fit cards to their content (also repairs stale heights from files edited elsewhere).
      const h0 = el.h;
      fitTextHeight(el);
      if (el.h === h0) el.h = h0;
      const x = col.x + COLUMN_PAD;
      if (el.x !== x) el.x = x;
      if (el.y !== y) el.y = y;
      y += el.h + COLUMN_GAP;
    }
    const h = Math.max(COLUMN_MIN_H, y - col.y - (list.length ? COLUMN_GAP : 0) + COLUMN_FOOTER);
    if (col.h !== h) col.h = h;
  }
}
