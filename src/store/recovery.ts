/**
 * Crash / close safety net (SPEC 10): every 30 s and when the window closes, the unsaved tabs are written to
 * `<data>/recovery/recovery.json`; on the next start the start screen offers to restore them.
 */
import { backend } from '../host/platform';
import { deserialize, serialize } from '../model/document';
import type { TaslakDocument } from '../model/types';

export const RECOVERY_FILE = 'recovery/recovery.json';
export const AUTOSAVE_MS = 30_000;

export interface RecoveredTab {
  title: string;
  path: string | null;
  mode?: string;
  doc: TaslakDocument;
}

export interface RecoveryData {
  savedAt: number;
  tabs: RecoveredTab[];
}

export function serializeRecovery(tabs: RecoveredTab[], savedAt = Date.now()): string {
  return JSON.stringify({ version: 1, savedAt, tabs: tabs.map((t) => ({ title: t.title, path: t.path, mode: t.mode, doc: JSON.parse(serialize(t.doc)) })) });
}

export function parseRecovery(text: string | null): RecoveryData | null {
  if (!text) return null;
  try {
    const raw = JSON.parse(text) as { savedAt?: number; tabs?: { title?: string; path?: string | null; mode?: string; doc?: unknown }[] };
    const tabs: RecoveredTab[] = [];
    for (const t of raw.tabs ?? []) {
      try {
        tabs.push({ title: String(t.title ?? ''), path: typeof t.path === 'string' ? t.path : null, mode: t.mode, doc: deserialize(JSON.stringify(t.doc)) });
      } catch {
        /* skip a broken entry, keep the rest */
      }
    }
    return tabs.length ? { savedAt: Number(raw.savedAt) || 0, tabs } : null;
  } catch {
    return null;
  }
}

/** Last written content, so the 30 s timer does not rewrite an unchanged file. */
let last: string | null = null;

export async function writeRecovery(tabs: RecoveredTab[]): Promise<void> {
  if (!tabs.length) {
    if (last !== '') await backend.deleteDataFile(RECOVERY_FILE).catch(() => {});
    last = '';
    return;
  }
  const text = serializeRecovery(tabs);
  const key = text.replace(/"savedAt":\d+,/, '');
  if (key === last) return;
  await backend.writeDataFile(RECOVERY_FILE, text);
  last = key;
}

export async function readRecovery(): Promise<RecoveryData | null> {
  return parseRecovery(await backend.readDataFile(RECOVERY_FILE).catch(() => null));
}

export async function clearRecovery(): Promise<void> {
  last = '';
  await backend.deleteDataFile(RECOVERY_FILE).catch(() => {});
}
