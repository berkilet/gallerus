/** Card field edits (KART.md): one undo step each, applied to every card among `ids`. Used by the canvas popovers, the toolbar, the inspector and the keyboard. */
import type { CardLabel, Priority, ShapeElement, TaslakDocument } from '../model/types';
import { withLabel } from '../shapes/cardFields';
import { fitTextHeight } from './commands';
import type { DocStore } from './docStore';

const isCard = (e: TaslakDocument['elements'][string] | undefined): e is ShapeElement => e?.type === 'shape' && e.shape === 'card';

export function cardIds(doc: TaslakDocument, ids: string[]): string[] {
  return ids.filter((id) => isCard(doc.elements[id]));
}

export function editCards(store: DocStore, ids: string[], label: string, fn: (c: ShapeElement) => void): void {
  store.apply(label, (d) => {
    for (const id of ids) {
      const c = d.elements[id];
      if (!isCard(c)) continue;
      fn(c);
      fitTextHeight(c);
    }
  });
}

export function setPriority(store: DocStore, ids: string[], p: Priority | null): void {
  editCards(store, ids, 'Öncelik', (c) => {
    if (p) c.priority = p;
    else delete c.priority;
  });
}

export function setDue(store: DocStore, ids: string[], iso: string | null): void {
  editCards(store, ids, 'Tarih', (c) => {
    if (iso) c.due = iso;
    else delete c.due;
  });
}

export function setAssignee(store: DocStore, ids: string[], name: string | null): void {
  const v = name?.trim();
  editCards(store, ids, 'Kişi', (c) => {
    if (v) c.assignee = v;
    else delete c.assignee;
  });
}

export function addLabel(store: DocStore, ids: string[], label: CardLabel): void {
  if (!label.text.trim()) return;
  editCards(store, ids, 'Etiket', (c) => {
    c.labels = withLabel(c.labels, { text: label.text.trim(), color: label.color });
  });
}

export function updateLabel(store: DocStore, id: string, index: number, patch: Partial<CardLabel>): void {
  editCards(store, [id], 'Etiket', (c) => {
    const l = c.labels?.[index];
    if (!l) return;
    if (patch.text !== undefined && patch.text.trim()) l.text = patch.text.trim();
    if (patch.color) l.color = patch.color;
  });
}

export function removeLabel(store: DocStore, id: string, index: number): void {
  editCards(store, [id], 'Etiket', (c) => {
    c.labels?.splice(index, 1);
  });
}
