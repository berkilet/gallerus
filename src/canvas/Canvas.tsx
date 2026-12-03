import {
  Background,
  BackgroundVariant,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useViewport,
  ViewportPortal,
  type Node,
  type NodeChangeset,
  type NodeTypes,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Maximize, Minus, Plus, Redo2, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { useStore } from 'zustand';
import { t } from '../i18n';
import { createShape, createText, GRID, isBox, isContainer } from '../model/defaults';
import { elementBounds, unionRects } from '../model/geometry';
import type { Element, ElementStyle, Rect, ShapeKind, WfComponent } from '../model/types';
import { boundsOf, computeRoute } from '../connectors/route';
import { quickAdd } from '../store/quickAdd';
import { addMindNode, isMindNode } from '../store/mindmap';
import { containerAt, reparentMoved, withDescendants } from '../store/containers';
import { QuickShapePicker } from '../ui/QuickShapePicker';
import { findLibraryItem } from '../library/items';
import { LIBRARY_MIME } from '../library/LibraryPanel';
import { ConnectorNode } from './ConnectorNode';
import { CardEditor } from './CardEditor';
import { EmptyHint } from './EmptyHint';
import { FIT_PAD, openingView } from './openingView';
import { computeSnap } from './guides';
import { useInteraction } from './interaction';
import { ARROW_SIDE } from './TextEditor';
import { useConnectorDrag } from './useConnectorDrag';
import { findConnectTarget, endpointFor } from './connect';
import {
  addElements,
  bringToFront,
  cloneElements,
  fitTextHeight,
  connectorOrigin,
  deleteElements,
  duplicate,
  moveElements,
  sendToBack,
  setPositions,
  updateStyle,
} from '../store/commands';
import type { DocStore } from '../store/docStore';
import { tokens, type ChromeTheme } from '../style/tokens';
import { ContextToolbar } from '../ui/ContextToolbar';
import { ToolRail } from '../ui/ToolRail';
import * as clipboard from './clipboard';
import { pastedText, pasteIntent } from './paste';
import { DocStoreContext } from './docContext';
import { ElementNode } from './ElementNode';
import { bufferTyped, setEditIntent, toolKeysFor, useTool, type Tool } from './tools';
import { hit, withKey } from '../shortcuts/registry';
import { useApp } from '../store/appStore';
import { copyImage, imageSignature } from '../export/clipboard';
import { cardIds, setPriority } from '../store/cardCommands';
import { createWf } from '../model/wireframe';

/** Dot spacing: 3 × the 8px grid unit. */
const DOT_GAP = 24;
const nodeTypes: NodeTypes = { el: ElementNode, conn: ConnectorNode };
const GUIDE_PX = 6;

/** Fits the whole document (computed from the model, not from rendered nodes) into the view. */
export function fitDocument(rf: ReturnType<typeof useReactFlow>, store: DocStore, duration = 160): void {
  const doc = store.getState().doc;
  const b = unionRects(Object.values(doc.elements).map((e) => boundsOf(e, doc)));
  if (!b) return void rf.setViewport({ x: 0, y: 0, zoom: 1 }, { duration });
  // Leave room for the tool rail (left) and the zoom bar (bottom).
  const px = (n: number) => `${n}px` as const;
  void rf.fitBounds({ x: b.x, y: b.y, width: b.w, height: b.h }, { padding: { top: px(FIT_PAD.top), right: px(FIT_PAD.right), bottom: px(FIT_PAD.bottom), left: px(FIT_PAD.left) }, duration });
}

function ZoomControls({ store }: { store: DocStore }) {
  const rf = useReactFlow();
  const { zoomIn, zoomOut } = rf;
  const { zoom } = useViewport();
  const canUndo = useStore(store, (s) => s.past.length > 0);
  const canRedo = useStore(store, (s) => s.future.length > 0);
  const fitHint = useStore(useInteraction, (s) => s.fitHint);
  const anim = { duration: 150 };
  return (
    <div className="zoom-controls">
      <button className="icon-btn" aria-label={t('edit.undo')} title={withKey(t('edit.undo'), 'undo')} disabled={!canUndo} onClick={() => store.undo()}>
        <Undo2 size={14} />
      </button>
      <button className="icon-btn" aria-label={t('edit.redo')} title={withKey(t('edit.redo'), 'redo')} disabled={!canRedo} onClick={() => store.redo()}>
        <Redo2 size={14} />
      </button>
      <span className="zoom-controls__sep" />
      <button className="icon-btn" aria-label={t('zoom.out')} title={t('zoom.out')} onClick={() => zoomOut(anim)}>
        <Minus size={14} />
      </button>
      <span className="zoom-level">{Math.round(zoom * 100)}%</span>
      <button className="icon-btn" aria-label={t('zoom.in')} title={t('zoom.in')} onClick={() => zoomIn(anim)}>
        <Plus size={14} />
      </button>
      <button
        key={fitHint ?? 0}
        className={`icon-btn${fitHint ? ' is-hinting' : ''}`}
        aria-label={t('zoom.fit')}
        title={withKey(t('zoom.fit'), 'fit')}
        onClick={() => fitDocument(rf, store)}
      >
        <Maximize size={14} />
      </button>
    </div>
  );
}

/** Exposes the zoom as a CSS variable so handles and outlines keep a constant on-screen size. */
function ZoomVar({ target }: { target: React.RefObject<HTMLDivElement | null> }) {
  const { zoom } = useViewport();
  useEffect(() => {
    target.current?.style.setProperty('--zoom', String(zoom));
  }, [zoom, target]);
  return null;
}

/** Alignment guides, equal-gap markers and the quick-add ghost, drawn in world coordinates. */
function Overlay() {
  const guides = useStore(useInteraction, (s) => s.guides);
  const gaps = useStore(useInteraction, (s) => s.gaps);
  const ghost = useStore(useInteraction, (s) => s.ghost);
  const { zoom } = useViewport();
  if (!guides.length && !gaps.length && !ghost) return null;
  const sw = 1 / zoom;
  return (
    <svg className="guides-layer" style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }} width={1} height={1}>
      {guides.map((g, i) =>
        g.axis === 'x' ? (
          <line key={i} x1={g.pos} x2={g.pos} y1={g.from - 8} y2={g.to + 8} className="guide" strokeWidth={sw} />
        ) : (
          <line key={i} y1={g.pos} y2={g.pos} x1={g.from - 8} x2={g.to + 8} className="guide" strokeWidth={sw} />
        ),
      )}
      {gaps.map((g, i) =>
        g.axis === 'x' ? (
          <g key={`g${i}`} className="gap" strokeWidth={sw}>
            <line x1={g.a} x2={g.b} y1={g.at} y2={g.at} />
            <line x1={g.a} x2={g.a} y1={g.at - 4 / zoom} y2={g.at + 4 / zoom} />
            <line x1={g.b} x2={g.b} y1={g.at - 4 / zoom} y2={g.at + 4 / zoom} />
          </g>
        ) : (
          <g key={`g${i}`} className="gap" strokeWidth={sw}>
            <line y1={g.a} y2={g.b} x1={g.at} x2={g.at} />
            <line y1={g.a} y2={g.a} x1={g.at - 4 / zoom} x2={g.at + 4 / zoom} />
            <line y1={g.b} y2={g.b} x1={g.at - 4 / zoom} x2={g.at + 4 / zoom} />
          </g>
        ),
      )}
      {ghost && <rect x={ghost.x} y={ghost.y} width={ghost.w} height={ghost.h} rx={6} className="ghost" strokeWidth={1.5 / zoom} />}
    </svg>
  );
}

function isTypingTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (el?.classList?.contains('type-sink')) return false;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
}

/** Default look of new elements per mode: wireframe mode draws lo-fi gray shapes. */
function modeStyle(): Partial<ElementStyle> {
  return useApp.getState().mode === 'wireframe' ? { color: 'gray' } : {};
}

function createForTool(tool: Tool, x: number, y: number): Element | null {
  if (tool === 'select' || tool === 'hand' || tool === 'connector') return null;
  if (tool === 'text') return createText(x, y);
  if (tool.startsWith('wf:')) return createWf(tool.slice(3) as WfComponent, x, y);
  if (tool === 'card') {
    // Plain card (KART.md 3.1): title only; the title is selected so typing replaces it.
    const c = createShape('card', x, y);
    fitTextHeight(c);
    return c;
  }
  return createShape(tool as ShapeKind, x, y, { style: modeStyle() as ElementStyle });
}

function FlowCanvas({ store, theme }: { store: DocStore; theme: ChromeTheme }) {
  const rf = useReactFlow();
  const wrapper = useRef<HTMLDivElement>(null);
  const elements = useStore(store, (s) => s.doc.elements);
  const selection = useStore(store, (s) => s.selection);
  const editingId = useStore(store, (s) => s.editingId);
  const { tool, setTool } = useTool();
  const [dragging, setDragging] = useState(false);
  const [altDown, setAltDown] = useState(false);
  const altRef = useRef(false);
  altRef.current = altDown;
  const connectorDrag = useConnectorDrag(store);

  const doc = useStore(store, (s) => s.doc);

  // Derive React Flow nodes; unchanged elements keep their node object (Immer structural sharing).
  // Connector nodes are keyed on their (cached) route as well, which changes when attached shapes move.
  const cache = useRef(new Map<string, { el: Element; selected: boolean; dep: unknown; node: Node }>());
  const nodes = useMemo(() => {
    const sel = new Set(selection);
    const next = new Map<string, { el: Element; selected: boolean; dep: unknown; node: Node }>();
    const list: Node[] = [];
    for (const el of Object.values(elements)) {
      const selected = sel.has(el.id);
      const dep = el.type === 'connector' ? computeRoute(el, doc) : editingId === el.id;
      const hit = cache.current.get(el.id);
      let node: Node;
      if (hit && hit.el === el && hit.selected === selected && hit.dep === dep) node = hit.node;
      else if (el.type === 'connector') {
        const route = dep as ReturnType<typeof computeRoute>;
        const o = connectorOrigin(el, doc);
        node = {
          id: el.id,
          type: 'conn',
          position: o,
          width: route.bounds.w + 48,
          height: route.bounds.h + 48,
          zIndex: el.z,
          selected,
          draggable: !el.locked && !el.start.elementId && !el.end.elementId,
          data: {},
        };
      } else
        node = {
          id: el.id,
          type: 'el',
          position: { x: el.x, y: el.y },
          width: el.w,
          height: el.h,
          zIndex: el.z,
          selected,
          draggable: !el.locked && editingId !== el.id,
          className: isContainer(el) ? 'is-container' : undefined,
          data: {},
        };
      next.set(el.id, { el, selected, dep, node });
      list.push(node);
    }
    cache.current = next;
    return list;
  }, [elements, selection, editingId, doc]);

  const onNodesChange = useCallback(
    (changes: NodeChangeset) => {
      const positions: Record<string, { x: number; y: number }> = {};
      let sel: Set<string> | null = null;
      for (const c of changes) {
        if (c.type === 'position' && c.position) positions[c.id] = c.position;
        else if (c.type === 'select') {
          sel ??= new Set(store.getState().selection);
          if (c.selected) sel.add(c.id);
          else sel.delete(c.id);
        }
      }
      if (Object.keys(positions).length) {
        if (!store.inGesture()) store.beginGesture('Taşı');
        applyGuides(positions);
        setPositions(store, positions);
      }
      if (sel) store.setSelection([...sel]);
    },
    [store],
  );

  // Smart alignment guides while dragging boxes (Alt disables them together with grid snapping).
  const applyGuides = useCallback(
    (positions: Record<string, { x: number; y: number }>) => {
      if (altRef.current) return useInteraction.getState().set({ guides: [], gaps: [] });
      const d = store.getState().doc;
      const moving: Rect[] = [];
      for (const [id, p] of Object.entries(positions)) {
        const el = d.elements[id];
        if (isBox(el)) moving.push(elementBounds({ ...el, x: p.x, y: p.y }));
      }
      const m = unionRects(moving);
      if (!m) return;
      const vp = rf.getViewport();
      const flowEl = wrapper.current?.getBoundingClientRect();
      const view = flowEl ? { x: -vp.x / vp.zoom, y: -vp.y / vp.zoom, w: flowEl.width / vp.zoom, h: flowEl.height / vp.zoom } : null;
      const moved = new Set(withDescendants(d, [...Object.keys(positions), ...store.getState().selection]));
      const others = Object.values(d.elements)
        .filter((e) => isBox(e) && !moved.has(e.id))
        .map((e) => elementBounds(e as Parameters<typeof elementBounds>[0]))
        .filter((r) => !view || (r.x < view.x + view.w + 400 && r.x + r.w > view.x - 400 && r.y < view.y + view.h + 400 && r.y + r.h > view.y - 400));
      const snap = computeSnap(m, others, GUIDE_PX / vp.zoom);
      for (const p of Object.values(positions)) {
        p.x += snap.dx;
        p.y += snap.dy;
      }
      // Highlight the container (kanban column, swimlane…) a single dragged box would drop into.
      const ids = Object.keys(positions);
      let dropTarget: string | null = null;
      if (ids.length === 1 && isBox(d.elements[ids[0]!]) && !isContainer(d.elements[ids[0]!])) {
        // shortcut: container-drop
        const c = containerAt(d, { x: m.x + snap.dx + m.w / 2, y: m.y + snap.dy + m.h / 2 }, new Set(ids));
        dropTarget = c?.id ?? null;
      }
      useInteraction.getState().set({ guides: snap.guides, gaps: snap.gaps, dropTarget });
    },
    [store, rf],
  );

  const endDrag = useCallback(() => {
    if (store.inGesture()) reparentMoved(store, store.getState().selection);
    store.endGesture();
    setDragging(false);
    useInteraction.getState().set({ guides: [], gaps: [], dropTarget: null });
  }, [store]);

  // Opening a document: fit when readable (80–100 %), else 80 % at the start of the flow (POLISH 2.6).
  useEffect(() => {
    let hintTimer: ReturnType<typeof setTimeout> | undefined;
    const id = requestAnimationFrame(() => {
      const el = wrapper.current;
      const v = el && openingView(store.getState().doc, { w: el.clientWidth, h: el.clientHeight });
      if (!v) return;
      void rf.setViewport({ x: v.x, y: v.y, zoom: v.zoom });
      // Part of it is off screen: the "fit" button glows once.
      useInteraction.getState().set({ fitHint: v.clamped ? Date.now() : null });
      if (v.clamped) hintTimer = setTimeout(() => useInteraction.getState().set({ fitHint: null }), 1200);
    });
    return () => {
      cancelAnimationFrame(id);
      clearTimeout(hintTimer);
    };
  }, [store, rf]);

  // Keep newly added / edited elements on screen (only visible nodes are rendered).
  useEffect(() => {
    useInteraction.getState().set({
      reveal: (id: string) => {
        const el = store.getState().doc.elements[id];
        const box = wrapper.current?.getBoundingClientRect();
        if (!isBox(el) || !box) return;
        const vp = rf.getViewport();
        const b = elementBounds(el);
        // Leave the view alone while the element's center is comfortably visible.
        const cxs = (b.x + b.w / 2) * vp.zoom + vp.x;
        const cys = (b.y + b.h / 2) * vp.zoom + vp.y;
        if (cxs > 40 && cxs < box.width - 40 && cys > 40 && cys < box.height - 40 && (b.w * vp.zoom > box.width / 2 || b.h * vp.zoom > box.height / 2)) return;
        // Pan only as much as needed; elements larger than the view are aligned at their start edge.
        const axis = (start: number, size: number, view: number) => {
          const m = Math.min(80, view / 6);
          const s0 = start * vp.zoom;
          const len = size * vp.zoom;
          if (len > view - 2 * m) return s0 < 0 || s0 > view - m ? m - s0 : 0;
          if (s0 < m) return m - s0;
          if (s0 + len > view - m) return view - m - (s0 + len);
          return 0;
        };
        const dx = axis(b.x + vp.x / vp.zoom, b.w, box.width);
        const dy = axis(b.y + vp.y / vp.zoom, b.h, box.height);
        if (dx || dy) void rf.setViewport({ x: vp.x + dx, y: vp.y + dy, zoom: vp.zoom }, { duration: 160 });
      },
    });
    return () => useInteraction.getState().set({ reveal: null });
  }, [store, rf]);

  // Library: drop or click inserts items; shapes dropped into a swimlane/frame become its children.
  useEffect(() => {
    useInteraction.getState().set({
      insertItem: (itemId, client) => {
        const item = findLibraryItem(itemId);
        const box = wrapper.current?.getBoundingClientRect();
        if (!item || !box) return;
        const p = rf.screenToFlowPosition(client ?? { x: box.left + box.width / 2, y: box.top + box.height / 2 }, { snapToGrid: false });
        const els = item.create(p);
        store.beginGesture('Ekle');
        addElements(store, els, 'Ekle');
        reparentMoved(store, els.filter((e) => isBox(e) && !isContainer(e)).map((e) => e.id));
        store.endGesture();
        const ids = els.map((e) => e.id);
        store.setSelection(ids.length > 1 ? ids : [ids[0]!]);
        useInteraction.getState().markFresh(ids.filter((id) => isBox(store.getState().doc.elements[id])));
        setTool('select');
      },
    });
    return () => useInteraction.getState().set({ insertItem: null });
  }, [store, rf, setTool]);

  useEffect(() => {
    useInteraction.getState().set({ fitAll: () => fitDocument(rf, store) });
    return () => useInteraction.getState().set({ fitAll: null });
  }, [store, rf]);

  const startEditing = useCallback(
    (id: string) => {
      useInteraction.getState().reveal?.(id);
      const el = store.getState().doc.elements[id];
      // Charts and icons have no inline text editing: they open their own editors.
      if (el?.type === 'shape' && (el.shape === 'chart' || el.shape === 'icon')) {
        store.endGesture();
        store.setSelection([id]);
        return el.shape === 'chart' ? useApp.getState().setChartEdit(id) : useApp.getState().setIconPick(id);
      }
      // Mount and focus the editor synchronously so following keystrokes land in it.
      flushSync(() => {
        store.setSelection([id]);
        store.setEditing(id);
      });
    },
    [store],
  );

  const createAt = useCallback(
    (el: Element, edit: boolean) => {
      store.beginGesture('Ekle');
      addElements(store, [el]);
      if (isBox(el) && !isContainer(el)) reparentMoved(store, [el.id]);
      if (edit) {
        setEditIntent({ type: el.type === 'shape' && el.shape === 'card' && el.text ? 'selectAll' : 'end' });
        startEditing(el.id);
      } else {
        store.endGesture();
        store.setSelection([el.id]);
      }
    },
    [store, startEditing],
  );

  const onPaneClick = useCallback(
    (e: ReactMouseEvent) => {
      const el = createForTool(tool, ...(Object.values(rf.screenToFlowPosition({ x: e.clientX, y: e.clientY })) as [number, number]));
      if (!el) return;
      setTool('select');
      createAt(el, true);
    },
    [tool, rf, setTool, createAt],
  );

  // Double-click on empty canvas → rounded box in typing mode (SPEC 6.4). shortcut: dblclick-new
  const onDoubleClick = useCallback(
    (e: ReactMouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.classList.contains('react-flow__pane')) return;
      const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      // Card mode makes a plain card; elsewhere a rounded box.
      createAt(useApp.getState().mode === 'card' ? createForTool('card', p.x, p.y)! : createShape('roundRect', p.x, p.y, { style: modeStyle() as ElementStyle }), true);
    },
    [rf, createAt],
  );

  // ---- Keyboard ----
  useEffect(() => {
    const onKey = async (e: KeyboardEvent) => {
      // shortcut: no-grid (and arrow-no-snap while dragging an arrow end)
      if (e.key === 'Alt') setAltDown(e.type === 'keydown');
      if (e.type !== 'keydown' || isTypingTarget(e.target) || e.defaultPrevented) return;
      // While a popover/menu/dialog is open, Escape and typing belong to it.
      if (document.querySelector('.popover, .dialog, .palette')) return;
      const s = store.getState();
      const sel = s.selection;
      const mod = e.ctrlKey || e.metaKey;
      // Editing has started but the editor has not taken focus yet: keep the keystrokes.
      if (s.editingId && !mod && !e.altKey && e.key.length === 1) {
        e.preventDefault();
        return bufferTyped(e.key);
      }
      const k = e.key.toLowerCase();

      if (hit(e, 'undo')) {
        e.preventDefault();
        return store.undo();
      }
      if (hit(e, 'redo')) {
        e.preventDefault();
        return store.redo();
      }
      if (hit(e, 'select-all')) {
        e.preventDefault();
        return store.setSelection(Object.keys(s.doc.elements));
      }
      if (hit(e, 'copy-style')) {
        e.preventDefault();
        const el = s.doc.elements[sel[0] ?? ''];
        if (el) clipboard.copyStyle(el.style);
        return;
      }
      if (hit(e, 'paste-style')) {
        e.preventDefault();
        const st = clipboard.readStyle();
        if (st && sel.length) updateStyle(store, sel, st, 'Stil yapıştır');
        return;
      }
      // Ctrl+Shift+C is "copy as image" (app level).
      if (hit(e, 'copy') || hit(e, 'cut')) {
        const els = withDescendants(s.doc, sel).map((id) => s.doc.elements[id]).filter((x): x is Element => !!x).sort((a, b) => a.z - b.z);
        if (!els.length) return;
        e.preventDefault();
        // Elements stay in the app; the system clipboard gets a picture for Word, Outlook, PowerPoint (PANO.md).
        clipboard.copyElements(els);
        copyImage(s.doc, sel).catch((err) => {
          console.error(err);
          useApp.getState().showToast(t('clipboard.failed'), 'error', { ms: 4000 });
        });
        if (hit(e, 'cut')) deleteElements(store, sel);
        return;
      }
      // Ctrl+V is handled by the native paste event below (no clipboard permission needed).
      if (hit(e, 'paste')) return;
      if (hit(e, 'quick-add') && sel.length === 1) {
        e.preventDefault();
        const id = quickAdd(store, sel[0]!, ARROW_SIDE[e.key]!);
        if (id) useInteraction.getState().markFresh([id]);
        return;
      }
      if (hit(e, 'duplicate')) {
        e.preventDefault();
        if (sel.length) duplicate(store, sel);
        return;
      }
      if (hit(e, 'front') || hit(e, 'back')) {
        e.preventDefault();
        return hit(e, 'front') ? bringToFront(store, sel) : sendToBack(store, sel);
      }
      if (mod || e.altKey) return;

      if (hit(e, 'delete')) {
        e.preventDefault();
        return deleteElements(store, sel);
      }
      if (hit(e, 'deselect')) {
        if (useInteraction.getState().picker) return;
        setTool('select');
        return store.setSelection([]);
      }
      if (hit(e, 'nudge') && sel.length) {
        e.preventDefault();
        const d = e.shiftKey ? GRID : 1;
        const dx = e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0;
        const dy = e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0;
        return moveElements(store, sel, dx, dy, 'Kaydır');
      }
      // Mind map: Tab = child, Enter = sibling (SPEC 4.1).
      const single = sel.length === 1 ? s.doc.elements[sel[0]!] : undefined;
      if (isMindNode(single) && (hit(e, 'mind-child') || hit(e, 'mind-sibling'))) {
        e.preventDefault();
        const id = addMindNode(store, single.id, hit(e, 'mind-child') || single.shape === 'mindRoot' ? 'child' : 'sibling');
        if (id) {
          useInteraction.getState().markFresh([id]);
          setEditIntent({ type: 'end' });
          startEditing(id);
        }
        return;
      }
      if (hit(e, 'edit-text') && sel.length === 1) {
        e.preventDefault();
        setEditIntent({ type: 'selectAll' });
        return startEditing(sel[0]!);
      }
      if (hit(e, 'fit')) {
        e.preventDefault();
        return fitDocument(rf, store);
      }
      // Card priority: 1 low, 2 medium, 3 high, 0 none (KART.md 3.6) — before "typing starts editing".
      const prio = hit(e, 'prio-low') ? 'low' : hit(e, 'prio-medium') ? 'medium' : hit(e, 'prio-high') ? 'high' : hit(e, 'prio-none') ? null : undefined;
      if (prio !== undefined && !useInteraction.getState().picker) {
        const cards = cardIds(s.doc, sel);
        if (cards.length) {
          e.preventDefault();
          return setPriority(store, cards, prio);
        }
      }
      // Typing with one element selected edits its text directly (takes precedence over tool letters).
      if (sel.length === 1 && e.key.length === 1 && e.key !== ' ') {
        e.preventDefault();
        setEditIntent({ type: 'replace', text: e.key });
        return startEditing(sel[0]!);
      }
      const nextTool = toolKeysFor(useApp.getState().mode)[k];
      if (nextTool && !e.shiftKey) setTool(nextTool);
    };
    const onKeyUp = (e: KeyboardEvent) => e.key === 'Alt' && setAltDown(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [store, rf, setTool, startEditing]);

  // ---- Paste: Taslak elements, a table from Excel / CSV (→ chart), or plain text (→ text element) ----
  useEffect(() => {
    const insertCentered = (els: Element[], label: string) => {
      const box = wrapper.current?.getBoundingClientRect();
      const boxes = els.filter(isBox);
      if (!box || !boxes.length) return;
      const c = rf.screenToFlowPosition({ x: box.left + box.width / 2, y: box.top + box.height / 2 }, { snapToGrid: false });
      // Move the group as a whole: its bounds' centre lands on the view centre, snapped to the grid.
      const x0 = Math.min(...boxes.map((b) => b.x));
      const y0 = Math.min(...boxes.map((b) => b.y));
      const x1 = Math.max(...boxes.map((b) => b.x + b.w));
      const y1 = Math.max(...boxes.map((b) => b.y + b.h));
      let dx = Math.round((c.x - (x0 + x1) / 2) / GRID) * GRID;
      let dy = Math.round((c.y - (y0 + y1) / 2) / GRID) * GRID;
      // Never drop the new elements on top of existing ones: move them right of the content instead.
      const existing = Object.values(store.getState().doc.elements).filter(isBox);
      const hits = (ox: number, oy: number) =>
        existing.some((e) => e.x < x1 + ox + GRID && e.x + e.w > x0 + ox - GRID && e.y < y1 + oy + GRID && e.y + e.h > y0 + oy - GRID);
      let moved = false;
      if (hits(dx, dy)) {
        const right = Math.max(...existing.map((e) => e.x + e.w));
        const top = Math.min(...existing.filter((e) => !e.parentId).map((e) => e.y));
        dx = Math.round((right + 80 - x0) / GRID) * GRID;
        dy = Math.round((top - y0) / GRID) * GRID;
        moved = true;
      }
      for (const el of els) {
        if (isBox(el)) ((el.x += dx), (el.y += dy));
        else
          for (const p of [el.start, el.end]) if (!p.elementId) ((p.x += dx), (p.y += dy));
      }
      addElements(store, els, label);
      const ids = els.filter((e) => !e.parentId).map((x) => x.id);
      store.setSelection(ids);
      if (moved) {
        // Bring the new content into view (zooming out only if it does not fit).
        const vp = rf.getViewport();
        const w = x1 - x0, h = y1 - y0;
        const zoom = Math.min(vp.zoom, (box.width - 160) / w, (box.height - 160) / h);
        void rf.setCenter(x0 + dx + w / 2, y0 + dy + h / 2, { zoom: Math.max(0.2, zoom), duration: 240 });
      }
      else useInteraction.getState().markFresh(boxes.map((x) => x.id));
    };
    useInteraction.getState().set({ insertElements: insertCentered });
    const onPaste = (e: ClipboardEvent) => {
      if (isTypingTarget(e.target) || store.getState().editingId || document.querySelector('.popover, .dialog')) return;
      e.preventDefault();
      const text = e.clipboardData?.getData('text/plain') ?? '';
      const file = [...(e.clipboardData?.items ?? [])].find((it) => it.kind === 'file' && it.type.startsWith('image/'))?.getAsFile() ?? null;
      const writing = clipboard.isWritingImage();
      const decide = (image: 'none' | 'own' | 'foreign') => {
        const source = clipboard.pasteSource({ text, image, writing });
        if (source === 'text') {
          const intent = pasteIntent(text);
          if (intent.kind === 'mermaid') return useApp.getState().openMermaid(text);
          if (intent.kind === 'chart') return insertCentered([createShape('chart', 0, 0, { chart: intent.chart })], 'Grafik yapıştır');
          return insertCentered([pastedText(text)], 'Yapıştır');
        }
        if (source === 'elements') pasteElements();
      };
      if (!file || writing || text.trim()) return decide(file ? 'foreign' : 'none');
      // Only a picture: ours (from Ctrl+C) means "paste the elements", anyone else's means nothing.
      void (async () => {
        const own = await clipboard.ownImageSig();
        const sig = own ? await imageSignature(file).catch(() => null) : null;
        decide(clipboard.sameImage(own, sig) ? 'own' : 'foreign');
      })();
    };
    const pasteElements = () => {
      const { elements: els, offset } = clipboard.readElements();
      if (!els.length) return;
      const copies = cloneElements(els, offset, offset, store.getState().doc);
      addElements(store, copies, 'Yapıştır');
      store.setSelection(copies.map((c) => c.id));
    };
    window.addEventListener('paste', onPaste, true);
    return () => {
      window.removeEventListener('paste', onPaste, true);
      useInteraction.getState().set({ insertElements: null });
    };
  }, [store, rf]);

  // Keyboard sink: an invisible textarea focused while one element is selected, so text that arrives without a
  // usable keydown (IME, dead keys, Turkish keyboard layouts, pasted text) still starts editing.
  const sink = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const a = document.activeElement;
    if (selection.length === 1 && !editingId && (!a || a === document.body || a === sink.current)) sink.current?.focus({ preventScroll: true });
  }, [selection, editingId]);
  const onSinkInput = useCallback(() => {
    const ta = sink.current;
    if (!ta) return;
    const text = ta.value;
    ta.value = '';
    const sel = store.getState().selection;
    if (!text || sel.length !== 1) return;
    if (store.getState().editingId) return bufferTyped(text);
    setEditIntent({ type: 'replace', text });
    startEditing(sel[0]!);
  }, [store, startEditing]);

  const placing = tool !== 'select' && tool !== 'hand';

  return (
    <div
      ref={wrapper}
      className={`flow${placing ? ' is-placing' : ''}${tool === 'hand' ? ' is-hand' : ''}`}
      onDoubleClick={onDoubleClick}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes(LIBRARY_MIME)) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDrop={(e) => {
        const id = e.dataTransfer.getData(LIBRARY_MIME);
        if (!id) return;
        e.preventDefault();
        useInteraction.getState().insertItem?.(id, { x: e.clientX, y: e.clientY });
      }}
    >
      <ZoomVar target={wrapper} />
      <textarea ref={sink} className="type-sink" aria-hidden tabIndex={-1} onInput={onSinkInput} />
      <ReactFlow
        nodes={nodes}
        edges={[]}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onNodeDragStart={() => setDragging(true)}
        onNodeDragStop={endDrag}
        onSelectionDragStart={() => setDragging(true)}
        onSelectionDragStop={endDrag}
        // shortcut: card-editor (cards open their editor, other shapes edit text)
        onNodeDoubleClick={(_, n) => {
          setEditIntent({ type: 'end' });
          startEditing(n.id);
        }}
        onPaneClick={onPaneClick}
        minZoom={0.1}
        maxZoom={4}
        panOnScroll
        zoomOnScroll={false}
        zoomOnPinch
        zoomOnDoubleClick={false}
        // shortcut: zoom, pan
        zoomActivationKeyCode="Control"
        panActivationKeyCode="Space"
        multiSelectionKeyCode={['Shift', 'Meta', 'Control']}
        selectionOnDrag={tool === 'select'}
        panOnDrag={tool === 'hand' ? true : [1, 2]}
        elementsSelectable={tool !== 'hand'}
        nodesDraggable={tool === 'select'}
        snapToGrid={!altDown}
        snapGrid={[GRID, GRID]}
        nodeDragThreshold={2}
        onlyRenderVisibleElements
        elevateNodesOnSelect={false}
        proOptions={{ hideAttribution: true }}
        deleteKeyCode={null}
        selectionKeyCode={null}
        nodesConnectable={false}
        nodesFocusable={false}
      >
        <Background variant={BackgroundVariant.Dots} gap={DOT_GAP} size={1.6} color={tokens[theme].canvasDot} />
        <ZoomControls store={store} />
        <ViewportPortal>
          <Overlay />
        </ViewportPortal>
      </ReactFlow>
      {tool === 'connector' && (
        <div
          className="arrow-tool-layer"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }, { snapToGrid: false });
            const target = findConnectTarget(store.getState().doc, p, rf.getZoom());
            const from = endpointFor(target, target ? target.point : { x: Math.round(p.x / GRID) * GRID, y: Math.round(p.y / GRID) * GRID });
            connectorDrag(e, { mode: 'new', from, cancelIfShort: true, pickerOnEmpty: true });
          }}
        />
      )}
      <ToolRail />
      {!dragging && <ContextToolbar />}
      <QuickShapePicker />
      <EmptyHint />
      <CardEditor store={store} />
    </div>
  );
}

export function Canvas({ store, theme }: { store: DocStore; theme: ChromeTheme }) {
  useEffect(() => useTool.getState().setTool('select'), [store]);
  return (
    <DocStoreContext.Provider value={store}>
      <ReactFlowProvider>
        <FlowCanvas store={store} theme={theme} />
      </ReactFlowProvider>
    </DocStoreContext.Provider>
  );
}

