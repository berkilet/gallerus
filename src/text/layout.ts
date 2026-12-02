/**
 * TextLayout — the single text measurement / line-breaking engine (SPEC 3.3).
 * Screen and export both draw the lines computed here, so they wrap identically.
 * In the app the measurer is a canvas `measureText` with the loaded fonts (install after `ensureFontsReady()`);
 * tests install a fontkit-based measurer.
 */
import { FONT_FAMILIES, FONT_METRICS, effectiveWeight, type FontKey, type FontWeight } from './fonts';

export const LINE_HEIGHT = 1.4;

export interface FontSpec {
  font: FontKey;
  size: number;
  weight: FontWeight;
}

export type Measurer = (text: string, spec: FontSpec) => number;

export interface TextLine {
  text: string;
  width: number;
}

export interface TextLayoutResult {
  lines: TextLine[];
  lineHeight: number;
  /** Total block height (lines × lineHeight). */
  height: number;
  /** Widest line. */
  width: number;
}

/** Rough fallback used only before a real measurer is installed. */
const approximate: Measurer = (text, spec) => text.length * spec.size * 0.55;

let measurer: Measurer = approximate;
const cache = new Map<string, TextLayoutResult>();
const CACHE_LIMIT = 4000;

export function setMeasurer(m: Measurer): void {
  measurer = m;
  cache.clear();
}

export function cssFont(spec: FontSpec): string {
  return `${effectiveWeight(spec.font, spec.weight)} ${spec.size}px "${FONT_FAMILIES[spec.font].css}"`;
}

/** Canvas-based measurer; fonts must already be loaded. */
export function createCanvasMeasurer(): Measurer {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const widths = new Map<string, number>();
  return (text, spec) => {
    const font = cssFont(spec);
    const key = font + '\u0000' + text;
    let w = widths.get(key);
    if (w === undefined) {
      ctx.font = font;
      w = ctx.measureText(text).width;
      if (widths.size > 20000) widths.clear();
      widths.set(key, w);
    }
    return w;
  };
}

function breakWord(word: string, spec: FontSpec, maxWidth: number): string[] {
  const parts: string[] = [];
  let cur = '';
  for (const ch of word) {
    if (cur && measurer(cur + ch, spec) > maxWidth) {
      parts.push(cur);
      cur = ch;
    } else cur += ch;
  }
  if (cur) parts.push(cur);
  return parts;
}

function wrapParagraph(para: string, spec: FontSpec, maxWidth: number, out: TextLine[]): void {
  if (para === '') {
    out.push({ text: '', width: 0 });
    return;
  }
  const tokens = para.split(/(\s+)/).filter((t) => t !== '');
  let line = '';
  const push = (s: string) => {
    const t = s.replace(/\s+$/, '');
    out.push({ text: t, width: measurer(t, spec) });
  };
  for (const tok of tokens) {
    const candidate = line + tok;
    if (measurer(candidate.replace(/\s+$/, ''), spec) <= maxWidth || line === '') {
      if (line === '' && /^\s+$/.test(tok)) {
        line = tok; // keep leading spaces
        continue;
      }
      if (line === '' || line.trim() === '') {
        if (measurer((line + tok).replace(/\s+$/, ''), spec) > maxWidth) {
          const pieces = breakWord(tok, spec, maxWidth);
          pieces.slice(0, -1).forEach(push);
          line = pieces[pieces.length - 1] ?? '';
          continue;
        }
      }
      line = candidate;
    } else {
      push(line);
      if (/^\s+$/.test(tok)) {
        line = '';
      } else if (measurer(tok, spec) > maxWidth) {
        const pieces = breakWord(tok, spec, maxWidth);
        pieces.slice(0, -1).forEach(push);
        line = pieces[pieces.length - 1] ?? '';
      } else line = tok;
    }
  }
  push(line);
}

/** Breaks `text` into lines that fit `maxWidth` (explicit newlines are kept). Cached. */
export function layoutText(text: string, spec: FontSpec, maxWidth: number): TextLayoutResult {
  const s: FontSpec = { ...spec, weight: effectiveWeight(spec.font, spec.weight) };
  const key = `${s.font}|${s.weight}|${s.size}|${Math.round(maxWidth * 100)}|${text}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const lines: TextLine[] = [];
  const width = Math.max(1, maxWidth);
  for (const para of text.split(/\r?\n/)) wrapParagraph(para, s, width, lines);
  const lineHeight = s.size * LINE_HEIGHT;
  const result: TextLayoutResult = {
    lines,
    lineHeight,
    height: text === '' ? 0 : lines.length * lineHeight,
    width: lines.reduce((m, l) => Math.max(m, l.width), 0),
  };
  if (cache.size >= CACHE_LIMIT) cache.clear();
  cache.set(key, result);
  return result;
}

/** Baseline y (relative to the block top) of line `i`, centring glyphs inside the line box. */
export function baselineOffset(spec: FontSpec, lineHeight: number, i: number): number {
  const m = FONT_METRICS[spec.font];
  const content = (m.ascent + m.descent) * spec.size;
  return i * lineHeight + (lineHeight - content) / 2 + m.ascent * spec.size;
}
