/** Swimlane pool geometry (local coordinates). Lane sizes are proportions of the pool's lane area. */
import type { Lane, Rect, ShapeElement } from '../model/types';
import { LANE_HEADER, POOL_HEADER } from './outline';

export interface LaneRect {
  lane: Lane;
  index: number;
  /** Whole lane band including its title strip. */
  band: Rect;
  /** Title strip of the lane. */
  title: Rect;
  /** Area where children live. */
  body: Rect;
}

export function poolLanes(el: Pick<ShapeElement, 'w' | 'h' | 'lanes' | 'orientation'>): LaneRect[] {
  const lanes = el.lanes?.length ? el.lanes : [{ id: 'lane', title: '', size: 1 }];
  const horizontal = el.orientation !== 'vertical';
  const extent = horizontal ? el.h : el.w;
  const total = lanes.reduce((a, l) => a + Math.max(1, l.size), 0);
  let pos = 0;
  return lanes.map((lane, index) => {
    const size = (Math.max(1, lane.size) / total) * extent;
    const start = pos;
    pos += size;
    if (horizontal) {
      const band = { x: POOL_HEADER, y: start, w: el.w - POOL_HEADER, h: size };
      return { lane, index, band, title: { x: POOL_HEADER, y: start, w: LANE_HEADER, h: size }, body: { x: POOL_HEADER + LANE_HEADER, y: start, w: el.w - POOL_HEADER - LANE_HEADER, h: size } };
    }
    const band = { x: start, y: POOL_HEADER, w: size, h: el.h - POOL_HEADER };
    return { lane, index, band, title: { x: start, y: POOL_HEADER, w: size, h: LANE_HEADER }, body: { x: start, y: POOL_HEADER + LANE_HEADER, w: size, h: el.h - POOL_HEADER - LANE_HEADER } };
  });
}

/** Which lane contains a world point (or null). */
export function laneAt(el: ShapeElement, p: { x: number; y: number }): LaneRect | null {
  const lx = p.x - el.x;
  const ly = p.y - el.y;
  return poolLanes(el).find((l) => lx >= l.band.x && lx <= l.band.x + l.band.w && ly >= l.band.y && ly <= l.band.y + l.band.h) ?? null;
}
