import { beforeAll, describe, expect, it } from 'vitest';
import { createShape, createText } from '../model/defaults';
import { createDocument, deserialize, serialize } from '../model/document';
import { setMeasurer } from '../text/layout';
import { fontkitMeasurer } from '../text/testMeasurer';
import { addElements, deleteElements, duplicate, moveElements, setPositions, setText, updateStyle } from './commands';
import { createDocStore } from './docStore';

beforeAll(() => setMeasurer(fontkitMeasurer));

function setup() {
  const store = createDocStore(createDocument());
  const a = createShape('rect', 100, 100);
  const b = createShape('ellipse', 400, 100);
  addElements(store, [a, b]);
  return { store, a, b };
}

describe('doc store / undo-redo', () => {
  it('each command is one undo step', () => {
    const { store, a } = setup();
    expect(store.getState().past).toHaveLength(1);
    moveElements(store, [a.id], 8, 0);
    updateStyle(store, [a.id], { color: 'green' });
    expect(store.getState().past).toHaveLength(3);
    store.undo();
    expect(store.getState().doc.elements[a.id]!.style.color).toBe('blue');
    store.undo();
    expect(store.getState().doc.elements[a.id]!.x).toBe(a.x);
    store.redo();
    store.redo();
    expect(store.getState().doc.elements[a.id]!.x).toBe(a.x + 8);
    expect(store.getState().doc.elements[a.id]!.style.color).toBe('green');
  });

  it('merges a gesture into a single step', () => {
    const { store, a } = setup();
    store.beginGesture('drag');
    for (let i = 1; i <= 20; i++) setPositions(store, { [a.id]: { x: a.x + i, y: a.y } });
    store.endGesture();
    expect(store.getState().past).toHaveLength(2);
    store.undo();
    expect(store.getState().doc.elements[a.id]!.x).toBe(a.x);
    store.redo();
    expect(store.getState().doc.elements[a.id]!.x).toBe(a.x + 20);
  });

  it('empty gestures and no-op commands add no history', () => {
    const { store, a } = setup();
    store.beginGesture('noop');
    store.endGesture();
    moveElements(store, [a.id], 0, 0);
    expect(store.getState().past).toHaveLength(1);
  });

  it('cancelGesture restores the document', () => {
    const { store, a } = setup();
    store.beginGesture('drag');
    setPositions(store, { [a.id]: { x: 999, y: 999 } });
    store.cancelGesture();
    expect(store.getState().doc.elements[a.id]!.x).toBe(a.x);
    expect(store.getState().past).toHaveLength(1);
  });

  it('a new command clears redo', () => {
    const { store, a } = setup();
    moveElements(store, [a.id], 8, 0);
    store.undo();
    expect(store.canRedo()).toBe(true);
    moveElements(store, [a.id], 0, 8);
    expect(store.canRedo()).toBe(false);
  });

  it('tracks dirty state across save/undo', () => {
    const { store, a } = setup();
    expect(store.isDirty()).toBe(true);
    store.markSaved();
    expect(store.isDirty()).toBe(false);
    moveElements(store, [a.id], 8, 0);
    expect(store.isDirty()).toBe(true);
    store.undo();
    expect(store.isDirty()).toBe(false);
  });

  it('delete prunes selection and undo restores the element', () => {
    const { store, a } = setup();
    store.setSelection([a.id]);
    deleteElements(store, [a.id]);
    expect(store.getState().doc.elements[a.id]).toBeUndefined();
    expect(store.getState().selection).toEqual([]);
    store.undo();
    expect(store.getState().doc.elements[a.id]).toBeDefined();
  });

  it('duplicate creates offset copies with new ids on top', () => {
    const { store, a } = setup();
    const [id] = duplicate(store, [a.id]);
    const c = store.getState().doc.elements[id!]!;
    expect(c.id).not.toBe(a.id);
    expect(c.x).toBe(a.x + 16);
    expect(c.z).toBeGreaterThan(store.getState().doc.elements[a.id]!.z);
    expect(store.getState().selection).toEqual([id]);
  });

  it('text auto-grows the shape height', () => {
    const { store, a } = setup();
    setText(store, a.id, 'Şirket İşleyişi – Onay Süreci için uzun bir açıklama metni burada yer alıyor ve sığmıyor');
    expect(store.getState().doc.elements[a.id]!.h).toBeGreaterThan(a.h);
    expect(store.getState().doc.elements[a.id]!.h % 8).toBe(0);
  });

  it('text elements fit their height to content', () => {
    const store = createDocStore(createDocument());
    const t = createText(0, 0);
    addElements(store, [t]);
    setText(store, t.id, 'bir\niki\nüç');
    expect(store.getState().doc.elements[t.id]!.h).toBe(Math.ceil(3 * 14 * 1.4));
  });
});

describe('.taslak JSON', () => {
  it('round-trips', () => {
    const { store } = setup();
    const doc = store.getState().doc;
    const back = deserialize(serialize(doc));
    expect(back).toEqual(doc);
  });

  it('writes elements ordered by z and the schema version', () => {
    const { store } = setup();
    const file = JSON.parse(serialize(store.getState().doc));
    expect(file.app).toBe('taslak');
    expect(file.schemaVersion).toBe(1);
    expect(file.elements.map((e: { z: number }) => e.z)).toEqual([1, 2]);
  });

  it('migrates v0 (Phase 0) files', () => {
    const doc = deserialize('{"name":"demo"}');
    expect(doc.schemaVersion).toBe(1);
    expect(doc.elements).toEqual({});
  });

  it('fills missing optional fields', () => {
    const doc = deserialize(JSON.stringify({ schemaVersion: 1, id: 'x', elements: [{ id: 'a', type: 'shape', shape: 'rect', x: 0, y: 0, w: 10, h: 10, text: 'hi' }] }));
    const el = doc.elements.a!;
    expect(el.rotation).toBe(0);
    expect(el.style.color).toBe('blue');
    expect(el.style.fontSize).toBe(14);
  });

  it('rejects newer versions and garbage', () => {
    expect(() => deserialize('{"schemaVersion":99}')).toThrow();
    expect(() => deserialize('not json')).toThrow();
    expect(() => deserialize('[]')).toThrow();
  });
});
