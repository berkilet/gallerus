/**
 * Sample dates in the built-in templates (TARIH.md 2.2). The committed `.taslak` files are generated as if "today"
 * were SAMPLE_ANCHOR, a deliberately impossible-looking day in 1990; when a template is opened (or its thumbnail is
 * drawn) every sample date in it is moved by the days between that anchor and today, and every case number by the
 * years. So the files stay ordinary and deterministic, the relative order and meaning of the dates is kept, and the
 * gallery always shows dates around today. User files and user templates are never touched.
 */
import { addDays, formatTr, toIso, today } from '../model/dates';

/** "Today" inside the generated template files. Mid-year, so ±60 days stay in the same year. */
export const SAMPLE_ANCHOR = new Date(1990, 5, 4);
const ANCHOR_YEAR = SAMPLE_ANCHOR.getFullYear();

/** Sample-date builders for the template definitions: `n` days from "today" (negative = past). */
export const sample = {
  iso: (n: number) => toIso(addDays(SAMPLE_ANCHOR, n)),
  tr: (n: number) => formatTr(addDays(SAMPLE_ANCHOR, n)),
  /** Case number of this year (`yearsBack` 0) or an earlier year: `<year>/<no>`. */
  caseNo: (yearsBack: number, no: number) => `${ANCHOR_YEAR - yearsBack}/${String(no).padStart(3, '0')}`,
};

const dayNumber = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;

// Only years next to the anchor are sample dates; nothing else in a template can match.
const Y = `(?:${ANCHOR_YEAR - 2}|${ANCHOR_YEAR - 1}|${ANCHOR_YEAR}|${ANCHOR_YEAR + 1})`;
const ISO = new RegExp(`\\b(${Y})-(\\d{2})-(\\d{2})\\b`, 'g');
const TR = new RegExp(`\\b(\\d{2})\\.(\\d{2})\\.(${Y})\\b`, 'g');
const CASE = new RegExp(`\\b(${Y})/(\\d{3})\\b`, 'g');

/** Moves the sample dates and case numbers in a template's text so that SAMPLE_ANCHOR becomes `now`. */
export function rebaseSampleDates(text: string, now: Date = today()): string {
  const days = dayNumber(now) - dayNumber(SAMPLE_ANCHOR);
  const years = now.getFullYear() - ANCHOR_YEAR;
  const move = (y: string, m: string, d: string) => addDays(new Date(Number(y), Number(m) - 1, Number(d)), days);
  return text
    .replace(ISO, (_, y, m, d) => toIso(move(y, m, d)))
    .replace(TR, (_, d, m, y) => formatTr(move(y, m, d)))
    .replace(CASE, (_, y, no) => `${Number(y) + years}/${no}`);
}
