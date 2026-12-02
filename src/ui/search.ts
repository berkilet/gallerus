/** Turkish-aware search folding: "sozlesme" finds "Sözleşme", "İMZA" finds "imza". */
const FOLD: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };

export function fold(s: string): string {
  return s
    .toLocaleLowerCase('tr-TR')
    .normalize('NFC')
    .replace(/[çğıöşüâîû]/g, (c) => FOLD[c] ?? c);
}

/** Every word of `query` occurs in `haystack` (both folded). An empty query matches everything. */
export function matches(haystack: string, query: string): boolean {
  const words = fold(query).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = fold(haystack);
  return words.every((w) => hay.includes(w));
}

/** Simple relevance: prefix hits on the title first. */
export function score(title: string, query: string): number {
  const q = fold(query).trim();
  if (!q) return 0;
  const t = fold(title);
  if (t.startsWith(q)) return 0;
  if (t.split(/[\s/(),.-]+/).some((w) => w.startsWith(q))) return 1;
  return t.includes(q) ? 2 : 3;
}
