import { describe, expect, it } from 'vitest';
import { createShape } from '../model/defaults';
import { createDocument, deserialize, serialize } from '../model/document';
import type { ShapeElement, TaslakDocument } from '../model/types';
import { cardLayout } from './card';
import { assigneeSuggestions, labelColor, labelSuggestions, priorityFromLegacy, stripeHue, withLabel } from './cardFields';
import { monthGrid, parseTrDate } from '../model/dates';
import { initials } from './special';

const card = (patch: Partial<ShapeElement> = {}) => createShape('card', 0, 0, patch);
const docOf = (...els: ShapeElement[]): TaslakDocument => {
  const d = createDocument();
  for (const e of els) d.elements[e.id] = e;
  return d;
};

describe('initials', () => {
  it('follow Turkish casing', () => {
    expect(initials('ilker şahin')).toBe('İŞ');
    expect(initials('Ayşe Yılmaz')).toBe('AY');
    expect(initials('ışıl')).toBe('I');
    expect(initials('  çağrı  deniz öztürk ')).toBe('ÇÖ');
  });
});

describe('priority colour', () => {
  it('priority sets the strip colour, none falls back to the manual strip', () => {
    expect(stripeHue(card({ priority: 'high' }))).toBe('red');
    expect(stripeHue(card({ priority: 'medium' }))).toBe('orange');
    expect(stripeHue(card({ priority: 'low', stripe: true, style: { ...card().style, color: 'purple' } }))).toBe('blue');
    expect(stripeHue(card({ stripe: true, style: { ...card().style, color: 'purple' } }))).toBe('purple');
    expect(stripeHue(card())).toBeNull();
  });

  it('a new card is plain: title only, grey, no strip, no footer', () => {
    const c = card();
    expect(c.text).toBe('Kart başlığı');
    expect(c.style.color).toBe('gray');
    expect([c.stripe, c.due, c.assignee, c.priority, c.labels?.length]).toEqual([undefined, undefined, undefined, undefined, 0]);
    expect(cardLayout(c).footerY).toBeNull();
  });

  it('a priority adds the strip and the flag before the date', () => {
    const g = cardLayout(card({ priority: 'high', due: '2025-03-14' }));
    expect(g.footer.flag).toBeDefined();
    expect(g.footer.flag!.x).toBeLessThan(g.footer.due!.x);
    expect(g.titleY).toBeGreaterThan(cardLayout(card()).titleY);
  });

  it('old files without a priority open unchanged', () => {
    const c = card({ labels: [{ text: 'Acil', color: 'red' }], stripe: true, style: { ...card().style, color: 'red' } });
    const back = deserialize(serialize(docOf(c))).elements[c.id] as ShapeElement;
    expect(back.priority).toBeUndefined();
    expect(back.labels).toEqual([{ text: 'Acil', color: 'red' }]);
    expect(stripeHue(back)).toBe('red');
  });
});

describe('suggestions', () => {
  const d = docOf(
    card({ labels: [{ text: 'Satış', color: 'blue' }, { text: 'Dava', color: 'orange' }], assignee: 'Ayşe Yılmaz' }),
    card({ labels: [{ text: 'satış', color: 'green' }], assignee: 'Murat Demir' }),
    card({ assignee: 'Ayşe Yılmaz' }),
  );

  it('labels used in the document, keeping their first colour, most used first', () => {
    expect(labelSuggestions(d)).toEqual([
      { text: 'Satış', color: 'blue' },
      { text: 'Dava', color: 'orange' },
    ]);
    expect(labelSuggestions(d, [{ text: 'SATIŞ', color: 'red' }])).toEqual([{ text: 'Dava', color: 'orange' }]);
  });

  it('a new label reuses the colour of the same name elsewhere', () => {
    expect(labelColor(d, 'satış')).toBe('blue');
    expect(['blue', 'orange', 'green', 'gray']).not.toContain(labelColor(d, 'Yeni'));
  });

  it('adding an existing label does nothing', () => {
    const list = [{ text: 'Satış', color: 'blue' as const }];
    expect(withLabel(list, { text: 'SATIŞ', color: 'red' })).toBe(list);
    expect(withLabel(list, { text: 'Dava', color: 'orange' })).toHaveLength(2);
  });

  it('people from other cards, without the current one', () => {
    expect(assigneeSuggestions(d)).toEqual(['Ayşe Yılmaz', 'Murat Demir']);
    expect(assigneeSuggestions(d, 'ayşe yılmaz')).toEqual(['Murat Demir']);
  });
});

describe('dates', () => {
  it('gg.aa.yyyy is parsed, impossible dates are not', () => {
    expect(parseTrDate('14.03.2025')).toBe('2025-03-14');
    expect(parseTrDate('1.3.25')).toBe('2025-03-01');
    expect(parseTrDate('29.02.2024')).toBe('2024-02-29');
    expect(parseTrDate('29.02.2025')).toBeNull();
    expect(parseTrDate('2025-03-14')).toBeNull();
    expect(parseTrDate('yarın')).toBeNull();
  });

  it('weeks start on Monday', () => {
    // March 2025 starts on a Saturday.
    const g = monthGrid(2025, 3);
    expect(g[0]).toEqual([null, null, null, null, null, 1, 2]);
    expect(g.flat().filter(Boolean)).toHaveLength(31);
    expect(g.every((w) => w.length === 7)).toBe(true);
  });
});

describe('template conversion', () => {
  it('"Acil" / "Öncelikli" labels and red strips become high priority; other labels stay', () => {
    const a = priorityFromLegacy(card({ labels: [{ text: 'Acil', color: 'red' }, { text: 'Dava', color: 'orange' }] }));
    expect(a.priority).toBe('high');
    expect(a.labels).toEqual([{ text: 'Dava', color: 'orange' }]);
    const b = priorityFromLegacy(card({ stripe: true, style: { ...card().style, color: 'red' } }));
    expect([b.priority, b.stripe, b.style.color]).toEqual(['high', false, 'gray']);
    const keep = card({ stripe: true, labels: [{ text: 'Toplantı notu', color: 'purple' }], style: { ...card().style, color: 'purple' } });
    expect(priorityFromLegacy(keep)).toBe(keep);
  });
});
