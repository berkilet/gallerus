/**
 * Mermaid graph → Taslak elements: flowchart shapes, connectors and group boxes for subgraphs, placed by elk
 * `layered` with nested (compound) groups. Positions are relative to (0, 0); the caller moves them into view.
 */
import type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api';
import { getElk } from '../layout/elk';
import { boundEnd, createConnector, createShape, snap } from '../model/defaults';
import type { Cap, ConnectorElement, Element, ShapeElement, ShapeKind } from '../model/types';
import { fontSpecOf } from '../shapes/ElementSvg';
import { fitTextHeight } from '../store/commands';
import { layoutText } from '../text/layout';
import type { MermaidEdge, MermaidGraph, MermaidShape } from './parse';

const SHAPE: Record<MermaidShape, ShapeKind> = {
  rect: 'rect',
  round: 'roundRect',
  stadium: 'pill',
  subroutine: 'subprocess',
  cylinder: 'cylinder',
  circle: 'ellipse',
  diamond: 'diamond',
  hexagon: 'hexagon',
  parallelogram: 'parallelogram',
  trapezoid: 'manualOp',
  flag: 'rect',
};

const CAP: Record<MermaidEdge['endCap'], Cap> = { none: 'none', arrow: 'arrow', circle: 'circle', cross: 'none' };

const GROUP_PAD = 24;
const GROUP_HEADER = 32;
const MAX_W = 280;

function sizeNode(el: ShapeElement): void {
  // Wider for long one-line labels, then the height follows the wrapped text.
  const extra = el.shape === 'diamond' || el.shape === 'ellipse' || el.shape === 'hexagon' ? 96 : 48;
  const one = layoutText(el.text || ' ', fontSpecOf(el), 10000).width;
  el.w = Math.max(el.w, Math.min(MAX_W + (extra - 48), snap(one + extra + 8)));
  fitTextHeight(el);
  el.h = Math.max(el.h, Math.ceil(el.h / 8) * 8);
}

export interface BuiltDiagram {
  elements: Element[];
  width: number;
  height: number;
}

export async function buildMermaid(g: MermaidGraph): Promise<BuiltDiagram | null> {
  if (!g.nodes.length) return null;
  const shapes = new Map<string, ShapeElement>();
  for (const n of g.nodes) {
    const el = createShape(SHAPE[n.shape], 0, 0, { text: n.text });
    sizeNode(el);
    shapes.set(n.id, el);
  }
  const boxes = new Map<string, ShapeElement>();
  for (const sg of g.groups) boxes.set(sg.id, createShape('groupBox', 0, 0, { text: sg.title }));

  // A group the parser never filled (empty subgraph) is dropped.
  const used = new Set<string>();
  const markUsed = (id: string | null) => {
    for (let p = id; p; p = g.groups.find((x) => x.id === p)?.parent ?? null) used.add(p);
  };
  g.nodes.forEach((n) => markUsed(n.group));

  // elk compound graph
  const elkNodes = new Map<string, ElkNode>();
  const root: ElkNode = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': g.direction === 'LR' ? 'RIGHT' : g.direction === 'RL' ? 'LEFT' : g.direction === 'BT' ? 'UP' : 'DOWN',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.spacing.nodeNode': '48',
      'elk.layered.spacing.nodeNodeBetweenLayers': '64',
      'elk.spacing.edgeNode': '24',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
      'elk.edgeRouting': 'ORTHOGONAL',
    },
    children: [],
    edges: [],
  };
  elkNodes.set('root', root);
  const groupNode = (id: string | null): ElkNode => {
    if (!id || !used.has(id)) return root;
    const found = elkNodes.get(`g:${id}`);
    if (found) return found;
    const sg = g.groups.find((x) => x.id === id)!;
    const node: ElkNode = {
      id: `g:${id}`,
      layoutOptions: { 'elk.padding': `[top=${GROUP_HEADER + 8},left=${GROUP_PAD},bottom=${GROUP_PAD},right=${GROUP_PAD}]` },
      children: [],
    };
    elkNodes.set(node.id, node);
    groupNode(sg.parent).children!.push(node);
    return node;
  };
  for (const sg of g.groups) groupNode(sg.id);
  for (const n of g.nodes) {
    const el = shapes.get(n.id)!;
    groupNode(n.group).children!.push({ id: `n:${n.id}`, width: el.w, height: el.h });
  }
  const edges: { e: MermaidEdge; id: string }[] = g.edges
    .filter((e) => shapes.has(e.from) && shapes.has(e.to))
    .map((e, i) => ({ e, id: `e${i}` }));
  root.edges = edges.map(({ e, id }) => ({ id, sources: [`n:${e.from}`], targets: [`n:${e.to}`] }) as ElkExtendedEdge);

  const out = await (await getElk()).layout(root);

  // absolute positions
  const pos = new Map<string, { x: number; y: number; w: number; h: number }>();
  const walk = (n: ElkNode, ox: number, oy: number) => {
    for (const c of n.children ?? []) {
      const x = ox + (c.x ?? 0);
      const y = oy + (c.y ?? 0);
      pos.set(c.id, { x, y, w: c.width ?? 0, h: c.height ?? 0 });
      walk(c, x, y);
    }
  };
  walk(out, 0, 0);

  const elements: Element[] = [];
  let z = 0;
  // Containers first (outer before inner) so they stay behind their contents.
  const depth = (id: string): number => {
    let d = 0;
    for (let p = g.groups.find((x) => x.id === id)?.parent ?? null; p; p = g.groups.find((x) => x.id === p)?.parent ?? null) d++;
    return d;
  };
  for (const sg of [...g.groups].sort((a, b) => depth(a.id) - depth(b.id))) {
    const p = pos.get(`g:${sg.id}`);
    if (!p) continue;
    const box = boxes.get(sg.id)!;
    Object.assign(box, { x: Math.round(p.x), y: Math.round(p.y), w: Math.round(p.w), h: Math.round(p.h), z: z++ });
    box.parentId = sg.parent && used.has(sg.parent) ? boxes.get(sg.parent)!.id : null;
    elements.push(box);
  }
  for (const n of g.nodes) {
    const el = shapes.get(n.id)!;
    const p = pos.get(`n:${n.id}`)!;
    Object.assign(el, { x: Math.round(p.x), y: Math.round(p.y), z: z++ });
    el.parentId = n.group && used.has(n.group) ? boxes.get(n.group)!.id : null;
    elements.push(el);
  }
  for (const { e } of edges) {
    const c: ConnectorElement = createConnector(boundEnd(shapes.get(e.from)!.id), boundEnd(shapes.get(e.to)!.id), {
      text: e.text,
      startCap: CAP[e.startCap],
      endCap: CAP[e.endCap],
    });
    if (e.line === 'dotted') c.style.stroke = 'dashed';
    if (e.line === 'thick') c.style.strokeWidth = 2.5;
    c.z = z++;
    elements.push(c);
  }
  return { elements, width: out.width ?? 0, height: out.height ?? 0 };
}
