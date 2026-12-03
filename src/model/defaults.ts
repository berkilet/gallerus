import { defaultChart } from './chart';
import { uid } from './ids';
import type { ConnectorElement, Element, ElementStyle, Endpoint, ShapeElement, ShapeKind, TextElement } from './types';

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
  pill: [160, 64],
  parallelogram: [176, 80],
  document: [160, 88],
  documents: [168, 96],
  cylinder: [120, 104],
  subprocess: [176, 80],
  delay: [152, 80],
  manualOp: [176, 80],
  note: [160, 120],
  table: [288, 104],
  frame: [640, 400],
  groupBox: [400, 280],
  pool: [960, 416],
  person: [232, 72],
  company: [192, 88],
  participant: [136, 400],
  actor: [96, 400],
  activation: [16, 96],
  fragment: [400, 200],
  mindRoot: [176, 64],
  mind: [128, 40],
  wfBrowser: [1024, 672],
  wfPhone: [360, 720],
  wfTablet: [768, 1024],
  wf: [160, 40],
  card: [264, 96],
  column: [296, 480],
  chart: [400, 288],
  icon: [48, 48],
};

/** Kinds that hold other elements (children have parentId = container id). */
export const CONTAINER_KINDS: ShapeKind[] = ['pool', 'frame', 'groupBox', 'wfBrowser', 'wfPhone', 'wfTablet', 'column'];
/** Kinds whose height must not auto-grow from text. */
const FIXED_HEIGHT: ShapeKind[] = ['chart', 'icon', 'pool', 'frame', 'groupBox', 'participant', 'actor', 'activation', 'fragment', 'wfBrowser', 'wfPhone', 'wfTablet'];

const SHAPE_STYLE: Partial<Record<ShapeKind, Partial<ElementStyle>>> = {
  sticky: { color: 'yellow', fill: 'tint', align: 'left', valign: 'top', font: 'inter' },
  note: { color: 'yellow', align: 'left', valign: 'top', fontSize: 13 },
  table: { color: 'gray', align: 'left', fontSize: 13 },
  frame: { color: 'gray', fill: 'outline', align: 'left', valign: 'bottom', fontSize: 12, fontWeight: 500 },
  groupBox: { color: 'gray', fill: 'tint', stroke: 'dashed', align: 'left', valign: 'top', fontSize: 12, fontWeight: 500 },
  pool: { color: 'gray', fill: 'tint', fontSize: 13, fontWeight: 700 },
  person: { color: 'blue', align: 'left' },
  company: { color: 'navy', fontWeight: 500 },
  participant: { color: 'blue', fontWeight: 500 },
  actor: { color: 'gray', fill: 'transparent', fontWeight: 500 },
  activation: { color: 'gray' },
  fragment: { color: 'gray', fill: 'outline', align: 'left', fontSize: 12 },
  mindRoot: { color: 'purple', fill: 'solid', fontSize: 16, fontWeight: 700 },
  mind: { color: 'blue' },
  pill: { color: 'green' },
  wfBrowser: { color: 'blue', align: 'left', fontSize: 12 },
  wfPhone: { color: 'blue', fontSize: 12 },
  wfTablet: { color: 'blue', fontSize: 12 },
  wf: { color: 'blue', align: 'left', fontSize: 14 },
  card: { color: 'blue', align: 'left', valign: 'top', fontSize: 13 },
  column: { color: 'gray', align: 'left', fontSize: 14, fontWeight: 700 },
  cylinder: { color: 'teal' },
  chart: { color: 'blue', fill: 'transparent', fontSize: 14, fontWeight: 700 },
  icon: { color: 'gray', fill: 'transparent', strokeWidth: 2 },
};

function extrasFor(shape: ShapeKind): Partial<ShapeElement> {
  switch (shape) {
    case 'pool':
      return {
        orientation: 'horizontal',
        lanes: [
          { id: uid(), title: 'Kulvar 1', size: 190 },
          { id: uid(), title: 'Kulvar 2', size: 190 },
        ],
      };
    case 'table':
      return { cells: [['Başlık 1', 'Başlık 2', 'Başlık 3'], ['', '', ''], ['', '', '']] };
    case 'fragment':
      return { operator: 'loop' };
    case 'wfBrowser':
      return { text: 'https://ornek.com' };
    case 'wfPhone':
      return { text: '9:41' };
    case 'card':
      return { text: 'Kart başlığı', body: [], labels: [] };
    case 'column':
      return { text: 'Sütun', autoGrow: false };
    case 'chart':
      return { chart: defaultChart() };
    case 'icon':
      return { icon: 'star' };
    default:
      return {};
  }
}

export function isContainerKind(kind: ShapeKind): boolean {
  return CONTAINER_KINDS.includes(kind);
}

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
    autoGrow: !FIXED_HEIGHT.includes(shape),
    ...extrasFor(shape),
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

/** Stroke widths for S / M / L. */
export const STROKE_WIDTHS = { S: 1, M: 1.5, L: 2.5 } as const;

export function freeEnd(x: number, y: number): Endpoint {
  return { elementId: null, side: null, t: 0.5, x, y };
}

export function boundEnd(elementId: string, side: Endpoint['side'] = null, t = 0.5): Endpoint {
  return { elementId, side, t, x: 0, y: 0 };
}

export function createConnector(start: Endpoint, end: Endpoint, patch: Partial<ConnectorElement> = {}): ConnectorElement {
  return {
    id: uid(),
    type: 'connector',
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    rotation: 0,
    z: 0,
    parentId: null,
    groupId: null,
    locked: false,
    routing: 'orthogonal',
    start,
    end,
    startCap: 'none',
    endCap: 'arrow',
    text: '',
    labelT: 0.5,
    waypoints: null,
    ...patch,
    style: defaultStyle({ color: 'gray', fill: 'transparent', fontSize: 12, ...patch.style }),
  };
}

export function snap(v: number, grid = GRID): number {
  return Math.round(v / grid) * grid;
}

export function isTextual(el: Element): el is Element & { text: string } {
  return el.type === 'shape' || el.type === 'text' || el.type === 'connector';
}

export function isBox(el: Element | undefined): el is ShapeElement | TextElement {
  return !!el && (el.type === 'shape' || el.type === 'text');
}

export function isContainer(el: Element | undefined): el is ShapeElement {
  return !!el && el.type === 'shape' && isContainerKind(el.shape);
}
