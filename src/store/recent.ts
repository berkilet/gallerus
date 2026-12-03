/** Recently opened / saved files, kept in `recent.json` in the data folder (SPEC 10). */
import { backend } from '../host/platform';

export interface RecentFile {
  path: string;
  title: string;
  /** Epoch ms of the last open / save. */
  at: number;
}

export const RECENT_FILE = 'recent.json';
export const RECENT_MAX = 10;

export function parseRecent(text: string | null): RecentFile[] {
  if (!text) return [];
  try {
    const raw = JSON.parse(text) as unknown;
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((r): r is RecentFile => !!r && typeof r.path === 'string' && typeof r.title === 'string')
      .map((r) => ({ path: r.path, title: r.title, at: typeof r.at === 'number' ? r.at : 0 }))
      .slice(0, RECENT_MAX);
  } catch {
    return [];
  }
}

/** Moves `path` to the front, de-duplicated (case-insensitive on Windows paths), capped. */
export function pushRecent(list: RecentFile[], entry: RecentFile): RecentFile[] {
  const key = (p: string) => p.replace(/\\/g, '/').toLowerCase();
  return [entry, ...list.filter((r) => key(r.path) !== key(entry.path))].slice(0, RECENT_MAX);
}

export async function loadRecent(): Promise<RecentFile[]> {
  return parseRecent(await backend.readDataFile(RECENT_FILE).catch(() => null));
}

export async function saveRecent(list: RecentFile[]): Promise<void> {
  await backend.writeDataFile(RECENT_FILE, JSON.stringify(list, null, 2)).catch(() => {});
}
