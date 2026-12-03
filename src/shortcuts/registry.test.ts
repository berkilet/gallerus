import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { toolKeysFor } from '../canvas/tools';
import { setLanguage } from '../i18n';
import { README_END, README_START, shortcutsMarkdown } from './markdown';
import { hit, modesOf, parseCombo, SHORTCUTS, type Shortcut, type ShortcutId } from './registry';

const SRC = join(__dirname, '..');
function sources(dir = SRC): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return sources(p);
    return /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && !p.includes(`${join('shortcuts', 'registry.ts')}`) ? [readFileSync(p, 'utf8')] : [];
  });
}
const code = sources().join('\n');
const all = SHORTCUTS as readonly Shortcut[];

/** A keydown event for one combination of an entry. */
function eventFor(combo: string) {
  const c = parseCombo(combo);
  const key = c.key === 'Arrows' ? 'ArrowUp' : c.key === 'Esc' ? 'Escape' : c.key === '1-9' ? '3' : c.key;
  return { key, code: /^\d$/.test(key) ? `Digit${key}` : '', ctrlKey: c.ctrl, metaKey: false, shiftKey: c.shift, altKey: c.alt };
}

describe('shortcut registry', () => {
  afterAll(() => setLanguage('tr'));

  it('has unique ids', () => {
    expect(new Set(all.map((s) => s.id)).size).toBe(all.length);
  });

  it('tool letters match the tool keys of each mode', () => {
    for (const s of all.filter((x) => x.tool)) {
      for (const mode of modesOf(s)) expect(toolKeysFor(mode)[s.keys[0]!.toLowerCase()], `${s.id} in ${mode}`).toBe(s.tool);
    }
  });

  it('every key shortcut is matched by hit() and handled somewhere', () => {
    for (const s of all.filter((x) => !x.tool && !x.gesture)) {
      expect(s.keys.length, s.id).toBeGreaterThan(0);
      for (const combo of s.keys) expect(hit(eventFor(combo), s.id as ShortcutId), `${s.id}: ${combo}`).toBe(true);
      expect(code, `no hit(e, '${s.id}') handler`).toMatch(new RegExp(`hit\\([^,()]+, '${s.id}'\\)`));
    }
  });

  it('every gesture is marked in the code that implements it', () => {
    for (const s of all.filter((x) => x.gesture)) expect(code, `no "shortcut: ${s.id}" marker`).toMatch(new RegExp(`shortcut:[^\\n]*\\b${s.id}\\b`));
  });

  it('modifiers must match exactly', () => {
    expect(hit({ key: 'z', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }, 'undo')).toBe(false);
    expect(hit({ key: 'Z', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }, 'redo')).toBe(true);
    expect(hit({ key: 'c', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }, 'copy')).toBe(false);
    expect(hit({ key: 'C', ctrlKey: true, metaKey: false, shiftKey: true, altKey: false }, 'copy-image')).toBe(true);
  });

  it('the guide opens with F1 only — never with a character key such as "?"', () => {
    expect(all.find((s) => s.id === 'shortcuts')!.keys).toEqual(['F1']);
    expect(hit({ key: '?', code: 'Slash', ctrlKey: false, metaKey: false, shiftKey: true, altKey: false }, 'shortcuts')).toBe(false);
    expect(all.some((s) => s.keys.some((k) => k.includes('?')))).toBe(false);
  });

  it('README table is generated from the registry', () => {
    setLanguage('en');
    const path = join(SRC, '..', 'README.md');
    const readme = readFileSync(path, 'utf8');
    const a = readme.indexOf(README_START);
    const b = readme.indexOf(README_END);
    expect(a, 'README markers').toBeGreaterThan(-1);
    const table = shortcutsMarkdown();
    const current = readme.slice(a + README_START.length, b).trim();
    if (process.env.UPDATE_README && current !== table) {
      writeFileSync(path, `${readme.slice(0, a + README_START.length)}\n${table}\n${readme.slice(b)}`);
      return;
    }
    expect(current, 'run `npm run docs:shortcuts`').toBe(table);
  });
});
