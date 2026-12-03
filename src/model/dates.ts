/**
 * The one date helper (TARIH.md 2.1). Every sample date the app shows is computed from `today()` when the content is
 * created, never written into the source. Local calendar days only (no time of day, no network); tests freeze the
 * clock with `vi.setSystemTime`.
 */

/** Today's date (local calendar day, midnight). */
export function today(): Date {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
}

export function currentYear(): number {
  return new Date().getFullYear();
}

export function addDays(base: Date, n: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + n);
}

/** Same day `n` months later, clamped to the last day of a shorter month (31 Jan + 1 → 28/29 Feb). */
export function addMonths(base: Date, n: number): Date {
  const first = new Date(base.getFullYear(), base.getMonth() + n, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return new Date(first.getFullYear(), first.getMonth(), Math.min(base.getDate(), last));
}

const pad = (n: number) => String(n).padStart(2, '0');

/** `YYYY-MM-DD` from a date, or from year / month (1–12) / day. */
export function toIso(date: Date): string;
export function toIso(year: number, month: number, day: number): string;
export function toIso(a: Date | number, m?: number, d?: number): string {
  if (a instanceof Date) return `${a.getFullYear()}-${pad(a.getMonth() + 1)}-${pad(a.getDate())}`;
  return `${a}-${pad(m!)}-${pad(d!)}`;
}

/** `gg.aa.yyyy`. */
export function formatTr(date: Date): string {
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
}

/** `YYYY-MM-DD` → local date, or null when not a real date. */
export function parseIso(iso: string | undefined | null): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  return m ? real(Number(m[1]), Number(m[2]), Number(m[3])) : null;
}

/** `gg.aa.yyyy` (also `g.a.yyyy`, `-` or `/` separators, two-digit years) → ISO, or null when not a real date. */
export function parseTrDate(text: string): string | null {
  const m = /^\s*(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})\s*$/.exec(text);
  if (!m) return null;
  const y = Number(m[3]) + (m[3]!.length === 2 ? 2000 : 0);
  const dt = real(y, Number(m[2]), Number(m[1]));
  return dt ? toIso(dt) : null;
}

function real(y: number, mo: number, d: number): Date | null {
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d ? dt : null;
}

/** Weeks of a month, Monday first; days outside the month are null. `month` is 1–12. */
export function monthGrid(year: number, month: number): (number | null)[][] {
  const lead = (new Date(year, month - 1, 1).getDay() + 6) % 7; // getDay: 0 = Sunday
  const days = new Date(year, month, 0).getDate();
  const cells: (number | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}
