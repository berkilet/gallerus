import { ArrowDown, ArrowUp, BringToFront, LayoutGrid, Lock, Plus, SendToBack, Table, Trash2, X } from 'lucide-react';
import { IconPreview } from '../icons/IconGrid';
import { CHART_KINDS } from './ChartEditor';
import { useEffect, useState, type ReactNode } from 'react';
import { useStore } from 'zustand';
import { t, type MessageKey } from '../i18n';
import { runAutoLayout, type LayoutDirection } from '../layout/autoLayout';
import { FONT_SIZES, isContainer, STROKE_WIDTHS } from '../model/defaults';
import type { Cap, ConnectorElement, Element, ElementStyle, FragmentOperator, Priority, Routing, ShapeElement, WfState } from '../model/types';
import { labelColor, PRIORITIES } from '../shapes/cardFields';
import { removeLabel, setDue, setPriority, updateLabel } from '../store/cardCommands';
import { WF_ICONS } from '../model/wireframe';
import { HUES, type FillStyle } from '../style/palette';
import { roles } from '../style/resolve';
import { useApp } from '../store/appStore';
import { bringToFront, deleteElements, fitTextHeight, sendToBack, setRect, setText, toggleDocSetting, updateConnector, updateStyle } from '../store/commands';
import { overlapSituations } from '../connectors/overlap';
import { addLane, moveLane, removeLane, renameLane } from '../store/containers';
import type { DocStore } from '../store/docStore';
import { FONT_FAMILIES, type FontKey, type FontWeight } from '../text/fonts';
import { CapIcon } from './ConnectorToolbar';

const DIR_KEY = 'taslak.layoutDirection';

export function layoutDirection(): LayoutDirection {
  try {
    return localStorage.getItem(DIR_KEY) === 'RIGHT' ? 'RIGHT' : 'DOWN';
  } catch {
    return 'DOWN';
  }
}

/** Runs auto layout on the selection (2+) or the whole page and reports the result. */
export async function autoLayoutActive(direction = layoutDirection()): Promise<void> {
  const app = useApp.getState();
  const store = app.activeTab().store;
  const sel = store.getState().selection;
  const n = await runAutoLayout(store, sel.length > 1 ? sel : null, direction);
  // The animation shows the result; only "nothing happened" needs words.
  if (!n) app.showToast(t('layout.nothing'));
}

function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="insp-section">
      {title && <h3 className="insp-section__title">{title}</h3>}
      {children}
    </section>
  );
}

/** Text input whose whole editing session is one undo step. */
function GestureText({ store, value, onChange, label, multiline, rows, mono }: { store: DocStore; value: string; onChange: (v: string) => void; label: string; multiline?: boolean; rows?: number; mono?: boolean }) {
  const [v, setV] = useState(value);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setV(value);
  }, [value, focused]);
  const props = {
    className: `text-input insp-input${mono ? ' insp-input--mono' : ''}`,
    value: v,
    'aria-label': label,
    onFocus: () => {
      setFocused(true);
      store.beginGesture(label);
    },
    onBlur: () => {
      setFocused(false);
      store.endGesture();
    },
    onChange: (e: { target: { value: string } }) => {
      setV(e.target.value);
      onChange(e.target.value);
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Tab' && mono) {
        // Tables: Tab inserts a column separator.
        e.preventDefault();
        const ta = e.target as HTMLTextAreaElement;
        const s = ta.selectionStart;
        const next = v.slice(0, s) + '\t' + v.slice(ta.selectionEnd);
        setV(next);
        onChange(next);
        requestAnimationFrame(() => ta.setSelectionRange(s + 1, s + 1));
      }
    },
  };
  return multiline ? <textarea {...props} rows={rows ?? 3} /> : <input {...props} />;
}

function NumberField({ label, value, onCommit, min }: { label: string; value: number; onCommit: (v: number) => void; min?: number }) {
  const [v, setV] = useState(String(Math.round(value)));
  useEffect(() => setV(String(Math.round(value))), [value]);
  const commit = () => {
    const n = Number(v.replace(',', '.'));
    if (Number.isFinite(n) && (min === undefined || n >= min)) onCommit(n);
    else setV(String(Math.round(value)));
  };
  return (
    <label className="insp-num">
      <span>{label}</span>
      <input className="text-input" value={v} onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => (e.stopPropagation(), e.key === 'Enter' && commit())} />
    </label>
  );
}

function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: { v: T; l: ReactNode; title?: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segmented segmented--small insp-seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.v)} role="radio" aria-checked={value === o.v} title={o.title} onClick={() => onChange(o.v)}>
          {o.l}
        </button>
      ))}
    </div>
  );
}

function StyleSection({ store, els }: { store: DocStore; els: Element[] }) {
  const theme = useApp((s) => s.theme);
  const first = els[0]!;
  const ids = els.map((e) => e.id);
  const s = first.style;
  const apply = (p: Partial<ElementStyle>) => updateStyle(store, ids, p);
  const shapes = els.some((e) => e.type === 'shape');
  return (
    <Section title={t('insp.style')}>
      <div className="insp-swatches">
        {HUES.map((h) => (
          <button key={h} className="swatch" style={{ background: roles(h, theme).bg, borderColor: roles(h, theme).stroke }} aria-pressed={s.color === h} title={t(`hue.${h}` as MessageKey)} onClick={() => apply({ color: h })} />
        ))}
      </div>
      {shapes && (
        <Seg<FillStyle>
          label={t('insp.fill')}
          value={s.fill}
          onChange={(fill) => apply({ fill })}
          options={[
            { v: 'tint', l: t('fill.tint') },
            { v: 'solid', l: t('fill.solid') },
            { v: 'outline', l: t('fill.outline') },
            { v: 'transparent', l: t('fill.transparent') },
          ]}
        />
      )}
      <div className="insp-row">
        <Seg label={t('insp.stroke')} value={s.stroke} onChange={(stroke) => apply({ stroke })} options={[{ v: 'solid', l: '—', title: t('stroke.solid') }, { v: 'dashed', l: '- -', title: t('stroke.dashed') }, { v: 'dotted', l: '···', title: t('stroke.dotted') }]} />
        <Seg label={t('conn.width')} value={s.strokeWidth} onChange={(strokeWidth) => apply({ strokeWidth })} options={Object.entries(STROKE_WIDTHS).map(([k, v]) => ({ v, l: k }))} />
      </div>
      <div className="insp-row">
        <select className="text-input insp-select" value={s.font} aria-label={t('insp.font')} onChange={(e) => apply({ font: e.target.value as FontKey })}>
          {(Object.keys(FONT_FAMILIES) as FontKey[]).map((f) => (
            <option key={f} value={f}>
              {t(`font.${f === 'inter' ? 'inter' : f}` as MessageKey)}
            </option>
          ))}
        </select>
        <select className="text-input insp-select" value={s.fontSize} aria-label={t('insp.fontSize')} onChange={(e) => apply({ fontSize: Number(e.target.value) })}>
          {[...new Set([...Object.values(FONT_SIZES), s.fontSize])].sort((a, b) => a - b).map((v) => (
            <option key={v} value={v}>
              {Object.entries(FONT_SIZES).find(([, x]) => x === v)?.[0] ?? v} · {v}
            </option>
          ))}
        </select>
      </div>
      <Seg<FontWeight> label="weight" value={s.fontWeight} onChange={(fontWeight) => apply({ fontWeight })} options={[{ v: 400, l: t('weight.normal') }, { v: 500, l: t('weight.medium') }, { v: 700, l: t('weight.bold') }]} />
      <div className="insp-row">
        <Seg label={t('toolbar.align')} value={s.align} onChange={(align) => apply({ align })} options={[{ v: 'left', l: '⇤' }, { v: 'center', l: '↔' }, { v: 'right', l: '⇥' }]} />
        <Seg label={t('toolbar.align')} value={s.valign} onChange={(valign) => apply({ valign })} options={[{ v: 'top', l: '⤒' }, { v: 'middle', l: '↕' }, { v: 'bottom', l: '⤓' }]} />
      </div>
    </Section>
  );
}

function ConnectorSection({ store, c }: { store: DocStore; c: ConnectorElement }) {
  const ids = [c.id];
  const pct = /^%\s*(\d+(?:[.,]\d+)?)/.exec(c.text)?.[1] ?? '';
  return (
    <Section title={t('tool.connector')}>
      <Seg<Routing> label={t('conn.routing')} value={c.routing} onChange={(routing) => updateConnector(store, ids, { routing })} options={[{ v: 'straight', l: t('conn.straight') }, { v: 'orthogonal', l: t('conn.orthogonal') }, { v: 'curve', l: t('conn.curve') }]} />
      <div className="insp-row">
        {(['startCap', 'endCap'] as const).map((which) => (
          <select key={which} className="text-input insp-select" value={c[which]} aria-label={t(which === 'startCap' ? 'conn.startCap' : 'conn.endCap')} onChange={(e) => updateConnector(store, ids, { [which]: e.target.value as Cap })}>
            {(['none', 'arrow', 'triangle', 'triangleOpen', 'diamond', 'diamondOpen', 'circle'] as Cap[]).map((cap) => (
              <option key={cap} value={cap}>
                {t(`cap.${cap}` as MessageKey)}
              </option>
            ))}
          </select>
        ))}
      </div>
      <div className="insp-caps" aria-hidden>
        <CapIcon cap={c.startCap} flip />
        <CapIcon cap={c.endCap} />
      </div>
      <label className="insp-label">{t('insp.label')}</label>
      <GestureText store={store} label={t('insp.label')} value={c.text} onChange={(v) => setText(store, c.id, v)} />
      <label className="insp-label">{t('insp.labelPos')}</label>
      <input type="range" min={0.05} max={0.95} step={0.05} value={c.labelT} onChange={(e) => updateConnector(store, ids, { labelT: Number(e.target.value) })} className="insp-range" />
      <label className="insp-check">
        <input
          type="checkbox"
          checked={c.role === 'ownership'}
          onChange={(e) =>
            store.apply('Pay oranı', (d) => {
              const x = d.elements[c.id];
              if (x?.type !== 'connector') return;
              x.role = e.target.checked ? 'ownership' : null;
              if (e.target.checked && !/^%/.test(x.text)) x.text = '%100';
            })
          }
        />
        {t('insp.shareLink')}
      </label>
      {c.role === 'ownership' && (
        <NumberField label={t('insp.share')} value={Number(pct.replace(',', '.')) || 0} min={0} onCommit={(n) => setText(store, c.id, `%${String(Math.min(100, n)).replace('.', ',')}`)} />
      )}
    </Section>
  );
}

function ShapeTextSection({ store, el }: { store: DocStore; el: Exclude<Element, ConnectorElement> }) {
  const shape = el.type === 'shape' ? el : null;
  if (shape?.shape === 'chart' && shape.chart) {
    const data = shape.chart;
    const setChart = (f: (c: NonNullable<ShapeElement['chart']>) => void, label: string) =>
      store.apply(label, (d) => {
        const x = d.elements[el.id];
        if (x?.type === 'shape' && x.chart) f(x.chart);
      });
    return (
      <Section title={t('lib.cat.charts')}>
        <label className="insp-label">{t('chart.title')}</label>
        <GestureText store={store} label={t('chart.title')} value={el.text} onChange={(v) => setText(store, el.id, v.replace(/\n/g, ' '))} />
        <label className="insp-label">{t('chart.type')}</label>
        <Seg
          label={t('chart.type')}
          value={data.kind}
          onChange={(kind) => setChart((c) => (c.kind = kind), 'Grafik türü')}
          options={CHART_KINDS.map(({ kind, icon: Icon }) => ({ v: kind, l: <Icon size={14} />, title: t(`chart.${kind}` as MessageKey) }))}
        />
        <label className="insp-check">
          <input type="checkbox" className="checkbox" checked={!!data.showValues} onChange={(e) => setChart((c) => (c.showValues = e.target.checked), 'Değerler')} />
          {t('chart.showValues')}
        </label>
        <button className="btn btn--small" onClick={() => useApp.getState().setChartEdit(el.id)}>
          <Table size={14} /> {t('chart.editData')}
        </button>
      </Section>
    );
  }
  if (shape?.shape === 'icon') {
    return (
      <Section title={t('lib.icon')}>
        <button className="btn btn--small" onClick={() => useApp.getState().setIconPick(el.id)}>
          <IconPreview name={shape.icon ?? ''} size={16} /> {t('icon.change')}
        </button>
      </Section>
    );
  }
  if (shape?.shape === 'person') {
    const [name = '', title = '', unit = ''] = el.text.split('\n');
    const set = (i: number, v: string) => {
      const parts = [name, title, unit];
      parts[i] = v.replace(/\n/g, ' ');
      setText(store, el.id, parts.join('\n').replace(/\n+$/, ''));
    };
    return (
      <Section title={t('insp.text')}>
        <label className="insp-label">{t('insp.name')}</label>
        <GestureText store={store} label={t('insp.name')} value={name} onChange={(v) => set(0, v)} />
        <label className="insp-label">{t('insp.jobTitle')}</label>
        <GestureText store={store} label={t('insp.jobTitle')} value={title} onChange={(v) => set(1, v)} />
        <label className="insp-label">{t('insp.unit')}</label>
        <GestureText store={store} label={t('insp.unit')} value={unit} onChange={(v) => set(2, v)} />
      </Section>
    );
  }
  if (shape?.shape === 'table') {
    const tsv = (shape.cells ?? []).map((r) => r.join('\t')).join('\n');
    return (
      <Section title={t('lib.table')}>
        <label className="insp-label" title={t('insp.cellsHint')}>{t('insp.cells')}</label>
        <GestureText
          store={store}
          multiline
          mono
          rows={6}
          label={t('lib.table')}
          value={tsv}
          onChange={(v) =>
            store.apply('Tablo', (d) => {
              const x = d.elements[el.id];
              if (x?.type !== 'shape') return;
              const rows = v.split('\n').map((r) => r.split('\t'));
              const cols = Math.max(1, ...rows.map((r) => r.length));
              x.cells = rows.map((r) => [...r, ...Array(cols - r.length).fill('')]);
              fitTextHeight(x);
            })
          }
        />
      </Section>
    );
  }
  return (
    <Section title={t('insp.text')}>
      <GestureText store={store} multiline label={t('insp.text')} value={el.text} onChange={(v) => setText(store, el.id, v)} />
      {shape?.shape === 'company' && (
        <>
          <label className="insp-label">{t('insp.tag')}</label>
          <GestureText
            store={store}
            label={t('insp.tag')}
            value={shape.tag ?? ''}
            onChange={(v) =>
              store.apply('Etiket', (d) => {
                const x = d.elements[el.id];
                if (x?.type === 'shape') x.tag = v || undefined;
              })
            }
          />
        </>
      )}
      {shape?.shape === 'fragment' && (
        <>
          <label className="insp-label">{t('insp.operator')}</label>
          <Seg<FragmentOperator>
            label={t('insp.operator')}
            value={shape.operator ?? 'loop'}
            onChange={(operator) =>
              store.apply('Operatör', (d) => {
                const x = d.elements[el.id];
                if (x?.type === 'shape') x.operator = operator;
              })
            }
            options={(['loop', 'alt', 'opt', 'par'] as FragmentOperator[]).map((v) => ({ v, l: v }))}
          />
        </>
      )}
    </Section>
  );
}

/** Card fields: labels, date, person, color strip (SPEC 4.3). */
function CardSection({ store, el }: { store: DocStore; el: ShapeElement }) {
  const theme = useApp((s) => s.theme);
  const set = (fn: (c: ShapeElement) => void, label = 'Kart') =>
    store.apply(label, (d) => {
      const c = d.elements[el.id];
      if (c?.type !== 'shape') return;
      fn(c);
      fitTextHeight(c);
    });
  const labels = el.labels ?? [];
  return (
    <Section title={t('card.plain')}>
      <label className="insp-label">{t('card.labels')}</label>
      <ul className="insp-lanes">
        {labels.map((l, i) => (
          <li key={i}>
            <GestureText store={store} label={t('card.labels')} value={l.text} onChange={(v) => set((c) => (c.labels![i]!.text = v), 'Etiket')} />
            <select className="text-input insp-color" value={l.color} aria-label={t('insp.color')} style={{ background: roles(l.color, theme).fill }} onChange={(e) => updateLabel(store, el.id, i, { color: e.target.value as typeof l.color })}>
              {HUES.map((h) => (
                <option key={h} value={h}>
                  {t(`hue.${h}` as MessageKey)}
                </option>
              ))}
            </select>
            <button className="icon-btn" title={t('card.removeLabel')} aria-label={t('card.removeLabel')} onClick={() => removeLabel(store, el.id, i)}>
              <X size={13} />
            </button>
          </li>
        ))}
      </ul>
      <button className="btn btn--small" onClick={() => set((c) => (c.labels = [...(c.labels ?? []), { text: t('card.newLabel'), color: labelColor(store.getState().doc, `${t('card.newLabel')} ${labels.length + 1}`) }]), 'Etiket')}>
        <Plus size={13} /> {t('card.addLabel')}
      </button>
      <div className="insp-grid">
        <label className="insp-num">
          <span>{t('card.due')}</span>
          <input type="date" className="text-input" value={el.due ?? ''} onChange={(e) => setDue(store, [el.id], e.target.value || null)} onKeyDown={(e) => e.stopPropagation()} />
        </label>
      </div>
      <label className="insp-label">{t('card.assignee')}</label>
      <GestureText store={store} label={t('card.assignee')} value={el.assignee ?? ''} onChange={(v) => set((c) => (c.assignee = v || undefined), 'Kişi')} />
      <label className="insp-label">{t('card.priority')}</label>
      <Seg<Priority | 'none'>
        label={t('card.priority')}
        value={el.priority ?? 'none'}
        onChange={(p) => setPriority(store, [el.id], p === 'none' ? null : p)}
        options={[{ v: 'none', l: t('prio.none') }, ...PRIORITIES.map((p) => ({ v: p, l: t(`prio.${p}` as MessageKey) }))]}
      />
      <label className="insp-check">
        <input type="checkbox" checked={!!el.stripe || !!el.priority} disabled={!!el.priority} onChange={(e) => set((c) => (c.stripe = e.target.checked), 'Şerit')} />
        {t('card.stripe')}
      </label>
    </Section>
  );
}

const INDEXED = new Set(['navbar', 'sidebar', 'tabs', 'pagination', 'menu']);

/** Wireframe component options: state, button style, value / active item, icon (SPEC 4.2). */
function WireframeSection({ store, el }: { store: DocStore; el: ShapeElement }) {
  const set = (patch: Partial<ShapeElement>, label = 'Bileşen') =>
    store.apply(label, (d) => {
      const x = d.elements[el.id];
      if (x?.type === 'shape') Object.assign(x, patch);
    });
  const c = el.component!;
  return (
    <Section title={`${t('insp.wireframe')} · ${t(`wf.${c}` as MessageKey)}`}>
      <label className="insp-label">{t('insp.state')}</label>
      <Seg<WfState>
        label={t('insp.state')}
        value={el.state ?? 'normal'}
        onChange={(state) => set({ state }, 'Durum')}
        options={(['normal', 'selected', 'disabled', 'error'] as WfState[]).map((v) => ({ v, l: t(`state.${v}` as MessageKey) }))}
      />
      {c === 'button' && (
        <>
          <label className="insp-label">{t('insp.variant')}</label>
          <Seg label={t('insp.variant')} value={el.variant ?? 'primary'} onChange={(variant) => set({ variant })} options={(['primary', 'secondary', 'link'] as const).map((v) => ({ v, l: t(`variant.${v}` as MessageKey) }))} />
        </>
      )}
      {(c === 'slider' || c === 'progress') && (
        <>
          <label className="insp-label">{t('insp.value')}</label>
          <input type="range" min={0} max={100} step={5} value={el.value ?? 0} className="insp-range" onChange={(e) => set({ value: Number(e.target.value) }, 'Değer')} />
        </>
      )}
      {INDEXED.has(c) && <NumberField label={t('insp.activeIndex')} value={(el.value ?? 0) + 1} min={1} onCommit={(n) => set({ value: Math.max(0, Math.round(n) - 1) }, 'Etkin öğe')} />}
      {c === 'icon' && (
        <select className="text-input insp-select" value={el.text} aria-label={t('insp.icon')} onChange={(e) => setText(store, el.id, e.target.value)}>
          {WF_ICONS.map((i) => (
            <option key={i} value={i}>
              {i}
            </option>
          ))}
        </select>
      )}
    </Section>
  );
}

function LanesSection({ store, pool }: { store: DocStore; pool: ShapeElement }) {
  return (
    <Section title={t('insp.lanes')}>
      <Seg
        label={t('insp.orientation')}
        value={pool.orientation ?? 'horizontal'}
        onChange={(o) =>
          store.apply('Yön', (d) => {
            const x = d.elements[pool.id];
            if (x?.type !== 'shape' || x.orientation === o) return;
            x.orientation = o;
            [x.w, x.h] = [x.h, x.w];
          })
        }
        options={[{ v: 'horizontal', l: t('insp.horizontal') }, { v: 'vertical', l: t('insp.vertical') }]}
      />
      <ul className="insp-lanes">
        {(pool.lanes ?? []).map((l, i, all) => (
          <li key={l.id}>
            <GestureText store={store} label={t('insp.lanes')} value={l.title} onChange={(v) => renameLane(store, pool.id, l.id, v)} />
            <button className="icon-btn" title={t('insp.moveUp')} aria-label={t('insp.moveUp')} disabled={i === 0} onClick={() => moveLane(store, pool.id, l.id, -1)}>
              <ArrowUp size={13} />
            </button>
            <button className="icon-btn" title={t('insp.moveDown')} aria-label={t('insp.moveDown')} disabled={i === all.length - 1} onClick={() => moveLane(store, pool.id, l.id, 1)}>
              <ArrowDown size={13} />
            </button>
            <button className="icon-btn" title={t('insp.removeLane')} aria-label={t('insp.removeLane')} disabled={all.length <= 1} onClick={() => removeLane(store, pool.id, l.id)}>
              <X size={13} />
            </button>
          </li>
        ))}
      </ul>
      <button className="btn btn--small" onClick={() => addLane(store, pool.id, `${t('insp.newLane')} ${(pool.lanes?.length ?? 0) + 1}`)}>
        <Plus size={13} /> {t('insp.addLane')}
      </button>
    </Section>
  );
}

function LayoutSection() {
  const [dir, setDir] = useState<LayoutDirection>(layoutDirection);
  const choose = (d: LayoutDirection) => {
    setDir(d);
    try {
      localStorage.setItem(DIR_KEY, d);
    } catch {
      /* optional */
    }
  };
  return (
    <Section>
      <Seg label={t('layout.run')} value={dir} onChange={choose} options={[{ v: 'DOWN', l: t('layout.down') }, { v: 'RIGHT', l: t('layout.right') }]} />
      <button className="btn btn--primary btn--small insp-layout" onClick={() => void autoLayoutActive(dir)} title={`${t('layout.run')} (Ctrl+Shift+L)`}>
        <LayoutGrid size={14} /> {t('layout.run')}
      </button>
    </Section>
  );
}

/** Document-wide settings, listed only when the document has the situation they address (or they are on). */
function DocumentSection({ store }: { store: DocStore }) {
  const doc = useStore(store, (s) => s.doc);
  const has = overlapSituations(doc);
  const items = [
    { key: 'junctionDots' as const, label: t('doc.junctions'), show: has.junctions },
    { key: 'separateOpposite' as const, label: t('doc.separate'), show: has.opposite },
  ].filter((it) => it.show || doc.settings?.[it.key]);
  if (!items.length) return null;
  return (
    <Section title={t('insp.document')}>
      {items.map((it) => (
        <label key={it.key} className="insp-check">
          <input type="checkbox" checked={!!doc.settings?.[it.key]} onChange={() => toggleDocSetting(store, it.key, it.label)} />
          {it.label}
        </label>
      ))}
    </Section>
  );
}

/** Right-hand inspector with all detailed settings (SPEC 6.4). */
export function Inspector() {
  const tab = useApp((s) => s.activeTab());
  const store = tab.store;
  const selection = useStore(store, (s) => s.selection);
  const elements = useStore(store, (s) => s.doc.elements);
  const els = selection.map((id) => elements[id]).filter((e): e is Element => !!e);
  const first = els[0];
  const single = els.length === 1 ? first : undefined;
  const box = single && single.type !== 'connector' ? single : undefined;
  return (
    <aside className="side-panel side-panel--right" aria-label={t('insp.title')}>
      <div className="side-panel__head">{t('insp.title')}</div>
      <div className="side-panel__scroll">
        {box && (
          <Section title={t('insp.position')}>
            <div className="insp-grid">
              <NumberField label="X" value={box.x} onCommit={(x) => setRect(store, box.id, { x }, 'Konum')} />
              <NumberField label="Y" value={box.y} onCommit={(y) => setRect(store, box.id, { y }, 'Konum')} />
              <NumberField label={t('insp.w')} value={box.w} min={8} onCommit={(w) => setRect(store, box.id, { w }, 'Boyut')} />
              <NumberField label={t('insp.h')} value={box.h} min={8} onCommit={(h) => setRect(store, box.id, { h }, 'Boyut')} />
              <NumberField label={t('insp.angle')} value={box.rotation} onCommit={(r) => setRect(store, box.id, { rotation: ((r % 360) + 360) % 360 }, 'Döndür')} />
            </div>
          </Section>
        )}
        {box && <ShapeTextSection store={store} el={box} />}
        {box?.type === 'shape' && box.shape === 'pool' && <LanesSection store={store} pool={box} />}
        {box?.type === 'shape' && box.shape === 'wf' && box.component && <WireframeSection store={store} el={box} />}
        {box?.type === 'shape' && box.shape === 'card' && <CardSection store={store} el={box} />}
        {single?.type === 'connector' && <ConnectorSection store={store} c={single} />}
        {els.length > 0 && <StyleSection store={store} els={els} />}
        {els.length > 0 && (
          <Section title={t('insp.arrange')}>
            <div className="insp-row">
              <button className="icon-btn" title={t('insp.front')} aria-label={t('insp.front')} onClick={() => bringToFront(store, selection)}>
                <BringToFront size={15} />
              </button>
              <button className="icon-btn" title={t('insp.back')} aria-label={t('insp.back')} onClick={() => sendToBack(store, selection)}>
                <SendToBack size={15} />
              </button>
              <button
                className="icon-btn"
                title={t('insp.locked')}
                aria-label={t('insp.locked')}
                aria-pressed={!!first?.locked}
                onClick={() =>
                  store.apply('Kilit', (d) => {
                    for (const id of selection) if (d.elements[id]) d.elements[id]!.locked = !first?.locked;
                  })
                }
              >
                <Lock size={15} />
              </button>
              <button className="icon-btn" title={t('insp.delete')} aria-label={t('insp.delete')} onClick={() => deleteElements(store, selection)}>
                <Trash2 size={15} />
              </button>
            </div>
            {box && 'autoGrow' in box && !isContainer(box) && (
              <label className="insp-check">
                <input
                  type="checkbox"
                  checked={box.autoGrow}
                  onChange={(e) =>
                    store.apply('Büyüme', (d) => {
                      const x = d.elements[box.id];
                      if (x && x.type !== 'connector') {
                        x.autoGrow = e.target.checked;
                        fitTextHeight(x);
                      }
                    })
                  }
                />
                {t('insp.autoGrow')}
              </label>
            )}
          </Section>
        )}
        {els.length === 0 && <DocumentSection store={store} />}
        <LayoutSection />
      </div>
    </aside>
  );
}
