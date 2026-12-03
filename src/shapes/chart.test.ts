import { writeFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildSvg } from '../export/svg';
import { chartToTable, niceTicks, parseNumber, parseTable, tableToChart } from '../model/chart';
import { createShape } from '../model/defaults';
import { createDocument } from '../model/document';
import type { ChartKind } from '../model/types';
import { setMeasurer } from '../text/layout';
import { fontkitMeasurer } from '../text/testMeasurer';

beforeAll(() => setMeasurer(fontkitMeasurer));

describe('chart data', () => {
  it('parses Turkish and English numbers', () => {
    expect(parseNumber('1.234,5')).toBe(1234.5);
    expect(parseNumber('1,234.5')).toBe(1234.5);
    expect(parseNumber('12,5')).toBe(12.5);
    expect(parseNumber('12.500')).toBe(12500);
    expect(parseNumber('0.5')).toBe(0.5);
    expect(parseNumber('%40')).toBe(40);
    expect(parseNumber('₺ 1.200')).toBe(1200);
    expect(parseNumber('(300)')).toBe(-300);
    expect(parseNumber('Ocak')).toBeNull();
    expect(parseNumber('')).toBeNull();
  });

  it('reads an Excel copy (tabs) with a header row', () => {
    const data = tableToChart(parseTable('Bölge\tSatış\r\nMarmara\t1.250\r\nEge\t830,5\r\nİç Anadolu\t640\r\n'))!;
    expect(data.labels).toEqual(['Marmara', 'Ege', 'İç Anadolu']);
    expect(data.series).toEqual([{ name: 'Satış', values: [1250, 830.5, 640] }]);
  });

  it('reads CSV with semicolons, quotes and several series without a header', () => {
    const data = tableToChart(parseTable('"Q1; 2025";10;12\n"Q2";14;9'))!;
    expect(data.labels).toEqual(['Q1; 2025', 'Q2']);
    expect(data.series.map((s) => s.values)).toEqual([[10, 14], [12, 9]]);
  });

  it('refuses text without numbers and round-trips to a grid', () => {
    expect(tableToChart(parseTable('a\tb\nc\td'))).toBeNull();
    const d = tableToChart(parseTable('X\tA\tB\nk\t1,5\t2'))!;
    expect(chartToTable(d)).toEqual([['', 'A', 'B'], ['k', '1,5', '2']]);
  });

  it('makes nice ticks that include zero', () => {
    expect(niceTicks(0, 73)).toEqual([0, 20, 40, 60, 80]);
    expect(niceTicks(-12, 30, 4)).toEqual([-20, 0, 20, 40]);
    expect(niceTicks(5, 5)[0]).toBe(0);
  });
});

describe('chart rendering', () => {
  const kinds: ChartKind[] = ['column', 'bar', 'line', 'area', 'pie', 'donut'];
  it('renders every kind as plain SVG', () => {
    const doc = createDocument();
    kinds.forEach((kind, i) => {
      const data = tableToChart(parseTable('Bölge\tSatış\tHedef\nMarmara\t1250\t1100\nEge\t830\t900\nİç Anadolu\t640\t700\nAkdeniz\t420\t500'), kind)!;
      if (kind === 'pie' || kind === 'donut') data.series = data.series.slice(0, 1);
      if (kind === 'column') data.showValues = true;
      const el = createShape('chart', 0, 0, { text: `Bölgesel satışlar (${kind})`, chart: data });
      el.x = (i % 3) * 440;
      el.y = Math.floor(i / 3) * 320;
      el.z = i;
      doc.elements[el.id] = el;
    });
    const out = buildSvg(doc, { theme: 'light', margin: 24, background: 'white', grid: false })!;
    expect(out.svg).not.toMatch(/foreignObject|NaN|Infinity/);
    expect(out.svg).toContain('Marmara');
    expect(out.svg).toContain('%39,8'); // Marmara's pie share 1250 / 3140
    if (process.env.GALLERY_OUT) writeFileSync(process.env.GALLERY_OUT, out.svg);
  });
});
