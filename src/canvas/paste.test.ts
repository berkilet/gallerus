import { beforeAll, describe, expect, it } from 'vitest';
import { setMeasurer } from '../text/layout';
import { fontkitMeasurer } from '../text/testMeasurer';
import { pastedText, pasteIntent } from './paste';
import * as clipboard from './clipboard';

beforeAll(() => setMeasurer(fontkitMeasurer));

describe('paste intent', () => {
  it('two Excel columns become a chart', () => {
    const i = pasteIntent('Bölge\tSatış\r\nMarmara\t1.250\r\nEge\t830,5\r\nAkdeniz\t640\r\n');
    expect(i.kind).toBe('chart');
    if (i.kind !== 'chart') return;
    expect(i.chart.labels).toEqual(['Marmara', 'Ege', 'Akdeniz']);
    expect(i.chart.series).toEqual([{ name: 'Satış', values: [1250, 830.5, 640] }]);
  });

  it('mermaid text opens the diagram dialog, plain text stays text', () => {
    expect(pasteIntent('flowchart LR\n A --> B').kind).toBe('mermaid');
    expect(pasteIntent('Merhaba, dünya\nNasılsın, iyiyim').kind).toBe('text');
    expect(pasteIntent('Tek satır 123').kind).toBe('text');
    expect(pasteIntent('Ali\nVeli').kind).toBe('text');
  });

  it('pasted text gets a fitting width and height', () => {
    const el = pastedText('Kısa\nBiraz daha uzun bir satır');
    expect(el.w).toBeGreaterThan(80);
    expect(el.w).toBeLessThanOrEqual(480);
    expect(el.h).toBeGreaterThan(30);
  });

  it('own element JSON is never treated as foreign text', () => {
    const json = JSON.stringify({ type: 'taslak/elements', elements: [] });
    expect(clipboard.isElementsText(json)).toBe(true);
    expect(clipboard.preferSystemText(json)).toBe(false);
    expect(clipboard.preferSystemText('Ocak\t5\nŞubat\t7')).toBe(true);
  });
});
