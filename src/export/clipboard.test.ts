import { describe, expect, it } from 'vitest';
import { boundEnd, createConnector, createShape, freeEnd } from '../model/defaults';
import { createDocument } from '../model/document';
import type { Element, TaslakDocument } from '../model/types';
import { CLIPBOARD_RASTER, clipboardIds } from './clipboard';
import { dpiForScale } from './png';

function doc(els: Element[]): TaslakDocument {
  const d = createDocument();
  for (const e of els) d.elements[e.id] = e;
  return d;
}

describe('copy as image', () => {
  const a = createShape('rect', 0, 0);
  const b = createShape('rect', 300, 0);
  const c = createShape('rect', 600, 0);
  const ab = createConnector(boundEnd(a.id), boundEnd(b.id));
  const bc = createConnector(boundEnd(b.id), boundEnd(c.id));
  const aFree = createConnector(boundEnd(a.id), freeEnd(100, 200));
  const loose = createConnector(freeEnd(0, 0), freeEnd(10, 10));
  const d = doc([a, b, c, ab, bc, aFree, loose]);

  it('copies the whole page when nothing is selected', () => {
    expect(clipboardIds(d, [])).toBeUndefined();
  });

  it('brings connectors between copied shapes, not ones leading out', () => {
    const ids = new Set(clipboardIds(d, [a.id, b.id]));
    expect(ids.has(ab.id)).toBe(true);
    expect(ids.has(aFree.id)).toBe(true);
    expect(ids.has(bc.id)).toBe(false);
    expect(ids.has(loose.id)).toBe(false);
  });

  it('brings a container’s contents', () => {
    const frame = createShape('frame', 0, 0, { w: 800, h: 400 });
    const child = createShape('rect', 0, 0, { parentId: frame.id });
    expect(clipboardIds(doc([frame, child]), [frame.id])).toContain(child.id);
  });

  it('uses fixed paste-friendly settings: 2x PNG, 16 px margin, white, 192 DPI', () => {
    expect(CLIPBOARD_RASTER).toMatchObject({ format: 'png', scale: 2, margin: 16, background: 'white', grid: false, theme: 'light' });
    expect(dpiForScale(CLIPBOARD_RASTER.scale)).toBe(192);
  });
});
