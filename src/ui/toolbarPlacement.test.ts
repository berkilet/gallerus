import { describe, expect, it } from 'vitest';
import { placeToolbar, type PlacementInput } from './toolbarPlacement';

const base = (patch: Partial<PlacementInput> = {}): PlacementInput => ({
  reserved: { x: 400, y: 300, w: 200, h: 120 },
  toolbar: { w: 240, h: 40 },
  view: { w: 1200, h: 800 },
  obstacles: [],
  ...patch,
});

describe('context toolbar placement', () => {
  it('goes above the selection when there is room', () => {
    const p = placeToolbar(base());
    expect(p.side).toBe('top');
    expect(p.x).toBe(380); // centred
    expect(p.y).toBe(300 - 8 - 40);
  });

  it('goes below when an element sits above (the previous box of a flow)', () => {
    const p = placeToolbar(base({ obstacles: [{ x: 420, y: 210, w: 160, h: 80 }] }));
    expect(p.side).toBe('bottom');
    expect(p.y).toBe(428);
  });

  it('goes to the side when above and below are taken', () => {
    const p = placeToolbar(base({ obstacles: [{ x: 300, y: 180, w: 400, h: 100 }, { x: 300, y: 440, w: 400, h: 100 }] }));
    expect(p.side).toBe('right');
    expect(p.x).toBe(608);
    expect(p.y).toBe(340);
  });

  it('takes the least covered side when every side is taken', () => {
    const p = placeToolbar(
      base({
        obstacles: [
          { x: 0, y: 0, w: 1200, h: 290 }, // everything above
          { x: 0, y: 430, w: 1200, h: 370 }, // everything below
          { x: 610, y: 300, w: 590, h: 120 }, // right
          { x: 300, y: 340, w: 90, h: 10 }, // a little on the left
        ],
      }),
    );
    expect(p.side).toBe('left');
  });

  it('flips below at the top edge of the screen and slides inside the side edges', () => {
    const top = placeToolbar(base({ reserved: { x: 400, y: 20, w: 200, h: 120 } }));
    expect(top.side).toBe('bottom');
    const left = placeToolbar(base({ reserved: { x: 0, y: 300, w: 100, h: 120 } }));
    expect(left.side).toBe('top');
    expect(left.x).toBe(8);
  });

  it('keeps a preferred side while it still fits', () => {
    const p = placeToolbar(base(), 'bottom');
    expect(p.side).toBe('bottom');
  });

  it('stays on screen when the selection fills the view', () => {
    const p = placeToolbar(base({ reserved: { x: -50, y: -50, w: 1300, h: 900 } }));
    expect(p.y).toBeGreaterThanOrEqual(8);
    expect(p.x).toBeGreaterThanOrEqual(8);
  });
});
