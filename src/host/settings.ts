import { isLanguage } from '../i18n';
import { isThemePref } from '../style/theme';
import { backend } from './platform';
import type { HostSettings, HostSettingsProvider } from './types';

/** Reads/writes the app's own `settings.json` in the data folder. */
export class OwnSettingsProvider implements HostSettingsProvider {
  readonly id = 'own';
  private cache: HostSettings = {};

  async load(): Promise<HostSettings> {
    const raw = await backend.readAppSettings().catch(() => null);
    this.cache = raw ? sanitize(safeParse(raw)) : {};
    return { ...this.cache };
  }

  async save(patch: HostSettings): Promise<void> {
    this.cache = { ...this.cache, ...patch };
    await backend.writeAppSettings(JSON.stringify(this.cache, null, 2));
  }
}

/**
 * Mapping from a host's settings file onto Taslak's keys. Dotted paths address nested JSON.
 * Optional value maps translate host-specific values ("DARK" -> "dark").
 */
export interface SettingsMap {
  theme?: string;
  language?: string;
  themeValues?: Record<string, string>;
  languageValues?: Record<string, string>;
}

export const DEFAULT_SETTINGS_MAP: SettingsMap = { theme: 'theme', language: 'language' };

export function getByPath(obj: unknown, path: string): unknown {
  let cur: unknown = obj;
  for (const part of path.split('.')) {
    if (cur && typeof cur === 'object' && part in (cur as Record<string, unknown>)) cur = (cur as Record<string, unknown>)[part];
    else return undefined;
  }
  return cur;
}

/** Pure mapping step, unit tested. */
export function mapHostSettings(raw: unknown, map: SettingsMap): HostSettings {
  const out: HostSettings = {};
  const themeRaw = map.theme ? getByPath(raw, map.theme) : undefined;
  if (typeof themeRaw === 'string') {
    const v = (map.themeValues?.[themeRaw] ?? themeRaw).toLowerCase();
    if (isThemePref(v)) out.theme = v;
  }
  const langRaw = map.language ? getByPath(raw, map.language) : undefined;
  if (typeof langRaw === 'string') {
    const v = (map.languageValues?.[langRaw] ?? langRaw).toLowerCase().slice(0, 2);
    if (isLanguage(v)) out.language = v;
  }
  return out;
}

/** Read-only provider backed by an external file passed with `--settings=<path>`. */
export class ExternalFileSettingsProvider implements HostSettingsProvider {
  readonly id = 'external';
  constructor(private readonly path: string) {}

  async load(): Promise<HostSettings> {
    const [raw, mapRaw] = await Promise.all([
      backend.readHostSettings(this.path).catch(() => null),
      backend.readSettingsMap().catch(() => null),
    ]);
    if (!raw) return {};
    const map: SettingsMap = { ...DEFAULT_SETTINGS_MAP, ...(mapRaw ? (safeParse(mapRaw) as SettingsMap) : {}) };
    return mapHostSettings(safeParse(raw), map);
  }
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

function sanitize(raw: unknown): HostSettings {
  const o = (raw ?? {}) as Record<string, unknown>;
  const out: HostSettings = {};
  if (isThemePref(o.theme)) out.theme = o.theme;
  if (isLanguage(o.language)) out.language = o.language;
  return out;
}
