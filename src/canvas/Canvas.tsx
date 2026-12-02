import {
  Background,
  BackgroundVariant,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useViewport,
  type Node,
  type NodeChangeset,
  type NodeTypes,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Maximize, Minus, Plus, Redo2, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { useStore } from 'zustand';
import { t } from '../i18n';
import { createShape, createText, GRID } from '../model/defaults';
import type { Element } from '../model/types';
import {
  addElements,
  bringToFront,
  cloneElements,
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
import { DocStoreContext } from './docContext';
import { ElementNode } from './ElementNode';
import { setEditIntent, TOOL_KEYS, useTool, type Tool } from './tools';

/** Dot spacing: 3 × the 8px grid unit. */
const DOT_GAP = 24;
const nodeTypes: NodeTypes = { el: ElementNode };

function ZoomControls({ store }: { store: DocStore }) {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const { zoom } = useViewport();
  const canUndo = useStore(store, (s) => s.past.length > 0);
  const canRedo = useStore(store, (s) => s.future.length > 0);
  const anim = { duration: 150 };
  return (
    <div className="zoom-controls">
      <button className="icon-btn" aria-label={t('edit.undo')} title={`${t('edit.undo')} (Ctrl+Z)`} disabled={!canUndo} onClick={() => store.undo()}>
        <Undo2 size={14} />
      </button>
      <button className="icon-btn" aria-label={t('edit.redo')} title={`${t('edit.redo')} (Ctrl+Shift+Z)`} disabled={!canRedo} onClick={() => store.redo()}>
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
      <button className="icon-btn" aria-label={t('zoom.fit')} title={`${t('zoom.fit')} (Shift+1)`} onClick={() => fitView({ ...anim, padding: 0.2 })}>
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

function isTypingTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
}

function createForTool(tool: Tool, x: number, y: number): Element | null {
  if (tool === 'select' || tool === 'hand') return null;
  if (tool === 'text') return createText(x, y);
  return createShape(tool, x, y);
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

  // Derive React Flow nodes; unchanged elements keep their node object (Immer structural sharing).
  const cache = useRef(new Map<string, { el: Element; selected: boolean; node: Node }>());
  const nodes = useMemo(() => {
    const sel = new Set(selection);
    const next = new Map<string, { el: Element; selected: boolean; node: Node }>();
    const list: Node[] = [];
    for (const el of Object.values(elements)) {
      const selected = sel.has(el.id);
      const hit = cache.current.get(el.id);
      let node: Node;
      if (hit && hit.el === el && hit.selected === selected) node = hit.node;
      else
        node = {
          id: el.id,
          type: 'el',
          position: { x: el.x, y: el.y },
          width: el.w,
          height: el.h,
          zIndex: el.z,
          selected,
          draggable: !el.locked && editingId !== el.id,
          data: {},
        };
      next.set(el.id, { el, selected, node });
      list.push(node);
    }
    cache.current = next;
    return list;
  }, [elements, selection, editingId]);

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
        setPositions(store, positions);
      }
      if (sel) store.setSelection([...sel]);
    },
    [store],
  );

  const endDrag = useCallback(() => {
    store.endGesture();
    setDragging(false);
  }, [store]);

  const startEditing = useCallback(
    (id: string) => {
      store.setSelection([id]);
      store.setEditing(id);
    },
    [store],
  );

  const createAt = useCallback(
    (el: Element, edit: boolean) => {
      store.beginGesture('Ekle');
      addElements(store, [el]);
      if (edit) {
        setEditIntent({ type: 'end' });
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

  // Double-click on empty canvas → rounded box in typing mode (SPEC 6.4).
  const onDoubleClick = useCallback(
    (e: ReactMouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.classList.contains('react-flow__pane')) return;
      const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      createAt(createShape('roundRect', p.x, p.y), true);
    },
    [rf, createAt],
  );

  // ---- Keyboard ----
  useEffect(() => {
    const onKey = async (e: KeyboardEvent) => {
      if (e.key === 'Alt') setAltDown(e.type === 'keydown');
      if (e.type !== 'keydown' || isTypingTarget(e.target) || e.defaultPrevented) return;
      // While a popover/menu/dialog is open, Escape and typing belong to it.
      if (document.querySelector('.popover, .dialog')) return;
      const s = store.getState();
      const sel = s.selection;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();

      if (mod && !e.altKey && k === 'z') {
        e.preventDefault();
        return e.shiftKey ? store.redo() : store.undo();
      }
      if (mod && k === 'y') {
        e.preventDefault();
        return store.redo();
      }
      if (mod && k === 'a') {
        e.preventDefault();
        return store.setSelection(Object.keys(s.doc.elements));
      }
      if (mod && e.altKey && k === 'c') {
        e.preventDefault();
        const el = s.doc.elements[sel[0] ?? ''];
        if (el) clipboard.copyStyle(el.style);
        return;
      }
      if (mod && e.altKey && k === 'v') {
        e.preventDefault();
        const st = clipboard.readStyle();
        if (st && sel.length) updateStyle(store, sel, st, 'Stil yapıştır');
        return;
      }
      if (mod && (k === 'c' || k === 'x')) {
        const els = sel.map((id) => s.doc.elements[id]).filter((x): x is Element => !!x);
        if (!els.length) return;
        e.preventDefault();
        clipboard.copyElements(els);
        if (k === 'x') deleteElements(store, sel);
        return;
      }
      if (mod && k === 'v') {
        e.preventDefault();
        const { elements: els, offset } = await clipboard.readElements();
        if (!els.length) return;
        const copies = cloneElements(els, offset, offset);
        addElements(store, copies, 'Yapıştır');
        store.setSelection(copies.map((c) => c.id));
        return;
      }
      if (mod && k === 'd') {
        e.preventDefault();
        if (sel.length) duplicate(store, sel);
        return;
      }
      if (mod && (e.key === ']' || e.key === '[')) {
        e.preventDefault();
        return e.key === ']' ? bringToFront(store, sel) : sendToBack(store, sel);
      }
      if (mod || e.altKey) return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        return deleteElements(store, sel);
      }
      if (e.key === 'Escape') {
        setTool('select');
        return store.setSelection([]);
      }
      if (e.key.startsWith('Arrow') && sel.length) {
        e.preventDefault();
        const d = e.shiftKey ? GRID : 1;
        const dx = e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0;
        const dy = e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0;
        return moveElements(store, sel, dx, dy, 'Kaydır');
      }
      if (e.key === 'Enter' && sel.length === 1) {
        e.preventDefault();
        setEditIntent({ type: 'selectAll' });
        return startEditing(sel[0]!);
      }
      if (e.shiftKey && (e.code === 'Digit1' || e.key === '!')) {
        e.preventDefault();
        return void rf.fitView({ duration: 160, padding: 0.2 });
      }
      // Typing with one element selected edits its text directly (takes precedence over tool letters).
      if (sel.length === 1 && e.key.length === 1 && e.key !== ' ') {
        e.preventDefault();
        setEditIntent({ type: 'replace', text: e.key });
        return startEditing(sel[0]!);
      }
      const nextTool = TOOL_KEYS[k];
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

  const placing = tool !== 'select' && tool !== 'hand';

  return (
    <div ref={wrapper} className={`flow${placing ? ' is-placing' : ''}${tool === 'hand' ? ' is-hand' : ''}`} onDoubleClick={onDoubleClick}>
      <ZoomVar target={wrapper} />
      <ReactFlow
        nodes={nodes}
        edges={[]}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onNodeDragStart={() => setDragging(true)}
        onNodeDragStop={endDrag}
        onSelectionDragStart={() => setDragging(true)}
        onSelectionDragStop={endDrag}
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
      </ReactFlow>
      <ToolRail />
      {!dragging && <ContextToolbar />}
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

