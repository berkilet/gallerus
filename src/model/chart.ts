/**
 * Chart data helpers (SPEC 4.1): parsing pasted Excel / CSV tables, number formatting and axis ticks.
 * Pure functions, shared by the renderer, the data editor and the canvas paste handler.
 */
import type { ChartData, ChartKind } from './types';

/** Turkish and English number formats: "1.234,5", "1,234.5", "12,5", "%40", "₺ 1.200", "-3". */
export function parseNumber(raw: string): number | null {
  let s = raw.trim().replace(/[\s ]/g, '').replace(/^[%₺$€£]+|[%₺$€£]+$/g, '').replace(/(TL|TRY|USD|EUR)$/i, '');
  if (!s) return null;
  if (/^\(.*\)$/.test(s)) s = '-' + s.slice(1, -1);
  if (!/^[-+]?[\d.,]+$/.test(s)) return null;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) {
    // the later separator is the decimal one
    s = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (lastComma >= 0) {
    // "1,234" with exactly three digits after a single comma is ambiguous; Turkish data uses comma decimals
    const parts = s.split(',');
    s = parts.length > 2 ? parts.join('') : s.replace(',', '.');
  } else if (lastDot >= 0) {
    const parts = s.split('.');
    // "1.234.567" or "12.500" (Turkish thousands) vs "12.5"
    if (parts.length > 2 || (parts.length === 2 && parts[1]!.length === 3 && parts[0] !== '0' && !/^[-+]?0$/.test(parts[0]!))) s = parts.join('');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Splits pasted text into a grid: tabs (Excel), else semicolons (Turkish CSV), else commas. Quotes are honoured. */
export function parseTable(text: string): string[][] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').filter((l) => l.trim() !== '');
  if (!lines.length) return [];
  const sep = lines.some((l) => l.includes('\t')) ? '\t' : lines.every((l) => l.includes(';')) ? ';' : ',';
  return lines.map((line) => splitLine(line, sep));
}

function splitLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"' && cur.trim() === '') {
      quoted = true;
      cur = '';
    } else if (ch === sep) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

/**
 * Grid → chart data. The first column holds the category labels; every other column is a series.
 * A first row without numbers is the header (series names). Returns null when there is no numeric column.
 */
export function tableToChart(grid: string[][], kind: ChartKind = 'column'): ChartData | null {
  const rows = grid.filter((r) => r.some((c) => c.trim() !== ''));
  if (!rows.length) return null;
  const width = Math.max(...rows.map((r) => r.length));
  if (width < 2) {
    // a single column of numbers: label the rows 1..n
    const values = rows.map((r) => parseNumber(r[0] ?? ''));
    if (values.every((v) => v === null)) return null;
    const header = values[0] === null;
    const vals = header ? values.slice(1) : values;
    return { kind, labels: vals.map((_, i) => String(i + 1)), series: [{ name: header ? rows[0]![0]! : 'Seri 1', values: vals }] };
  }
  const numericRow = (r: string[]) => r.slice(1).some((c) => parseNumber(c) !== null);
  const header = !numericRow(rows[0]!) ? rows[0]! : null;
  const body = header ? rows.slice(1) : rows;
  if (!body.length) return null;
  const series = [];
  for (let c = 1; c < width; c++) {
    const values = body.map((r) => parseNumber(r[c] ?? ''));
    if (values.every((v) => v === null)) continue;
    series.push({ name: header?.[c]?.trim() || `Seri ${series.length + 1}`, values });
  }
  if (!series.length) return null;
  return { kind, labels: body.map((r, i) => r[0]?.trim() || String(i + 1)), series };
}

/** Chart data back to a tab-separated grid (data editor, copy). */
export function chartToTable(data: ChartData): string[][] {
  return [['', ...data.series.map((s) => s.name)], ...data.labels.map((l, i) => [l, ...data.series.map((s) => (s.values[i] === null || s.values[i] === undefined ? '' : formatNumber(s.values[i]!)))])];
}

const nf = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });
export function formatNumber(n: number): string {
  return nf.format(n);
}

/** Short axis label: 1.500.000 → "1,5 Mn", 12.000 → "12 B". */
export function formatAxis(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e9) return `${nf.format(n / 1e9)} Mr`;
  if (a >= 1e6) return `${nf.format(n / 1e6)} Mn`;
  if (a >= 1e4) return `${nf.format(n / 1e3)} B`;
  return nf.format(n);
}

/** "Nice" axis ticks covering [min, max] (always including 0). */
export function niceTicks(min: number, max: number, target = 5): number[] {
  let lo = Math.min(0, min);
  let hi = Math.max(0, max);
  if (lo === hi) hi = lo + 1;
  const raw = (hi - lo) / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  lo = Math.floor(lo / step) * step;
  hi = Math.ceil(hi / step) * step;
  const out: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v / step) * step);
  return out.map((v) => Number(v.toPrecision(12)));
}

export function defaultChart(kind: ChartKind = 'column'): ChartData {
  return {
    kind,
    labels: ['Ocak', 'Şubat', 'Mart', 'Nisan'],
    series: [{ name: 'Gelir', values: [42, 58, 51, 73] }],
  };
}

/** Pie / donut show one series: the first one. */
export const isRound = (k: ChartKind) => k === 'pie' || k === 'donut';
