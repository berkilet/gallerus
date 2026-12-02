/** Test-only: jsdom has no layout engine, so svg2pdf gets fontkit-backed measurement and real font files. */
import { readFileSync } from 'node:fs';
import type { FontKey, FontWeight } from '../text/fonts';
import { setMeasurer } from '../text/layout';
import { fontkitMeasurer, fontPath } from '../text/testMeasurer';
import { setFontLoader } from './fontData';

const FAMILY: Record<string, FontKey> = { Inter: 'inter', 'Source Serif 4': 'serif', 'JetBrains Mono': 'mono', Caveat: 'hand' };

/** jsdom has no layout engine: give svg2pdf a fontkit-backed getBBox / canvas measureText. */
export function polyfillTextMeasurement() {
  const measure = (text: string, family: string, size: number, weight: number) =>
    fontkitMeasurer(text, { font: FAMILY[family.replace(/["']/g, '').split(',')[0]!.trim()] ?? 'inter', size, weight: (weight >= 600 ? 700 : weight >= 500 ? 500 : 400) as FontWeight });
  const weightOf = (w: string | null) => (w === 'bold' ? 700 : w === 'normal' || !w ? 400 : Number(w));
  (SVGElement.prototype as unknown as { getBBox: () => DOMRect }).getBBox = function (this: SVGElement) {
    const size = parseFloat(this.getAttribute('font-size') ?? '16');
    const width = measure(this.textContent ?? '', this.getAttribute('font-family') ?? 'Inter', size, weightOf(this.getAttribute('font-weight')));
    return { x: 0, y: 0, width, height: size } as DOMRect;
  };
  HTMLCanvasElement.prototype.getContext = function () {
    return {
      font: '16px Inter',
      measureText(this: { font: string }, text: string) {
        const m = /(\d+|bold|normal)?\s*([\d.]+)px\s+(.+)$/.exec(this.font);
        return { width: measure(text, m?.[3] ?? 'Inter', Number(m?.[2] ?? 16), weightOf(m?.[1] ?? null)) };
      },
    };
  } as unknown as typeof HTMLCanvasElement.prototype.getContext;
}

export function setupExportEnv(): void {
  polyfillTextMeasurement();
  setMeasurer(fontkitMeasurer);
  setFontLoader(async (font, weight, italic) => new Uint8Array(readFileSync(fontPath(font, weight, italic))));
}
