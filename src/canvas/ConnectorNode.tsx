import { useReactFlow, type NodeProps } from '@xyflow/react';
import { memo, useLayoutEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { useStore } from 'zustand';
import { ConnectorSvg, labelBox, LABEL_MAX_WIDTH } from '../connectors/ConnectorSvg';
import { drawnRoute, junctionDots } from '../connectors/overlap';
import { projectOnRoute, type Route } from '../connectors/route';
import type { Point } from '../model/geometry';
import type { ConnectorElement } from '../model/types';
import { resolveColors } from '../style/resolve';
import { tokens } from '../style/tokens';
import { useApp } from '../store/appStore';
import { connectorOrigin, setText, updateConnector } from '../store/commands';
import { FONT_FAMILIES } from '../text/fonts';
import { LINE_HEIGHT } from '../text/layout';
import { useDoc, useDocStore } from './docContext';
import { useInteraction } from './interaction';
import { takeEditIntent } from './tools';
import { useConnectorDrag } from './useConnectorDrag';

/** Inline editor for the connector label. */
function LabelEditor({ conn, route, origin, color }: { conn: ConnectorElement; route: Route; origin: Point; color: string }) {
  const store = useDocStore();
  const ref = useRef<HTMLTextAreaElement>(null);
  const started = useRef(false);
  const done = useRef(false);
  useLayoutEffect(() => {
    if (started.current) return;
    started.current = true;
    store.beginGesture('Etiket');
    const intent = takeEditIntent();
    const ta = ref.current!;
    if (intent.type === 'append') {
      const text = (store.getState().doc.elements[conn.id]?.text ?? '') + intent.text;
      setText(store, conn.id, text);
      ta.value = text;
    } else if (intent.type === 'replace') {
      setText(store, conn.id, intent.text);
      ta.value = intent.text;
    }
    ta.focus({ preventScroll: true });
    if (intent.type === 'selectAll') ta.select();
    else ta.setSelectionRange(ta.value.length, ta.value.length);
  }, [store, conn.id]);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    store.endGesture();
    store.setEditing(null);
  };
  const b = labelBox({ ...conn, text: conn.text || ' ' }, route);
  return (
    <textarea
      ref={ref}
      className="text-editor text-editor--label nodrag nopan nowheel"
      defaultValue={conn.text}
      spellCheck={false}
      style={{
        left: b.cx - origin.x - LABEL_MAX_WIDTH / 2,
        top: b.y - origin.y + 2,
        width: LABEL_MAX_WIDTH,
        height: Math.max(b.h - 4, b.spec.size * LINE_HEIGHT),
        fontFamily: `"${FONT_FAMILIES[b.spec.font].css}"`,
        fontSize: b.spec.size,
        fontWeight: b.spec.weight,
        lineHeight: LINE_HEIGHT,
        textAlign: 'center',
        color,
      }}
      onChange={(e) => setText(store, conn.id, e.target.value)}
      onBlur={finish}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
          e.preventDefault();
          finish();
        }
      }}
      onPointerDown={(e) => e.stopPropagation()}
    />
  );
}

/** Handles of a selected connector: both ends (re-attach), inner orthogonal segments (manual route), label slide. shortcut: route-drag, label-slide */
function ConnectorHandles({ conn, route, origin }: { conn: ConnectorElement; route: Route; origin: Point }) {
  const store = useDocStore();
  const rf = useReactFlow();
  const drag = useConnectorDrag(store);
  const seg = useRef<{ index: number; horizontal: boolean; start: Point[]; p0: Point } | null>(null);
  const labelDrag = useRef(false);
  const toFlow = (e: ReactPointerEvent) => rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }, { snapToGrid: false });
  const pts = route.points;

  const endHandle = (which: 'start' | 'end', p: Point) => (
    <div
      className="conn-end"
      style={{ left: p.x - origin.x, top: p.y - origin.y }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        e.preventDefault();
        drag(e, { mode: which, connectorId: conn.id });
      }}
    />
  );

  const segments =
    conn.routing === 'orthogonal'
      ? pts.slice(1, -2).map((a, i) => ({ i: i + 1, a, b: pts[i + 2]! })).filter(({ a, b }) => Math.hypot(b.x - a.x, b.y - a.y) > 16)
      : [];

  const onSegDown = (i: number) => (e: ReactPointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const a = pts[i]!;
    const b = pts[i + 1]!;
    seg.current = { index: i, horizontal: Math.abs(a.y - b.y) < 0.5, start: pts.map((p) => ({ ...p })), p0: toFlow(e) };
    store.beginGesture('Ok rotası');
  };
  const onSegMove = (e: ReactPointerEvent) => {
    const s = seg.current;
    if (!s) return;
    const p = toFlow(e);
    const next = s.start.map((q) => ({ ...q }));
    const d = s.horizontal ? Math.round((p.y - s.p0.y) / 4) * 4 : Math.round((p.x - s.p0.x) / 4) * 4;
    for (const k of [s.index, s.index + 1]) {
      if (s.horizontal) next[k]!.y += d;
      else next[k]!.x += d;
    }
    updateConnector(store, [conn.id], { waypoints: next.slice(1, -1) }, 'Ok rotası');
  };
  const onSegUp = () => {
    if (!seg.current) return;
    seg.current = null;
    store.endGesture();
  };

  const lb = conn.text ? labelBox(conn, route) : null;
  return (
    <div className="conn-handles nodrag nopan">
      {endHandle('start', pts[0]!)}
      {endHandle('end', pts[pts.length - 1]!)}
      {segments.map(({ i, a, b }) => {
        const horizontal = Math.abs(a.y - b.y) < 0.5;
        return (
          <div
            key={i}
            className={`conn-seg ${horizontal ? 'is-h' : 'is-v'}`}
            style={{ left: (a.x + b.x) / 2 - origin.x, top: (a.y + b.y) / 2 - origin.y }}
            onPointerDown={onSegDown(i)}
            onPointerMove={onSegMove}
            onPointerUp={onSegUp}
          />
        );
      })}
      {lb && (
        <div
          className="conn-label-grip"
          style={{ left: lb.x - origin.x, top: lb.y - origin.y, width: lb.w, height: lb.h }}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
            labelDrag.current = true;
            store.beginGesture('Etiket');
          }}
          onPointerMove={(e) => {
            if (!labelDrag.current) return;
            const t = projectOnRoute(drawnRoute(store.getState().doc.elements[conn.id] as ConnectorElement, store.getState().doc), toFlow(e)).t;
            updateConnector(store, [conn.id], { labelT: Math.max(0.02, Math.min(0.98, t)) }, 'Etiket');
          }}
          onPointerUp={() => {
            if (!labelDrag.current) return;
            labelDrag.current = false;
            store.endGesture();
          }}
          // shortcut: arrow-label
          onDoubleClick={(e) => {
            e.stopPropagation();
            store.setSelection([conn.id]);
            store.setEditing(conn.id);
          }}
        />
      )}
    </div>
  );
}

/** React Flow node for a connector; positioned at its route bounds (minus padding). */
export const ConnectorNode = memo(function ConnectorNode({ id, selected }: NodeProps) {
  const conn = useDoc((s) => s.doc.elements[id]);
  const doc = useDoc((s) => s.doc);
  const editing = useDoc((s) => s.editingId === id);
  const single = useDoc((s) => s.selection.length === 1);
  const theme = useApp((s) => s.theme);
  const connecting = useStore(useInteraction, (s) => s.connecting);
  if (!conn || conn.type !== 'connector') return null;
  const route = drawnRoute(conn, doc);
  const origin = connectorOrigin(conn, doc);
  const w = route.bounds.w + 48;
  const h = route.bounds.h + 48;
  return (
    <div className={`conn-node${selected ? ' is-selected' : ''}`} style={{ width: w, height: h }}>
      <svg className="conn-svg" width={w} height={h} overflow="visible">
        <g transform={`translate(${-origin.x} ${-origin.y})`}>
          <ConnectorSvg conn={conn} route={route} dots={junctionDots(conn, doc)} theme={theme} hideLabel={editing} interactive highlight={selected ? tokens[theme].accent : undefined} />
        </g>
      </svg>
      {editing && <LabelEditor conn={conn} route={route} origin={origin} color={resolveColors(conn, theme).text} />}
      {selected && single && !editing && !connecting && <ConnectorHandles conn={conn} route={route} origin={origin} />}
    </div>
  );
});
