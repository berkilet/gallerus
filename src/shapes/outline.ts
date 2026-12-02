/**
 * Pure geometry for every shape kind: the SVG outline path and the inner box where text wraps.
 * Shared by the screen renderer and the exporter.
 */
import type { Rect, ShapeKind } from '../model/types';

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

export function shapeOutline(kind: ShapeKind, w: number, h: number): string {
  switch (kind) {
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
    default:
      return box(PAD_X, PAD_Y, w - 2 * PAD_X, h - 2 * PAD_Y);
  }
}
