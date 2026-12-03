import { beforeAll, describe, expect, it } from 'vitest';
import { createShape } from '../model/defaults';
import { createDocument, deserialize, serialize } from '../model/document';
import type { ShapeElement } from '../model/types';
import { COLUMN_GAP, COLUMN_HEADER, COLUMN_PAD } from '../shapes/card';
import { setMeasurer } from '../text/layout';
import { fontkitMeasurer } from '../text/testMeasurer';
import { addElements, deleteElements, setPositions } from './commands';
import { normalizeColumns } from './columns';
import { reparentMoved } from './containers';
import { createDocStore } from './docStore';

beforeAll(() => setMeasurer(fontkitMeasurer));

function board() {
  const store = createDocStore(createDocument(), normalizeColumns);
  const cols = [0, 1].map((i) => createShape('column', 200 + i * 320, 300, { text: `S${i}` }));
  addElements(store, cols);
  const cards = [0, 1, 2].map((k) => createShape('card', cols[0]!.x + 100, cols[0]!.y + 60 + k * 200, { text: `K${k}`, parentId: cols[0]!.id }));
  addElements(store, cards);
  return { store, cols, cards };
}

const get = (store: ReturnType<typeof board>['store'], id: string) => store.getState().doc.elements[id] as ShapeElement;

describe('kanban columns', () => {
  it('stacks cards at column width and grows the column', () => {
    const { store, cols, cards } = board();
    const c = get(store, cols[0]!.id);
    const ks = cards.map((k) => get(store, k.id));
    expect(ks[0]!.y).toBe(c.y + COLUMN_HEADER);
    expect(ks[1]!.y).toBe(ks[0]!.y + ks[0]!.h + COLUMN_GAP);
    for (const k of ks) {
      expect(k.x).toBe(c.x + COLUMN_PAD);
      expect(k.w).toBe(c.w - 2 * COLUMN_PAD);
    }
    expect(c.h).toBeGreaterThan(ks[2]!.y + ks[2]!.h - c.y);
  });

  it('reorders by dragging within a column (one undo step)', () => {
    const { store, cards } = board();
    const before = store.getState().past.length;
    store.beginGesture('drag');
    setPositions(store, { [cards[2]!.id]: { x: get(store, cards[2]!.id).x, y: get(store, cards[0]!.id).y - 4 } });
    reparentMoved(store, [cards[2]!.id]);
    store.endGesture();
    const order = cards.map((k) => get(store, k.id)).sort((a, b) => a.y - b.y).map((k) => k.text);
    expect(order).toEqual(['K2', 'K0', 'K1']);
    expect(store.getState().past.length).toBe(before + 1);
    store.undo();
    expect(cards.map((k) => get(store, k.id)).sort((a, b) => a.y - b.y).map((k) => k.text)).toEqual(['K0', 'K1', 'K2']);
  });

  it('moves a card to another column and restacks both', () => {
    const { store, cols, cards } = board();
    const target = get(store, cols[1]!.id);
    store.beginGesture('drag');
    setPositions(store, { [cards[0]!.id]: { x: target.x + 20, y: target.y + 60 } });
    reparentMoved(store, [cards[0]!.id]);
    store.endGesture();
    const moved = get(store, cards[0]!.id);
    expect(moved.parentId).toBe(cols[1]!.id);
    expect(moved.y).toBe(target.y + COLUMN_HEADER);
    expect(get(store, cards[1]!.id).y).toBe(get(store, cols[0]!.id).y + COLUMN_HEADER);
  });

  it('deleting a card closes the gap; deleting the column deletes its cards', () => {
    const { store, cols, cards } = board();
    deleteElements(store, [cards[0]!.id]);
    expect(get(store, cards[1]!.id).y).toBe(get(store, cols[0]!.id).y + COLUMN_HEADER);
    deleteElements(store, [cols[0]!.id]);
    expect(store.getState().doc.elements[cards[1]!.id]).toBeUndefined();
  });

  it('a board survives save and reopen', () => {
    const { store } = board();
    expect(deserialize(serialize(store.getState().doc))).toEqual(store.getState().doc);
  });
});

describe('kanban columns – stale heights', () => {
  it('re-fits a card whose content changed without a height update', () => {
    const { store, cards } = board();
    store.apply('x', (d) => {
      const c = d.elements[cards[0]!.id] as ShapeElement;
      c.labels = [{ text: 'Öncelikli', color: 'red' }];
      c.due = '2025-03-14';
    });
    const a = get(store, cards[0]!.id);
    const b = get(store, cards[1]!.id);
    expect(b.y).toBeGreaterThanOrEqual(a.y + a.h + COLUMN_GAP);
  });
});
