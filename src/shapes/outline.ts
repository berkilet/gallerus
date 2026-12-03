/**
 * Pure geometry for every shape kind: the SVG outline path and the inner box where text wraps.
 * Shared by the screen renderer and the exporter.
 */
import type { Rect, ShapeKind, WfComponent } from '../model/types';

const f = (n: number) => Math.round(n * 100) / 100;

function poly(points: [number, number][]): string {
  return points.map(([x, y], i) => `${i ? 'L' : 'M'}${f(x)} ${f(y)}`).join(' ') + ' Z';
}

function roundedRect(w: number, h: number, r: number): string {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  if (r === 0) return poly([[0, 0], [w, 0], [w, h], [0, h]]);
  return [
    `M${f(r)} 0`, `H${f(w - r)}`, `A${f(r)} ${f(r)} 0 0 1 ${f(w)} ${f(r)}`, `V${f(h - r)}`,
    `A${f(r)} ${f(r)} 0 0 1 ${f(w - r)} ${f(h)}`, `H${f(r)}`, `A${f(r)} ${f(r)} 0 0 1 0 ${f(h - r)}`, `V${f(r)}`,
    `A${f(r)} ${f(r)} 0 0 1 ${f(r)} 0`, 'Z',
  ].join(' ');
}

function ellipse(w: number, h: number): string {
  const rx = w / 2, ry = h / 2;
  return `M0 ${f(ry)} A${f(rx)} ${f(ry)} 0 1 1 ${f(w)} ${f(ry)} A${f(rx)} ${f(ry)} 0 1 1 0 ${f(ry)} Z`;
}

function star(w: number, h: number): string {
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const r = i % 2 === 0 ? 1 : 0.45;
    pts.push([w / 2 + (Math.cos(a) * r * w) / 2, h * 0.55 + (Math.sin(a) * r * h) / 1.9]);
  }
  return poly(pts.map(([x, y]) => [x, Math.max(0, Math.min(h, y))]));
}

function cloud(w: number, h: number): string {
  // Bumpy outline made of arcs along an ellipse-like contour.
  const bumps: [number, number][] = [
    [0.12, 0.62], [0.08, 0.38], [0.28, 0.16], [0.52, 0.08], [0.76, 0.16], [0.93, 0.38], [0.9, 0.66], [0.68, 0.88], [0.36, 0.9],
  ];
  const pts = bumps.map(([x, y]) => [x * w, y * h] as [number, number]);
  let d = `M${f(pts[0]![0])} ${f(pts[0]![1])}`;
  for (let i = 0; i < pts.length; i++) {
    const [x2, y2] = pts[(i + 1) % pts.length]!;
    const [x1, y1] = pts[i]!;
    const r = Math.hypot(x2 - x1, y2 - y1) * 0.58;
    d += ` A${f(r)} ${f(r)} 0 0 1 ${f(x2)} ${f(y2)}`;
  }
  return d + ' Z';
}

const SPEECH_TAIL = 14;

function speech(w: number, h: number): string {
  const bh = h - SPEECH_TAIL;
  const r = Math.min(10, w / 2, bh / 2);
  const t0 = Math.min(w * 0.18, 40);
  return [
    `M${f(r)} 0`, `H${f(w - r)}`, `A${r} ${r} 0 0 1 ${f(w)} ${f(r)}`, `V${f(bh - r)}`, `A${r} ${r} 0 0 1 ${f(w - r)} ${f(bh)}`,
    `H${f(t0 + 22)}`, `L${f(t0)} ${f(h)}`, `L${f(t0 + 6)} ${f(bh)}`,
    `H${f(r)}`, `A${r} ${r} 0 0 1 0 ${f(bh - r)}`, `V${f(r)}`, `A${r} ${r} 0 0 1 ${f(r)} 0`, 'Z',
  ].join(' ');
}

export const CORNER_RADIUS = 6;
/** Sequence participant header height and swimlane bands. */
export const PARTICIPANT_HEADER = 48;
export const ACTOR_HEADER = 92;
export const POOL_HEADER = 36;
export const LANE_HEADER = 32;
export const FRAME_TITLE = 22;

function wave(w: number, h: number, amp: number): string {
  // Document: flat top, wavy bottom.
  const y = h - amp;
  return `M0 0 H${f(w)} V${f(y)} C${f(w * 0.75)} ${f(y - amp * 1.6)} ${f(w * 0.5)} ${f(y + amp * 1.8)} ${f(w * 0.25)} ${f(y + amp * 0.4)} S${f(w * 0.06)} ${f(y - amp * 0.3)} 0 ${f(y)} Z`;
}

export function cylinderRy(h: number): number {
  return Math.min(12, h * 0.15);
}

export function shapeOutline(kind: ShapeKind, w: number, h: number): string {
  switch (kind) {
    case 'pill':
    case 'mindRoot':
      return roundedRect(w, h, h / 2);
    case 'mind':
      return roundedRect(w, h, Math.min(12, h / 2));
    case 'parallelogram': {
      const k = Math.min(w * 0.2, h * 0.5);
      return poly([[k, 0], [w, 0], [w - k, h], [0, h]]);
    }
    case 'document':
      return wave(w, h, Math.min(8, h * 0.1));
    case 'documents': {
      const o = 6;
      return wave(w - 2 * o, h - 2 * o, Math.min(7, h * 0.08)).replace(/^/, '');
    }
    case 'cylinder': {
      const ry = cylinderRy(h);
      return `M0 ${f(ry)} A${f(w / 2)} ${f(ry)} 0 0 1 ${f(w)} ${f(ry)} V${f(h - ry)} A${f(w / 2)} ${f(ry)} 0 0 1 0 ${f(h - ry)} Z`;
    }
    case 'delay': {
      const r = Math.min(h / 2, w / 2);
      return `M0 0 H${f(w - r)} A${f(r)} ${f(h / 2)} 0 0 1 ${f(w - r)} ${f(h)} H0 Z`;
    }
    case 'manualOp': {
      const k = Math.min(w * 0.15, h * 0.4);
      return poly([[0, 0], [w, 0], [w - k, h], [k, h]]);
    }
    case 'note': {
      const c = Math.min(16, w / 4, h / 4);
      return poly([[0, 0], [w - c, 0], [w, c], [w, h], [0, h]]);
    }
    case 'subprocess':
    case 'table':
    case 'company':
    case 'person':
    case 'frame':
    case 'groupBox':
    case 'pool':
    case 'participant':
    case 'activation':
    case 'fragment':
      return roundedRect(w, h, kind === 'person' || kind === 'groupBox' ? 10 : kind === 'activation' || kind === 'fragment' || kind === 'pool' ? 2 : CORNER_RADIUS);
    case 'actor':
      return roundedRect(w, Math.min(h, ACTOR_HEADER), 0);
    case 'wfBrowser':
      return roundedRect(w, h, 8);
    case 'wfPhone':
      return roundedRect(w, h, Math.min(40, w / 6));
    case 'wfTablet':
      return roundedRect(w, h, Math.min(28, w / 12));
    case 'wf':
      return roundedRect(w, h, CORNER_RADIUS);
    case 'card':
      return roundedRect(w, h, 8);
    case 'column':
      return roundedRect(w, h, 10);
    case 'chart':
      return roundedRect(w, h, 8);
    case 'icon':
      return roundedRect(w, h, 0);
    case 'rect':
      return roundedRect(w, h, CORNER_RADIUS);
    case 'roundRect':
      return roundedRect(w, h, Math.min(20, h / 2));
    case 'sticky':
      return roundedRect(w, h, 3);
    case 'ellipse':
      return ellipse(w, h);
    case 'diamond':
      return poly([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]);
    case 'triangle':
      return poly([[w / 2, 0], [w, h], [0, h]]);
    case 'hexagon': {
      const i = Math.min(h / 2, w / 4) * 0.9;
      return poly([[i, 0], [w - i, 0], [w, h / 2], [w - i, h], [i, h], [0, h / 2]]);
    }
    case 'star':
      return star(w, h);
    case 'cloud':
      return cloud(w, h);
    case 'speech':
      return speech(w, h);
  }
}

export const PAD_X = 12;
export const PAD_Y = 8;

/** Inner text box in element-local coordinates. */
export function textBox(kind: ShapeKind | 'text', w: number, h: number): Rect {
  const box = (x: number, y: number, bw: number, bh: number): Rect => ({ x, y, w: Math.max(8, bw), h: Math.max(8, bh) });
  switch (kind) {
    case 'text':
      return box(2, 0, w - 4, h);
    case 'ellipse':
      return box(w * 0.15 + 4, h * 0.15 + 2, w * 0.7 - 8, h * 0.7 - 4);
    case 'diamond':
      return box(w * 0.25, h * 0.25, w * 0.5, h * 0.5);
    case 'triangle':
      return box(w * 0.25, h * 0.45, w * 0.5, h * 0.5);
    case 'hexagon': {
      const i = Math.min(h / 2, w / 4) * 0.9;
      return box(i, PAD_Y, w - 2 * i, h - 2 * PAD_Y);
    }
    case 'star':
      return box(w * 0.22, h * 0.36, w * 0.56, h * 0.42);
    case 'cloud':
      return box(w * 0.18, h * 0.2, w * 0.64, h * 0.62);
    case 'speech':
      return box(PAD_X, PAD_Y, w - 2 * PAD_X, h - SPEECH_TAIL - 2 * PAD_Y);
    case 'sticky':
      return box(16, 16, w - 32, h - 32);
    case 'pill':
    case 'mindRoot':
      return box(Math.min(h / 2, 20), PAD_Y, w - 2 * Math.min(h / 2, 20), h - 2 * PAD_Y);
    case 'mind':
      return box(14, 6, w - 28, h - 12);
    case 'parallelogram': {
      const k = Math.min(w * 0.2, h * 0.5);
      return box(k * 0.8 + 6, PAD_Y, w - 1.6 * k - 12, h - 2 * PAD_Y);
    }
    case 'document':
      return box(PAD_X, PAD_Y, w - 2 * PAD_X, h * 0.85 - 2 * PAD_Y);
    case 'documents':
      return box(PAD_X, PAD_Y, w - 12 - 2 * PAD_X, (h - 12) * 0.85 - 2 * PAD_Y);
    case 'cylinder': {
      const ry = cylinderRy(h);
      return box(PAD_X, 2 * ry + 4, w - 2 * PAD_X, h - 3 * ry - 8);
    }
    case 'subprocess':
      return box(PAD_X + 10, PAD_Y, w - 2 * PAD_X - 20, h - 2 * PAD_Y);
    case 'delay':
      return box(PAD_X, PAD_Y, w - PAD_X - Math.min(h / 2, w / 2) * 0.6, h - 2 * PAD_Y);
    case 'manualOp': {
      const k = Math.min(w * 0.15, h * 0.4);
      return box(k + 4, PAD_Y, w - 2 * k - 8, h - 2 * PAD_Y);
    }
    case 'note':
      return box(14, 12, w - 28, h - 24);
    case 'frame':
      return box(0, -FRAME_TITLE, Math.max(40, w), FRAME_TITLE - 4);
    case 'groupBox':
      return box(12, 8, w - 24, 20);
    case 'pool':
      return box(6, 6, Math.min(w - 12, 240), 22);
    case 'person':
      return box(64, 8, w - 76, h - 16);
    case 'company':
      return box(PAD_X, 14, w - 2 * PAD_X, h - 22);
    case 'participant':
      return box(8, 4, w - 16, PARTICIPANT_HEADER - 8);
    case 'actor':
      return box(-24, 66, w + 48, 22);
    case 'activation':
      return box(0, 0, w, 0);
    case 'fragment':
      return box(72, 4, w - 84, 22);
    case 'table':
      return box(8, 4, w - 16, 22);
    case 'wfBrowser':
      return box(104, 8, Math.max(40, w - 200), 24);
    case 'wfPhone':
      return box(28, 10, 64, 18);
    case 'wfTablet':
      return box(0, 0, w, 0);
    case 'wf':
      return box(8, 4, w - 16, h - 8);
    case 'card':
      return box(14, 14, w - 28, 22);
    case 'column':
      return box(14, 12, w - 80, 24);
    default:
      return box(PAD_X, PAD_Y, w - 2 * PAD_X, h - 2 * PAD_Y);
  }
}

/** Height of the browser chrome / phone status bar etc.: the usable content area of a device frame. */
export function deviceContent(kind: ShapeKind, w: number, h: number): Rect {
  if (kind === 'wfBrowser') return { x: 0, y: 40, w, h: h - 40 };
  if (kind === 'wfPhone') return { x: 12, y: 40, w: w - 24, h: h - 64 };
  if (kind === 'wfTablet') return { x: 20, y: 28, w: w - 40, h: h - 56 };
  return { x: 0, y: 0, w, h };
}

export const CARD_IMAGE_RATIO = 0.45;

/** Text box of a wireframe component (local coordinates). */
export function wfTextBox(c: WfComponent, w: number, h: number): Rect {
  const b = (x: number, y: number, bw: number, bh: number): Rect => ({ x, y, w: Math.max(8, bw), h: Math.max(4, bh) });
  switch (c) {
    case 'button':
    case 'badge':
      return b(10, 0, w - 20, h);
    case 'input':
    case 'dropdown':
      return b(12, 0, w - (c === 'dropdown' ? 44 : 24), h);
    case 'search':
      return b(36, 0, w - 48, h);
    case 'datepicker':
      return b(12, 0, w - 48, h);
    case 'textarea':
      return b(12, 10, w - 24, h - 20);
    case 'checkbox':
    case 'radio':
      return b(28, 0, w - 28, h);
    case 'toggle':
      return b(48, 0, w - 48, h);
    case 'heading':
    case 'paragraph':
      return b(0, 0, w, h);
    case 'list':
      return b(18, 0, w - 18, h);
    case 'card': {
      const img = Math.round(h * CARD_IMAGE_RATIO);
      return b(16, img + 12, w - 32, h - img - 24);
    }
    case 'modal':
      return b(20, 16, w - 56, h - 84);
    case 'alert':
      return b(48, 0, w - 64, h);
    case 'tooltip':
      return b(10, 0, w - 20, h - 8);
    default:
      return b(8, 4, w - 16, h - 8);
  }
}

/** Text box for any element (wireframe components dispatch on their component). */
export function elementTextBox(el: { type: string; shape?: ShapeKind; component?: WfComponent; w: number; h: number }, h = el.h): Rect {
  if (el.type === 'shape' && el.shape === 'wf' && el.component) return wfTextBox(el.component, el.w, h);
  return textBox(el.type === 'shape' && el.shape ? el.shape : 'text', el.w, h);
}
