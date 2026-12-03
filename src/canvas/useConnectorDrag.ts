/**
 * Drawing a connector by dragging (from a connection dot, with the arrow tool, or re-attaching an end).
 * The whole interaction — including a shape picked from the quick shape picker — is one undo step.
 */
import { useReactFlow } from '@xyflow/react';
import { useCallback } from 'react';
import { anchorPoint, isLifeline } from '../connectors/anchors';
import { createConnector, createShape, isBox } from '../model/defaults';
import type { ConnectorElement, Endpoint, ShapeKind } from '../model/types';
import { addElements } from '../store/commands';
import type { DocStore } from '../store/docStore';
import { endpointFor, findConnectTarget } from './connect';
import { useInteraction } from './interaction';

export interface ConnectorDragOptions {
  /** 'new' creates a connector; 'start' / 'end' moves that end of an existing one. */
  mode: 'new' | 'start' | 'end';
  connectorId?: string;
  from?: Endpoint;
  /** Abandon tiny drags (arrow tool click). */
  cancelIfShort?: boolean;
  /** Open the quick shape picker when dropped on empty canvas. */
  pickerOnEmpty?: boolean;
}

export function useConnectorDrag(store: DocStore) {
  const rf = useReactFlow();
  return useCallback(
    (e: { clientX: number; clientY: number; pointerId: number }, opts: ConnectorDragOptions) => {
      const ui = useInteraction.getState();
      const toFlow = (ev: { clientX: number; clientY: number }) => rf.screenToFlowPosition({ x: ev.clientX, y: ev.clientY }, { snapToGrid: false });
      const p0 = toFlow(e);
      store.beginGesture('Ok');
      let id = opts.connectorId ?? '';
      if (opts.mode === 'new') {
        const conn = createConnector(opts.from ?? endpointFor(null, p0), endpointFor(null, p0));
        id = conn.id;
        addElements(store, [conn], 'Ok');
      }
      const field = opts.mode === 'start' ? 'start' : 'end';
      const fixedEnd = () => {
        const c = store.getState().doc.elements[id] as ConnectorElement;
        return field === 'end' ? c.start : c.end;
      };
      ui.set({ connecting: true });
      let moved = false;

      const onMove = (ev: PointerEvent) => {
        const p = toFlow(ev);
        if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 4) moved = true;
        const exclude = new Set([id]);
        const fixed = fixedEnd();
        if (fixed.elementId && opts.mode === 'new') exclude.add(fixed.elementId);
        const doc = store.getState().doc;
        // shortcut: arrow-no-snap
        const target = ev.altKey ? null : findConnectTarget(doc, p, rf.getZoom(), exclude);
        // Sequence messages stay horizontal: align with the other end when it sits on a lifeline too.
        const other = fixed.elementId ? doc.elements[fixed.elementId] : undefined;
        const tgtEl = target ? doc.elements[target.elementId] : undefined;
        if (target && isBox(tgtEl) && isLifeline(tgtEl) && isBox(other) && isLifeline(other) && fixed.side) {
          const y = anchorPoint(other, fixed.side, fixed.t).y;
          if (Math.abs(y - target.point.y) < 24 / rf.getZoom()) {
            target.t = (y - tgtEl.y) / tgtEl.h;
            target.point = anchorPoint(tgtEl, target.side ?? 'left', target.t);
          }
        }
        useInteraction.getState().set({ connectTarget: target });
        const ep = endpointFor(target, p);
        store.apply('Ok', (d) => {
          const c = d.elements[id];
          if (c?.type === 'connector') {
            c[field] = ep;
            c.waypoints = null;
          }
        });
      };

      const finish = (ev: PointerEvent) => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
        const { connectTarget } = useInteraction.getState();
        useInteraction.getState().set({ connectTarget: null, connecting: false });
        if (!moved && opts.cancelIfShort) {
          store.cancelGesture();
          return;
        }
        if (connectTarget || !opts.pickerOnEmpty || !moved) {
          store.endGesture();
          store.setSelection([id]);
          return;
        }
        // Dropped on empty canvas: offer a shape to create there (gesture stays open until the choice).
        const p = toFlow(ev);
        const fixed = fixedEnd();
        const doc = store.getState().doc;
        const src = fixed.elementId ? doc.elements[fixed.elementId] : undefined;
        const from = isBox(src) ? { x: src.x + src.w / 2, y: src.y + src.h / 2 } : { x: fixed.x, y: fixed.y };
        const dx = p.x - from.x;
        const dy = p.y - from.y;
        const dir = Math.abs(dx) >= Math.abs(dy) ? { x: Math.sign(dx) || 1, y: 0 } : { x: 0, y: Math.sign(dy) || 1 };
        const bounds = (ev.target as HTMLElement).closest('.flow')?.getBoundingClientRect() ?? document.querySelector('.flow')!.getBoundingClientRect();
        useInteraction.getState().set({
          picker: { screen: { x: ev.clientX - bounds.left, y: ev.clientY - bounds.top }, world: p, connectorId: id, dir, sourceId: isBox(src) ? src.id : null },
        });
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
    },
    [rf, store],
  );
}

/** Completes the open connector gesture with a new shape at the picker position. */
export function pickShape(store: DocStore, kind: ShapeKind | null): void {
  const picker = useInteraction.getState().picker;
  useInteraction.getState().set({ picker: null });
  if (!picker) return;
  if (!kind) {
    store.endGesture();
    store.setSelection([picker.connectorId]);
    return;
  }
  const doc = store.getState().doc;
  const src = picker.sourceId ? doc.elements[picker.sourceId] : undefined;
  const probe = createShape(kind, 0, 0);
  const cx = picker.world.x + (picker.dir.x * probe.w) / 2;
  const cy = picker.world.y + (picker.dir.y * probe.h) / 2;
  const shape = createShape(kind, cx, cy, isBox(src) && src.type === 'shape' && kind !== 'sticky' ? { style: { ...src.style } } : {});
  addElements(store, [shape], 'Ok');
  store.apply('Ok', (d) => {
    const c = d.elements[picker.connectorId];
    if (c?.type === 'connector') c.end = { elementId: shape.id, side: null, t: 0.5, x: cx, y: cy };
  });
  store.endGesture();
  store.setSelection([shape.id]);
  useInteraction.getState().markFresh([shape.id]);
}
