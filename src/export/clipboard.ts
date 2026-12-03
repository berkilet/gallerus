/** "Copy as image": selection (or the whole page) → PNG on the system clipboard (POLISH 2.2). */
import { backend } from '../host/platform';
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

async function writeImage(png: Uint8Array): Promise<void> {
  try {
    // Desktop: native clipboard with PNG + DIB formats and pixel density (see DECISIONS).
    return await backend.copyPng(png, dpiForScale(CLIPBOARD_RASTER.scale));
  } catch (e) {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.write || typeof ClipboardItem === 'undefined') throw e;
  }
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': new Blob([png as BlobPart], { type: 'image/png' }) })]);
}

/** Renders and copies; resolves false when there is nothing to copy. */
export async function copyImage(doc: TaslakDocument, selection: string[]): Promise<boolean> {
  await loadIcons();
  const png = await renderRaster(doc, { ...CLIPBOARD_RASTER, ids: clipboardIds(doc, selection) });
  if (!png) return false;
  await writeImage(png);
  return true;
}
