/**
 * Small authoring API for the built-in templates. Ids are deterministic so the generated `.taslak` files are
 * stable and a test can verify they are in sync with this code.
 */
import { boundEnd, createConnector, createShape, createText, isContainer, freeEnd } from '../model/defaults';
import { createDocument } from '../model/document';
import type { RichDoc } from '../model/rich';
import type { ConnectorElement, DocumentMeta, Element, ElementStyle, ShapeElement, ShapeKind, TaslakDocument, TextElement, WfComponent } from '../model/types';
import { createWf } from '../model/wireframe';
import { fitTextHeight } from '../store/commands';
import { normalizeColumns } from '../store/columns';
import { layoutMindTree } from '../store/mindmap';
import { planLayout, type LayoutDirection } from '../layout/autoLayout';
import type { Hue } from '../style/palette';
import { priorityFromLegacy } from '../shapes/cardFields';

type Style = Partial<ElementStyle>;
type Loose<T> = Omit<Partial<T>, 'style' | 'start' | 'end'> & { style?: Style; start?: Partial<ConnectorElement['start']>; end?: Partial<ConnectorElement['end']> };

export class Builder {
  private seq = 0;
  readonly els: Element[] = [];
  constructor(private readonly prefix: string) {}

  private id(): string {
    return `${this.prefix}-${(++this.seq).toString(36)}`;
  }

  private add<T extends Element>(el: T): T {
    el.id = this.id();
    this.els.push(el);
    return el;
  }

  /** Shape with its top-left at (x, y). */
  shape(kind: ShapeKind, x: number, y: number, text = '', patch: Loose<ShapeElement> = {}): ShapeElement {
    const el = createShape(kind, 0, 0, { ...patch, text, style: patch.style as ElementStyle });
    el.x = x;
    el.y = y;
    fitTextHeight(el);
    return this.add(el);
  }

  text(x: number, y: number, text: string, style: Style = {}, w = 480): TextElement {
    const el = createText(0, 0, { text, w, style: style as ElementStyle });
    el.x = x;
    el.y = y;
    fitTextHeight(el);
    return this.add(el);
  }

  wf(component: WfComponent, x: number, y: number, patch: Loose<ShapeElement> = {}): ShapeElement {
    const el = createWf(component, 0, 0, patch as Partial<ShapeElement>);
    el.x = x;
    el.y = y;
    fitTextHeight(el);
    return this.add(el);
  }

  card(parent: ShapeElement | null, title: string, patch: Loose<ShapeElement> & { body?: RichDoc } = {}): ShapeElement {
    // Template cards use the priority field instead of an "Acil" label or a hand-made red strip (KART.md 3.6).
    const el = priorityFromLegacy(createShape('card', 0, 0, { ...(patch as Partial<ShapeElement>), text: title, parentId: parent?.id ?? null }));
    el.x = parent ? parent.x + 12 : (patch.x ?? 0);
    el.y = parent ? parent.y + 10000 + this.seq : (patch.y ?? 0);
    fitTextHeight(el);
    return this.add(el);
  }

  link(a: Element, b: Element, patch: Loose<ConnectorElement> = {}): ConnectorElement {
    const c = createConnector(boundEnd(a.id), boundEnd(b.id), {
      ...(patch as Partial<ConnectorElement>),
      start: patch.start ? { ...boundEnd(a.id), ...patch.start, elementId: a.id } : boundEnd(a.id),
      end: patch.end ? { ...boundEnd(b.id), ...patch.end, elementId: b.id } : boundEnd(b.id),
      style: patch.style as ElementStyle,
    });
    return this.add(c);
  }

  free(x1: number, y1: number, x2: number, y2: number, patch: Loose<ConnectorElement> = {}): ConnectorElement {
    return this.add(createConnector(freeEnd(x1, y1), freeEnd(x2, y2), patch as Partial<ConnectorElement>));
  }

  inside(parent: ShapeElement, ...children: Element[]): void {
    for (const c of children) c.parentId = parent.id;
  }

  /** Final document: containers behind, z in creation order, kanban columns tidied. */
  doc(meta: DocumentMeta): TaslakDocument {
    const doc = createDocument();
    doc.id = this.prefix;
    doc.meta = meta;
    const ordered = [...this.els.filter((e) => isContainer(e)), ...this.els.filter((e) => !isContainer(e) && e.type !== 'connector'), ...this.els.filter((e) => e.type === 'connector')];
    ordered.forEach((e, i) => {
      e.z = i + 1;
      doc.elements[e.id] = e;
    });
    normalizeColumns(doc);
    return doc;
  }
}

/** Applies elk / tree layout to a built document (used for flowcharts, org charts, swimlanes, sequences). */
export async function arrange(doc: TaslakDocument, direction: LayoutDirection = 'DOWN'): Promise<TaslakDocument> {
  const plan = await planLayout(doc, null, direction);
  for (const [id, s] of plan.sizes) Object.assign(doc.elements[id]!, s);
  for (const [id, e] of plan.ends) {
    const c = doc.elements[id];
    if (c?.type !== 'connector') continue;
    if (e.startT !== undefined) c.start.t = e.startT;
    if (e.endT !== undefined) c.end.t = e.endT;
  }
  for (const [id, p] of plan.positions) Object.assign(doc.elements[id]!, p);
  return doc;
}

export function arrangeMind(doc: TaslakDocument, rootId: string): TaslakDocument {
  for (const [id, p] of layoutMindTree(doc, rootId)) Object.assign(doc.elements[id]!, p);
  return doc;
}

export const todo = (items: [string, boolean][]): RichDoc => [{ type: 'todo', items: items.map(([text, checked]) => ({ checked, content: [{ text }] })) }];
export const para = (text: string): RichDoc[number] => ({ type: 'p', content: [{ text }] });
export const bullets = (items: string[]): RichDoc[number] => ({ type: 'ul', items: items.map((t) => [{ text: t }]) });
export const hue = (h: Hue) => ({ style: { color: h } });
