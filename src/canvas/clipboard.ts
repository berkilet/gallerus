/** In-app clipboard for elements and styles (shared across tabs), mirrored to the system clipboard as JSON. */
import type { Element, ElementStyle } from '../model/types';

const MARKER = 'taslak/elements';
let elements: Element[] = [];
let style: ElementStyle | null = null;
let pasteCount = 0;
/** Whether the last copy also reached the system clipboard (then a different system text is a newer copy). */
let mirrored = false;

export function copyElements(els: Element[]): void {
  elements = structuredClone(els);
  pasteCount = 0;
  mirrored = false;
  try {
    void navigator.clipboard
      ?.writeText(JSON.stringify({ type: MARKER, elements }))
      .then(() => (mirrored = true))
      .catch(() => undefined);
  } catch {
    /* system clipboard is optional */
  }
}

/** True when `text` is Taslak's own element JSON. */
export function isElementsText(text: string): boolean {
  try {
    return JSON.parse(text)?.type === MARKER;
  } catch {
    return false;
  }
}

/**
 * Returns the elements to paste and the offset for this paste (16px more each time). `systemText` is the text of
 * the paste event; when it holds elements copied in another window/tab, those win over the in-app copy.
 */
export function readElements(systemText?: string | null): { elements: Element[]; offset: number } {
  if (systemText) {
    try {
      const data = JSON.parse(systemText);
      if (data?.type === MARKER && Array.isArray(data.elements) && JSON.stringify(data.elements) !== JSON.stringify(elements)) {
        elements = data.elements;
        pasteCount = 0;
      }
    } catch {
      /* not ours */
    }
  }
  pasteCount++;
  return { elements: structuredClone(elements), offset: 16 * pasteCount };
}

/**
 * Whether pasted foreign `text` is newer than the in-app element copy: yes when nothing was copied in the app, or
 * the app's copy reached the system clipboard (so the system clipboard changed since).
 */
export function preferSystemText(text: string): boolean {
  return !!text.trim() && !isElementsText(text) && (elements.length === 0 || mirrored);
}

export function copyStyle(s: ElementStyle): void {
  style = structuredClone(s);
}

export function readStyle(): ElementStyle | null {
  return style ? structuredClone(style) : null;
}
