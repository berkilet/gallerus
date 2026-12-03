// @vitest-environment jsdom
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { deserialize, serialize } from '../model/document';
import { elementBounds } from '../model/geometry';
import type { BoxElement, Rect } from '../model/types';
import { renderPdf } from '../export/pdf';
import { buildSvg } from '../export/svg';
import { setupExportEnv } from '../export/testEnv';
import { TEMPLATE_DEFS } from './definitions';

const DIR = join(__dirname, 'files');
const GENERATE = process.env.GEN_TEMPLATES === '1';
const opts = { theme: 'light' as const, margin: 24, background: 'white' as const, grid: false };

beforeAll(setupExportEnv);

const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w - 0.5 && a.x + a.w > b.x + 0.5 && a.y < b.y + b.h - 0.5 && a.y + a.h > b.y + 0.5;

describe('built-in templates', () => {
  it('has 16 templates with unique ids', () => {
    expect(TEMPLATE_DEFS).toHaveLength(16);
    expect(new Set(TEMPLATE_DEFS.map((t) => t.id)).size).toBe(16);
  });

  for (const def of TEMPLATE_DEFS) {
    it(`${def.id}: committed file is in sync, renders and exports`, async () => {
      const text = serialize(await def.build());
      const file = join(DIR, `${def.id}.taslak`);
      if (GENERATE) writeFileSync(file, text);
      expect(existsSync(file), `${file} missing; run npm run templates`).toBe(true);
      expect(readFileSync(file, 'utf8'), 'out of date; run npm run templates').toBe(text);

      const doc = deserialize(text);
      expect(doc.meta?.title).toBeTruthy();
      expect(doc.meta?.category).toMatch(/diagram|wireframe|card/);
      // sibling boxes (same parent, not connectors / texts inside containers) never overlap
      const boxes = Object.values(doc.elements).filter((e): e is BoxElement => e.type !== 'connector');
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i]!;
          const b = boxes[j]!;
          if (a.parentId !== b.parentId) continue;
          expect(overlap(elementBounds(a), elementBounds(b)), `${a.id} (${a.text}) vs ${b.id} (${b.text})`).toBe(false);
        }
      const svg = buildSvg(doc, opts)!;
      if (process.env.DUMP_SVG) writeFileSync(join(process.env.DUMP_SVG, `${def.id}.svg`), svg.svg);
      expect(svg.svg).not.toMatch(/foreignObject/i);
      const pdf = await renderPdf(doc, { ...opts, page: 'fit', orientation: 'landscape' });
      expect(pdf!.byteLength).toBeGreaterThan(1000);
    }, 30000);
  }
});
