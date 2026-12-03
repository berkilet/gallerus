/** What pasted foreign text becomes on the canvas (SPEC 4.1 / Phase 7). Pure, unit tested. */
import { parseTable, tableToChart } from '../model/chart';
import { createText } from '../model/defaults';
import type { ChartData, TextElement } from '../model/types';
import { looksLikeMermaid } from '../mermaid/parse';
import { fitTextHeight } from '../store/commands';
import { measureText } from '../text/layout';
import { effectiveWeight } from '../text/fonts';

export type PasteIntent = { kind: 'mermaid' } | { kind: 'chart'; chart: ChartData } | { kind: 'text' };

export function pasteIntent(text: string): PasteIntent {
  if (looksLikeMermaid(text)) return { kind: 'mermaid' };
  const grid = parseTable(text);
  // A chart needs at least two rows and a real table shape (several cells per row, or one number per line).
  const tabular = grid.length >= 2 && (grid.some((r) => r.length >= 2) || grid.every((r) => r.length === 1));
  const chart = tabular ? tableToChart(grid) : null;
  if (chart && chart.labels.length >= 2) return { kind: 'chart', chart };
  return { kind: 'text' };
}

export function pastedText(text: string): TextElement {
  const clean = text.replace(/\r\n?/g, '\n').trim();
  const el = createText(0, 0, { text: clean });
  const spec = { font: el.style.font, size: el.style.fontSize, weight: effectiveWeight(el.style.font, el.style.fontWeight) };
  const longest = Math.max(...clean.split('\n').map((l) => measureText(l, spec)));
  el.w = Math.min(480, Math.max(80, Math.ceil(longest + 16)));
  fitTextHeight(el);
  return el;
}
