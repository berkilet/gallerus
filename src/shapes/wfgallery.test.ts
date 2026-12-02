import { writeFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildSvg } from '../export/svg';
import { createShape } from '../model/defaults';
import { createDocument } from '../model/document';
import type { ShapeElement, WfComponent } from '../model/types';
import { createWf, WF_DEFAULTS } from '../model/wireframe';
import { setMeasurer } from '../text/layout';
import { fontkitMeasurer } from '../text/testMeasurer';

/** Every wireframe component in each state, plus the device frames ($GALLERY_OUT for visual review). */
export function wfGallery() {
  const doc = createDocument();
  let x = 0, y = 0, rowH = 0, z = 0;
  const put = (el: ShapeElement) => {
    if (x + el.w > 1500) ((x = 0), (y += rowH + 40), (rowH = 0));
    el.x = x;
    el.y = y;
    el.z = z++;
    doc.elements[el.id] = el;
    x += el.w + 40;
    rowH = Math.max(rowH, el.h);
  };
  for (const c of Object.keys(WF_DEFAULTS) as WfComponent[]) {
    const base = createWf(c, 0, 0);
    if (base.w > 700) base.w = 700;
    put(base);
    if (['button', 'input', 'checkbox', 'toggle', 'alert', 'badge'].includes(c)) {
      put(createWf(c, 0, 0, { state: 'error' }));
      put(createWf(c, 0, 0, { state: 'disabled' }));
    }
    if (c === 'button') (put(createWf(c, 0, 0, { variant: 'secondary' })), put(createWf(c, 0, 0, { variant: 'link' })));
  }
  for (const k of ['wfBrowser', 'wfPhone', 'wfTablet'] as const) put(createShape(k, 0, 0, k === 'wfTablet' ? { w: 400, h: 520 } : {}));
  return doc;
}

describe('wireframe gallery', () => {
  beforeAll(() => setMeasurer(fontkitMeasurer));
  it('renders every component and state in both themes', () => {
    for (const theme of ['light', 'dark'] as const) {
      const out = buildSvg(wfGallery(), { theme, margin: 40, background: 'theme', grid: false })!;
      expect(out.svg).not.toMatch(/foreignObject|NaN|undefined/);
      for (const s of ['Gönder', 'Beni hatırla', 'Ana sayfa', 'Vazgeç', 'https://ornek.com', '9:41']) expect(out.svg).toContain(s);
      if (process.env.GALLERY_OUT) writeFileSync(`${process.env.GALLERY_OUT}/wf-${theme}.svg`, out.svg);
    }
  });

  it('9-slice: resizing keeps fixed corner radius and paddings', () => {
    const small = createWf('button', 0, 0);
    const big = createWf('button', 0, 0, { w: 400, h: 80 });
    const svgOf = (el: ShapeElement) => {
      const d = createDocument();
      d.elements[el.id] = el;
      return buildSvg(d, { theme: 'light', margin: 0, background: 'transparent', grid: false })!.svg;
    };
    expect(svgOf(small)).toMatch(/rx="6"/);
    expect(svgOf(big)).toMatch(/rx="6"/);
    // text stays vertically centred and keeps its font size
    expect(svgOf(big)).toContain('font-size="14"');
  });
});
