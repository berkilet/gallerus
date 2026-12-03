/**
 * Supplies TTF bytes for export (embedded as @font-face for PNG/JPG and registered with jsPDF for PDF).
 * The app loader fetches the bundled assets; tests install a file-system loader.
 */
import { FONT_FAMILIES, type FontKey, type FontWeight } from '../text/fonts';

export type FontLoader = (font: FontKey, weight: FontWeight, italic?: boolean) => Promise<Uint8Array>;

const cache = new Map<string, Promise<Uint8Array>>();

let loader: FontLoader = async (font, weight, italic) => {
  const url = italic ? FONT_FAMILIES[font].ttfItalic?.[weight] : FONT_FAMILIES[font].ttf[weight];
  if (!url) throw new Error(`No TTF for ${font} ${weight}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Font fetch failed: ${url}`);
  return new Uint8Array(await res.arrayBuffer());
};

export function setFontLoader(l: FontLoader): void {
  loader = l;
  cache.clear();
}

export function loadFont(font: FontKey, weight: FontWeight, italic = false): Promise<Uint8Array> {
  const key = `${font}-${weight}${italic ? 'i' : ''}`;
  let p = cache.get(key);
  if (!p) {
    p = loader(font, weight, italic);
    cache.set(key, p);
  }
  return p;
}

export function toBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin);
}
