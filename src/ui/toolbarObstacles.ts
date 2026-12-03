/** Screen rectangles of the visible elements the context toolbar should not cover (POLISH 2.1). */
import { labelBox } from '../connectors/ConnectorSvg';
import { computeRoute } from '../connectors/route';
import { isContainer } from '../model/defaults';
import { elementBounds } from '../model/geometry';
import type { Rect, TaslakDocument } from '../model/types';

export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

const toScreen = (r: Rect, v: Viewport): Rect => ({ x: r.x * v.zoom + v.x, y: r.y * v.zoom + v.y, w: r.w * v.zoom, h: r.h * v.zoom });
const visible = (r: Rect, w: number, h: number) => r.x < w && r.y < h && r.x + r.w > 0 && r.y + r.h > 0;

export function toolbarObstacles(doc: TaslakDocument, skip: Set<string>, v: Viewport, viewW: number, viewH: number): Rect[] {
  const out: Rect[] = [];
  const push = (world: Rect) => {
    const s = toScreen(world, v);
    if (visible(s, viewW, viewH)) out.push(s);
  };
  for (const el of Object.values(doc.elements)) {
    if (skip.has(el.id)) continue;
    if (el.type === 'connector') {
      // Each segment as a thin band (a bounding box of a long diagonal line would block far too much).
      const route = computeRoute(el, doc);
      const pts = route.points;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1]!, b = pts[i]!;
        push({ x: Math.min(a.x, b.x) - 4, y: Math.min(a.y, b.y) - 4, w: Math.abs(a.x - b.x) + 8, h: Math.abs(a.y - b.y) + 8 });
      }
      if (el.text) {
        const l = labelBox(el, route);
        push({ x: l.x, y: l.y, w: l.w, h: l.h });
      }
      continue;
    }
    // Containers (frames, lanes, columns) are mostly empty space around the selection; their contents count.
    if (isContainer(el)) continue;
    push(elementBounds(el));
  }
  return out;
}
