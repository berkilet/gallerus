/**
 * Data charts (SPEC 4.1): column, bar, line, area, pie, donut. Pure SVG drawn from the element's ChartData, so the
 * screen, PNG and the vector PDF are identical. Series colors come from the palette, starting at the element color.
 */
import type { ReactNode } from 'react';
import { formatAxis, formatNumber, isRound, niceTicks } from '../model/chart';
import type { ChartData, ColorRef, ShapeElement } from '../model/types';
import type { Hue, ThemeName } from '../style/palette';
import { isHue, roles } from '../style/resolve';
import { tokens } from '../style/tokens';
import { readableOn } from '../style/color';
import { effectiveWeight, type FontKey } from '../text/fonts';
import { LINE_HEIGHT, measureText } from '../text/layout';
import { TextLines } from './special';

const r2 = (n: number) => Math.round(n * 100) / 100;
const CHART_HUES: Hue[] = ['blue', 'green', 'orange', 'purple', 'teal', 'pink', 'yellow', 'red', 'navy', 'gray'];
const PAD = 12;
const SMALL = 11;

/** Colors for series (or pie slices), starting with the element's own color. */
export function chartColors(color: ColorRef, count: number, theme: ThemeName): string[] {
  const order: ColorRef[] = isHue(color) ? [color, ...CHART_HUES.filter((h) => h !== color)] : [color, ...CHART_HUES];
  return Array.from({ length: count }, (_, i) => roles(order[i % order.length]!, theme).stroke);
}

interface Ctx {
  el: ShapeElement;
  data: ChartData;
  theme: ThemeName;
  font: FontKey;
  muted: string;
  text: string;
  grid: string;
  axis: string;
  colors: string[];
  hideText?: boolean;
}

const width = (c: Ctx, s: string, size = SMALL, weight: 400 | 500 | 700 = 400) => measureText(s, { font: c.font, size, weight: effectiveWeight(c.font, weight) });

function Label(p: { c: Ctx; text: string; x: number; y: number; w: number; align?: 'left' | 'center' | 'right'; color?: string; size?: number; weight?: 400 | 500 | 700 }) {
  if (!p.text) return null;
  return <TextLines text={p.text} x={p.x} y={p.y} w={Math.max(8, p.w)} font={p.c.font} size={p.size ?? SMALL} weight={p.weight ?? 400} color={p.color ?? p.c.muted} align={p.align ?? 'center'} maxLines={1} />;
}

interface LegendItem {
  label: string;
  color: string;
}

/** Legend rows centred under the plot. Returns the nodes and the height used. */
function legend(c: Ctx, items: LegendItem[], x: number, w: number, bottom: number): { node: ReactNode; h: number } {
  if (!items.length) return { node: null, h: 0 };
  const rowH = SMALL * LINE_HEIGHT + 4;
  const rows: { item: LegendItem; w: number }[][] = [[]];
  let used = 0;
  for (const item of items) {
    const iw = Math.min(w, 16 + width(c, item.label)) + 14;
    if (used + iw > w && rows[rows.length - 1]!.length) {
      rows.push([]);
      used = 0;
    }
    rows[rows.length - 1]!.push({ item, w: iw });
    used += iw;
  }
  const h = rows.length * rowH + 6;
  const top = bottom - h + 6;
  const node = rows.map((row, ri) => {
    const total = row.reduce((s, r) => s + r.w, 0) - 14;
    let cx = x + (w - total) / 2;
    return row.map(({ item, w: iw }, i) => {
      const gx = cx;
      cx += iw;
      const y = top + ri * rowH;
      return (
        <g key={`${ri}-${i}`}>
          <rect x={r2(gx)} y={r2(y + (rowH - 4 - 10) / 2)} width={10} height={10} rx={2} fill={item.color} />
          <Label c={c} text={item.label} x={gx + 16} y={y} w={iw - 14 - 16} align="left" color={c.text} />
        </g>
      );
    });
  });
  return { node: <g>{node}</g>, h };
}

/** Rectangle with the two corners at the value end rounded. */
function barPath(x: number, y: number, w: number, h: number, horizontal: boolean, positive: boolean): string {
  const r = Math.max(0, Math.min(3, w / 2, h / 2));
  if (w <= 0 || h <= 0) return '';
  if (!horizontal) {
    return positive
      ? `M${r2(x)} ${r2(y + h)} V${r2(y + r)} Q${r2(x)} ${r2(y)} ${r2(x + r)} ${r2(y)} H${r2(x + w - r)} Q${r2(x + w)} ${r2(y)} ${r2(x + w)} ${r2(y + r)} V${r2(y + h)} Z`
      : `M${r2(x)} ${r2(y)} V${r2(y + h - r)} Q${r2(x)} ${r2(y + h)} ${r2(x + r)} ${r2(y + h)} H${r2(x + w - r)} Q${r2(x + w)} ${r2(y + h)} ${r2(x + w)} ${r2(y + h - r)} V${r2(y)} Z`;
  }
  return positive
    ? `M${r2(x)} ${r2(y)} H${r2(x + w - r)} Q${r2(x + w)} ${r2(y)} ${r2(x + w)} ${r2(y + r)} V${r2(y + h - r)} Q${r2(x + w)} ${r2(y + h)} ${r2(x + w - r)} ${r2(y + h)} H${r2(x)} Z`
    : `M${r2(x + w)} ${r2(y)} H${r2(x + r)} Q${r2(x)} ${r2(y)} ${r2(x)} ${r2(y + r)} V${r2(y + h - r)} Q${r2(x)} ${r2(y + h)} ${r2(x + r)} ${r2(y + h)} H${r2(x + w)} Z`;
}

function cartesian(c: Ctx, x: number, y: number, w: number, h: number): ReactNode {
  const { data } = c;
  const n = data.labels.length;
  if (!n || !data.series.length) return null;
  const all = data.series.flatMap((s) => s.values.filter((v): v is number => v !== null && Number.isFinite(v)));
  const horizontal = data.kind === 'bar';
  const lineH = SMALL * LINE_HEIGHT;
  const valueLen = horizontal ? w : h;
  const ticks = niceTicks(all.length ? Math.min(...all) : 0, all.length ? Math.max(...all) : 1, Math.max(2, Math.min(6, Math.floor(valueLen / (horizontal ? 80 : 44)))));
  const lo = ticks[0]!;
  const hi = ticks[ticks.length - 1]!;
  const out: ReactNode[] = [];

  if (!horizontal) {
    const yw = Math.max(...ticks.map((t) => width(c, formatAxis(t)))) + 8;
    const px = x + yw;
    const pw = w - yw;
    const py = y + lineH / 2;
    const ph = h - lineH - 6 - lineH / 2;
    const Y = (v: number) => py + ph - ((v - lo) / (hi - lo)) * ph;
    ticks.forEach((t, i) => {
      out.push(<line key={`g${i}`} x1={r2(px)} x2={r2(px + pw)} y1={r2(Y(t))} y2={r2(Y(t))} stroke={t === 0 ? c.axis : c.grid} strokeWidth={1} />);
      out.push(<Label key={`t${i}`} c={c} text={formatAxis(t)} x={x} y={Y(t) - lineH / 2} w={yw - 6} align="right" />);
    });
    const slot = pw / n;
    data.labels.forEach((l, i) => out.push(<Label key={`x${i}`} c={c} text={l} x={px + i * slot + 2} y={py + ph + 6} w={slot - 4} />));
    if (data.kind === 'column') {
      const k = data.series.length;
      const group = slot * 0.72;
      const bw = group / k;
      data.series.forEach((s, si) =>
        s.values.forEach((v, i) => {
          if (v === null || !Number.isFinite(v)) return;
          const bx = px + i * slot + (slot - group) / 2 + si * bw + (k > 1 ? 1 : 0);
          const top = Y(Math.max(v, 0));
          const bh = Math.abs(Y(v) - Y(0));
          out.push(<path key={`b${si}-${i}`} d={barPath(bx, top, bw - (k > 1 ? 2 : 0), bh, false, v >= 0)} fill={c.colors[si]} />);
          if (data.showValues) out.push(<Label key={`v${si}-${i}`} c={c} text={formatNumber(v)} x={bx - 20} y={v >= 0 ? top - lineH - 1 : top + bh + 1} w={bw + 40} size={10} color={c.text} />);
        }),
      );
    } else {
      data.series.forEach((s, si) => {
        const pts = s.values.map((v, i) => (v === null || !Number.isFinite(v) ? null : { x: px + (i + 0.5) * slot, y: Y(v), v }));
        const runs: { x: number; y: number; v: number }[][] = [[]];
        for (const p of pts) {
          if (p) runs[runs.length - 1]!.push(p);
          else if (runs[runs.length - 1]!.length) runs.push([]);
        }
        runs.forEach((run, ri) => {
          if (!run.length) return;
          const d = run.map((p, i) => `${i ? 'L' : 'M'}${r2(p.x)} ${r2(p.y)}`).join(' ');
          if (data.kind === 'area' && run.length > 1)
            out.push(<path key={`a${si}-${ri}`} d={`${d} L${r2(run[run.length - 1]!.x)} ${r2(Y(Math.max(lo, Math.min(0, hi))))} L${r2(run[0]!.x)} ${r2(Y(Math.max(lo, Math.min(0, hi))))} Z`} fill={c.colors[si]} fillOpacity={0.22} />);
          out.push(<path key={`l${si}-${ri}`} d={d} fill="none" stroke={c.colors[si]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />);
        });
        pts.forEach((p, i) => {
          if (!p) return;
          out.push(<circle key={`p${si}-${i}`} cx={r2(p.x)} cy={r2(p.y)} r={3} fill={tokens[c.theme].surface} stroke={c.colors[si]} strokeWidth={2} />);
          if (data.showValues) out.push(<Label key={`v${si}-${i}`} c={c} text={formatNumber(p.v)} x={p.x - 30} y={p.y - lineH - 4} w={60} size={10} color={c.text} />);
        });
      });
    }
    return out;
  }

  // Horizontal bars: categories on the left, values along the bottom.
  const lw = Math.min(w * 0.4, Math.max(...data.labels.map((l) => width(c, l))) + 10);
  const px = x + lw;
  const pw = w - lw - 12;
  const py = y;
  const ph = h - lineH - 6;
  const X = (v: number) => px + ((v - lo) / (hi - lo)) * pw;
  ticks.forEach((t, i) => {
    out.push(<line key={`g${i}`} y1={r2(py)} y2={r2(py + ph)} x1={r2(X(t))} x2={r2(X(t))} stroke={t === 0 ? c.axis : c.grid} strokeWidth={1} />);
    out.push(<Label key={`t${i}`} c={c} text={formatAxis(t)} x={X(t) - 30} y={py + ph + 6} w={60} />);
  });
  const slot = ph / n;
  const k = data.series.length;
  const group = slot * 0.7;
  const bh = group / k;
  data.labels.forEach((l, i) => out.push(<Label key={`y${i}`} c={c} text={l} x={x} y={py + i * slot + (slot - lineH) / 2} w={lw - 8} align="right" />));
  data.series.forEach((s, si) =>
    s.values.forEach((v, i) => {
      if (v === null || !Number.isFinite(v)) return;
      const by = py + i * slot + (slot - group) / 2 + si * bh + (k > 1 ? 1 : 0);
      const left = X(Math.min(v, 0));
      const bw = Math.abs(X(v) - X(0));
      out.push(<path key={`b${si}-${i}`} d={barPath(left, by, bw, bh - (k > 1 ? 2 : 0), true, v >= 0)} fill={c.colors[si]} />);
      if (data.showValues) out.push(<Label key={`v${si}-${i}`} c={c} text={formatNumber(v)} x={v >= 0 ? left + bw + 4 : left - 64} y={by + (bh - lineH) / 2} w={60} size={10} color={c.text} align={v >= 0 ? 'left' : 'right'} />);
    }),
  );
  return out;
}

function arc(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const p = (a: number) => `${r2(cx + r * Math.cos(a))} ${r2(cy + r * Math.sin(a))}`;
  return `${p(a0)} A${r2(r)} ${r2(r)} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)}`;
}

function slicePath(cx: number, cy: number, r: number, ri: number, a0: number, a1: number): string {
  if (a1 - a0 >= Math.PI * 2 - 1e-6) {
    // full circle: two halves (an arc cannot start and end at the same point)
    const outer = `M${arc(cx, cy, r, a0, a0 + Math.PI)} A${r2(r)} ${r2(r)} 0 0 1 ${r2(cx + r * Math.cos(a0))} ${r2(cy + r * Math.sin(a0))}`;
    if (!ri) return `${outer} Z`;
    return `${outer} M${arc(cx, cy, ri, a0, a0 + Math.PI)} A${r2(ri)} ${r2(ri)} 0 0 1 ${r2(cx + ri * Math.cos(a0))} ${r2(cy + ri * Math.sin(a0))} Z`;
  }
  if (!ri) return `M${r2(cx)} ${r2(cy)} L${arc(cx, cy, r, a0, a1)} Z`;
  const back = `${r2(cx + ri * Math.cos(a1))} ${r2(cy + ri * Math.sin(a1))} A${r2(ri)} ${r2(ri)} 0 ${a1 - a0 > Math.PI ? 1 : 0} 0 ${r2(cx + ri * Math.cos(a0))} ${r2(cy + ri * Math.sin(a0))}`;
  return `M${arc(cx, cy, r, a0, a1)} L${back} Z`;
}

function round(c: Ctx, x: number, y: number, w: number, h: number): ReactNode {
  const s = c.data.series[0];
  if (!s) return null;
  const vals = c.data.labels.map((_, i) => Math.max(0, s.values[i] ?? 0));
  const total = vals.reduce((a, b) => a + b, 0);
  const cx = x + w / 2;
  const cy = y + h / 2;
  const r = Math.max(8, Math.min(w, h) / 2 - 2);
  const ri = c.data.kind === 'donut' ? r * 0.58 : 0;
  const sep = tokens[c.theme].surface;
  const out: ReactNode[] = [];
  if (!total) {
    out.push(<path key="empty" d={slicePath(cx, cy, r, ri, 0, Math.PI * 2)} fill={c.grid} fillRule="evenodd" />);
    return out;
  }
  let a = -Math.PI / 2;
  vals.forEach((v, i) => {
    if (!v) return;
    const a1 = a + (v / total) * Math.PI * 2;
    out.push(<path key={`s${i}`} d={slicePath(cx, cy, r, ri, a, a1)} fill={c.colors[i]} fillRule="evenodd" stroke={vals.filter(Boolean).length > 1 ? sep : 'none'} strokeWidth={1.5} strokeLinejoin="round" />);
    const share = v / total;
    if (share >= 0.05 && r >= 40) {
      const mid = (a + a1) / 2;
      const lr = ri ? (r + ri) / 2 : r * 0.64;
      const text = c.data.showValues ? formatNumber(v) : `%${formatNumber(Math.round(share * 1000) / 10)}`;
      out.push(<Label key={`p${i}`} c={c} text={text} x={cx + lr * Math.cos(mid) - 32} y={cy + lr * Math.sin(mid) - (SMALL * LINE_HEIGHT) / 2} w={64} color={readableOn(c.colors[i]!)} weight={700} />);
    }
    a = a1;
  });
  if (ri && ri > 28) {
    const size = Math.min(22, ri * 0.42);
    out.push(<Label key="total" c={c} text={formatAxis(total)} x={cx - ri} y={cy - (size * LINE_HEIGHT) / 2} w={ri * 2} size={size} weight={700} color={c.text} />);
  }
  return out;
}

export function renderChart(el: ShapeElement, theme: ThemeName, hideText?: boolean): ReactNode {
  const data = el.chart;
  if (!data) return null;
  const gray = roles('gray', theme);
  const own = roles(el.style.color, theme);
  const roundKind = isRound(data.kind);
  const count = roundKind ? data.labels.length : data.series.length;
  const c: Ctx = {
    el,
    data,
    theme,
    font: el.style.font,
    muted: gray.stroke,
    text: gray.text,
    grid: theme === 'dark' ? '#323B4D' : '#E7E5E0',
    axis: gray.stroke,
    colors: chartColors(el.style.color, count, theme),
    hideText,
  };
  const { w, h } = el;
  const parts: ReactNode[] = [];
  if (el.style.fill !== 'transparent') {
    parts.push(<rect key="bg" x={0} y={0} width={w} height={h} rx={8} fill={el.style.fill === 'solid' ? own.bg : own.bg} stroke={el.style.fill === 'outline' || el.style.fill === 'tint' ? gray.fill : 'none'} strokeWidth={1} />);
  }
  let top = PAD;
  if (el.text) {
    const size = el.style.fontSize;
    if (!hideText) parts.push(<TextLines key="title" text={el.text} x={PAD} y={top} w={w - 2 * PAD} font={c.font} size={size} weight={el.style.fontWeight} color={c.text} align={el.style.align} maxLines={2} />);
    top += Math.min(2, Math.ceil(width(c, el.text, size, el.style.fontWeight === 700 ? 700 : 400) / Math.max(1, w - 2 * PAD))) * size * LINE_HEIGHT + 8;
  }
  const items: LegendItem[] = roundKind ? data.labels.map((l, i) => ({ label: l, color: c.colors[i]! })) : data.series.length > 1 ? data.series.map((s, i) => ({ label: s.name, color: c.colors[i]! })) : [];
  const lg = legend(c, items, PAD, w - 2 * PAD, h - PAD);
  parts.push(<g key="legend">{lg.node}</g>);
  const plotH = h - top - PAD - lg.h - (lg.h ? 4 : 0);
  if (plotH > 16 && w > 2 * PAD + 16) parts.push(<g key="plot">{roundKind ? round(c, PAD, top, w - 2 * PAD, plotH) : cartesian(c, PAD, top, w - 2 * PAD, plotH)}</g>);
  return <>{parts}</>;
}

