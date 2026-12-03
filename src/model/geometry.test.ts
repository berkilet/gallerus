import { describe, expect, it } from 'vitest';
import { angleFromCenter, elementBounds, hitTest, resizeRect, rotatePoint } from './geometry';

const near = (a: number, b: number) => expect(a).toBeCloseTo(b, 6);

describe('geometry', () => {
  it('rotated bounds of a 90° rect swap w/h around the center', () => {
    const b = elementBounds({ x: 0, y: 0, w: 100, h: 40, rotation: 90 });
    near(b.w, 40);
    near(b.h, 100);
    near(b.x, 30);
    near(b.y, -30);
  });

  it('hit-tests rotated elements', () => {
    const el = { x: 0, y: 0, w: 100, h: 20, rotation: 90 };
    expect(hitTest(el, { x: 50, y: -30 })).toBe(true);
    expect(hitTest(el, { x: 5, y: 10 })).toBe(false);
  });

  it('resizes from the east handle keeping the west edge', () => {
    const r = resizeRect({ x: 10, y: 10, w: 100, h: 50, rotation: 0 }, 'e', { x: 20, y: 99 });
    expect(r).toEqual({ x: 10, y: 10, w: 120, h: 50 });
  });

  it('resizes from the north-west corner keeping the south-east corner', () => {
    const r = resizeRect({ x: 10, y: 10, w: 100, h: 50, rotation: 0 }, 'nw', { x: -10, y: -10 });
    near(r.x, 0);
    near(r.y, 0);
    near(r.w + r.x, 110);
    near(r.h + r.y, 60);
  });

  it('keeps the anchor fixed for rotated rects', () => {
    const start = { x: 0, y: 0, w: 100, h: 40, rotation: 30 };
    const c = { x: 50, y: 20 };
    const anchorBefore = rotatePoint({ x: 0, y: 20 }, c, 30); // west-middle
    const r = resizeRect(start, 'e', rotatePoint({ x: 40, y: 0 }, { x: 0, y: 0 }, 30));
    near(r.w, 140);
    const c2 = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    const anchorAfter = rotatePoint({ x: r.x, y: r.y + r.h / 2 }, c2, 30);
    near(anchorAfter.x, anchorBefore.x);
    near(anchorAfter.y, anchorBefore.y);
  });

  it('keeps aspect ratio on corners and clamps minimum size', () => {
    const r = resizeRect({ x: 0, y: 0, w: 100, h: 50, rotation: 0 }, 'se', { x: 100, y: 0 }, { keepAspect: true });
    near(r.w / r.h, 2);
    const m = resizeRect({ x: 0, y: 0, w: 100, h: 50, rotation: 0 }, 'e', { x: -500, y: 0 }, { minW: 16 });
    expect(m.w).toBe(16);
  });

  it('angle is 0 straight up and clockwise', () => {
    near(angleFromCenter({ x: 0, y: 0 }, { x: 0, y: -10 }), 0);
    near(angleFromCenter({ x: 0, y: 0 }, { x: 10, y: 0 }), 90);
  });
});
