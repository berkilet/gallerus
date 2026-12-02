/** In-app clipboard for elements and styles (shared across tabs), mirrored to the system clipboard as JSON. */
import type { Element, ElementStyle } from '../model/types';

const MARKER = 'taslak/elements';
let elements: Element[] = [];
let style: ElementStyle | null = null;
let pasteCount = 0;

export function copyElements(els: Element[]): void {
  elements = structuredClone(els);
  pasteCount = 0;
  try {
    void navigator.clipboard?.writeText(JSON.stringify({ type: MARKER, elements })).catch(() => undefined);
  } catch {
    /* system clipboard is optional */
  }
}

/** Returns the clipboard contents and the offset for this paste (16px more each time). */
export async function readElements(): Promise<{ elements: Element[]; offset: number }> {
  try {
    const text = await navigator.clipboard?.readText();
    if (text) {
      const data = JSON.parse(text);
      if (data?.type === MARKER && Array.isArray(data.elements) && JSON.stringify(data.elements) !== JSON.stringify(elements)) {
        elements = data.elements;
        pasteCount = 0;
      }
    }
  } catch {
    /* ignore */
  }
  pasteCount++;
  return { elements: structuredClone(elements), offset: 16 * pasteCount };
}

export function copyStyle(s: ElementStyle): void {
  style = structuredClone(s);
}

export function readStyle(): ElementStyle | null {
  return style ? structuredClone(style) : null;
}
