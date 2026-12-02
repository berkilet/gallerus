// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { FontKey, FontWeight } from '../text/fonts';
import { setMeasurer } from '../text/layout';
import { fontkitMeasurer, fontPath } from '../text/testMeasurer';
import { setFontLoader } from './fontData';
import { pdfLayout, renderPdf } from './pdf';
import { acceptanceDocument } from './sample';
import { buildSvg } from './svg';
import { boundEnd, createConnector } from '../model/defaults';

const FAMILY: Record<string, FontKey> = { Inter: 'inter', 'Source Serif 4': 'serif', 'JetBrains Mono': 'mono', Caveat: 'hand' };

/** jsdom has no layout engine: give svg2pdf a fontkit-backed getBBox / canvas measureText. */
function polyfillTextMeasurement() {
  const measure = (text: string, family: string, size: number, weight: number) =>
    fontkitMeasurer(text, { font: FAMILY[family.replace(/["']/g, '').split(',')[0]!.trim()] ?? 'inter', size, weight: (weight >= 600 ? 700 : weight >= 500 ? 500 : 400) as FontWeight });
  const weightOf = (w: string | null) => (w === 'bold' ? 700 : w === 'normal' || !w ? 400 : Number(w));
  (SVGElement.prototype as unknown as { getBBox: () => DOMRect }).getBBox = function (this: SVGElement) {
    const size = parseFloat(this.getAttribute('font-size') ?? '16');
    const width = measure(this.textContent ?? '', this.getAttribute('font-family') ?? 'Inter', size, weightOf(this.getAttribute('font-weight')));
    return { x: 0, y: 0, width, height: size } as DOMRect;
  };
  HTMLCanvasElement.prototype.getContext = function () {
    return {
      font: '16px Inter',
      measureText(this: { font: string }, text: string) {
        const m = /(\d+|bold|normal)?\s*([\d.]+)px\s+(.+)$/.exec(this.font);
        return { width: measure(text, m?.[3] ?? 'Inter', Number(m?.[2] ?? 16), weightOf(m?.[1] ?? null)) };
      },
    };
  } as unknown as typeof HTMLCanvasElement.prototype.getContext;
}

beforeAll(() => {
  polyfillTextMeasurement();
  setMeasurer(fontkitMeasurer);
  setFontLoader(async (font, weight, italic) => new Uint8Array(readFileSync(fontPath(font, weight, italic))));
});

const opts = { theme: 'light' as const, margin: 24, background: 'white' as const, grid: false };

describe('SVG export', () => {
  it('matches the snapshot and never uses foreignObject', () => {
    const out = buildSvg(acceptanceDocument(), opts)!;
    expect(out.svg).not.toMatch(/foreignObject/i);
    expect(out.svg).toContain('Şirket İşleyişi – Onay Süreci');
    expect(out.svg).toMatchSnapshot();
  });

  it('dark theme re-colors from palette tokens', () => {
    const light = buildSvg(acceptanceDocument(), opts)!.svg;
    const dark = buildSvg(acceptanceDocument(), { ...opts, theme: 'dark' })!.svg;
    expect(light).toContain('#E8F1FC');
    expect(dark).not.toContain('#E8F1FC');
    expect(dark).toContain('#1E2E45');
  });

  it('exports only the requested elements', () => {
    const all = buildSvg(acceptanceDocument(), opts)!;
    const one = buildSvg(acceptanceDocument(), { ...opts, ids: ['s2'] })!;
    expect(one.width).toBeLessThan(all.width);
    expect(one.svg).toContain('Talep oluşturulur');
    expect(one.svg).not.toContain('Uygun mu?');
  });

  it('collects the used fonts', () => {
    const out = buildSvg(acceptanceDocument(), opts)!;
    const keys = out.fonts.map((f) => `${f.font}-${f.weight}`).sort();
    expect(keys).toEqual(['hand-400', 'inter-400', 'inter-700']);
  });

  it('returns null for an empty selection', () => {
    expect(buildSvg(acceptanceDocument(), { ...opts, ids: [] })).toBeNull();
  });

  it('adds grid dots and background when requested', () => {
    const out = buildSvg(acceptanceDocument(), { ...opts, grid: true, background: 'transparent' })!.svg;
    expect(out).toContain('<circle');
    expect(out).not.toMatch(/^<svg[^>]*><rect/);
  });
});

describe('PDF export', () => {
  it('embeds fonts and keeps Turkish text extractable', async () => {
    const bytes = (await renderPdf(acceptanceDocument(), { ...opts, page: 'fit', orientation: 'landscape' }))!;
    const raw = Buffer.from(bytes).toString('latin1');
    expect(raw.startsWith('%PDF-')).toBe(true);
    // TrueType font programs are embedded (FontFile2) for each used font.
    expect((raw.match(/\/FontFile2/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(raw).toMatch(/\/BaseFont \/Inter/);

    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const pdf = await pdfjs.getDocument({ data: bytes, useSystemFonts: false, disableFontFace: true }).promise;
    const page = await pdf.getPage(1);
    const content = await page.getTextContent();
    const text = content.items.map((i) => ('str' in i ? i.str : '')).join(' ');
    expect(text).toContain('Şirket İşleyişi – Onay Süreci');
    expect(text).toContain('çğıİöşü');
    expect(text).toContain('ÇĞIÖŞÜ');
    expect(text).toContain('Hukuk görüşü');
  }, 30000);

  it('fits A4 pages with margins, centred', () => {
    const L = pdfLayout(2000, 1000, 'a4', 'landscape');
    expect(L.pageW).toBeCloseTo(841.89);
    expect(L.w).toBeLessThanOrEqual(841.89 - 56 + 0.01);
    expect(L.x).toBeCloseTo((L.pageW - L.w) / 2);
    const fit = pdfLayout(800, 600, 'fit', 'portrait');
    expect(fit).toEqual({ pageW: 600, pageH: 450, x: 0, y: 0, w: 600, h: 450 });
  });
});

describe('connectors in export', () => {
  function withConnectors() {
    const doc = acceptanceDocument();
    const c1 = createConnector(boundEnd('s2'), boundEnd('s3'), { text: 'Gönderilir' });
    c1.id = 'c1';
    const c2 = createConnector(boundEnd('s4', 'bottom'), boundEnd('s8'), { text: 'Hayır → İade', routing: 'curve', endCap: 'triangle', startCap: 'diamondOpen' });
    c2.id = 'c2';
    c1.z = 20;
    c2.z = 21;
    doc.elements.c1 = c1;
    doc.elements.c2 = c2;
    return doc;
  }

  it('renders connector paths, caps and labels without foreignObject', () => {
    const out = buildSvg(withConnectors(), opts)!;
    expect(out.svg).not.toMatch(/foreignObject/i);
    expect(out.svg).toContain('Gönderilir');
    expect(out.svg).toContain('Hayır → İade');
    expect(out.svg).toMatch(/ C[\d.-]+ [\d.-]+ [\d.-]+/); // bezier curve
    expect(out.svg).toMatchSnapshot();
  });

  it('exports connector labels as selectable PDF text', async () => {
    const bytes = (await renderPdf(withConnectors(), { ...opts, page: 'fit', orientation: 'landscape' }))!;
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const pdf = await pdfjs.getDocument({ data: bytes, useSystemFonts: false, disableFontFace: true }).promise;
    const text = (await (await pdf.getPage(1)).getTextContent()).items.map((i) => ('str' in i ? i.str : '')).join(' ');
    expect(text).toContain('Gönderilir');
    expect(text).toContain('İade');
  }, 30000);
});

describe('phase 3 shapes in PDF', () => {
  it('keeps person cards, swimlane lane titles (rotated) and table cells as text', async () => {
    const { createShape } = await import('../model/defaults');
    const { createDocument } = await import('../model/document');
    const doc = createDocument();
    const els = [
      createShape('person', 100, 100, { text: 'Ayşe Yılmaz\nHukuk Müdürü\nHukuk Birimi' }),
      createShape('pool', 700, 400, { text: 'Onay Süreci' }),
      createShape('table', 100, 400, { cells: [['Şirket', 'Pay'], ['Enerji A.Ş.', '%51']] }),
      createShape('company', 100, 600, { text: 'Proje Şirketi', tag: 'SPV' }),
    ];
    els.forEach((e, i) => ((e.z = i), (doc.elements[e.id] = e)));
    const bytes = (await renderPdf(doc, { ...opts, page: 'fit', orientation: 'landscape' }))!;
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const pdf = await pdfjs.getDocument({ data: bytes, useSystemFonts: false, disableFontFace: true }).promise;
    const text = (await (await pdf.getPage(1)).getTextContent()).items.map((i) => ('str' in i ? i.str : '')).join(' ');
    for (const s of ['Ayşe Yılmaz', 'Hukuk Müdürü', 'Kulvar 1', 'Onay Süreci', 'Enerji A.Ş.', '%51', 'SPV', 'AY']) expect(text).toContain(s);
  }, 30000);
});

describe('wireframe fonts in PDF', () => {
  it('embeds every weight the components draw with (button labels are 500)', async () => {
    const { createWf } = await import('../model/wireframe');
    const { createDocument } = await import('../model/document');
    const doc = createDocument();
    const els = [createWf('button', 100, 50, { text: 'Giriş yap' }), createWf('badge', 300, 50, { text: 'Canlı' }), createWf('card', 100, 300, { text: 'Şirket özeti\nİçerik' })];
    els.forEach((e, i) => ((e.z = i), (doc.elements[e.id] = e)));
    const out = buildSvg(doc, opts)!;
    expect(out.fonts.map((f) => `${f.font}-${f.weight}`).sort()).toEqual(['inter-400', 'inter-500', 'inter-700']);
    const bytes = (await renderPdf(doc, { ...opts, page: 'fit', orientation: 'landscape' }))!;
    const raw = Buffer.from(bytes).toString('latin1');
    expect(raw).not.toMatch(/\/BaseFont \/Times/);
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const pdf = await pdfjs.getDocument({ data: bytes, useSystemFonts: false, disableFontFace: true }).promise;
    const text = (await (await pdf.getPage(1)).getTextContent()).items.map((i) => ('str' in i ? i.str : '')).join(' ');
    for (const s of ['Giriş yap', 'Canlı', 'Şirket özeti', 'İçerik']) expect(text).toContain(s);
  }, 30000);
});

describe('cards in PDF', () => {
  it('embeds italic and bold-italic Inter and keeps rich text extractable', async () => {
    const { createShape } = await import('../model/defaults');
    const { createDocument } = await import('../model/document');
    const doc = createDocument();
    const card = createShape('card', 200, 200, {
      text: 'Sözleşme incelemesi',
      labels: [{ text: 'Öncelikli', color: 'red' }],
      due: '2025-03-14',
      assignee: 'Ayşe Yılmaz',
      body: [
        { type: 'p', content: [{ text: 'Şartlar ' }, { text: 'italik', marks: ['i'] }, { text: ' ve ' }, { text: 'kalın italik', marks: ['b', 'i'] }] },
        { type: 'todo', items: [{ checked: true, content: [{ text: 'İmza' }] }, { checked: false, content: [{ text: 'Ödeme' }] }] },
      ],
    });
    const { fitTextHeight } = await import('../store/commands');
    fitTextHeight(card);
    doc.elements[card.id] = card;
    const out = buildSvg(doc, opts)!;
    const keys = out.fonts.map((f) => `${f.font}-${f.weight}${f.italic ? 'i' : ''}`).sort();
    expect(keys).toEqual(expect.arrayContaining(['inter-400i', 'inter-700i', 'inter-700', 'inter-400']));
    const bytes = (await renderPdf(doc, { ...opts, page: 'fit', orientation: 'landscape' }))!;
    expect(Buffer.from(bytes).toString('latin1')).not.toMatch(/\/BaseFont \/Times/);
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const pdf = await pdfjs.getDocument({ data: bytes, useSystemFonts: false, disableFontFace: true }).promise;
    const text = (await (await pdf.getPage(1)).getTextContent()).items.map((i) => ('str' in i ? i.str : '')).join(' ');
    for (const s of ['Sözleşme incelemesi', 'Öncelikli', '14.03.2025', 'italik', 'kalın italik', 'İmza', 'Ödeme', '1/2', 'AY']) expect(text).toContain(s);
  }, 30000);
});
