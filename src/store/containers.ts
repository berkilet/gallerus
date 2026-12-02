/**
 * Containers (swimlane pools, frames, group boxes): children carry `parentId`, move with the container, are
 * deleted with it and are adopted when dropped inside it (SPEC 4.1 Swimlane).
 */
import { center, elementBounds } from '../model/geometry';
import { isBox, isContainer } from '../model/defaults';
import { uid } from '../model/ids';
import type { Element, ShapeElement, TaslakDocument } from '../model/types';
import { poolLanes } from '../shapes/pool';
import type { DocStore } from './docStore';

/** All elements whose parent chain leads to `id`. */
export function descendants(doc: TaslakDocument, id: string): string[] {
  const out: string[] = [];
  const byParent = new Map<string, string[]>();
  for (const el of Object.values(doc.elements)) {
    if (el.parentId) {
      const list = byParent.get(el.parentId) ?? [];
      list.push(el.id);
      byParent.set(el.parentId, list);
    }
  }
  const stack = [...(byParent.get(id) ?? [])];
  const seen = new Set<string>();
  while (stack.length) {
    const c = stack.pop()!;
    if (seen.has(c)) continue;
    seen.add(c);
    out.push(c);
    stack.push(...(byParent.get(c) ?? []));
  }
  return out;
}

/** Ids plus all their descendants. */
export function withDescendants(doc: TaslakDocument, ids: string[]): string[] {
  const set = new Set(ids);
  for (const id of ids) for (const d of descendants(doc, id)) set.add(d);
  return [...set];
}

/** Topmost container (by z) whose box contains point p, excluding `exclude`. */
export function containerAt(doc: TaslakDocument, p: { x: number; y: number }, exclude: Set<string>): ShapeElement | null {
  let best: ShapeElement | null = null;
  for (const el of Object.values(doc.elements)) {
    if (!isContainer(el) || exclude.has(el.id)) continue;
    const b = elementBounds(el);
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h && (!best || el.z > best.z)) best = el;
  }
  return best;
}

/**
 * Re-evaluates the parent of moved elements (drop into / out of a container). Children are raised above their new
 * container in z-order. Runs inside the drag gesture, so it is part of the same undo step.
 */
export function reparentMoved(store: DocStore, ids: string[]): void {
  const doc = store.getState().doc;
  const changes: { id: string; parentId: string | null; z?: number }[] = [];
  let top = Math.max(0, ...Object.values(doc.elements).map((e) => e.z));
  for (const id of ids) {
    const el = doc.elements[id];
    if (!isBox(el)) continue;
    const exclude = new Set([id, ...descendants(doc, id)]);
    const parent = containerAt(doc, center(elementBounds(el)), exclude);
    // A container dropped on a bigger container nests; a container larger than the target never does.
    const fits = parent && (!isContainer(el) || (parent.w > el.w && parent.h > el.h));
    const pid = fits ? parent!.id : null;
    if (pid !== el.parentId) changes.push({ id, parentId: pid, z: pid && el.z <= parent!.z ? ++top : undefined });
    else if (pid && el.z <= parent!.z) changes.push({ id, parentId: pid, z: ++top });
  }
  if (!changes.length) return;
  store.apply('Taşı', (d) => {
    for (const c of changes) {
      const el = d.elements[c.id];
      if (!el) continue;
      el.parentId = c.parentId;
      if (c.z !== undefined) el.z = c.z;
    }
  });
}

/** Adopts existing elements lying inside a newly placed container (their centers). */
export function adoptInside(store: DocStore, containerId: string): void {
  const doc = store.getState().doc;
  const c = doc.elements[containerId];
  if (!isContainer(c)) return;
  const b = elementBounds(c);
  const ids = Object.values(doc.elements)
    .filter((e) => isBox(e) && e.id !== c.id && !e.parentId && !(isContainer(e) && e.w >= c.w))
    .filter((e) => {
      const p = center(elementBounds(e));
      return p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h;
    })
    .map((e) => e.id);
  if (!ids.length) return;
  store.apply('Ekle', (d) => {
    for (const id of ids) {
      const el = d.elements[id];
      if (!el) continue;
      el.parentId = c.id;
      if (el.z <= c.z) el.z = c.z + 1 + el.z - Math.min(...ids.map((i) => doc.elements[i]!.z));
    }
  });
}

// ---- Lanes ----

function lanesOf(el: Element | undefined): el is ShapeElement & { lanes: NonNullable<ShapeElement['lanes']> } {
  return !!el && el.type === 'shape' && el.shape === 'pool' && Array.isArray(el.lanes);
}

/** Normalizes lane sizes to the pool's current extent so they can be edited in px. */
function normalized(el: ShapeElement): number[] {
  return poolLanes(el).map((l) => (el.orientation === 'vertical' ? l.band.w : l.band.h));
}

export function addLane(store: DocStore, poolId: string, title: string): void {
  store.apply('Kulvar ekle', (d) => {
    const el = d.elements[poolId];
    if (!lanesOf(el)) return;
    const sizes = normalized(el);
    const size = Math.round(sizes.reduce((a, b) => a + b, 0) / sizes.length) || 160;
    el.lanes.forEach((l, i) => (l.size = sizes[i]!));
    el.lanes.push({ id: uid(), title, size });
    if (el.orientation === 'vertical') el.w += size;
    else el.h += size;
  });
}

export function removeLane(store: DocStore, poolId: string, laneId: string): void {
  store.apply('Kulvar sil', (d) => {
    const el = d.elements[poolId];
    if (!lanesOf(el) || el.lanes.length <= 1) return;
    const sizes = normalized(el);
    const i = el.lanes.findIndex((l) => l.id === laneId);
    if (i < 0) return;
    el.lanes.forEach((l, k) => (l.size = sizes[k]!));
    const removed = el.lanes.splice(i, 1)[0]!;
    if (el.orientation === 'vertical') el.w -= removed.size;
    else el.h -= removed.size;
  });
}

export function renameLane(store: DocStore, poolId: string, laneId: string, title: string): void {
  store.apply('Kulvar adı', (d) => {
    const el = d.elements[poolId];
    if (!lanesOf(el)) return;
    const lane = el.lanes.find((l) => l.id === laneId);
    if (lane) lane.title = title;
  });
}

/** Moves a lane up/down (left/right); children inside the two swapped lanes move with them. */
export function moveLane(store: DocStore, poolId: string, laneId: string, dir: -1 | 1): void {
  const doc = store.getState().doc;
  const pool = doc.elements[poolId];
  if (!lanesOf(pool)) return;
  const rects = poolLanes(pool);
  const i = pool.lanes.findIndex((l) => l.id === laneId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= rects.length) return;
  const horizontal = pool.orientation !== 'vertical';
  const a = rects[i]!;
  const b = rects[j]!;
  const sizeA = horizontal ? a.band.h : a.band.w;
  const sizeB = horizontal ? b.band.h : b.band.w;
  // Lane i moves by ±sizeB, lane j by ∓sizeA.
  const shiftA = dir * sizeB;
  const shiftB = -dir * sizeA;
  const inBand = (el: Element, r: typeof a) => {
    const c = center(elementBounds(el as ShapeElement));
    const lx = c.x - pool.x;
    const ly = c.y - pool.y;
    return lx >= r.band.x && lx <= r.band.x + r.band.w && ly >= r.band.y && ly <= r.band.y + r.band.h;
  };
  const kids = descendants(doc, poolId).map((id) => doc.elements[id]!).filter(isBox);
  const moveA = kids.filter((k) => inBand(k, a)).map((k) => k.id);
  const moveB = kids.filter((k) => inBand(k, b)).map((k) => k.id);
  store.apply('Kulvar sırası', (d) => {
    const el = d.elements[poolId];
    if (!lanesOf(el)) return;
    const sizes = normalized(el);
    el.lanes.forEach((l, k) => (l.size = sizes[k]!));
    [el.lanes[i], el.lanes[j]] = [el.lanes[j]!, el.lanes[i]!];
    const shift = (id: string, s: number) => {
      const k = d.elements[id];
      if (!k) return;
      if (horizontal) k.y += s;
      else k.x += s;
    };
    moveA.forEach((id) => shift(id, shiftA));
    moveB.forEach((id) => shift(id, shiftB));
  });
}
