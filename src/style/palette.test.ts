import { describe, expect, it } from 'vitest';
import { contrast, parseHex } from './color';
import { autoTextColor, HUES, PALETTE, resolveColor, ROLES, type ThemeName } from './palette';
import { tokens } from './tokens';

const THEMES: ThemeName[] = ['light', 'dark'];
const AA = 4.5;

describe('diagram palette', () => {
  it('has 10 hue families with 4 roles in both themes', () => {
    expect(HUES).toHaveLength(10);
    for (const th of THEMES) for (const h of HUES) for (const r of ROLES) expect(() => parseHex(PALETTE[th][h][r])).not.toThrow();
  });

  for (const th of THEMES) {
    for (const h of HUES) {
      it(`${th}/${h}: text on fill and on bg meets WCAG AA`, () => {
        const p = PALETTE[th][h];
        expect(contrast(p.text, p.fill)).toBeGreaterThanOrEqual(AA);
        expect(contrast(p.text, p.bg)).toBeGreaterThanOrEqual(AA);
      });
      it(`${th}/${h}: auto text on the solid fill meets WCAG AA`, () => {
        const canvas = tokens[th].canvasBg;
        const txt = autoTextColor(h, 'solid', th, canvas);
        expect(contrast(txt, PALETTE[th][h].stroke)).toBeGreaterThanOrEqual(AA);
      });
      it(`${th}/${h}: auto text for outline/transparent styles is readable on the canvas`, () => {
        const canvas = tokens[th].canvasBg;
        for (const style of ['outline', 'transparent'] as const) {
          expect(contrast(autoTextColor(h, style, th, canvas), canvas)).toBeGreaterThanOrEqual(AA);
        }
      });
    }
  }

  it('contains no neon / pure RGB colors', () => {
    for (const th of THEMES)
      for (const h of HUES)
        for (const r of ROLES) {
          const [R, G, B] = parseHex(PALETTE[th][h][r]);
          const max = Math.max(R, G, B) / 255;
          const min = Math.min(R, G, B) / 255;
          // Soft palette: chroma (max-min of RGB) stays well below neon territory; tints are even calmer.
          expect(max - min, `${th}.${h}.${r}`).toBeLessThanOrEqual(r === 'stroke' ? 0.55 : 0.3);
        }
  });

  it('resolves tokens and passes raw hex through', () => {
    expect(resolveColor('blue.fill', 'light')).toBe(PALETTE.light.blue.fill);
    expect(resolveColor('blue.fill', 'dark')).toBe(PALETTE.dark.blue.fill);
    expect(resolveColor('#123456', 'light')).toBe('#123456');
    expect(() => resolveColor('nope.fill', 'light')).toThrow();
  });
});

describe('chrome tokens', () => {
  it('body text has AA contrast on the surfaces in both themes', () => {
    for (const th of THEMES) {
      const c = tokens[th];
      for (const bg of [c.appBg, c.surface, c.canvasBg]) expect(contrast(c.text, bg)).toBeGreaterThanOrEqual(7);
      expect(contrast(c.textMuted, c.surface)).toBeGreaterThanOrEqual(AA);
      expect(contrast(c.textOnAccent, c.accent)).toBeGreaterThanOrEqual(AA);
    }
  });
});
