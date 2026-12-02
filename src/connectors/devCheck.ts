/** Test helper: counts connector segments that pass through a shape they are not attached to. */
import { isBox } from '../model/defaults';
import { elementBounds } from '../model/geometry';
import type { TaslakDocument } from '../model/types';
import { computeRoute } from './route';
import { segmentHitsRect } from './router';

export function countCrossings(doc: TaslakDocument): number {
  let n = 0;
  const boxes = Object.values(doc.elements).filter(isBox);
  for (const c of Object.values(doc.elements)) {
    if (c.type !== 'connector' || c.routing !== 'orthogonal') continue;
    const pts = computeRoute(c, doc).points;
    for (const b of boxes) {
      if (b.id === c.start.elementId || b.id === c.end.elementId) continue;
      const r = elementBounds(b);
      for (let i = 1; i < pts.length; i++) if (segmentHitsRect(pts[i - 1]!, pts[i]!, r)) n++;
    }
  }
  return n;
}
