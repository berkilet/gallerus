import { en } from './en';
import { tr, type MessageKey } from './tr';

export type Language = 'tr' | 'en';
export type { MessageKey };

const dictionaries: Record<Language, Record<MessageKey, string>> = { tr, en };
let current: Language = 'tr';

export function setLanguage(lang: Language): void {
  current = lang;
}
export function getLanguage(): Language {
  return current;
}
export function isLanguage(v: unknown): v is Language {
  return v === 'tr' || v === 'en';
}

/** Translates a key, replacing `{name}` placeholders. */
export function t(key: MessageKey, params?: Record<string, string | number>): string {
  let s = dictionaries[current][key] ?? tr[key];
  if (params) for (const [k, v] of Object.entries(params)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}
