/**
 * Per-tab document store: Zustand + Immer patches (SPEC 3.5).
 * Every change goes through `apply()` and becomes exactly one undo step. Continuous interactions (drag, resize,
 * rotate, typing) wrap their updates in begin/endGesture so the whole gesture is a single step.
 */
import { applyPatches, enablePatches, produceWithPatches, type Draft, type Patch } from 'immer';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { TaslakDocument } from '../model/types';

enablePatches();

export interface HistoryEntry {
  id: number;
  label: string;
  patches: Patch[];
  inverse: Patch[];
}

export interface DocState {
  doc: TaslakDocument;
  /** Selected element ids (UI state, not part of history). */
  selection: string[];
  /** Element whose text is being edited inline. */
  editingId: string | null;
  past: HistoryEntry[];
  future: HistoryEntry[];
  /** Id of the history entry the document currently reflects (0 = initial). */
  headId: number;
  /** headId at the last save; dirty when they differ. */
  savedHeadId: number;
}

export type Recipe = (doc: Draft<TaslakDocument>) => void;

export interface DocStore extends StoreApi<DocState> {
  apply(label: string, recipe: Recipe): void;
  beginGesture(label: string): void;
  endGesture(): void;
  cancelGesture(): void;
  inGesture(): boolean;
  undo(): void;
  redo(): void;
  canUndo(): boolean;
  canRedo(): boolean;
  setSelection(ids: string[]): void;
  setEditing(id: string | null): void;
  markSaved(): void;
  isDirty(): boolean;
}

const HISTORY_LIMIT = 300;
let entrySeq = 0;

/** Keeps derived layout consistent after every change (kanban columns). Skipped while a gesture is in progress. */
export type Normalizer = (doc: Draft<TaslakDocument>) => void;
let defaultNormalizer: Normalizer | null = null;
export function setDefaultNormalizer(n: Normalizer | null): void {
  defaultNormalizer = n;
}

export function createDocStore(doc: TaslakDocument, normalize: Normalizer | null = defaultNormalizer): DocStore {
  const store = createStore<DocState>(() => ({
    doc,
    selection: [],
    editingId: null,
    past: [],
    future: [],
    headId: 0,
    savedHeadId: 0,
  }));
  let gesture: HistoryEntry | null = null;

  const push = (entry: HistoryEntry) => {
    store.setState((s) => ({
      past: [...s.past, entry].slice(-HISTORY_LIMIT),
      future: [],
      headId: entry.id,
    }));
  };

  const pruneSelection = (d: TaslakDocument, sel: string[]) => sel.filter((id) => id in d.elements);

  const api: DocStore = {
    ...store,
    apply(label, recipe) {
      const inGesture = gesture !== null;
      const [next, patches, inverse] = produceWithPatches(store.getState().doc, (d) => {
        recipe(d);
        if (normalize && !inGesture) normalize(d);
      });
      if (patches.length === 0) return;
      store.setState((s) => ({ doc: next, selection: pruneSelection(next, s.selection) }));
      if (gesture) {
        gesture.patches.push(...patches);
        gesture.inverse = [...inverse, ...gesture.inverse];
      } else push({ id: ++entrySeq, label, patches, inverse });
    },
    beginGesture(label) {
      if (gesture) api.endGesture();
      gesture = { id: ++entrySeq, label, patches: [], inverse: [] };
    },
    endGesture() {
      const g = gesture;
      if (g && normalize) {
        // Final tidy-up (e.g. a card dropped into a column snaps into place) as part of the same step.
        const [next, patches, inverse] = produceWithPatches(store.getState().doc, (d) => normalize(d));
        if (patches.length) {
          store.setState((s) => ({ doc: next, selection: pruneSelection(next, s.selection) }));
          g.patches.push(...patches);
          g.inverse = [...inverse, ...g.inverse];
        }
      }
      gesture = null;
      if (g && g.patches.length) push(g);
    },
    cancelGesture() {
      const g = gesture;
      gesture = null;
      if (g && g.inverse.length) store.setState((s) => ({ doc: applyPatches(s.doc, g.inverse) }));
    },
    inGesture: () => gesture !== null,
    undo() {
      api.endGesture();
      const s = store.getState();
      const entry = s.past[s.past.length - 1];
      if (!entry) return;
      const d = applyPatches(s.doc, entry.inverse);
      const past = s.past.slice(0, -1);
      store.setState({
        doc: d,
        past,
        future: [entry, ...s.future],
        headId: past[past.length - 1]?.id ?? 0,
        selection: pruneSelection(d, s.selection),
        editingId: null,
      });
    },
    redo() {
      api.endGesture();
      const s = store.getState();
      const entry = s.future[0];
      if (!entry) return;
      const d = applyPatches(s.doc, entry.patches);
      store.setState({
        doc: d,
        past: [...s.past, entry],
        future: s.future.slice(1),
        headId: entry.id,
        selection: pruneSelection(d, s.selection),
        editingId: null,
      });
    },
    canUndo: () => store.getState().past.length > 0,
    canRedo: () => store.getState().future.length > 0,
    setSelection(ids) {
      const cur = store.getState().selection;
      if (cur.length === ids.length && cur.every((id, i) => id === ids[i])) return;
      store.setState({ selection: ids });
    },
    setEditing(id) {
      store.setState({ editingId: id });
    },
    markSaved() {
      store.setState((s) => ({ savedHeadId: s.headId }));
    },
    isDirty: () => store.getState().headId !== store.getState().savedHeadId,
  };
  return api;
}
