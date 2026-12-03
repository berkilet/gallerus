/**
 * Model → standalone SVG string (SPEC 9). Every export format starts here. Uses the same <ElementSvg> as the
 * screen. No foreignObject.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { sortedElements } from '../model/document';
import { unionRects } from '../model/geometry';
import { boundsOf } from '../connectors/route';
import { drawnRoute, junctionDots } from '../connectors/overlap';
import { ConnectorSvg } from '../connectors/ConnectorSvg';
import type { Element, Rect, TaslakDocument } from '../model/types';
import { ElementSvg } from '../shapes/ElementSvg';
import type { ThemeName } from '../style/palette';
import { tokens } from '../style/tokens';
import { luminance } from '../style/color';
import { FONT_FAMILIES, effectiveWeight, hasItalic, type FontKey, type FontWeight } from '../text/fonts';
import { loadFont, toBase64 } from './fontData';

export type ExportBackground = 'transparent' | 'white' | 'theme' | `#${string}`;

export interface SvgExportOptions {
  theme: ThemeName;
  /** Only these elements (selection / frame); all when omitted. */
  ids?: string[];
  margin: number;
  background: ExportBackground;
  grid: boolean;
}

export interface SvgExport {
  svg: string;
  width: number;
  height: number;
  /** Fonts (family + weight + style) actually used by the exported text. */
  fonts: UsedFont[];
}

const DOT_GAP = 24;
/** Extra space so strokes and shadows at the edge are not clipped. */
const BLEED = 4;

export function exportElements(doc: TaslakDocument, ids?: string[]): Element[] {
  const all = sortedElements(doc);
  if (!ids) return all;
  const set = new Set(ids);
  return all.filter((e) => set.has(e.id));
}

function countChildren(doc: TaslakDocument, id: string): number {
  let n = 0;
  for (const e of Object.values(doc.elements)) if (e.parentId === id) n++;
  return n;
}

/** Caps and labels extend a little beyond a connector's route. */
const CONNECTOR_BLEED = 12;

export function contentBounds(els: Element[], doc: TaslakDocument): Rect | null {
  return unionRects(
    els.map((e) => {
      const b = boundsOf(e, doc);
      return e.type === 'connector' ? { x: b.x - CONNECTOR_BLEED, y: b.y - CONNECTOR_BLEED, w: b.w + 2 * CONNECTOR_BLEED, h: b.h + 2 * CONNECTOR_BLEED } : b;
    }),
  );
}

export function backgroundColor(bg: ExportBackground, theme: ThemeName): string | null {
  if (bg === 'transparent') return null;
  if (bg === 'white') return '#FFFFFF';
  if (bg === 'theme') return tokens[theme].canvasBg;
  return bg;
}

/**
 * Element colours for an export: they follow the background, not the app theme, so a dark-theme user
 * exporting on white (or transparent, usually pasted on white) gets readable light-palette colours.
 */
export function exportTheme(bg: ExportBackground, appTheme: ThemeName): ThemeName {
  if (bg === 'theme') return appTheme;
  const c = backgroundColor(bg, appTheme);
  return c && luminance(c) < 0.18 ? 'dark' : 'light';
}

export interface UsedFont {
  font: FontKey;
  weight: FontWeight;
  italic?: boolean;
}

const FAMILY_KEY = new Map(Object.values(FONT_FAMILIES).map((f) => [f.css, f.key]));

/**
 * Fonts actually used by the rendered SVG (family + weight of every <text>). Components may draw text at other
 * weights than their style says (button labels, card titles…), so the markup — not the model — is the source.
 */
export function usedFonts(svgMarkup: string): UsedFont[] {
  const seen = new Map<string, UsedFont>();
  for (const m of svgMarkup.matchAll(/<text\b([^>]*)>/g)) {
    const attrs = m[1]!;
    const font = FAMILY_KEY.get(/font-family="([^"]+)"/.exec(attrs)?.[1] ?? '');
    if (!font) continue;
    const italic = /font-style="italic"/.test(attrs) && hasItalic(font);
    const weight = effectiveWeight(font, Number(/font-weight="(\d+)"/.exec(attrs)?.[1] ?? 400) as FontWeight, italic);
    seen.set(`${font}-${weight}${italic ? 'i' : ''}`, italic ? { font, weight, italic } : { font, weight });
  }
  return [...seen.values()];
}

const r2 = (n: number) => Math.round(n * 100) / 100;

function GridDots({ box, color }: { box: Rect; color: string }) {
  const dots: React.ReactElement[] = [];
  const x0 = Math.ceil(box.x / DOT_GAP) * DOT_GAP;
  const y0 = Math.ceil(box.y / DOT_GAP) * DOT_GAP;
  for (let x = x0; x <= box.x + box.w; x += DOT_GAP)
    for (let y = y0; y <= box.y + box.h; y += DOT_GAP) dots.push(<circle key={`${x}:${y}`} cx={x} cy={y} r={0.8} fill={color} />);
  return <g>{dots}</g>;
}

function renderElement(doc: TaslakDocument, el: Element, theme: ThemeName) {
  return el.type === 'connector' ? (
    <ConnectorSvg key={el.id} conn={el} route={drawnRoute(el, doc)} dots={junctionDots(el, doc)} theme={theme} />
  ) : (
    <g key={el.id} transform={`translate(${r2(el.x)} ${r2(el.y)})${el.rotation ? ` rotate(${r2(el.rotation)} ${r2(el.w / 2)} ${r2(el.h / 2)})` : ''}`}>
      <ElementSvg el={el} theme={theme} childCount={el.type === 'shape' && el.shape === 'column' ? countChildren(doc, el.id) : undefined} />
    </g>
  );
}

/** Markup of some elements (no <svg> root) — lets the export preview render a large page in slices. */
export function elementsMarkup(doc: TaslakDocument, els: Element[], theme: ThemeName): string {
  return renderToStaticMarkup(<>{els.map((el) => renderElement(doc, el, theme))}</>);
}

/** The exported area (content bounds + margin + bleed) in document units, without rendering anything. */
export function exportBox(bounds: Rect, margin: number): Rect {
  const m = margin + BLEED;
  return { x: Math.floor(bounds.x - m), y: Math.floor(bounds.y - m), w: Math.ceil(bounds.w + 2 * m), h: Math.ceil(bounds.h + 2 * m) };
}

/** Builds the SVG. `fontCss` (optional) is injected as a <style> block — used by the raster path. */
export function buildSvg(doc: TaslakDocument, opts: SvgExportOptions, fontCss = ''): SvgExport | null {
  const els = exportElements(doc, opts.ids);
  const b = contentBounds(els, doc);
  if (!b) return null;
  const box = exportBox(b, opts.margin);
  const bg = backgroundColor(opts.background, opts.theme);
  const body = renderToStaticMarkup(
    <>
      {bg && <rect x={box.x} y={box.y} width={box.w} height={box.h} fill={bg} />}
      {opts.grid && <GridDots box={box} color={tokens[opts.theme].canvasDot} />}
      {els.map((el) => renderElement(doc, el, opts.theme))}
    </>,
  );
  const style = fontCss ? `<defs><style>${fontCss}</style></defs>` : '';
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="${box.w}" height="${box.h}" ` +
    `viewBox="${box.x} ${box.y} ${box.w} ${box.h}">${style}${body}</svg>`;
  return { svg, width: box.w, height: box.h, fonts: usedFonts(body) };
}

/** Adds a font <style> block to a built SVG (saves rendering the elements a second time). */
export function injectFontCss(svg: string, fontCss: string): string {
  if (!fontCss) return svg;
  const end = svg.indexOf('>');
  return `${svg.slice(0, end + 1)}<defs><style>${fontCss}</style></defs>${svg.slice(end + 1)}`;
}

/** @font-face rules with base64 TTF data so an SVG <img> renders with the exact app fonts. */
export async function fontFaceCss(fonts: UsedFont[]): Promise<string> {
  const rules = await Promise.all(
    fonts.map(async ({ font, weight, italic }) => {
      const b64 = toBase64(await loadFont(font, weight, italic));
      return `@font-face{font-family:"${FONT_FAMILIES[font].css}";font-weight:${weight};font-style:${italic ? 'italic' : 'normal'};src:url(data:font/ttf;base64,${b64}) format("truetype");}`;
    }),
  );
  return rules.join('');
}

/** Standalone .svg file: the fonts are embedded so the file looks the same on machines without them. */
export async function renderSvgFile(doc: TaslakDocument, opts: SvgExportOptions): Promise<string | null> {
  const probe = buildSvg(doc, opts);
  if (!probe) return null;
  const out = buildSvg(doc, opts, await fontFaceCss(probe.fonts))!;
  return `<?xml version="1.0" encoding="UTF-8"?>\n${out.svg}`;
}
