/** "Copy as image": selection (or the whole page) → PNG on the system clipboard (POLISH 2.2). */
import { backend, isTauri } from '../host/platform';
import { trackImageWrite, type ImageSig } from '../canvas/clipboard';
import { loadIcons } from '../icons/registry';
import type { TaslakDocument } from '../model/types';
import { withDescendants } from '../store/containers';
import { dpiForScale } from './png';
import { renderRaster, type RasterOptions } from './raster';

/**
 * Fixed "pastes well anywhere" settings, independent of the export dialog: 2x for sharp text,
 * a small margin, white background and light colours (documents and e-mails are white).
 */
export const CLIPBOARD_RASTER: Omit<RasterOptions, 'ids'> = {
  format: 'png',
  scale: 2,
  margin: 16,
  background: 'white',
  grid: false,
  theme: 'light',
};

/**
 * Ids to copy: the selection with its container contents and the connectors between them
 * (a connector comes along when every bound end is copied and at least one end is bound).
 * Empty selection → undefined (the whole page).
 */
export function clipboardIds(doc: TaslakDocument, selection: string[]): string[] | undefined {
  if (!selection.length) return undefined;
  const set = new Set(withDescendants(doc, selection));
  for (const e of Object.values(doc.elements)) {
    if (e.type !== 'connector' || set.has(e.id)) continue;
    const ends = [e.start.elementId, e.end.elementId].filter((x): x is string => !!x);
    if (ends.length && ends.every((id) => set.has(id))) set.add(e.id);
  }
  return [...set];
}

const SIG_SIZE = 12;

/** Fingerprint of a PNG/bitmap as the browser decodes it (see canvas/clipboard `sameImage`). */
export async function imageSignature(blob: Blob): Promise<ImageSig> {
  const bmp = await createImageBitmap(blob);
  try {
    const c = document.createElement('canvas');
    c.width = SIG_SIZE;
    c.height = SIG_SIZE;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, SIG_SIZE, SIG_SIZE);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, SIG_SIZE, SIG_SIZE);
    const px = ctx.getImageData(0, 0, SIG_SIZE, SIG_SIZE).data;
    const sample: number[] = [];
    for (let i = 0; i < px.length; i += 4) sample.push(px[i]!, px[i + 1]!, px[i + 2]!);
    return { w: bmp.width, h: bmp.height, sample };
  } finally {
    bmp.close();
  }
}

/** Nothing to draw: an empty selection on an empty page. */
function isEmpty(doc: TaslakDocument, ids: string[] | undefined): boolean {
  return ids ? ids.length === 0 : Object.keys(doc.elements).length === 0;
}

/**
 * Puts a picture of the selection (or the whole page) on the system clipboard. The write starts synchronously, so
 * it still counts as part of the key press / click (the browser path hands ClipboardItem a promise of the PNG);
 * rendering waits a tick so the key event finishes first. Resolves false when there is nothing to copy; rejects when
 * the picture could not be made or written. The picture's fingerprint is recorded so a paste can recognise it.
 */
export function copyImage(doc: TaslakDocument, selection: string[]): Promise<boolean> {
  const ids = clipboardIds(doc, selection);
  if (isEmpty(doc, ids)) return Promise.resolve(false);
  const png = (async () => {
    await new Promise((r) => setTimeout(r, 0));
    await loadIcons();
    const bytes = await renderRaster(doc, { ...CLIPBOARD_RASTER, ids });
    if (!bytes) throw new Error('Nothing rendered');
    return bytes;
  })();
  const blob = png.then((b) => new Blob([b as BlobPart], { type: 'image/png' }));
  let done: Promise<void>;
  if (isTauri()) {
    // Desktop: native clipboard with PNG + DIB formats and pixel density (see DECISIONS).
    done = png.then((b) => backend.copyPng(b, dpiForScale(CLIPBOARD_RASTER.scale)));
  } else if (typeof navigator !== 'undefined' && navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
    done = navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  } else {
    done = Promise.reject(new Error('No clipboard'));
  }
  trackImageWrite(done, blob.then(imageSignature));
  return done.then(() => true);
}
