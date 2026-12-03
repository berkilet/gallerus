/**
 * SVG → vector PDF with jsPDF + svg2pdf.js (SPEC 9). The bundled TTFs are embedded so text stays selectable and
 * Turkish characters are correct.
 */
import { jsPDF } from 'jspdf';
import { svg2pdf } from 'svg2pdf.js';
import type { TaslakDocument } from '../model/types';
import { FONT_FAMILIES } from '../text/fonts';
import { loadFont, toBase64 } from './fontData';
import { buildSvg, type SvgExportOptions, type UsedFont } from './svg';

export type PageSize = 'fit' | 'a4' | 'a3';
export type Orientation = 'portrait' | 'landscape';

export interface PdfOptions extends SvgExportOptions {
  page: PageSize;
  orientation: Orientation;
}

/** 1 CSS px = 0.75 pt, so "fit" pages have the physical size of the drawing at 96 dpi. */
export const PX_TO_PT = 0.75;
const PAGE_PT: Record<Exclude<PageSize, 'fit'>, [number, number]> = { a4: [595.28, 841.89], a3: [841.89, 1190.55] };
const PAGE_MARGIN_PT = 28;

async function registerFonts(pdf: jsPDF, fonts: UsedFont[]): Promise<void> {
  for (const { font, weight, italic } of fonts) {
    const file = `${font}-${weight}${italic ? '-italic' : ''}.ttf`;
    pdf.addFileToVFS(file, toBase64(await loadFont(font, weight, italic)));
    // jsPDF turns (style, weight) into the key svg2pdf looks up: normal / bold / 500normal / italic / bolditalic.
    pdf.addFont(file, FONT_FAMILIES[font].css, italic ? 'italic' : 'normal', weight);
  }
}

export interface PdfLayout {
  pageW: number;
  pageH: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Page size and placement (scaled to fit, centred) for the drawing. */
export function pdfLayout(widthPx: number, heightPx: number, page: PageSize, orientation: Orientation): PdfLayout {
  const w = widthPx * PX_TO_PT;
  const h = heightPx * PX_TO_PT;
  if (page === 'fit') return { pageW: w, pageH: h, x: 0, y: 0, w, h };
  let [pw, ph] = PAGE_PT[page];
  if (orientation === 'landscape') [pw, ph] = [ph, pw];
  const s = Math.min(1, (pw - 2 * PAGE_MARGIN_PT) / w, (ph - 2 * PAGE_MARGIN_PT) / h);
  return { pageW: pw, pageH: ph, x: (pw - w * s) / 2, y: (ph - h * s) / 2, w: w * s, h: h * s };
}

export async function renderPdf(doc: TaslakDocument, opts: PdfOptions): Promise<Uint8Array | null> {
  return renderPdfPages(doc, opts, [opts.ids]);
}

/** One page per id set (undefined = the whole document); empty sets are skipped. */
export async function renderPdfPages(doc: TaslakDocument, opts: PdfOptions, pages: (string[] | undefined)[]): Promise<Uint8Array | null> {
  const outs = pages.map((ids) => buildSvg(doc, { ...opts, ids })).filter((o): o is NonNullable<typeof o> => !!o);
  if (!outs.length) return null;
  let pdf: jsPDF | null = null;
  const registered = new Set<string>();
  for (const out of outs) {
    const L = pdfLayout(out.width, out.height, opts.page, opts.orientation);
    const orientation = L.pageW > L.pageH ? 'landscape' : 'portrait';
    if (!pdf) pdf = new jsPDF({ unit: 'pt', format: [L.pageW, L.pageH], orientation, compress: true, putOnlyUsedFonts: true });
    else pdf.addPage([L.pageW, L.pageH], orientation);
    const fresh = out.fonts.filter((f) => !registered.has(`${f.font}-${f.weight}-${f.italic}`));
    fresh.forEach((f) => registered.add(`${f.font}-${f.weight}-${f.italic}`));
    await registerFonts(pdf, fresh);
    const el = new DOMParser().parseFromString(out.svg, 'image/svg+xml').documentElement as unknown as SVGElement;
    await svg2pdf(el as unknown as Element, pdf, { x: L.x, y: L.y, width: L.w, height: L.h });
  }
  pdf!.setProperties({ title: 'Diyagram Oluşturucu', creator: 'Diyagram Oluşturucu' });
  return new Uint8Array(pdf!.output('arraybuffer'));
}
