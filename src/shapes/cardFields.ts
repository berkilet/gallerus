/** Card fields (KART.md): priority, labels, people, dates. Pure helpers shared by the renderer, editors and templates. */
import type { CardLabel, ColorRef, Priority, ShapeElement, TaslakDocument } from '../model/types';
import { HUES, type Hue } from '../style/palette';

export const PRIORITIES: Priority[] = ['low', 'medium', 'high'];

/** Priority → palette hue (strip and flag). */
export const PRIORITY_HUE: Record<Priority, Hue> = { low: 'blue', medium: 'orange', high: 'red' };

/** Keyboard digit per priority ('0' = none). */
export const PRIORITY_KEY: Record<Priority | 'none', string> = { low: '1', medium: '2', high: '3', none: '0' };

/** Hue of the strip on top of the card: the priority's, else the manual strip's (card colour), else none. */
export function stripeHue(el: Pick<ShapeElement, 'priority' | 'stripe' | 'style'>): ColorRef | null {
  if (el.priority) return PRIORITY_HUE[el.priority];
  return el.stripe ? el.style.color : null;
}

const fold = (s: string) => s.trim().toLocaleLowerCase('tr-TR');

function cards(doc: TaslakDocument): ShapeElement[] {
  return Object.values(doc.elements).filter((e): e is ShapeElement => e.type === 'shape' && e.shape === 'card');
}

/** Labels used on cards in the document (first colour wins), excluding those already on `skip`; sorted by use. */
export function labelSuggestions(doc: TaslakDocument, skip: CardLabel[] = []): CardLabel[] {
  const have = new Set(skip.map((l) => fold(l.text)));
  const seen = new Map<string, { label: CardLabel; n: number }>();
  for (const c of cards(doc))
    for (const l of c.labels ?? []) {
      const k = fold(l.text);
      if (!k || have.has(k)) continue;
      const s = seen.get(k);
      if (s) s.n++;
      else seen.set(k, { label: { text: l.text.trim(), color: l.color }, n: 1 });
    }
  return [...seen.values()].sort((a, b) => b.n - a.n || a.label.text.localeCompare(b.label.text, 'tr')).map((s) => s.label);
}

/** Colour for a new label named `text`: the colour it already has elsewhere in the document, else the next unused hue. */
export function labelColor(doc: TaslakDocument, text: string): Hue {
  const k = fold(text);
  for (const c of cards(doc)) for (const l of c.labels ?? []) if (fold(l.text) === k) return l.color;
  const used = new Set(cards(doc).flatMap((c) => (c.labels ?? []).map((l) => l.color)));
  return HUES.find((h) => h !== 'gray' && !used.has(h)) ?? 'blue';
}

/** Adds a label unless a label with the same name (Turkish case-insensitive) is already there. */
export function withLabel(labels: CardLabel[] | undefined, label: CardLabel): CardLabel[] {
  const list = labels ?? [];
  return list.some((l) => fold(l.text) === fold(label.text)) ? list : [...list, label];
}

/** People assigned on other cards of the document, most used first. */
export function assigneeSuggestions(doc: TaslakDocument, current?: string): string[] {
  const n = new Map<string, number>();
  for (const c of cards(doc)) {
    const a = c.assignee?.trim();
    if (a && fold(a) !== fold(current ?? '')) n.set(a, (n.get(a) ?? 0) + 1);
  }
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'tr')).map(([a]) => a);
}

// ---- Dates ----

const pad = (n: number) => String(n).padStart(2, '0');
export const toIso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** `gg.aa.yyyy` (also `g.a.yyyy`, `-` or `/` separators, two-digit years) → ISO, or null when not a real date. */
export function parseTrDate(text: string): string | null {
  const m = /^\s*(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})\s*$/.exec(text);
  if (!m) return null;
  const d = Number(m[1]);
  const mo = Number(m[2]);
  let y = Number(m[3]);
  if (m[3]!.length === 2) y += 2000;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return toIso(y, mo, d);
}

/** Weeks of a month, Monday first; days outside the month are null. `month` is 1–12. */
export function monthGrid(year: number, month: number): (number | null)[][] {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay(); // 0 = Sunday
  const lead = (first + 6) % 7;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: (number | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

// ---- Templates ----

const URGENT = new Set(['acil', 'öncelikli', 'yüksek öncelik', 'urgent', 'high priority']);

/**
 * Template cards: an "Acil" / "Öncelikli" label or a hand-made red strip becomes `priority: 'high'` (the label is
 * removed, the strip is then the priority's). Everything else stays. Not applied to user files.
 */
export function priorityFromLegacy<T extends Pick<ShapeElement, 'labels' | 'stripe' | 'style' | 'priority'>>(el: T): T {
  const urgent = (el.labels ?? []).some((l) => URGENT.has(fold(l.text)));
  const redStrip = !!el.stripe && el.style.color === 'red';
  if (!urgent && !redStrip) return el;
  const out = { ...el, priority: el.priority ?? ('high' as Priority) };
  out.labels = (el.labels ?? []).filter((l) => !URGENT.has(fold(l.text)));
  if (redStrip) {
    out.stripe = false;
    out.style = { ...el.style, color: 'gray' };
  }
  return out;
}
