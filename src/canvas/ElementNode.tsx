import { useReactFlow, type NodeProps } from '@xyflow/react';
import { Plus } from 'lucide-react';
import { memo, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { useStore } from 'zustand';
import { anchorPoint, SIDES } from '../connectors/anchors';
import { boundEnd, createConnector, isContainerKind } from '../model/defaults';
import { deviceContent, FRAME_TITLE, LANE_HEADER, POOL_HEADER } from '../shapes/outline';
import type { BoxElement, Side } from '../model/types';
import { addElements } from '../store/commands';
import { ElementSvg } from '../shapes/ElementSvg';
import { resolveColors } from '../style/resolve';
import { useApp } from '../store/appStore';
import { quickAdd, quickAddRect } from '../store/quickAdd';
import { findConnectTarget } from './connect';
import { useDoc, useDocStore } from './docContext';
import { useInteraction } from './interaction';
import { TextEditor } from './TextEditor';
import { useTool } from './tools';
import { TransformHandles } from './TransformHandles';
import { useConnectorDrag } from './useConnectorDrag';

/** Local (unrotated) anchor positions for the hover dots. */
function localAnchor(el: BoxElement, side: Side) {
  const p = anchorPoint({ ...el, rotation: 0 }, side, 0.5);
  return { left: p.x - el.x, top: p.y - el.y };
}

const PLUS_OFFSET: Record<Side, { dx: number; dy: number }> = {
  top: { dx: 0, dy: -1 },
  right: { dx: 1, dy: 0 },
  bottom: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
};

/** Hover connection dots: drag one to draw a connector from that side. */
function ConnectionDots({ el, highlight }: { el: BoxElement; highlight: Side | null | undefined }) {
  const store = useDocStore();
  const drag = useConnectorDrag(store);
  return (
    <div className="conn-dots nodrag nopan">
      {SIDES.map((side) => (
        <div
          key={side}
          className={`conn-dot${highlight === side ? ' is-hot' : ''}`}
          style={localAnchor(el, side)}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            e.preventDefault();
            drag(e, { mode: 'new', from: { elementId: el.id, side, t: 0.5, x: 0, y: 0 }, pickerOnEmpty: true, cancelIfShort: true });
          }}
        />
      ))}
    </div>
  );
}

/** "+" buttons on the four sides of a selected shape: click = connected copy, drag = choose where. */
function QuickAddButtons({ el }: { el: BoxElement }) {
  const store = useDocStore();
  const rf = useReactFlow();
  const state = useRef<{ side: Side; x: number; y: number; moved: boolean } | null>(null);

  const down = (side: Side) => (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    state.current = { side, x: e.clientX, y: e.clientY, moved: false };
  };
  const move = (e: ReactPointerEvent) => {
    const s = state.current;
    if (!s) return;
    if (!s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 5) return;
    s.moved = true;
    const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }, { snapToGrid: false });
    const doc = store.getState().doc;
    const target = findConnectTarget(doc, p, rf.getZoom(), new Set([el.id]));
    useInteraction.getState().set({ connectTarget: target, ghost: target ? null : quickAddRect(doc, el, s.side, p) });
  };
  const up = (e: ReactPointerEvent) => {
    const s = state.current;
    state.current = null;
    if (!s) return;
    const ui = useInteraction.getState();
    const target = ui.connectTarget;
    ui.set({ ghost: null, connectTarget: null });
    if (s.moved && target) {
      // Dropped on another shape: just connect to it.
      const c = createConnector(boundEnd(el.id, s.side), boundEnd(target.elementId, target.side, target.t));
      addElements(store, [c], 'Ok');
      store.setSelection([c.id]);
      return;
    }
    const at = s.moved ? rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }, { snapToGrid: false }) : undefined;
    const id = quickAdd(store, el.id, s.side, at);
    if (id) useInteraction.getState().markFresh([id]);
  };

  return (
    <div className="quick-add nodrag nopan">
      {SIDES.map((side) => {
        const a = localAnchor(el, side);
        const o = PLUS_OFFSET[side];
        return (
          <button
            key={side}
            className="quick-add__btn"
            style={{ left: `calc(${a.left}px + ${o.dx} * 26px / var(--zoom))`, top: `calc(${a.top}px + ${o.dy} * 26px / var(--zoom))` }}
            aria-label="+"
            onPointerDown={down(side)}
            onPointerMove={move}
            onPointerUp={up}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            <Plus size={12} strokeWidth={2.5} />
          </button>
        );
      })}
    </div>
  );
}

const NO_QUICK_ADD = new Set(['participant', 'actor', 'activation', 'fragment', 'table', 'wf']);

/**
 * Containers let clicks through their body (so you can select and rubber-band inside a swimlane or frame);
 * only the border, the header bands and the title are grab areas.
 */
function ContainerGrips({ el }: { el: BoxElement }) {
  const kind = el.type === 'shape' ? el.shape : 'text';
  const bands: React.CSSProperties[] = [
    { left: -4, top: -4, width: el.w + 8, height: 8 },
    { left: -4, top: el.h - 4, width: el.w + 8, height: 8 },
    { left: -4, top: -4, width: 8, height: el.h + 8 },
    { left: el.w - 4, top: -4, width: 8, height: el.h + 8 },
  ];
  if (kind === 'pool' && el.type === 'shape') {
    if (el.orientation === 'vertical') bands.push({ left: 0, top: 0, width: el.w, height: POOL_HEADER + LANE_HEADER });
    else bands.push({ left: 0, top: 0, width: POOL_HEADER + LANE_HEADER, height: el.h });
  }
  if (kind === 'frame') bands.push({ left: 0, top: -FRAME_TITLE, width: Math.max(80, el.w * 0.5), height: FRAME_TITLE });
  if (kind === 'groupBox') bands.push({ left: 0, top: 0, width: el.w, height: 28 });
  if (kind === 'wfBrowser') bands.push({ left: 0, top: 0, width: el.w, height: 40 });
  if (kind === 'wfPhone' || kind === 'wfTablet') {
    const c = deviceContent(kind, el.w, el.h);
    bands.push({ left: 0, top: 0, width: el.w, height: c.y }, { left: 0, top: c.y + c.h, width: el.w, height: el.h - c.y - c.h });
    bands.push({ left: 0, top: 0, width: c.x, height: el.h }, { left: c.x + c.w, top: 0, width: el.w - c.x - c.w, height: el.h });
  }
  return (
    <>
      {bands.map((style, i) => (
        <div key={i} className="container-grip" style={style} />
      ))}
    </>
  );
}

/** React Flow node wrapper around the shared SVG element component. */
export const ElementNode = memo(function ElementNode({ id, selected }: NodeProps) {
  const el = useDoc((s) => s.doc.elements[id]);
  const editing = useDoc((s) => s.editingId === id);
  const single = useDoc((s) => s.selection.length === 1);
  const theme = useApp((s) => s.theme);
  const tool = useTool((s) => s.tool);
  const target = useStore(useInteraction, (s) => (s.connectTarget?.elementId === id ? s.connectTarget : null));
  const connecting = useStore(useInteraction, (s) => s.connecting);
  const fresh = useStore(useInteraction, (s) => s.fresh.has(id));
  if (!el || el.type === 'connector') return null;
  const interactive = tool === 'select' && !editing && !el.locked;
  const container = el.type === 'shape' && isContainerKind(el.shape);
  return (
    <div
      className={`el-node${selected ? ' is-selected' : ''}${el.locked ? ' is-locked' : ''}${target ? ' is-connect-target' : ''}${fresh ? ' is-fresh' : ''}`}
      style={{ width: el.w, height: el.h, transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined }}
      data-type={el.type === 'shape' ? el.shape : 'text'}
    >
      <svg className="el-svg" width={el.w} height={el.h} overflow="visible">
        <ElementSvg el={el} theme={theme} hideText={editing} />
      </svg>
      {container && <ContainerGrips el={el} />}
      {editing && <TextEditor el={el} color={resolveColors(el, theme).text} />}
      {interactive && !container && (!selected || connecting) && <ConnectionDots el={el} highlight={target?.side} />}
      {selected && single && interactive && !connecting && <TransformHandles el={el} />}
      {selected && single && interactive && !connecting && el.type === 'shape' && !container && !NO_QUICK_ADD.has(el.shape) && <QuickAddButtons el={el} />}
    </div>
  );
});
