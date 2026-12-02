/** Document commands. Each public command is one undo step (or part of an open gesture). */
import { elementBounds, unionRects } from '../model/geometry';
import { uid } from '../model/ids';
import type { Element, ElementStyle, Rect, TaslakDocument } from '../model/types';
import { textBox } from '../shapes/outline';
import { fontSpecOf } from '../shapes/ElementSvg';
import { layoutText } from '../text/layout';
import type { DocStore } from './docStore';

export function maxZ(doc: TaslakDocument): number {
  let z = 0;
  for (const el of Object.values(doc.elements)) z = Math.max(z, el.z);
  return z;
}

export function addElements(store: DocStore, els: Element[], label = 'Ekle'): void {
  let z = maxZ(store.getState().doc);
  store.apply(label, (d) => {
    for (const el of els) d.elements[el.id] = { ...el, z: ++z } as Element;
  });
}

export function deleteElements(store: DocStore, ids: string[]): void {
  if (!ids.length) return;
  store.apply('Sil', (d) => {
    for (const id of ids) delete d.elements[id];
  });
  store.setSelection([]);
}

export function moveElements(store: DocStore, ids: string[], dx: number, dy: number, label = 'Taşı'): void {
  if (!ids.length || (dx === 0 && dy === 0)) return;
  store.apply(label, (d) => {
    for (const id of ids) {
      const el = d.elements[id];
      if (el && !el.locked) {
        el.x += dx;
        el.y += dy;
      }
    }
  });
}

export function setPositions(store: DocStore, positions: Record<string, { x: number; y: number }>): void {
  store.apply('Taşı', (d) => {
    for (const [id, p] of Object.entries(positions)) {
      const el = d.elements[id];
      if (el && !el.locked && (el.x !== p.x || el.y !== p.y)) {
        el.x = p.x;
        el.y = p.y;
      }
    }
  });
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
  if (!el.autoGrow) return;
  const kind = el.type === 'shape' ? el.shape : 'text';
  const spec = fontSpecOf(el);
  const needed = (h: number) => layoutText(el.text, spec, textBox(kind, el.w, h).w).height;
  if (el.type === 'text') {
    const h = Math.max(spec.size * 1.4, needed(el.h));
    el.h = Math.ceil(h);
    return;
  }
  let h = el.h;
  for (let i = 0; i < 400 && textBox(kind, el.w, h).h < needed(h); i++) h += 8;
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

/** Copies elements with fresh ids, offset by (dx, dy). Returns the new ids. */
export function cloneElements(els: Element[], dx: number, dy: number): Element[] {
  const groupMap = new Map<string, string>();
  return els.map((el) => {
    const copy = structuredClone(el);
    copy.id = uid();
    copy.x += dx;
    copy.y += dy;
    if (copy.groupId) {
      if (!groupMap.has(copy.groupId)) groupMap.set(copy.groupId, uid());
      copy.groupId = groupMap.get(copy.groupId)!;
    }
    return copy;
  });
}

export function duplicate(store: DocStore, ids: string[]): string[] {
  const { doc } = store.getState();
  const els = ids.map((id) => doc.elements[id]).filter((e): e is Element => !!e).sort((a, b) => a.z - b.z);
  const copies = cloneElements(els, 16, 16);
  addElements(store, copies, 'Çoğalt');
  const newIds = copies.map((c) => c.id);
  store.setSelection(newIds);
  return newIds;
}

export function selectionBounds(doc: TaslakDocument, ids: string[]): Rect | null {
  return unionRects(ids.map((id) => doc.elements[id]).filter((e): e is Element => !!e).map(elementBounds));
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
