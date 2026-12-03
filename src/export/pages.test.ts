// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { boundEnd, createConnector, createShape } from '../model/defaults';
import { createDocument } from '../model/document';
import type { Element } from '../model/types';
import { framePages } from './pages';
import { renderPdfPages } from './pdf';
import { renderSvgFile } from './svg';
import { setupExportEnv } from './testEnv';

beforeAll(setupExportEnv);

function doc() {
  const d = createDocument();
  const add = (e: Element) => ((e.z = Object.keys(d.elements).length), (d.elements[e.id] = e), e);
  const f2 = add(createShape('frame', 900, 200, { text: 'Ekran 2' }));
  const f1 = add(createShape('frame', 200, 210, { text: 'Ekran 1' }));
  const a = add(createShape('rect', 150, 200, { text: 'Giriş', parentId: f1.id }));
  const b = add(createShape('rect', 250, 300, { text: 'Panel', parentId: f1.id }));
  const c = add(createShape('rect', 900, 200, { text: 'Ayarlar', parentId: f2.id }));
  const inner = add(createConnector(boundEnd(a.id), boundEnd(b.id)));
  const across = add(createConnector(boundEnd(b.id), boundEnd(c.id)));
  add(createShape('rect', 600, 800, { text: 'Dışarıda' }));
  return { d, f1, f2, inner, across, c };
}

describe('frames as pages', () => {
  it('orders frames left to right and collects their contents', () => {
    const { d, f1, f2, inner, across, c } = doc();
    const pages = framePages(d);
    expect(pages.map((p) => p.title)).toEqual(['Ekran 1', 'Ekran 2']);
    expect(pages[0]!.frameId).toBe(f1.id);
    expect(pages[0]!.ids).toContain(inner.id);
    expect(pages[0]!.ids).not.toContain(across.id);
    expect(pages[1]!.ids.sort()).toEqual([f2.id, c.id].sort());
  });

  it('writes one PDF page per frame', async () => {
    const { d } = doc();
    const bytes = (await renderPdfPages(d, { theme: 'light', margin: 24, background: 'white', grid: false, page: 'a4', orientation: 'landscape' }, framePages(d).map((p) => p.ids)))!;
    const text = new TextDecoder('latin1').decode(bytes);
    expect((text.match(/\/Type \/Page\b/g) ?? []).length).toBe(2);
  });

  it('SVG file embeds its fonts', async () => {
    const { d } = doc();
    const svg = (await renderSvgFile(d, { theme: 'light', margin: 24, background: 'transparent', grid: false }))!;
    expect(svg.startsWith('<?xml')).toBe(true);
    expect(svg).toContain('@font-face');
    expect(svg).toContain('Dışarıda');
  });
});
