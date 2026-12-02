import { writeFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildSvg } from '../export/svg';
import { createShape, SHAPE_SIZES } from '../model/defaults';
import { createDocument } from '../model/document';
import type { ShapeKind } from '../model/types';
import { setMeasurer } from '../text/layout';
import { fontkitMeasurer } from '../text/testMeasurer';

const TEXTS: Partial<Record<ShapeKind, string>> = {
  person: 'Ayşe Yılmaz\nHukuk Müdürü\nHukuk Birimi',
  company: 'Enerji Yatırım A.Ş.',
  pool: 'Onay Süreci',
  frame: 'Ekran 1',
  groupBox: 'Grup',
  participant: 'Müşteri',
  actor: 'Kullanıcı',
  fragment: '[tekrar]',
  mindRoot: 'Proje',
  mind: 'Fikir',
};

/** All shape kinds on one page (also written to $GALLERY_OUT for visual review). */
function gallery() {
  const doc = createDocument();
  let x = 0, y = 0, rowH = 0;
  for (const kind of Object.keys(SHAPE_SIZES) as ShapeKind[]) {
    const [w, h] = SHAPE_SIZES[kind];
    const sw = Math.min(w, 420), sh = Math.min(h, 260);
    if (x + sw > 1500) ((x = 0), (y += rowH + 60), (rowH = 0));
    const el = createShape(kind, 0, 0, { text: TEXTS[kind] ?? kind, w: sw, h: sh, tag: kind === 'company' ? 'SPV' : undefined });
    el.x = x;
    el.y = y;
    el.z = Object.keys(doc.elements).length;
    doc.elements[el.id] = el;
    x += sw + 60;
    rowH = Math.max(rowH, sh);
  }
  return doc;
}

describe('shape gallery', () => {
  beforeAll(() => setMeasurer(fontkitMeasurer));
  it('renders every shape kind in both themes without foreignObject', () => {
    for (const theme of ['light', 'dark'] as const) {
      const out = buildSvg(gallery(), { theme, margin: 40, background: 'theme', grid: false })!;
      expect(out.svg).not.toMatch(/foreignObject|NaN|undefined/);
      expect(out.svg).toContain('Ayşe Yılmaz');
      expect(out.svg).toContain('AY'); // avatar initials
      if (process.env.GALLERY_OUT) writeFileSync(`${process.env.GALLERY_OUT}/gallery-${theme}.svg`, out.svg);
    }
  });
});
