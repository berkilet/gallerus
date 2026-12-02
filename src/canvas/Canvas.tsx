import { Background, BackgroundVariant, ReactFlow, ReactFlowProvider, useReactFlow, useViewport } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Maximize, Minus, Plus } from 'lucide-react';
import { useEffect } from 'react';
import { t } from '../i18n';
import { tokens } from '../style/tokens';
import type { ChromeTheme } from '../style/tokens';

/** Dot spacing: 3 x the 8px grid unit. */
const DOT_GAP = 24;

function ZoomControls() {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const { zoom } = useViewport();
  const anim = { duration: 150 };
  return (
    <div className="zoom-controls">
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

/** Shift+1 fits everything (SPEC 6.4). */
function CanvasShortcuts() {
  const { fitView } = useReactFlow();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (e.shiftKey && (e.code === 'Digit1' || e.key === '!')) {
        e.preventDefault();
        fitView({ duration: 150, padding: 0.2 });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fitView]);
  return null;
}

/** Infinite canvas: wheel pans, Ctrl+wheel zooms, Space+drag pans, dot grid background. */
export function Canvas({ theme }: { theme: ChromeTheme }) {
  return (
    <ReactFlowProvider>
      <ReactFlow
        nodes={[]}
        edges={[]}
        minZoom={0.1}
        maxZoom={4}
        panOnScroll
        zoomOnScroll={false}
        zoomOnPinch
        zoomOnDoubleClick={false}
        zoomActivationKeyCode="Control"
        panActivationKeyCode="Space"
        selectionOnDrag
        panOnDrag={[1, 2]}
        onlyRenderVisibleElements
        proOptions={{ hideAttribution: true }}
        deleteKeyCode={null}
      >
        <Background variant={BackgroundVariant.Dots} gap={DOT_GAP} size={1.6} color={tokens[theme].canvasDot} />
        <CanvasShortcuts />
        <ZoomControls />
      </ReactFlow>
    </ReactFlowProvider>
  );
}
