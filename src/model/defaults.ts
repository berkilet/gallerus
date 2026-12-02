import { uid } from './ids';
import type { Element, ElementStyle, ShapeElement, ShapeKind, TextElement } from './types';

export const GRID = 8;
export const DEFAULT_FONT_SIZE = 14;
export const FONT_SIZES = { S: 12, M: 14, L: 18, XL: 24, XXL: 32 } as const;
export const STROKE_WIDTH = 1.5;

export function defaultStyle(patch: Partial<ElementStyle> = {}): ElementStyle {
  return {
    color: 'blue',
    fill: 'tint',
    stroke: 'solid',
    strokeWidth: STROKE_WIDTH,
    font: 'inter',
    fontSize: DEFAULT_FONT_SIZE,
    fontWeight: 400,
    align: 'center',
    valign: 'middle',
    textColor: null,
    ...patch,
  };
}

/** Default sizes are multiples of the 8px grid. */
export const SHAPE_SIZES: Record<ShapeKind, [number, number]> = {
  rect: [160, 80],
  roundRect: [160, 80],
  ellipse: [144, 88],
  diamond: [160, 104],
  triangle: [128, 112],
  hexagon: [160, 96],
  star: [136, 128],
  cloud: [176, 112],
  speech: [176, 96],
  sticky: [160, 160],
};

const SHAPE_STYLE: Partial<Record<ShapeKind, Partial<ElementStyle>>> = {
  sticky: { color: 'yellow', fill: 'tint', align: 'left', valign: 'top', font: 'inter' },
};

export function createShape(shape: ShapeKind, cx: number, cy: number, patch: Partial<ShapeElement> = {}): ShapeElement {
  const [w, h] = SHAPE_SIZES[shape];
  return {
    id: uid(),
    type: 'shape',
    shape,
    x: snap(cx - w / 2),
    y: snap(cy - h / 2),
    w,
    h,
    rotation: 0,
    z: 0,
    parentId: null,
    groupId: null,
    locked: false,
    text: '',
    autoGrow: true,
    ...patch,
    style: defaultStyle({ ...SHAPE_STYLE[shape], ...patch.style }),
  };
}

export function createText(cx: number, cy: number, patch: Partial<TextElement> = {}): TextElement {
  const w = 160;
  const h = 32;
  return {
    id: uid(),
    type: 'text',
    x: snap(cx - w / 2),
    y: snap(cy - h / 2),
    w,
    h,
    rotation: 0,
    z: 0,
    parentId: null,
    groupId: null,
    locked: false,
    text: '',
    autoGrow: true,
    ...patch,
    style: defaultStyle({ color: 'gray', fill: 'transparent', ...patch.style }),
  };
}

export function snap(v: number, grid = GRID): number {
  return Math.round(v / grid) * grid;
}

export function isTextual(el: Element): el is Element & { text: string } {
  return el.type === 'shape' || el.type === 'text';
}
