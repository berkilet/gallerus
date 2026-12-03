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

});

describe('paste source (PANO.md 3.4)', () => {
  const src = (text: string, image: 'none' | 'own' | 'foreign' = 'none', writing = false) => clipboard.pasteSource({ text, image, writing });

  it('text on the clipboard is foreign and newer: chart, Mermaid, text', () => {
    expect(src('Ocak\t5\nŞubat\t7')).toBe('text');
    expect(src('flowchart LR\n A --> B', 'foreign')).toBe('text');
  });

  it('our own picture pastes the elements, a foreign picture pastes nothing', () => {
    expect(src('', 'own')).toBe('elements');
    expect(src('', 'foreign')).toBe('none');
  });

  it('an empty or unreadable clipboard pastes the elements', () => {
    expect(src('')).toBe('elements');
    expect(src('   ')).toBe('elements');
  });

  it('while our picture is still being written, the older clipboard content is ignored', () => {
    expect(src('Ocak\t5', 'none', true)).toBe('elements');
  });

  it('element JSON left by an older version is never pasted as text', () => {
    const json = JSON.stringify({ type: 'taslak/elements', elements: [] });
    expect(clipboard.isLegacyElementsText(json)).toBe(true);
    expect(src(json)).toBe('elements');
    expect(clipboard.isLegacyElementsText('{"a":1}')).toBe(false);
  });
});

describe('own picture recognition', () => {
  const sig = (w: number, h: number, v: number): clipboard.ImageSig => ({ w, h, sample: Array.from({ length: 12 * 12 * 3 }, (_, i) => (i % 7 === 0 ? v : 255)) });

  it('the same picture after re-encoding is ours', () => {
    const a = sig(800, 400, 40);
    const b = { ...a, sample: a.sample.map((x, i) => (i % 5 === 0 ? Math.min(255, x + 3) : x)) };
    expect(clipboard.sameImage(a, b)).toBe(true);
  });

  it('another size, other content or no fingerprint is not', () => {
    expect(clipboard.sameImage(sig(800, 400, 40), sig(800, 401, 40))).toBe(false);
    expect(clipboard.sameImage(sig(800, 400, 40), sig(800, 400, 200))).toBe(false);
    expect(clipboard.sameImage(null, sig(800, 400, 40))).toBe(false);
  });

  it('a newer write replaces the fingerprint; a failed write forgets it', async () => {
    let fail!: (e: Error) => void;
    clipboard.trackImageWrite(new Promise((_, rej) => (fail = rej)), Promise.resolve(sig(10, 10, 0)));
    expect(clipboard.isWritingImage()).toBe(true);
    fail(new Error('x'));
    await new Promise((r) => setTimeout(r, 0));
    expect(clipboard.isWritingImage()).toBe(false);
    expect(clipboard.ownImageSig()).toBeNull();
    clipboard.trackImageWrite(Promise.resolve(), Promise.resolve(sig(10, 10, 0)));
    await new Promise((r) => setTimeout(r, 0));
    expect(clipboard.isWritingImage()).toBe(false);
    expect(await clipboard.ownImageSig()).toEqual(sig(10, 10, 0));
  });
});
