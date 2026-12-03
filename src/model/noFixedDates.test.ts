/**
 * Regression guard (TARIH.md 2.4): sample content must not contain a fixed date or a case number with a fixed year;
 * those are computed from today (src/model/dates.ts, src/templates/sampleDates.ts). Scans the source of the library,
 * templates and model (tests excluded) and the generated template files.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..');
const DIRS = ['library', 'templates', 'model'];
const PATTERNS = [/\b(19|20)\d{2}-\d{2}-\d{2}\b/, /\b\d{1,2}\.\d{1,2}\.(19|20)\d{2}\b/, /\b20\d{2}\/\d{2,}\b/];
/**
 * Deliberate exceptions, `file: reason`. The generated template files hold sample dates around the 1990 anchor of
 * sampleDates.ts; they are moved to today when a template is opened, so they are checked against the anchor year only.
 */
const ALLOW: Record<string, string> = {};
const ANCHOR_YEARS = /\b(1988|1989|1990|1991)\b/;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

describe('no fixed dates in sample content', () => {
  const all = DIRS.flatMap((d) => files(join(ROOT, d))).filter((f) => /\.(ts|tsx|taslak)$/.test(f) && !/\.test\.tsx?$/.test(f));

  it('scans the expected files', () => {
    expect(all.some((f) => f.endsWith('definitions.ts'))).toBe(true);
    expect(all.some((f) => f.endsWith('kanban.taslak'))).toBe(true);
  });

  it('finds none', () => {
    const found: string[] = [];
    for (const f of all) {
      const rel = relative(ROOT, f);
      if (ALLOW[rel]) continue;
      readFileSync(f, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          for (const p of PATTERNS) {
            const m = p.exec(line);
            // Template files: only anchor-relative sample dates are allowed.
            if (m && !(f.endsWith('.taslak') && ANCHOR_YEARS.test(m[0]))) found.push(`${rel}:${i + 1}: ${m[0]}`);
          }
        });
    }
    expect(found).toEqual([]);
  });
});
