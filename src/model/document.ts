/**
 * `.taslak` file format: JSON with `schemaVersion` and a migration chain (SPEC 10).
 * On disk elements are an array ordered by z; in memory they are a record keyed by id.
 */
import { defaultStyle } from './defaults';
import { uid } from './ids';
import { SCHEMA_VERSION, type Element, type TaslakDocument } from './types';

export const FILE_EXTENSION = 'taslak';

export interface TaslakFile {
  app: 'taslak';
  schemaVersion: number;
  id: string;
  meta?: TaslakDocument['meta'];
  settings?: TaslakDocument['settings'];
  elements: Element[];
}

export function createDocument(): TaslakDocument {
  return { schemaVersion: SCHEMA_VERSION, id: uid(), elements: {} };
}

export function sortedElements(doc: TaslakDocument): Element[] {
  return Object.values(doc.elements).sort((a, b) => a.z - b.z);
}

/** Only the settings that are on are written; none on → no field (older readers see nothing new). */
function settingsOf(s: TaslakDocument['settings']): TaslakDocument['settings'] | undefined {
  if (!s) return undefined;
  const out: NonNullable<TaslakDocument['settings']> = {};
  if (s.junctionDots === true) out.junctionDots = true;
  if (s.separateOpposite === true) out.separateOpposite = true;
  return Object.keys(out).length ? out : undefined;
}

export function serialize(doc: TaslakDocument): string {
  const settings = settingsOf(doc.settings);
  const file: TaslakFile = { app: 'taslak', schemaVersion: SCHEMA_VERSION, id: doc.id, ...(doc.meta ? { meta: doc.meta } : {}), ...(settings ? { settings } : {}), elements: sortedElements(doc) };
  return JSON.stringify(file, null, 2);
}

type Migration = (raw: Record<string, unknown>) => Record<string, unknown>;

/** MIGRATIONS[n] upgrades a version-n file to version n+1. */
const MIGRATIONS: Record<number, Migration> = {
  // v0: Phase-0 placeholder files without elements.
  0: (raw) => ({ ...raw, app: 'taslak', schemaVersion: 1, elements: Array.isArray(raw.elements) ? raw.elements : [] }),
};

export class DocumentError extends Error {}

export function migrate(raw: unknown): TaslakFile {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new DocumentError('not an object');
  let cur = raw as Record<string, unknown>;
  let v = typeof cur.schemaVersion === 'number' ? cur.schemaVersion : 0;
  if (v > SCHEMA_VERSION) throw new DocumentError(`newer schema version ${v}`);
  while (v < SCHEMA_VERSION) {
    const step = MIGRATIONS[v];
    if (!step) throw new DocumentError(`no migration from ${v}`);
    cur = step(cur);
    v = cur.schemaVersion as number;
  }
  return cur as unknown as TaslakFile;
}

/** Parses file text into a document, repairing missing optional fields. */
export function deserialize(text: string): TaslakDocument {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new DocumentError(e instanceof Error ? e.message : String(e));
  }
  const file = migrate(raw);
  const elements: Record<string, Element> = {};
  file.elements.forEach((e, i) => {
    if (!e || typeof e !== 'object' || typeof e.id !== 'string') return;
    const defaults = { rotation: 0, parentId: null, groupId: null, locked: false, z: i };
    const el = { ...defaults, ...(e as object) } as Element;
    el.style = defaultStyle(el.style);
    if ('text' in el && typeof el.text !== 'string') (el as { text: string }).text = '';
    elements[el.id] = el;
  });
  const out: TaslakDocument = { schemaVersion: SCHEMA_VERSION, id: typeof file.id === 'string' ? file.id : uid(), elements };
  if (file.meta && typeof file.meta === 'object') out.meta = file.meta;
  const settings = settingsOf(file.settings && typeof file.settings === 'object' ? file.settings : undefined);
  if (settings) out.settings = settings;
  return out;
}
