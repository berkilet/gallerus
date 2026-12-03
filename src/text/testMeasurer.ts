/** fontkit-based measurer for Node tests (same TTFs the PDF embeds). Not imported by app code. */
import { join } from 'node:path';
import * as fontkit from 'fontkit';
import type { FontKey, FontWeight } from './fonts';
import type { Measurer } from './layout';

const FILES: Record<FontKey, Partial<Record<FontWeight, string>>> = {
  inter: { 400: 'Inter_400Regular.ttf', 500: 'Inter_500Medium.ttf', 700: 'Inter_700Bold.ttf' },
  serif: { 400: 'SourceSerif4_400Regular.ttf', 700: 'SourceSerif4_700Bold.ttf' },
  mono: { 400: 'JetBrainsMono_400Regular.ttf', 700: 'JetBrainsMono_700Bold.ttf' },
  hand: { 400: 'Caveat_400Regular.ttf', 700: 'Caveat_700Bold.ttf' },
};

const ITALIC: Partial<Record<FontWeight, string>> = { 400: 'Inter_400Regular_Italic.ttf', 700: 'Inter_700Bold_Italic.ttf' };

export function fontPath(font: FontKey, weight: FontWeight, italic = false): string {
  if (italic && font === 'inter') return join(__dirname, '../assets/fonts', ITALIC[weight] ?? ITALIC[400]!);
  return join(__dirname, '../assets/fonts', FILES[font][weight] ?? FILES[font][400]!);
}

const fonts = new Map<string, fontkit.Font>();

export const fontkitMeasurer: Measurer = (text, spec) => {
  const p = fontPath(spec.font, spec.weight, !!spec.italic);
  let f = fonts.get(p);
  if (!f) {
    f = fontkit.openSync(p) as fontkit.Font;
    fonts.set(p, f);
  }
  return (f.layout(text).advanceWidth * spec.size) / f.unitsPerEm;
};
