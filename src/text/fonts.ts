/**
 * FontRegistry: the bundled font families (SPEC 6.2).
 * - Screen: WOFF2 via @fontsource (latin + latin-ext so Turkish glyphs are covered), imported in styles/fonts.css.
 * - PDF: the same families as TTF files (embedded by jsPDF in Phase 1).
 * TextLayout must `await ensureFontsReady()` before measuring.
 */
import interRegular from '../assets/fonts/Inter_400Regular.ttf?url';
import interMedium from '../assets/fonts/Inter_500Medium.ttf?url';
import interBold from '../assets/fonts/Inter_700Bold.ttf?url';
import serifRegular from '../assets/fonts/SourceSerif4_400Regular.ttf?url';
import serifBold from '../assets/fonts/SourceSerif4_700Bold.ttf?url';
import monoRegular from '../assets/fonts/JetBrainsMono_400Regular.ttf?url';
import monoBold from '../assets/fonts/JetBrainsMono_700Bold.ttf?url';
import caveatRegular from '../assets/fonts/Caveat_400Regular.ttf?url';
import caveatBold from '../assets/fonts/Caveat_700Bold.ttf?url';
import interItalic from '../assets/fonts/Inter_400Regular_Italic.ttf?url';
import interBoldItalic from '../assets/fonts/Inter_700Bold_Italic.ttf?url';

export type FontKey = 'inter' | 'serif' | 'mono' | 'hand';
export type FontWeight = 400 | 500 | 700;

export interface FontFamilyDef {
  key: FontKey;
  /** CSS font-family name. */
  css: string;
  /** TTF URLs by weight (used for PDF embedding). */
  ttf: Partial<Record<FontWeight, string>>;
  /** Italic TTFs by weight (only Inter: card rich text). */
  ttfItalic?: Partial<Record<FontWeight, string>>;
}

export const FONT_FAMILIES: Record<FontKey, FontFamilyDef> = {
  inter: { key: 'inter', css: 'Inter', ttf: { 400: interRegular, 500: interMedium, 700: interBold }, ttfItalic: { 400: interItalic, 700: interBoldItalic } },
  serif: { key: 'serif', css: 'Source Serif 4', ttf: { 400: serifRegular, 700: serifBold } },
  mono: { key: 'mono', css: 'JetBrains Mono', ttf: { 400: monoRegular, 700: monoBold } },
  hand: { key: 'hand', css: 'Caveat', ttf: { 400: caveatRegular, 700: caveatBold } },
};

/** Turkish-specific characters; loading them forces the latin-ext subset to be fetched. */
export const TURKISH_SAMPLE = 'çÇğĞıİöÖşŞüÜ';

let ready: Promise<void> | null = null;

/** Loads every bundled family/weight (including Turkish glyph subsets) and waits for `document.fonts.ready`. */
export function ensureFontsReady(): Promise<void> {
  if (ready) return ready;
  ready = (async () => {
    if (typeof document === 'undefined' || !document.fonts) return;
    const jobs: Promise<unknown>[] = [];
    for (const fam of Object.values(FONT_FAMILIES)) {
      for (const w of Object.keys(fam.ttf)) jobs.push(document.fonts.load(`${w} 16px "${fam.css}"`, 'Aa' + TURKISH_SAMPLE));
      for (const w of Object.keys(fam.ttfItalic ?? {})) jobs.push(document.fonts.load(`italic ${w} 16px "${fam.css}"`, 'Aa' + TURKISH_SAMPLE));
    }
    await Promise.allSettled(jobs);
    await document.fonts.ready;
  })();
  return ready;
}

/** Vertical metrics (hhea ascent/descent divided by unitsPerEm), measured from the bundled TTFs. */
export const FONT_METRICS: Record<FontKey, { ascent: number; descent: number }> = {
  inter: { ascent: 1984 / 2048, descent: 494 / 2048 },
  serif: { ascent: 1.036, descent: 0.335 },
  mono: { ascent: 1.02, descent: 0.3 },
  hand: { ascent: 0.96, descent: 0.3 },
};

/** Maps a requested weight to one that is actually bundled (only Inter ships 500, italics only 400/700). */
export function effectiveWeight(font: FontKey, weight: FontWeight, italic = false): FontWeight {
  const table = italic ? (FONT_FAMILIES[font].ttfItalic ?? {}) : FONT_FAMILIES[font].ttf;
  if (table[weight]) return weight;
  return weight >= 600 ? 700 : 400;
}

/** Italic is only bundled for Inter; other families render upright. */
export function hasItalic(font: FontKey): boolean {
  return !!FONT_FAMILIES[font].ttfItalic;
}
