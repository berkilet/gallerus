import { writeFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildSvg } from '../export/svg';
import { createDocument } from '../model/document';
import { setMeasurer } from '../text/layout';
import { fontkitMeasurer } from '../text/testMeasurer';
import { buildMermaid } from './build';
import { looksLikeMermaid, parseMermaid } from './parse';

const SAMPLE = `flowchart TD
  %% dava süreci
  A[Dava dilekçesi] --> B{Görevli mahkeme mi?}
  B -->|Evet| C(Tensip zaptı)
  B -- Hayır --> D([Görevsizlik kararı])
  C --> E[[Ön inceleme]] --> F[(Dosya arşivi)]
  E -.-> G{{Bilirkişi}}
  G ==> H((Karar))
  classDef red fill:#f00
  class A red
`;

describe('mermaid parser', () => {
  beforeAll(() => setMeasurer(fontkitMeasurer));

  it('detects mermaid text', () => {
    expect(looksLikeMermaid(SAMPLE)).toBe(true);
    expect(looksLikeMermaid('%% c\ngraph LR\nA-->B')).toBe(true);
    expect(looksLikeMermaid('Ocak\t12\nŞubat\t30')).toBe(false);
  });

  it('reads nodes, shapes, labels and chains', () => {
    const g = parseMermaid(SAMPLE);
    expect(g.errors).toEqual([]);
    expect(g.direction).toBe('TD');
    const shape = Object.fromEntries(g.nodes.map((n) => [n.id, n.shape]));
    expect(shape).toEqual({ A: 'rect', B: 'diamond', C: 'round', D: 'stadium', E: 'subroutine', F: 'cylinder', G: 'hexagon', H: 'circle' });
    expect(g.nodes.find((n) => n.id === 'B')!.text).toBe('Görevli mahkeme mi?');
    expect(g.edges).toHaveLength(7);
    expect(g.edges.find((e) => e.to === 'C')!.text).toBe('Evet');
    expect(g.edges.find((e) => e.to === 'D')!.text).toBe('Hayır');
    expect(g.edges.find((e) => e.to === 'G')!.line).toBe('dotted');
    expect(g.edges.find((e) => e.to === 'H')!.line).toBe('thick');
    expect(g.edges.find((e) => e.from === 'E' && e.to === 'F')).toBeTruthy();
  });

  it('handles &, subgraphs, directions, open links and errors', () => {
    const g = parseMermaid(`graph LR
      subgraph s1 [Şirket]
        a & b --> c
        subgraph İç
          d
        end
      end
      c --- e;e --o f
      x <--> y
      ??? garbage
    `);
    expect(g.direction).toBe('LR');
    expect(g.edges.filter((e) => e.to === 'c')).toHaveLength(2);
    expect(g.groups.map((s) => s.title)).toEqual(['Şirket', 'İç']);
    expect(g.groups[1]!.parent).toBe('s1');
    expect(g.nodes.find((n) => n.id === 'd')!.group).toBe(g.groups[1]!.id);
    expect(g.nodes.find((n) => n.id === 'e')!.group).toBeNull();
    const ce = g.edges.find((e) => e.from === 'c' && e.to === 'e')!;
    expect(ce.endCap).toBe('none');
    expect(g.edges.find((e) => e.to === 'f')!.endCap).toBe('circle');
    const xy = g.edges.find((e) => e.from === 'x')!;
    expect([xy.startCap, xy.endCap]).toEqual(['arrow', 'arrow']);
    expect(g.errors.map((e) => e.text)).toEqual(['??? garbage']);
  });

  it('quoted labels and <br>', () => {
    const g = parseMermaid('flowchart TB\n  A["Kira [brüt] (TL)"] --> B["Satır 1<br>Satır 2"]');
    expect(g.nodes[0]!.text).toBe('Kira [brüt] (TL)');
    expect(g.nodes[1]!.text).toBe('Satır 1\nSatır 2');
  });

  it('builds a laid-out flowchart without overlaps', async () => {
    const g = parseMermaid(SAMPLE + '\n  subgraph Temyiz\n    T1[Yargıtay] --> T2[Onama]\n  end\n  H --> T1');
    const built = (await buildMermaid(g))!;
    const shapes = built.elements.filter((e) => e.type === 'shape' && e.shape !== 'groupBox');
    expect(shapes).toHaveLength(10);
    expect(built.elements.filter((e) => e.type === 'connector')).toHaveLength(9);
    for (let i = 0; i < shapes.length; i++)
      for (let j = i + 1; j < shapes.length; j++) {
        const a = shapes[i]!, b = shapes[j]!;
        expect(a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y).toBe(false);
      }
    const box = built.elements.find((e) => e.type === 'shape' && e.shape === 'groupBox')!;
    const t1 = shapes.find((s) => s.text === 'Yargıtay')!;
    expect(t1.parentId).toBe(box.id);
    expect(t1.x >= box.x && t1.y >= box.y && t1.x + t1.w <= box.x + box.w && t1.y + t1.h <= box.y + box.h).toBe(true);
    // TD: the decision sits below the start
    expect(shapes.find((s) => s.text.startsWith('Görevli'))!.y).toBeGreaterThan(shapes.find((s) => s.text === 'Dava dilekçesi')!.y);

    const doc = createDocument();
    for (const el of built.elements) doc.elements[el.id] = el;
    const out = buildSvg(doc, { theme: 'light', margin: 24, background: 'white', grid: false })!;
    expect(out.svg).not.toMatch(/NaN|undefined/);
    if (process.env.GALLERY_OUT) writeFileSync(`${process.env.GALLERY_OUT}/mermaid.svg`, out.svg);
  });
});
