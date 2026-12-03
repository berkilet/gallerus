/** Transient canvas interaction state (not part of the document or history). */
import { create } from 'zustand';
import type { Point } from '../model/geometry';
import type { Element, Rect, Side } from '../model/types';
import type { GapMarker, GuideLine } from './guides';

export interface ConnectTarget {
  elementId: string;
  side: Side | null;
  t: number;
  point: Point;
}

export interface PickerState {
  /** Screen position (relative to the canvas) where the picker opens. */
  screen: Point;
  /** World point of the free connector end. */
  world: Point;
  connectorId: string;
  /** Direction the arrow arrives with (unit vector). */
  dir: Point;
  /** Style source for the new shape. */
  sourceId: string | null;
}

interface InteractionState {
  guides: GuideLine[];
  gaps: GapMarker[];
  connectTarget: ConnectTarget | null;
  ghost: Rect | null;
  picker: PickerState | null;
  /** Elements that should play the "appear" animation. */
  fresh: Set<string>;
  /** True while dragging a connector end / creating a connector. */
  connecting: boolean;
  /** Container (e.g. kanban column) that would receive the dragged element. */
  dropTarget: string | null;
  /** Pans the canvas so an element is visible (registered by the canvas). */
  reveal: ((id: string) => void) | null;
  /** Inserts a library item at a client point (null = viewport center). Registered by the canvas. */
  insertItem: ((itemId: string, client: { x: number; y: number } | null) => void) | null;
  /** Fits the whole document into view (registered by the canvas). */
  fitAll: (() => void) | null;
  /** Set when a document opened clamped at the readable zoom: the fit button glows once (timestamp). */
  fitHint: number | null;
  /** Adds ready-made elements centred in the view as one undo step and selects them (registered by the canvas). */
  insertElements: ((els: Element[], label: string) => void) | null;
  set(patch: Partial<Omit<InteractionState, 'set' | 'markFresh'>>): void;
  markFresh(ids: string[]): void;
}

export const useInteraction = create<InteractionState>((set, get) => ({
  guides: [],
  gaps: [],
  connectTarget: null,
  ghost: null,
  picker: null,
  fresh: new Set(),
  connecting: false,
  dropTarget: null,
  reveal: null,
  insertItem: null,
  fitAll: null,
  fitHint: null,
  insertElements: null,
  set: (patch) => set(patch),
  markFresh(ids) {
    for (const id of ids) get().reveal?.(id);
    const next = new Set(get().fresh);
    ids.forEach((id) => next.add(id));
    set({ fresh: next });
    setTimeout(() => {
      const cur = new Set(get().fresh);
      ids.forEach((id) => cur.delete(id));
      set({ fresh: cur });
    }, 260);
  },
}));
