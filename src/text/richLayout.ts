/** Line breaking for card rich text: mixed bold / italic runs, lists and checklists (uses TextLayout's measurer). */
import type { Inline, RichDoc } from '../model/rich';
import type { FontKey, FontWeight } from './fonts';
import { hasItalic } from './fonts';
import { LINE_HEIGHT, measureText } from './layout';

export interface RichRun {
  text: string;
  x: number;
  width: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  href?: string;
}

export interface RichLine {
  y: number;
  runs: RichRun[];
  /** List marker drawn before the first line of an item. */
  marker?: { kind: 'bullet' | 'number' | 'check'; label?: string; checked?: boolean; block: number; item: number };
}

export interface RichLayout {
  lines: RichLine[];
  height: number;
  lineHeight: number;
}

export const LIST_INDENT = 18;
export const CHECK_INDENT = 22;
const BLOCK_GAP = 4;

interface Token {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  href?: string;
  space: boolean;
  newline?: boolean;
}

function tokens(content: Inline[], baseBold: boolean): Token[] {
  const out: Token[] = [];
  for (const i of content) {
    const st = { bold: baseBold || !!i.marks?.includes('b'), italic: !!i.marks?.includes('i'), underline: !!i.marks?.includes('u') || !!i.href, href: i.href };
    for (const part of i.text.split(/(\n|\s+)/)) {
      if (!part) continue;
      if (part === '\n') out.push({ ...st, text: '', space: false, newline: true });
      else out.push({ ...st, text: part, space: /^\s+$/.test(part) });
    }
  }
  return out;
}

export function layoutRich(doc: RichDoc, width: number, font: FontKey, size: number, weight: FontWeight = 400): RichLayout {
  const lh = size * LINE_HEIGHT;
  const lines: RichLine[] = [];
  let y = 0;
  const w = (t: Token) => measureText(t.text, { font, size, weight: t.bold ? 700 : weight, italic: t.italic && hasItalic(font) });

  const flow = (content: Inline[], indent: number, marker?: RichLine['marker']) => {
    const avail = Math.max(20, width - indent);
    let runs: RichRun[] = [];
    let x = 0;
    let first = true;
    const flush = () => {
      // trim trailing spaces
      while (runs.length && /^\s+$/.test(runs[runs.length - 1]!.text)) runs.pop();
      lines.push({ y, runs: runs.map((r) => ({ ...r, x: r.x + indent })), marker: first ? marker : undefined });
      first = false;
      y += lh;
      runs = [];
      x = 0;
    };
    const push = (t: Token, text: string, tw: number) => {
      const last = runs[runs.length - 1];
      if (last && last.bold === t.bold && last.italic === t.italic && last.underline === t.underline && last.href === t.href) {
        last.text += text;
        last.width += tw;
      } else runs.push({ text, x, width: tw, bold: t.bold, italic: t.italic, underline: t.underline, href: t.href });
      x += tw;
    };
    for (const t of tokens(content, false)) {
      if (t.newline) {
        flush();
        continue;
      }
      if (t.space && x === 0) continue;
      const tw = w(t);
      if (!t.space && x > 0 && x + tw > avail) flush();
      if (!t.space && tw > avail) {
        // very long word: break by characters
        let chunk = '';
        for (const ch of t.text) {
          const cw = w({ ...t, text: chunk + ch });
          if (chunk && x + cw > avail) {
            push(t, chunk, w({ ...t, text: chunk }));
            flush();
            chunk = ch;
          } else chunk += ch;
        }
        if (chunk) push(t, chunk, w({ ...t, text: chunk }));
        continue;
      }
      push(t, t.text, tw);
    }
    flush();
  };

  doc.forEach((b, bi) => {
    if (bi > 0) y += BLOCK_GAP;
    if (b.type === 'p') flow(b.content, 0);
    else if (b.type === 'todo') b.items.forEach((it, ii) => flow(it.content, CHECK_INDENT, { kind: 'check', checked: it.checked, block: bi, item: ii }));
    else b.items.forEach((it, ii) => flow(it, LIST_INDENT, { kind: b.type === 'ul' ? 'bullet' : 'number', label: `${ii + 1}.`, block: bi, item: ii }));
  });
  return { lines, height: lines.length ? y : 0, lineHeight: lh };
}
