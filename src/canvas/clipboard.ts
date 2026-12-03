/**
 * In-app clipboard for elements and styles (shared across tabs; one window, one process).
 * The system clipboard never gets the element data: Ctrl+C puts a picture there instead (PANO.md), so all that is
 * remembered about it is a fingerprint of the picture this app wrote, to recognise it on paste.
 */
import type { Element, ElementStyle } from '../model/types';

/** Marker of the element JSON that older versions put on the system clipboard. */
const LEGACY_MARKER = 'taslak/elements';

/** Size and a coarse colour sample of an image: enough to recognise our own picture after the system re-encodes it. */
export interface ImageSig {
  w: number;
  h: number;
  /** RGB of a small downscaled copy, composited over white. */
  sample: number[];
}

let elements: Element[] = [];
let style: ElementStyle | null = null;
let pasteCount = 0;
/** Fingerprint of the picture this app last put on the system clipboard (null until known / after a failure). */
let ownImage: Promise<ImageSig | null> | null = null;
/** True while that picture is still being made/written: the system clipboard still holds older content. */
let writing = false;
let writeSeq = 0;

export function copyElements(els: Element[]): void {
  elements = structuredClone(els);
  pasteCount = 0;
}

export function hasElements(): boolean {
  return elements.length > 0;
}

/** Records a picture write in progress: `done` settles when it is on the clipboard (or failed), `sig` is its fingerprint. */
export function trackImageWrite(done: Promise<unknown>, sig: Promise<ImageSig | null>): void {
  const seq = ++writeSeq;
  writing = true;
  ownImage = sig.catch(() => null);
  const finish = () => {
    if (seq === writeSeq) writing = false;
  };
  done.then(finish, () => {
    finish();
    if (seq === writeSeq) ownImage = null;
  });
}

export function ownImageSig(): Promise<ImageSig | null> | null {
  return ownImage;
}

/** Same picture? Exact size, colours within a small tolerance (colour management, re-encoding). Pure. */
export function sameImage(a: ImageSig | null | undefined, b: ImageSig | null | undefined, tolerance = 8): boolean {
  if (!a || !b || a.w !== b.w || a.h !== b.h || a.sample.length !== b.sample.length) return false;
  return a.sample.every((v, i) => Math.abs(v - b.sample[i]!) <= tolerance);
}

/** True when `text` is element JSON written by an older version (never pasted as text). */
export function isLegacyElementsText(text: string): boolean {
  if (!text.trimStart().startsWith('{')) return false;
  try {
    return JSON.parse(text)?.type === LEGACY_MARKER;
  } catch {
    return false;
  }
}

export type PasteSource = 'text' | 'elements' | 'none';

/**
 * What a paste should insert (PANO.md 3.4). Pure.
 * - text on the clipboard is always foreign and newer (the app's own copy never writes text) — except legacy JSON;
 * - while our picture is still being written, the clipboard holds older content: our elements;
 * - only our own picture: our elements; a foreign picture: nothing;
 * - empty / unreadable clipboard: our elements.
 */
export function pasteSource(input: { text: string; image: 'none' | 'own' | 'foreign'; writing: boolean }): PasteSource {
  if (input.writing) return 'elements';
  if (input.text.trim() && !isLegacyElementsText(input.text)) return 'text';
  if (input.image === 'foreign') return 'none';
  return 'elements';
}

export function isWritingImage(): boolean {
  return writing;
}

/** The elements to paste and the offset for this paste (16 px more each time). */
export function readElements(): { elements: Element[]; offset: number } {
  pasteCount++;
  return { elements: structuredClone(elements), offset: 16 * pasteCount };
}

export function copyStyle(s: ElementStyle): void {
  style = structuredClone(s);
}

export function readStyle(): ElementStyle | null {
  return style ? structuredClone(style) : null;
}
