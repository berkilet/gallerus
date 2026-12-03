// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LIBRARY } from '../library/items';
import { builtinTemplates } from '../templates/registry';
import { rebaseSampleDates, sample, SAMPLE_ANCHOR } from '../templates/sampleDates';
import { addDays, addMonths, currentYear, formatTr, monthGrid, parseIso, parseTrDate, toIso, today } from './dates';
import { deserialize, serialize } from './document';
import type { ShapeElement, TaslakDocument } from './types';
import { createWf } from './wireframe';

afterEach(() => vi.useRealTimers());
const freeze = (iso: string) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${iso}T10:30:00`));
};

const shapes = (doc: TaslakDocument) => Object.values(doc.elements).filter((e): e is ShapeElement => e.type === 'shape');
const template = (id: string) => builtinTemplates().find((t) => t.id === id)!.doc();

describe('date helpers', () => {
  it('follow the (frozen) system clock', () => {
    freeze('2027-01-05');
    expect(toIso(today())).toBe('2027-01-05');
    expect(formatTr(today())).toBe('05.01.2027');
    expect(currentYear()).toBe(2027);
  });

  it('add days and months across month and year ends', () => {
    const d = new Date(2027, 11, 31);
    expect(toIso(addDays(d, 1))).toBe('2028-01-01');
    expect(toIso(addDays(d, -365))).toBe('2026-12-31');
    expect(toIso(addMonths(new Date(2027, 0, 31), 1))).toBe('2027-02-28');
    expect(toIso(addMonths(new Date(2028, 0, 31), 1))).toBe('2028-02-29');
    expect(toIso(addMonths(new Date(2027, 0, 15), -13))).toBe('2025-12-15');
  });

  it('parse Turkish and ISO dates, rejecting impossible days', () => {
    expect(parseTrDate('5.1.27')).toBe('2027-01-05');
    expect(parseTrDate('31.04.2027')).toBeNull();
    expect(parseIso('2027-02-29')).toBeNull();
    expect(toIso(parseIso('2028-02-29')!)).toBe('2028-02-29');
  });

  it('builds Monday-first month grids for any year', () => {
    expect(monthGrid(2027, 1)[0]).toEqual([null, null, null, null, 1, 2, 3]); // 1 Jan 2027 is a Friday
    expect(monthGrid(2031, 6)[0]![0]).toBeNull();
  });
});

describe('sample content follows today (TARIH.md 2.2)', () => {
  for (const [day, year] of [['2027-01-05', 2027], ['2031-06-10', 2031]] as const) {
    it(`on ${day}`, () => {
      freeze(day);
      const now = today();
      const within = (iso: string, from: number, to: number) => {
        const d = parseIso(iso)!;
        expect(d >= addDays(now, from) && d <= addDays(now, to), `${iso} not within today ${from}…${to}`).toBe(true);
      };

      // Kanban: upcoming work 1–14 days ahead, order kept (the objection comes before the client meeting).
      const kanban = shapes(template('kanban'));
      const due = (title: string) => kanban.find((c) => c.text === title)!.due!;
      for (const c of kanban.filter((c) => c.due)) within(c.due!, 1, 14);
      expect(due('Bilirkişi raporuna itiraz') < due('Müvekkil görüşmesini planla')).toBe(true);
      expect(due('Müvekkil görüşmesini planla') < due('Hisse devir sözleşmesi')).toBe(true);

      // Meeting notes: the meeting is in the recent past, its actions ahead.
      const meeting = shapes(template('toplanti-notu'));
      const held = /· (\S+)$/.exec(meeting.find((c) => c.text.startsWith('Haftalık'))!.text)![1]!;
      within(parseTrDate(held)!, -60, -1);
      for (const c of meeting.filter((c) => c.due)) within(c.due!, 1, 14);

      // Case table: case numbers of this year and the year before, next steps ahead, the appeal in the past.
      const table = shapes(template('dashboard')).find((e) => e.shape === 'table')!.cells!;
      expect(table.slice(1).map((r) => r[0])).toEqual([`${year}/112`, `${year}/087`, `${year - 1}/451`]);
      within(parseTrDate(table[1]![3]!)!, 1, 14);
      within(parseTrDate(table[2]![3]!)!, 1, 14);
      within(parseTrDate(table[3]![3]!)!, -60, -1);

      // Wireframe date picker and table, card library.
      expect(createWf('datepicker', 0, 0).text).toBe(formatTr(now));
      const els = LIBRARY.find((i) => i.id === 'wf-table')!.create({ x: 0, y: 0 }) as ShapeElement[];
      for (const row of els[0]!.cells!.slice(1)) within(parseTrDate(row[2]!)!, -14, -1);
      const lib = LIBRARY.filter((i) => i.category === 'cards' || i.category === 'board').flatMap((i) => i.create({ x: 0, y: 0 }));
      for (const e of lib) if (e.type === 'shape' && e.due) within(e.due, -60, 14);
    });
  }

  it('dates are computed when content is created, not when the module loads', () => {
    freeze('2027-01-05');
    expect(createWf('datepicker', 0, 0).text).toBe('05.01.2027');
    vi.setSystemTime(new Date('2027-01-06T00:00:01'));
    expect(createWf('datepicker', 0, 0).text).toBe('06.01.2027');
    expect(template('kanban')).not.toEqual(undefined);
  });

  it('rebase moves only sample dates, by whole days and years', () => {
    const text = JSON.stringify({ a: sample.iso(3), b: `x · ${sample.tr(-2)}`, c: sample.caseNo(1, 451), keep: ['2027-01-05', '05.01.2027', '412.500', '2026/112'] });
    const out = JSON.parse(rebaseSampleDates(text, new Date(2031, 5, 10)));
    expect(out).toEqual({ a: '2031-06-13', b: 'x · 08.06.2031', c: '2030/451', keep: ['2027-01-05', '05.01.2027', '412.500', '2026/112'] });
    expect(rebaseSampleDates(sample.iso(0), SAMPLE_ANCHOR)).toBe(sample.iso(0));
  });

  it('never changes dates in a saved file', () => {
    freeze('2031-06-10');
    const doc = template('kanban');
    const text = serialize(doc);
    vi.setSystemTime(new Date('2033-02-01T09:00:00'));
    expect(serialize(deserialize(text))).toBe(text);
  });
});
