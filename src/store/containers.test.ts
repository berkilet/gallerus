import { beforeAll, describe, expect, it } from 'vitest';
import { createShape } from '../model/defaults';
import { createDocument } from '../model/document';
import type { ShapeElement } from '../model/types';
import { poolLanes } from '../shapes/pool';
import { setMeasurer } from '../text/layout';
import { fontkitMeasurer } from '../text/testMeasurer';
import { addElements, deleteElements, duplicate, moveElements, setPositions } from './commands';
import { addLane, moveLane, removeLane, reparentMoved } from './containers';
import { createDocStore } from './docStore';

beforeAll(() => setMeasurer(fontkitMeasurer));

function setup() {
  const store = createDocStore(createDocument());
  const pool = createShape('pool', 500, 300);
  const box = createShape('rect', 0, 0);
  addElements(store, [box, pool]);
  return { store, pool: store.getState().doc.elements[pool.id] as ShapeElement, box };
}

describe('containers', () => {
  it('new containers go behind existing content', () => {
    const { store, pool, box } = setup();
    expect(pool.z).toBeLessThan(store.getState().doc.elements[box.id]!.z);
  });

  it('dropping a shape inside adopts it; moving the pool moves the child; dragging out releases it', () => {
    const { store, pool, box } = setup();
    setPositions(store, { [box.id]: { x: pool.x + 200, y: pool.y + 40 } });
    reparentMoved(store, [box.id]);
    expect(store.getState().doc.elements[box.id]!.parentId).toBe(pool.id);
    moveElements(store, [pool.id], 100, 50);
    expect(store.getState().doc.elements[box.id]!.x).toBe(pool.x + 300);
    setPositions(store, { [box.id]: { x: pool.x + 2000, y: 0 } });
    reparentMoved(store, [box.id]);
    expect(store.getState().doc.elements[box.id]!.parentId).toBeNull();
  });

  it('deleting / duplicating a container includes its children', () => {
    const { store, pool, box } = setup();
    setPositions(store, { [box.id]: { x: pool.x + 200, y: pool.y + 40 } });
    reparentMoved(store, [box.id]);
    const [copy] = duplicate(store, [pool.id]);
    const kids = Object.values(store.getState().doc.elements).filter((e) => e.parentId === copy);
    expect(kids).toHaveLength(1);
    deleteElements(store, [pool.id]);
    expect(store.getState().doc.elements[box.id]).toBeUndefined();
  });

  it('adds, removes and reorders lanes (children travel with their lane)', () => {
    const { store, pool, box } = setup();
    const lanes = poolLanes(pool);
    setPositions(store, { [box.id]: { x: pool.x + 200, y: pool.y + lanes[0]!.band.y + 40 } });
    reparentMoved(store, [box.id]);
    const h0 = pool.h;
    addLane(store, pool.id, 'Hukuk');
    const p1 = store.getState().doc.elements[pool.id] as ShapeElement;
    expect(p1.lanes).toHaveLength(3);
    expect(p1.h).toBeGreaterThan(h0);
    const y0 = store.getState().doc.elements[box.id]!.y;
    moveLane(store, pool.id, p1.lanes![0]!.id, 1);
    const p2 = store.getState().doc.elements[pool.id] as ShapeElement;
    expect(p2.lanes![1]!.title).toBe('Kulvar 1');
    expect(store.getState().doc.elements[box.id]!.y).toBe(y0 + poolLanes(p1)[1]!.band.h);
    removeLane(store, pool.id, p2.lanes![2]!.id);
    expect((store.getState().doc.elements[pool.id] as ShapeElement).lanes).toHaveLength(2);
  });
});
