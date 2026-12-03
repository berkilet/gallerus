import * as Popover from '@radix-ui/react-popover';
import { useViewport } from '@xyflow/react';
import {
  AlignCenter, AlignLeft, LayoutGrid, AlignRight, AlignVerticalJustifyCenter, AlignVerticalJustifyEnd, AlignVerticalJustifyStart, Bold, ChevronDown, Table,
} from 'lucide-react';
import { useStore } from 'zustand';
import { useDocStore } from '../canvas/docContext';
import { IconPreview } from '../icons/IconGrid';
import { t, type MessageKey } from '../i18n';
import { FONT_SIZES } from '../model/defaults';
import type { Element, ElementStyle, HAlign, VAlign } from '../model/types';
import { resolveColors } from '../style/resolve';
import { selectionBounds, updateStyle } from '../store/commands';
import { useApp } from '../store/appStore';
import { FONT_FAMILIES, type FontKey, type FontWeight } from '../text/fonts';
import { ColorPicker } from './ColorPicker';
import { ConnectorToolbar } from './ConnectorToolbar';
import { CardToolbarButtons } from './CardEditors';
import { autoLayoutActive } from './Inspector';
import type { ConnectorElement, Rect, TaslakDocument } from '../model/types';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { candidate, placeToolbar, type ToolbarSide } from './toolbarPlacement';
import { toolbarObstacles } from './toolbarObstacles';

const FONTS: { key: FontKey; label: MessageKey }[] = [
  { key: 'inter', label: 'font.inter' },
  { key: 'serif', label: 'font.serif' },
  { key: 'mono', label: 'font.mono' },
  { key: 'hand', label: 'font.hand' },
];
const WEIGHTS: { w: FontWeight; label: MessageKey }[] = [
  { w: 400, label: 'weight.normal' },
  { w: 500, label: 'weight.medium' },
  { w: 700, label: 'weight.bold' },
];
const H_ALIGN: { a: HAlign; icon: typeof AlignLeft; label: MessageKey }[] = [
  { a: 'left', icon: AlignLeft, label: 'align.left' },
  { a: 'center', icon: AlignCenter, label: 'align.center' },
  { a: 'right', icon: AlignRight, label: 'align.right' },
];
const V_ALIGN: { a: VAlign; icon: typeof AlignLeft; label: MessageKey }[] = [
  { a: 'top', icon: AlignVerticalJustifyStart, label: 'align.top' },
  { a: 'middle', icon: AlignVerticalJustifyCenter, label: 'align.middle' },
  { a: 'bottom', icon: AlignVerticalJustifyEnd, label: 'align.bottom' },
];

function sizeLabel(size: number): string {
  const hit = Object.entries(FONT_SIZES).find(([, v]) => v === size);
  return hit ? hit[0] : String(size);
}

function Pop({ trigger, label, children }: { trigger: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button className="ctx-btn" aria-label={label} title={label}>
          {trigger}
          <ChevronDown size={12} className="ctx-btn__chev" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="popover" sideOffset={8} onOpenAutoFocus={(e) => e.preventDefault()}>
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Selection controls around a single shape: "+" buttons 26 px out (18 px wide), rotation handle 46 px above. */
const PLUS_REACH = 36;
const ROTATE_REACH = 56;

/** Small floating toolbar next to the selection — the main styling path (SPEC 6.4, POLISH 2.1). */
export function ContextToolbar() {
  const store = useDocStore();
  const selection = useStore(store, (s) => s.selection);
  const elements = useStore(store, (s) => s.doc.elements);
  const editing = useStore(store, (s) => s.editingId);
  const theme = useApp((s) => s.theme);
  const { x: vx, y: vy, zoom } = useViewport();
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [view, setView] = useState<{ w: number; h: number } | null>(null);
  // Bumped when a resize/rotate gesture ends, so the side is chosen again.
  const [motionEnd, setMotionEnd] = useState(0);
  const [moving, setMoving] = useState(false);
  const [receded, setReceded] = useState(false);
  const placed = useRef<{ key: string; side: ToolbarSide } | null>(null);
  const animate = useRef(false);

  // Measure the toolbar and the canvas it floats in.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    if (!size || size.w !== w || size.h !== h) setSize({ w, h });
    const parent = el.offsetParent as HTMLElement | null;
    if (parent && (!view || view.w !== parent.clientWidth || view.h !== parent.clientHeight)) setView({ w: parent.clientWidth, h: parent.clientHeight });
  });

  // Hidden while a resize / rotate handle is dragged; placed again when it is released.
  useEffect(() => {
    const down = (e: PointerEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('.handle')) setMoving(true);
    };
    const up = () =>
      setMoving((m) => {
        if (m) setMotionEnd((n) => n + 1);
        return false;
      });
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up, true);
    };
  }, []);

  // While typing, step aside; back on mouse move or after a pause.
  useEffect(() => {
    if (!editing) return setReceded(false);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.key.length !== 1 && e.key !== 'Backspace' && e.key !== 'Delete' && e.key !== 'Enter')) return;
      setReceded(true);
      clearTimeout(timer);
      timer = setTimeout(() => setReceded(false), 800);
    };
    const move = () => {
      clearTimeout(timer);
      setReceded(false);
    };
    window.addEventListener('keydown', key, true);
    window.addEventListener('mousemove', move);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('mousemove', move);
    };
  }, [editing]);

  const els = selection.map((id) => elements[id]).filter((e): e is Element => !!e);
  if (!els.length) {
    placed.current = null;
    animate.current = false;
    return null;
  }
  const doc = { schemaVersion: 1, id: '', elements } as TaslakDocument;
  const b = selectionBounds(doc, selection)!;
  const first = els[0]!;
  const style = first.style;
  const apply = (patch: Partial<ElementStyle>, label?: string) => updateStyle(store, selection, patch, label);
  const showFill = els.some((e) => e.type === 'shape');
  const colors = resolveColors(first, theme);

  // Charts and icons carry no editable text: colour plus their own editor instead of the text controls.
  const special = els.every((e) => e.type === 'shape' && (e.shape === 'chart' || e.shape === 'icon'));
  const single = els.length === 1 ? first : undefined;
  const conns = els.filter((e): e is ConnectorElement => e.type === 'connector');

  // Placement (screen px). The side is chosen again only when the selection, the view or a gesture changes; while
  // typing makes the box grow the toolbar keeps its side and just follows.
  let pos: { x: number; y: number } | null = null;
  if (size && view) {
    const sel = { x: b.x * zoom + vx, y: b.y * zoom + vy, w: b.w * zoom, h: b.h * zoom };
    const box = single && single.type !== 'connector';
    const reach = box ? PLUS_REACH : 8;
    const reserved = { x: sel.x - reach, y: sel.y - (box ? ROTATE_REACH : reach), w: sel.w + 2 * reach, h: sel.h + reach + (box ? ROTATE_REACH : reach) };
    const input = { reserved, toolbar: size, view, obstacles: [] as Rect[] };
    const key = `${selection.join(',')}|${Math.round(vx)},${Math.round(vy)},${zoom.toFixed(3)}|${motionEnd}|${size.w}x${size.h}|${view.w}x${view.h}`;
    if (placed.current?.key !== key) {
      input.obstacles = toolbarObstacles(doc, new Set(selection), { x: vx, y: vy, zoom }, view.w, view.h);
      const p = placeToolbar(input, placed.current?.side);
      animate.current = !!placed.current;
      placed.current = { key, side: p.side };
      pos = p;
    } else {
      pos = candidate(placed.current.side, input);
    }
  }

  return (
    <div
      ref={ref}
      className={`ctx-toolbar${pos ? '' : ' is-measuring'}${animate.current ? ' is-moving' : ''}${moving ? ' is-hidden' : receded ? ' is-receded' : ''}`}
      style={{ transform: pos ? `translate(${Math.round(pos.x)}px, ${Math.round(pos.y)}px)` : undefined }}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {conns.length === els.length ? (
        <ConnectorToolbar conns={conns} />
      ) : (
      <>
      <Pop
        label={t('toolbar.color')}
        trigger={
          <span
            className="ctx-swatch"
            style={{ background: colors.fill === 'none' ? 'transparent' : colors.fill, borderColor: colors.stroke === 'none' ? colors.text : colors.stroke }}
          />
        }
      >
        <ColorPicker style={style} showFill={showFill} onChange={(p) => apply(p, 'Renk')} />
      </Pop>
      {els.every((e) => e.type === 'shape' && e.shape === 'card') && (
        <>
          <span className="ctx-sep" />
          <CardToolbarButtons ids={selection} />
        </>
      )}
      {special ? (
        <>
          {single?.type === 'shape' && single.shape === 'chart' && (
            <button className="ctx-btn" title={t('chart.editData')} aria-label={t('chart.editData')} onClick={() => useApp.getState().setChartEdit(single.id)}>
              <Table size={15} />
            </button>
          )}
          {single?.type === 'shape' && single.shape === 'icon' && (
            <button className="ctx-btn" title={t('icon.change')} aria-label={t('icon.change')} onClick={() => useApp.getState().setIconPick(single.id)}>
              <IconPreview name={single.icon ?? ''} size={15} />
            </button>
          )}
        </>
      ) : (
      <>
      <span className="ctx-sep" />
      <Pop label={t('toolbar.font')} trigger={<span style={{ fontFamily: `"${FONT_FAMILIES[style.font].css}"` }}>Aa</span>}>
        <div className="menu-list">
          {FONTS.map((f) => (
            <button key={f.key} className="menu-item" aria-pressed={style.font === f.key} style={{ fontFamily: `"${FONT_FAMILIES[f.key].css}"` }} onClick={() => apply({ font: f.key }, 'Yazı tipi')}>
              {t(f.label)}
            </button>
          ))}
          <div className="menu-sep" />
          <div className="segmented segmented--small">
            {WEIGHTS.map((w) => (
              <button key={w.w} role="radio" aria-checked={style.fontWeight === w.w} onClick={() => apply({ fontWeight: w.w }, 'Kalınlık')}>
                {t(w.label)}
              </button>
            ))}
          </div>
        </div>
      </Pop>
      <Pop label={t('toolbar.size')} trigger={<span className="ctx-size">{sizeLabel(style.fontSize)}</span>}>
        <div className="size-grid">
          {Object.entries(FONT_SIZES).map(([k, v]) => (
            <button key={k} className="chip" aria-pressed={style.fontSize === v} onClick={() => apply({ fontSize: v }, 'Boyut')}>
              {k}
            </button>
          ))}
          <input
            className="text-input text-input--num"
            type="number"
            min={6}
            max={200}
            defaultValue={style.fontSize}
            aria-label={t('toolbar.customSize')}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              const v = Number((e.target as HTMLInputElement).value);
              if (v >= 6 && v <= 200) apply({ fontSize: v }, 'Boyut');
            }}
          />
        </div>
      </Pop>
      <button
        className="ctx-btn"
        aria-pressed={style.fontWeight === 700}
        aria-label={t('weight.bold')}
        title={`${t('weight.bold')}`}
        onClick={() => apply({ fontWeight: style.fontWeight === 700 ? 400 : 700 }, 'Kalınlık')}
      >
        <Bold size={15} />
      </button>
      <Pop label={t('toolbar.align')} trigger={(() => { const I = H_ALIGN.find((a) => a.a === style.align)!.icon; return <I size={15} />; })()}>
        <div className="align-grid">
          {H_ALIGN.map((a) => (
            <button key={a.a} className="icon-btn" aria-pressed={style.align === a.a} title={t(a.label)} aria-label={t(a.label)} onClick={() => apply({ align: a.a }, 'Hizala')}>
              <a.icon size={15} />
            </button>
          ))}
          {V_ALIGN.map((a) => (
            <button key={a.a} className="icon-btn" aria-pressed={style.valign === a.a} title={t(a.label)} aria-label={t(a.label)} onClick={() => apply({ valign: a.a }, 'Hizala')}>
              <a.icon size={15} />
            </button>
          ))}
        </div>
      </Pop>
      </>
      )}
      </>
      )}
      {els.length > 1 && (
        <>
          <span className="ctx-sep" />
          <button className="ctx-btn" title={`${t('layout.run')} (Ctrl+Shift+L)`} aria-label={t('layout.run')} onClick={() => void autoLayoutActive()}>
            <LayoutGrid size={15} />
          </button>
        </>
      )}
    </div>
  );
}
