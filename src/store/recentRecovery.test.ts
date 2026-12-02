import { describe, expect, it } from 'vitest';
import { createDocument } from '../model/document';
import { createShape } from '../model/defaults';
import { fold, matches, score } from '../ui/search';
import { templateFileName } from '../templates/userTemplates';
import { parseRecent, pushRecent, RECENT_MAX } from './recent';
import { parseRecovery, serializeRecovery } from './recovery';

describe('recent files', () => {
  it('moves re-opened files to the front, de-duplicates and caps the list', () => {
    let list = parseRecent(null);
    for (let i = 0; i < 12; i++) list = pushRecent(list, { path: `C:\\d\\f${i}.taslak`, title: `f${i}`, at: i });
    expect(list).toHaveLength(RECENT_MAX);
    list = pushRecent(list, { path: 'c:/d/F5.taslak', title: 'f5', at: 99 });
    expect(list[0]!.at).toBe(99);
    expect(list.filter((r) => r.title === 'f5')).toHaveLength(1);
  });

  it('ignores a broken recent.json', () => {
    expect(parseRecent('{nope')).toEqual([]);
    expect(parseRecent('[{"path":1}]')).toEqual([]);
  });
});

describe('recovery file', () => {
  it('round-trips unsaved tabs', () => {
    const doc = createDocument();
    const s = createShape('rect', 10, 20, { text: 'Kurtarılacak' });
    doc.elements[s.id] = s;
    const back = parseRecovery(serializeRecovery([{ title: 'Adsız', path: null, mode: 'diagram', doc }], 42))!;
    expect(back.savedAt).toBe(42);
    expect(back.tabs[0]!.doc.elements[s.id]!.text).toBe('Kurtarılacak');
  });

  it('keeps the readable entries of a damaged file', () => {
    expect(parseRecovery('not json')).toBeNull();
    const good = JSON.parse(serializeRecovery([{ title: 'A', path: null, doc: createDocument() }]));
    good.tabs.push({ title: 'B', doc: { schemaVersion: 999 } });
    expect(parseRecovery(JSON.stringify(good))!.tabs.map((t) => t.title)).toEqual(['A']);
  });
});

describe('search folding', () => {
  it('matches Turkish text typed without Turkish letters', () => {
    expect(fold('İMZA Şirketi')).toBe('imza sirketi');
    expect(matches('Sözleşme taslağı', 'sozlesme')).toBe(true);
    expect(matches('Proje finansmanı yapısı', 'finans yapi')).toBe(true);
    expect(matches('Kanban panosu', 'mind')).toBe(false);
    expect(score('Karar', 'kar')).toBeLessThan(score('Şekil rehberi: karar', 'kar'));
  });
});

describe('user template names', () => {
  it('strips path characters and keeps Turkish letters', () => {
    expect(templateFileName('../Onay: süreç/v2')).toBe('Onay süreç v2.taslak');
    expect(templateFileName('   ')).toBe('Şablon.taslak');
  });
});
