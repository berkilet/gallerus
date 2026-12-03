/** SVG → PNG/JPG via an <img> drawn on a scaled canvas (SPEC 9). Browser only. */
import { backgroundColor, buildSvg, fontFaceCss, injectFontCss, type SvgExportOptions } from './svg';
import type { TaslakDocument } from '../model/types';
import { dpiForScale, withPhys } from './png';

export type RasterFormat = 'png' | 'jpg';

export interface RasterOptions extends SvgExportOptions {
  format: RasterFormat;
  scale: number;
}

export const JPG_QUALITY = 0.92;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('SVG image could not be loaded'));
    img.src = src;
  });
}

export async function renderRaster(doc: TaslakDocument, opts: RasterOptions): Promise<Uint8Array | null> {
  // One render of the elements; the fonts they use are added afterwards.
  const out = buildSvg(doc, opts);
  if (!out) return null;
  const svg = injectFontCss(out.svg, await fontFaceCss(out.fonts));
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = await loadImage(url);
    // Give the embedded fonts one frame to settle inside the SVG document before drawing.
    await img.decode().catch(() => undefined);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(out.width * opts.scale);
    canvas.height = Math.round(out.height * opts.scale);
    const ctx = canvas.getContext('2d')!;
    if (opts.format === 'jpg') {
      // JPG has no alpha: transparent areas take the chosen background (white when "transparent" was picked).
      ctx.fillStyle = backgroundColor(opts.background, opts.theme) ?? '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) =>
      canvas.toBlob(res, opts.format === 'jpg' ? 'image/jpeg' : 'image/png', opts.format === 'jpg' ? JPG_QUALITY : undefined),
    );
    if (!blob) throw new Error('Canvas encoding failed');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    // Density matching the scale: a 2x image opens/pastes at its on-screen size, just sharper.
    return opts.format === 'png' ? withPhys(bytes, dpiForScale(opts.scale)) : bytes;
  } finally {
    URL.revokeObjectURL(url);
  }
}
