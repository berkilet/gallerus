/**
 * Card rich text (SPEC 4.3): Taslak's own compact JSON, independent of the editor library. TipTap JSON is
 * converted on the way in and out, so the document format never depends on TipTap.
 */
export type Mark = 'b' | 'i' | 'u';

export interface Inline {
  text: string;
  marks?: Mark[];
  href?: string;
}

export type RichBlock =
  | { type: 'p'; content: Inline[] }
  | { type: 'ul'; items: Inline[][] }
  | { type: 'ol'; items: Inline[][] }
  | { type: 'todo'; items: { checked: boolean; content: Inline[] }[] };

export type RichDoc = RichBlock[];

export function plain(content: Inline[]): string {
  return content.map((i) => i.text).join('');
}

export function richToPlain(doc: RichDoc): string {
  return doc
    .map((b) => (b.type === 'p' ? plain(b.content) : b.type === 'todo' ? b.items.map((i) => plain(i.content)).join('\n') : b.items.map(plain).join('\n')))
    .join('\n');
}

export function checklistProgress(doc: RichDoc | undefined): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const b of doc ?? []) if (b.type === 'todo') for (const it of b.items) ((total += 1), (done += it.checked ? 1 : 0));
  return { done, total };
}

export function isEmptyRich(doc: RichDoc | undefined): boolean {
  return !doc || doc.every((b) => (b.type === 'p' ? plain(b.content).trim() === '' : b.items.length === 0));
}

// ---- TipTap (ProseMirror JSON) conversion ----

interface PMNode {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  content?: PMNode[];
}

function inlinesOf(node: PMNode | undefined): Inline[] {
  const out: Inline[] = [];
  for (const n of node?.content ?? []) {
    if (n.type === 'hardBreak') {
      out.push({ text: '\n' });
      continue;
    }
    if (n.type !== 'text' || !n.text) continue;
    const marks: Mark[] = [];
    let href: string | undefined;
    for (const m of n.marks ?? []) {
      if (m.type === 'bold') marks.push('b');
      if (m.type === 'italic') marks.push('i');
      if (m.type === 'underline') marks.push('u');
      if (m.type === 'link' && typeof m.attrs?.href === 'string') href = m.attrs.href;
    }
    const inline: Inline = { text: n.text };
    if (marks.length) inline.marks = marks;
    if (href) inline.href = href;
    out.push(inline);
  }
  return out;
}

/** First paragraph of a list item plus any nested list items flattened after it. */
function itemInlines(item: PMNode): Inline[][] {
  const out: Inline[][] = [];
  for (const c of item.content ?? []) {
    if (c.type === 'paragraph') out.push(inlinesOf(c));
    else if (c.content) for (const sub of c.content) out.push(...itemInlines(sub));
  }
  return out.length ? out : [[]];
}

export function fromTiptap(json: PMNode): RichDoc {
  const doc: RichDoc = [];
  for (const n of json.content ?? []) {
    if (n.type === 'paragraph' || n.type === 'heading') doc.push({ type: 'p', content: inlinesOf(n) });
    else if (n.type === 'bulletList') doc.push({ type: 'ul', items: (n.content ?? []).flatMap(itemInlines) });
    else if (n.type === 'orderedList') doc.push({ type: 'ol', items: (n.content ?? []).flatMap(itemInlines) });
    else if (n.type === 'taskList')
      doc.push({ type: 'todo', items: (n.content ?? []).map((it) => ({ checked: !!it.attrs?.checked, content: itemInlines(it)[0] ?? [] })) });
  }
  // Drop a trailing empty paragraph (editors always keep one).
  while (doc.length && doc[doc.length - 1]!.type === 'p' && plain((doc[doc.length - 1] as { content: Inline[] }).content) === '') doc.pop();
  return doc;
}

function pmInlines(content: Inline[]): PMNode[] {
  const out: PMNode[] = [];
  for (const i of content) {
    const parts = i.text.split('\n');
    parts.forEach((t, k) => {
      if (k > 0) out.push({ type: 'hardBreak' });
      if (!t) return;
      const marks = (i.marks ?? []).map((m) => ({ type: m === 'b' ? 'bold' : m === 'i' ? 'italic' : 'underline' }));
      const all = i.href ? [...marks, { type: 'link', attrs: { href: i.href } }] : marks;
      out.push(all.length ? { type: 'text', text: t, marks: all } : { type: 'text', text: t });
    });
  }
  return out;
}

const para = (content: Inline[]): PMNode => {
  const c = pmInlines(content);
  return c.length ? { type: 'paragraph', content: c } : { type: 'paragraph' };
};

export function toTiptap(doc: RichDoc | undefined): PMNode {
  const content: PMNode[] = (doc ?? []).map((b) => {
    if (b.type === 'p') return para(b.content);
    if (b.type === 'todo') return { type: 'taskList', content: b.items.map((it) => ({ type: 'taskItem', attrs: { checked: it.checked }, content: [para(it.content)] })) };
    return { type: b.type === 'ul' ? 'bulletList' : 'orderedList', content: b.items.map((it) => ({ type: 'listItem', content: [para(it)] })) };
  });
  return { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] };
}
