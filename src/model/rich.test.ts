import { beforeAll, describe, expect, it } from 'vitest';
import { setMeasurer } from '../text/layout';
import { CHECK_INDENT, layoutRich, LIST_INDENT } from '../text/richLayout';
import { fontkitMeasurer } from '../text/testMeasurer';
import { checklistProgress, fromTiptap, isEmptyRich, richToPlain, toTiptap, type RichDoc } from './rich';

beforeAll(() => setMeasurer(fontkitMeasurer));

const sample: RichDoc = [
  { type: 'p', content: [{ text: 'Sözleşme ' }, { text: 'mutlaka', marks: ['b'] }, { text: ' incelenmeli', marks: ['i', 'u'] }, { text: ' — bkz. ' }, { text: 'kılavuz', href: 'https://ornek.com' }] },
  { type: 'ul', items: [[{ text: 'Birinci' }], [{ text: 'İkinci' }]] },
  { type: 'ol', items: [[{ text: 'Adım 1' }]] },
  { type: 'todo', items: [{ checked: true, content: [{ text: 'Taslak hazır' }] }, { checked: false, content: [{ text: 'İmza' }] }, { checked: true, content: [{ text: 'Arşiv' }] }] },
];

describe('rich text model', () => {
  it('round-trips through TipTap JSON', () => {
    expect(fromTiptap(toTiptap(sample) as never)).toEqual(sample);
  });

  it('reads TipTap specifics (hard breaks, nested lists, trailing empty paragraph)', () => {
    const json = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'a' }, { type: 'hardBreak' }, { type: 'text', text: 'b' }] },
        { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x' }] }, { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'y' }] }] }] }] }] },
        { type: 'paragraph' },
      ],
    };
    const doc = fromTiptap(json);
    expect(doc).toHaveLength(2);
    expect(richToPlain(doc)).toBe('a\nb\nx\ny');
  });

  it('counts checklist progress and detects empty bodies', () => {
    expect(checklistProgress(sample)).toEqual({ done: 2, total: 3 });
    expect(isEmptyRich([{ type: 'p', content: [] }])).toBe(true);
    expect(isEmptyRich(sample)).toBe(false);
  });
});

describe('rich layout', () => {
  it('wraps mixed-style runs inside the width and keeps marks', () => {
    const l = layoutRich(sample, 160, 'inter', 13);
    for (const line of l.lines) for (const r of line.runs) expect(r.x + r.width).toBeLessThanOrEqual(160 + 0.5);
    const all = l.lines.flatMap((x) => x.runs);
    expect(all.some((r) => r.bold && r.text.includes('mutlaka'))).toBe(true);
    expect(all.some((r) => r.italic && r.underline)).toBe(true);
    expect(all.some((r) => r.href === 'https://ornek.com' && r.underline)).toBe(true);
  });

  it('indents list and checklist items and marks their first line', () => {
    const l = layoutRich(sample, 400, 'inter', 13);
    const bullets = l.lines.filter((x) => x.marker?.kind === 'bullet');
    const checks = l.lines.filter((x) => x.marker?.kind === 'check');
    expect(bullets).toHaveLength(2);
    expect(bullets[0]!.runs[0]!.x).toBe(LIST_INDENT);
    expect(checks.map((c) => c.marker!.checked)).toEqual([true, false, true]);
    expect(checks[0]!.runs[0]!.x).toBe(CHECK_INDENT);
    expect(l.lines.find((x) => x.marker?.kind === 'number')!.marker!.label).toBe('1.');
  });

  it('italic text is measured with the italic font', () => {
    const a = layoutRich([{ type: 'p', content: [{ text: 'Şirket İşleyişi' }] }], 999, 'inter', 14).lines[0]!.runs[0]!.width;
    const b = layoutRich([{ type: 'p', content: [{ text: 'Şirket İşleyişi', marks: ['i'] }] }], 999, 'inter', 14).lines[0]!.runs[0]!.width;
    expect(a).not.toBeCloseTo(b, 3);
  });
});
