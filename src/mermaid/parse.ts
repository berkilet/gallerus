/**
 * Mermaid flowchart subset (SPEC 2, "Metinden diyagram"): `flowchart`/`graph` + direction, nodes with the common
 * shapes, edges (solid, dotted, thick; arrow, open, circle and both-way ends; labels), chains (`A --> B --> C`),
 * `&` groups, `subgraph … end`, comments. Styling statements are ignored. Own small parser, no dependency.
 */

export type MermaidDirection = 'TD' | 'LR' | 'BT' | 'RL';
export type MermaidShape =
  | 'rect'
  | 'round'
  | 'stadium'
  | 'subroutine'
  | 'cylinder'
  | 'circle'
  | 'diamond'
  | 'hexagon'
  | 'parallelogram'
  | 'trapezoid'
  | 'flag';

export interface MermaidNode {
  id: string;
  text: string;
  shape: MermaidShape;
  /** Subgraph the node was first defined in. */
  group: string | null;
}

export interface MermaidEdge {
  from: string;
  to: string;
  text: string;
  line: 'solid' | 'dotted' | 'thick';
  startCap: 'none' | 'arrow' | 'circle' | 'cross';
  endCap: 'none' | 'arrow' | 'circle' | 'cross';
}

export interface MermaidGroup {
  id: string;
  title: string;
  parent: string | null;
}

export interface MermaidGraph {
  direction: MermaidDirection;
  nodes: MermaidNode[];
  edges: MermaidEdge[];
  groups: MermaidGroup[];
  /** 1-based line numbers that could not be read. */
  errors: { line: number; text: string }[];
}

const HEADER = /^\s*(flowchart|graph)(?:\s+(TD|TB|BT|LR|RL))?\s*;?\s*$/i;
const IGNORED = /^(classDef|class|style|linkStyle|click|direction|accTitle|accDescr)\b/;
const ID = /^[\p{L}\p{N}_]+/u;

export function looksLikeMermaid(text: string): boolean {
  const first = text.split(/\r?\n/).find((l) => l.trim() && !l.trim().startsWith('%%'));
  return !!first && HEADER.test(first);
}

const SHAPES: [open: string, close: string[], shape: MermaidShape][] = [
  ['(((', [')))'], 'circle'],
  ['([', ['])'], 'stadium'],
  ['[[', [']]'], 'subroutine'],
  ['[(', [')]'], 'cylinder'],
  ['((', ['))'], 'circle'],
  ['{{', ['}}'], 'hexagon'],
  ['[/', ['/]', '\\]'], 'parallelogram'],
  ['[\\', ['\\]', '/]'], 'parallelogram'],
  ['>', [']'], 'flag'],
  ['[', [']'], 'rect'],
  ['(', [')'], 'round'],
  ['{', ['}'], 'diamond'],
];

function cleanText(raw: string): string {
  let t = raw.trim();
  if (t.startsWith('"') && t.endsWith('"') && t.length >= 2) t = t.slice(1, -1);
  if (t.startsWith('`') && t.endsWith('`') && t.length >= 2) t = t.slice(1, -1);
  return t
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\\n/g, '\n')
    .trim();
}

interface Cursor {
  s: string;
  i: number;
}

const ws = (c: Cursor) => {
  while (c.i < c.s.length && /\s/.test(c.s[c.i]!)) c.i++;
};

/** Parses `id` + optional shape. Returns null when no id is at the cursor. */
function node(c: Cursor): { id: string; text?: string; shape?: MermaidShape } | null {
  ws(c);
  const m = ID.exec(c.s.slice(c.i));
  if (!m) return null;
  const id = m[0];
  c.i += id.length;
  for (const [open, closes, shape] of SHAPES) {
    if (!c.s.startsWith(open, c.i)) continue;
    let j = c.i + open.length;
    // quoted text may contain the closing delimiter
    const rest = c.s.slice(j);
    const quoted = /^\s*"/.exec(rest);
    let from = j;
    if (quoted) {
      const q = c.s.indexOf('"', j + quoted[0].length);
      if (q < 0) return null;
      from = q + 1;
    }
    let best = -1;
    let len = 0;
    for (const close of closes) {
      const k = c.s.indexOf(close, from);
      if (k >= 0 && (best < 0 || k < best)) ((best = k), (len = close.length));
    }
    if (best < 0) return null;
    const text = cleanText(c.s.slice(j, best));
    let sh = shape;
    if (shape === 'parallelogram') {
      const a = c.s[j - 1];
      const b = c.s[best];
      if ((a === '/' && b === '\\') || (a === '\\' && b === '/')) sh = 'trapezoid';
    }
    j = best + len;
    c.i = j;
    return { id, text, shape: sh };
  }
  return { id };
}

const CAP = (ch: string | undefined): MermaidEdge['endCap'] => (ch === '>' || ch === '<' ? 'arrow' : ch === 'o' ? 'circle' : ch === 'x' ? 'cross' : 'none');

/** Parses an edge operator (with an optional label) at the cursor. */
function edge(c: Cursor): Omit<MermaidEdge, 'from' | 'to'> | null {
  ws(c);
  const rest = c.s.slice(c.i);
  // Label in the middle: `-- text -->`, `== text ==>`, `-. text .->`
  const mid =
    /^(<)?--\s+(.+?)\s+(-{2,}>|-{3,}|-{2,}[ox])(?=\s|$|[\p{L}\p{N}_])/u.exec(rest) ??
    /^(<)?==\s+(.+?)\s+(={2,}>|={3,}|={2,}[ox])(?=\s|$|[\p{L}\p{N}_])/u.exec(rest) ??
    /^(<)?-\.\s*([^.\-][^]*?)\s*(\.-+>|\.-+)(?=\s|$|[\p{L}\p{N}_])/u.exec(rest);
  if (mid) {
    c.i += mid[0].length;
    const close = mid[3]!;
    const line = close.includes('=') ? 'thick' : close.includes('.') ? 'dotted' : 'solid';
    return { text: cleanText(mid[2]!), line, startCap: mid[1] ? 'arrow' : 'none', endCap: CAP(close.endsWith('>') ? '>' : /[ox]$/.test(close) ? close.slice(-1) : undefined) };
  }
  const op = /^([<ox])?(-{2,}|={2,}|-\.+-)([>ox])?(?=\s|\||$|[\p{L}\p{N}_])/u.exec(rest);
  if (!op) return null;
  // `o`/`x` right after the operator are caps only when followed by a space, a pipe or the end
  c.i += op[0].length;
  const body = op[2]!;
  const line = body.startsWith('=') ? 'thick' : body.includes('.') ? 'dotted' : 'solid';
  let text = '';
  const pipe = /^\s*\|([^|]*)\|/.exec(c.s.slice(c.i));
  if (pipe) {
    text = cleanText(pipe[1]!);
    c.i += pipe[0].length;
  }
  return { text, line, startCap: CAP(op[1]), endCap: CAP(op[3]) };
}

function splitStatements(line: string): string[] {
  // `;` ends a statement unless it is inside quotes or brackets
  const out: string[] = [];
  let cur = '';
  let depth = 0;
  let q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    if (!q && '[({'.includes(ch)) depth++;
    if (!q && '])}'.includes(ch)) depth = Math.max(0, depth - 1);
    if (ch === ';' && !q && depth === 0) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim()).filter(Boolean);
}

export function parseMermaid(text: string): MermaidGraph {
  const g: MermaidGraph = { direction: 'TD', nodes: [], edges: [], groups: [], errors: [] };
  const byId = new Map<string, MermaidNode>();
  const stack: string[] = [];
  let header = false;
  let groupSeq = 0;

  const define = (n: { id: string; text?: string; shape?: MermaidShape }) => {
    let found = byId.get(n.id);
    if (!found) {
      found = { id: n.id, text: n.id, shape: 'rect', group: stack[stack.length - 1] ?? null };
      byId.set(n.id, found);
      g.nodes.push(found);
    }
    if (n.text !== undefined) found.text = n.text;
    if (n.shape) found.shape = n.shape;
    return found;
  };

  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  lines.forEach((raw, li) => {
    const lineNo = li + 1;
    const noComment = raw.replace(/%%.*$/, '').trim();
    if (!noComment) return;
    if (!header) {
      const h = HEADER.exec(noComment);
      if (!h) return g.errors.push({ line: lineNo, text: raw.trim() });
      header = true;
      const d = (h[2] ?? 'TD').toUpperCase();
      g.direction = d === 'TB' ? 'TD' : (d as MermaidDirection);
      return;
    }
    for (const stmt of splitStatements(noComment)) {
      if (IGNORED.test(stmt)) continue;
      const sub = /^subgraph\s+(.*)$/i.exec(stmt);
      if (sub) {
        const spec = sub[1]!.trim();
        const m = /^([\p{L}\p{N}_]+)\s*\[(.*)\]$/u.exec(spec);
        const id = m ? m[1]! : /^[\p{L}\p{N}_]+$/u.test(spec) ? spec : `subgraph${++groupSeq}`;
        const title = cleanText(m ? m[2]! : spec);
        g.groups.push({ id, title, parent: stack[stack.length - 1] ?? null });
        stack.push(id);
        continue;
      }
      if (/^end$/i.test(stmt)) {
        if (stack.length) stack.pop();
        else g.errors.push({ line: lineNo, text: stmt });
        continue;
      }
      if (!parseChain(stmt)) g.errors.push({ line: lineNo, text: stmt });
    }
  });

  function parseChain(stmt: string): boolean {
    const c: Cursor = { s: stmt, i: 0 };
    const groupAt = (): { id: string; text?: string; shape?: MermaidShape }[] | null => {
      const first = node(c);
      if (!first) return null;
      const list = [first];
      for (;;) {
        const save = c.i;
        ws(c);
        if (c.s[c.i] !== '&') {
          c.i = save;
          break;
        }
        c.i++;
        const n = node(c);
        if (!n) return null;
        list.push(n);
      }
      return list;
    };
    let left = groupAt();
    if (!left) return false;
    const parsed: { a: typeof left; e: NonNullable<ReturnType<typeof edge>>; b: typeof left }[] = [];
    for (;;) {
      ws(c);
      if (c.i >= c.s.length) break;
      const e = edge(c);
      if (!e) return false;
      const right = groupAt();
      if (!right) return false;
      parsed.push({ a: left, e, b: right });
      left = right;
    }
    // define nodes in reading order, then add edges
    const seen = new Set<string>();
    const all = [parsed.length ? parsed[0]!.a : left, ...parsed.map((p) => p.b)].flat();
    for (const n of all) {
      if (!seen.has(n.id) || n.text !== undefined) define(n);
      seen.add(n.id);
    }
    for (const p of parsed) for (const a of p.a) for (const b of p.b) g.edges.push({ from: a.id, to: b.id, ...p.e });
    return true;
  }

  if (!header && !g.errors.length) g.errors.push({ line: 1, text: '' });
  return g;
}
