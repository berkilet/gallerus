import { useReactFlow } from '@xyflow/react';
import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { snap } from '../model/defaults';
import { angleFromCenter, center, resizeRect, type Handle, type Point } from '../model/geometry';
import type { Element } from '../model/types';
import { setRect } from '../store/commands';
import { useDocStore } from './docContext';

const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const MIN = 16;

type Drag =
  | { kind: 'resize'; handle: Handle; start: Element; p0: Point }
  | { kind: 'rotate'; start: Element };

/** 8 resize handles + rotation handle, drawn in the element's local (rotated) frame. */
export function TransformHandles({ el }: { el: Element }) {
  const store = useDocStore();
  const rf = useReactFlow();
  const drag = useRef<Drag | null>(null);

  const toFlow = (e: ReactPointerEvent) => rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }, { snapToGrid: false });

  const begin = (e: ReactPointerEvent, d: Drag, label: string) => {
    e.stopPropagation();
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = d;
    store.beginGesture(label);
  };

  const onMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = toFlow(e);
    if (d.kind === 'rotate') {
      let a = angleFromCenter(center(d.start), p);
      // shortcut: keep-ratio (15° steps here, aspect ratio when resizing below)
      if (e.shiftKey) a = Math.round(a / 15) * 15;
      else if (Math.abs(a - Math.round(a / 90) * 90) < 3) a = Math.round(a / 90) * 90; // gentle snap to axes
      setRect(store, el.id, { rotation: a % 360 }, 'Döndür');
      return;
    }
    let r = resizeRect(d.start, d.handle, { x: p.x - d.p0.x, y: p.y - d.p0.y }, { keepAspect: e.shiftKey, minW: MIN, minH: MIN });
    if (!e.altKey && !d.start.rotation) {
      // Snap the moving edges to the 8px grid (Alt disables, SPEC 6.4).
      let x1 = r.x, y1 = r.y, x2 = r.x + r.w, y2 = r.y + r.h;
      if (d.handle.includes('w')) x1 = Math.min(snap(x1), x2 - MIN);
      if (d.handle.includes('e')) x2 = Math.max(snap(x2), x1 + MIN);
      if (d.handle.includes('n')) y1 = Math.min(snap(y1), y2 - MIN);
      if (d.handle.includes('s')) y2 = Math.max(snap(y2), y1 + MIN);
      r = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
    }
    setRect(store, el.id, r);
  };

  const onUp = (e: ReactPointerEvent) => {
    if (!drag.current) return;
    (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
    drag.current = null;
    store.endGesture();
  };

  return (
    <div className="handles nodrag nopan" onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      {HANDLES.map((h) => (
        <div
          key={h}
          className={`handle handle--${h}`}
          onPointerDown={(e) => begin(e, { kind: 'resize', handle: h, start: structuredClone(el), p0: toFlow(e) }, 'Boyutlandır')}
          onPointerMove={onMove}
          onPointerUp={onUp}
        />
      ))}
      <div className="rotate-stem" />
      <div
        className="handle handle--rotate"
        onPointerDown={(e) => begin(e, { kind: 'rotate', start: structuredClone(el) }, 'Döndür')}
        onPointerMove={onMove}
        onPointerUp={onUp}
      />
    </div>
  );
}
