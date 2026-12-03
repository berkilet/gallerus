import * as Dialog from '@radix-ui/react-dialog';
import { ChartArea, ChartBar, ChartColumn, ChartLine, ChartPie, Donut, Plus, X } from 'lucide-react';
import { useEffect, useMemo, useState, type ClipboardEvent as ReactClipboardEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { t, type MessageKey } from '../i18n';
import { chartToTable, isRound, parseTable, tableToChart } from '../model/chart';
import type { ChartData, ChartKind, ShapeElement } from '../model/types';
import { ElementSvg } from '../shapes/ElementSvg';
import { useApp } from '../store/appStore';

export const CHART_KINDS: { kind: ChartKind; icon: typeof ChartBar }[] = [
  { kind: 'column', icon: ChartColumn },
  { kind: 'bar', icon: ChartBar },
  { kind: 'line', icon: ChartLine },
  { kind: 'area', icon: ChartArea },
  { kind: 'pie', icon: ChartPie },
  { kind: 'donut', icon: Donut },
];

const MAX_ROWS = 60;
const MAX_COLS = 12;

/** Data editor for a chart: title, type, an editable table (Excel / CSV paste replaces it), value labels. */
export function ChartEditor() {
  const id = useApp((s) => s.chartEditId);
  const setId = useApp((s) => s.setChartEdit);
  const theme = useApp((s) => s.theme);
  const tab = useApp((s) => s.tabs.find((x) => x.id === s.activeTabId));
  const el = id && tab ? (tab.store.getState().doc.elements[id] as ShapeElement | undefined) : undefined;
  const open = !!el?.chart;

  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<ChartKind>('column');
  const [grid, setGrid] = useState<string[][]>([]);
  const [showValues, setShowValues] = useState(false);

  useEffect(() => {
    if (!open || !el?.chart) return;
    setTitle(el.text);
    setKind(el.chart.kind);
    setGrid(chartToTable(el.chart));
    setShowValues(!!el.chart.showValues);
    // Only when the dialog opens for an element.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, id]);

  const data: ChartData | null = useMemo(() => {
    const d = tableToChart(grid, kind);
    return d ? { ...d, showValues } : null;
  }, [grid, kind, showValues]);

  const preview = useMemo<ShapeElement | null>(() => (el && data ? { ...el, x: 0, y: 0, rotation: 0, text: title, chart: data } : null), [el, data, title]);

  const close = () => setId(null);
  const apply = () => {
    if (!tab || !id || !data) return;
    tab.store.apply('Grafik verisi', (d) => {
      const target = d.elements[id];
      if (target?.type !== 'shape') return;
      target.chart = data;
      target.text = title.trim();
    });
    close();
  };

  const setCell = (r: number, c: number, v: string) =>
    setGrid((g) => g.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : row)));
  const addRow = () => setGrid((g) => (g.length > MAX_ROWS ? g : [...g, g[0]!.map(() => '')]));
  const addCol = () => setGrid((g) => (g[0]!.length > MAX_COLS ? g : g.map((row, i) => [...row, i === 0 ? t('chart.series', { n: row.length }) : ''])));
  const delRow = (r: number) => setGrid((g) => (g.length <= 2 ? g : g.filter((_, i) => i !== r)));
  const delCol = (c: number) => setGrid((g) => (g[0]!.length <= 2 ? g : g.map((row) => row.filter((_, j) => j !== c))));

  // A pasted table (Excel, CSV) replaces the data; a single column fills down from the cell.
  const onPaste = (e: ReactClipboardEvent, r: number, c: number) => {
    const text = e.clipboardData.getData('text/plain');
    if (!/[\t\n;]/.test(text.trim())) return;
    const block = parseTable(text);
    if (!block.length) return;
    e.preventDefault();
    if (block.length > 1 && block.some((row) => row.length > 1)) {
      const d = tableToChart(block, kind);
      if (d) setGrid(chartToTable(d));
      return;
    }
    setGrid((g) => {
      const out = g.map((row) => [...row]);
      block.forEach((row, i) => {
        if (r + i > MAX_ROWS) return;
        if (!out[r + i]) out.push(g[0]!.map(() => ''));
        out[r + i]![c] = row[0] ?? '';
      });
      return out;
    });
  };

  // Enter moves down, like a spreadsheet; at the last row it adds one.
  const onKey = (e: ReactKeyboardEvent<HTMLInputElement>, r: number, c: number) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) return apply();
    if (r === grid.length - 1) addRow();
    requestAnimationFrame(() => document.querySelector<HTMLInputElement>(`[data-cell="${r + 1}:${c}"]`)?.focus());
  };

  const round = isRound(kind);
  const cols = grid[0]?.length ?? 0;
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog dialog--wide" aria-describedby={undefined}>
          <div className="dialog__head">
            <Dialog.Title className="dialog__title">{t('chart.edit')}</Dialog.Title>
            <Dialog.Close className="icon-btn" aria-label={t('export.cancel')}>
              <X size={16} />
            </Dialog.Close>
          </div>
          <div className="chart-ed">
            <div className="chart-ed__left">
              <div className="chart-ed__top">
                <input className="text-input chart-ed__title" value={title} placeholder={t('chart.titlePlaceholder')} aria-label={t('chart.title')} onChange={(e) => setTitle(e.target.value)} />
                <div className="segmented segmented--small" role="radiogroup" aria-label={t('chart.type')}>
                  {CHART_KINDS.map(({ kind: k, icon: Icon }) => (
                    <button key={k} role="radio" aria-checked={kind === k} title={t(`chart.${k}` as MessageKey)} aria-label={t(`chart.${k}` as MessageKey)} onClick={() => setKind(k)}>
                      <Icon size={15} />
                    </button>
                  ))}
                </div>
              </div>
              <div className="chart-ed__grid">
                <table>
                  <tbody>
                    {grid.map((row, r) => (
                      <tr key={r} className={r === 0 ? 'chart-ed__head' : undefined}>
                        {row.map((v, c) => (
                          <td key={c} className={round && c > 1 ? 'chart-ed__muted' : undefined}>
                            <input
                              data-cell={`${r}:${c}`}
                              value={v}
                              className={c > 0 && r > 0 ? 'num' : undefined}
                              aria-label={r === 0 ? (c === 0 ? t('chart.labels') : t('chart.seriesName')) : `${grid[r]![0] || r} · ${grid[0]![c] || c}`}
                              onChange={(e) => setCell(r, c, e.target.value)}
                              onPaste={(e) => onPaste(e, r, c)}
                              onKeyDown={(e) => onKey(e, r, c)}
                              readOnly={r === 0 && c === 0}
                            />
                          </td>
                        ))}
                        <td className="chart-ed__x">
                          {r > 0 && grid.length > 2 && (
                            <button className="icon-btn icon-btn--tiny" aria-label={t('chart.deleteRow')} title={t('chart.deleteRow')} onClick={() => delRow(r)}>
                              <X size={12} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                    <tr>
                      {Array.from({ length: cols }, (_, c) => (
                        <td key={c} className="chart-ed__x">
                          {c > 0 && cols > 2 && (
                            <button className="icon-btn icon-btn--tiny" aria-label={t('chart.deleteSeries')} title={t('chart.deleteSeries')} onClick={() => delCol(c)}>
                              <X size={12} />
                            </button>
                          )}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="chart-ed__actions">
                <button className="btn btn--small" onClick={addRow}>
                  <Plus size={14} /> {t('chart.addRow')}
                </button>
                {!round && (
                  <button className="btn btn--small" onClick={addCol}>
                    <Plus size={14} /> {t('chart.addSeries')}
                  </button>
                )}
                <label className="chart-ed__check">
                  <input type="checkbox" className="checkbox" checked={showValues} onChange={(e) => setShowValues(e.target.checked)} />
                  {t('chart.showValues')}
                </label>
              </div>
            </div>
            <div className="chart-ed__preview" aria-hidden>
              {preview ? (
                <svg viewBox={`-8 -8 ${preview.w + 16} ${preview.h + 16}`} preserveAspectRatio="xMidYMid meet">
                  <ElementSvg el={preview} theme={theme} />
                </svg>
              ) : (
                <p className="chart-ed__empty">{t('chart.noData')}</p>
              )}
            </div>
          </div>
          <div className="dialog__foot">
            <span className="dialog__hint">{t('chart.pasteHint')}</span>
            <Dialog.Close className="btn">{t('export.cancel')}</Dialog.Close>
            <button className="btn btn--primary" onClick={apply} disabled={!data}>
              {t('chart.apply')}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
