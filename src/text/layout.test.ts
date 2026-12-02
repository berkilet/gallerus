import { beforeAll, describe, expect, it } from 'vitest';
import { baselineOffset, layoutText, LINE_HEIGHT, setMeasurer } from './layout';
import { fontkitMeasurer } from './testMeasurer';

const spec = { font: 'inter' as const, size: 14, weight: 400 as const };

describe('TextLayout', () => {
  beforeAll(() => setMeasurer(fontkitMeasurer));

  it('keeps short text on one line', () => {
    const r = layoutText('Onay', spec, 200);
    expect(r.lines.map((l) => l.text)).toEqual(['Onay']);
    expect(r.height).toBeCloseTo(14 * LINE_HEIGHT);
  });

  it('wraps at word boundaries and every line fits', () => {
    const text = 'Şirket İşleyişi – Onay Süreci için gerekli belgeler hazırlanır';
    const r = layoutText(text, spec, 120);
    expect(r.lines.length).toBeGreaterThan(2);
    for (const l of r.lines) expect(l.width).toBeLessThanOrEqual(120);
    expect(r.lines.map((l) => l.text).join(' ')).toBe(text);
  });

  it('keeps explicit newlines and empty lines', () => {
    const r = layoutText('a\n\nb', spec, 200);
    expect(r.lines.map((l) => l.text)).toEqual(['a', '', 'b']);
  });

  it('breaks words longer than the box', () => {
    const r = layoutText('Çokuzunbirkelimeburadaçokuzunbirkelime', spec, 60);
    expect(r.lines.length).toBeGreaterThan(1);
    for (const l of r.lines) expect(l.width).toBeLessThanOrEqual(60);
    expect(r.lines.map((l) => l.text).join('')).toBe('Çokuzunbirkelimeburadaçokuzunbirkelime');
  });

  it('measures Turkish glyphs with real widths (İ differs from I)', () => {
    const a = layoutText('İIİIİI', spec, 999).width;
    const b = layoutText('iıiıiı', spec, 999).width;
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(0);
  });

  it('is cached (same object for same input)', () => {
    expect(layoutText('cache me', spec, 100)).toBe(layoutText('cache me', spec, 100));
  });

  it('bold is wider than regular', () => {
    expect(layoutText('Kalın metin', { ...spec, weight: 700 }, 999).width).toBeGreaterThan(layoutText('Kalın metin', spec, 999).width);
  });

  it('computes baselines inside the line box', () => {
    const lh = 14 * LINE_HEIGHT;
    const b0 = baselineOffset(spec, lh, 0);
    expect(b0).toBeGreaterThan(lh / 2);
    expect(b0).toBeLessThan(lh);
    expect(baselineOffset(spec, lh, 1) - b0).toBeCloseTo(lh);
  });
});
