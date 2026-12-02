/**
 * Mind map behaviour (SPEC 4.1): Tab adds a child, Enter a sibling; the tree re-arranges itself and every
 * first-level branch gets its own color. The hierarchy is defined by connectors with role "mind".
 */
import { boundEnd, createConnector, createShape, isBox } from '../model/defaults';
import type { ConnectorElement, Element, ShapeElement, TaslakDocument } from '../model/types';
import type { Hue } from '../style/palette';
import { addElements, fitTextHeight } from './commands';
import type { DocStore } from './docStore';

export const BRANCH_HUES: Hue[] = ['blue', 'green', 'orange', 'pink', 'teal', 'purple', 'red', 'yellow', 'navy'];
export const MIND_GAP_X = 64;
export const MIND_GAP_Y = 16;

export function isMindNode(el: Element | undefined): el is ShapeElement {
  return !!el && el.type === 'shape' && (el.shape === 'mind' || el.shape === 'mindRoot');
}

function mindEdges(doc: TaslakDocument): ConnectorElement[] {
  return Object.values(doc.elements).filter((e): e is ConnectorElement => e.type === 'connector' && e.role === 'mind');
}

export function mindParent(doc: TaslakDocument, id: string): string | null {
  return mindEdges(doc).find((c) => c.end.elementId === id)?.start.elementId ?? null;
}

export function mindChildren(doc: TaslakDocument, id: string): string[] {
  return mindEdges(doc)
    .filter((c) => c.start.elementId === id && c.end.elementId && doc.elements[c.end.elementId])
    .map((c) => c.end.elementId!)
    .sort((a, b) => doc.elements[a]!.y - doc.elements[b]!.y);
}

export function mindRootOf(doc: TaslakDocument, id: string): string {
  let cur = id;
  const seen = new Set<string>();
  for (let p = mindParent(doc, cur); p && !seen.has(p); p = mindParent(doc, cur)) {
    seen.add(cur);
    cur = p;
  }
  return cur;
}

/** Tidy right-hand tree: children stacked vertically, centered on their parent. */
export function layoutMindTree(doc: TaslakDocument, rootId: string): Map<string, { x: number; y: number }> {
  const pos = new Map<string, { x: number; y: number }>();
  const size = (id: string) => doc.elements[id] as ShapeElement;
  const heightOf = new Map<string, number>();
  const measure = (id: string, depth: number): number => {
    const kids = depth > 50 ? [] : mindChildren(doc, id);
    const own = size(id).h;
    const sum = kids.reduce((a, k) => a + measure(k, depth + 1), 0) + Math.max(0, kids.length - 1) * MIND_GAP_Y;
    const hgt = Math.max(own, sum);
    heightOf.set(id, hgt);
    return hgt;
  };
  measure(rootId, 0);
  const place = (id: string, x: number, top: number, depth: number) => {
    const el = size(id);
    const hgt = heightOf.get(id)!;
    const y = top + (hgt - el.h) / 2;
    pos.set(id, { x: Math.round(x), y: Math.round(y) });
    const kids = depth > 50 ? [] : mindChildren(doc, id);
    const sum = kids.reduce((a, k) => a + heightOf.get(k)!, 0) + Math.max(0, kids.length - 1) * MIND_GAP_Y;
    let cy = top + (hgt - sum) / 2;
    for (const k of kids) {
      place(k, x + el.w + MIND_GAP_X, cy, depth + 1);
      cy += heightOf.get(k)! + MIND_GAP_Y;
    }
  };
  const root = size(rootId);
  const h = heightOf.get(rootId)!;
  place(rootId, root.x, root.y + root.h / 2 - h / 2, 0);
  // Keep the root where it is.
  const r = pos.get(rootId)!;
  const dy = root.y - r.y;
  for (const [k, v] of pos) pos.set(k, { x: v.x, y: v.y + dy });
  return pos;
}

export function applyMindLayout(store: DocStore, rootId: string): void {
  const doc = store.getState().doc;
  const pos = layoutMindTree(doc, rootId);
  store.apply('Mind map', (d) => {
    for (const [id, p] of pos) {
      const el = d.elements[id];
      if (el && isBox(el) && (el.x !== p.x || el.y !== p.y)) {
        el.x = p.x;
        el.y = p.y;
      }
    }
  });
}

/** Adds a child (or sibling) mind node, re-lays the tree out and returns the new id. One undo step. */
export function addMindNode(store: DocStore, fromId: string, kind: 'child' | 'sibling'): string | null {
  const doc = store.getState().doc;
  const from = doc.elements[fromId];
  if (!isMindNode(from)) return null;
  const parentId = kind === 'sibling' ? (mindParent(doc, fromId) ?? fromId) : fromId;
  const parent = doc.elements[parentId] as ShapeElement;
  const siblings = mindChildren(doc, parentId);
  const hue: Hue =
    parent.shape === 'mindRoot' || !mindParent(doc, parentId)
      ? BRANCH_HUES[siblings.length % BRANCH_HUES.length]!
      : (parent.style.color as Hue);
  const after = kind === 'sibling' && parentId !== fromId ? from : siblings.length ? (doc.elements[siblings[siblings.length - 1]!] as ShapeElement) : parent;
  const node = createShape('mind', 0, 0, { style: { color: hue } as ShapeElement['style'] });
  node.x = parent.x + parent.w + MIND_GAP_X;
  node.y = after.y + 1;
  fitTextHeight(node);
  const conn = createConnector(boundEnd(parentId, 'right'), boundEnd(node.id, 'left'), {
    routing: 'curve',
    role: 'mind',
    endCap: 'none',
    style: { color: hue, strokeWidth: 1.5 } as ConnectorElement['style'],
  });
  store.beginGesture('Mind map');
  addElements(store, [conn, node], 'Mind map');
  applyMindLayout(store, mindRootOf(store.getState().doc, parentId));
  store.endGesture();
  store.setSelection([node.id]);
  return node.id;
}
