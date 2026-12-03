/** Built-in templates: the generated `.taslak` files, bundled as text and parsed on demand. */
import { deserialize } from '../model/document';
import type { DocumentMeta, TaslakDocument } from '../model/types';
import { rebaseSampleDates } from './sampleDates';

const files = import.meta.glob('./files/*.taslak', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** Gallery order (matches SPEC 8). */
const ORDER = ['basit-akis', 'surec-akisi', 'sekil-rehberi', 'swimlane', 'mind-map', 'organizasyon', 'sequence', 'kullanici-akisi', 'grup-yapisi', 'proje-finansmani', 'dava-sureci', 'giris-ekrani', 'dashboard', 'mobil-onboarding', 'kanban', 'toplanti-notu'];

export interface TemplateEntry {
  id: string;
  /** Built-in templates are read-only; user templates live in the data folder. */
  builtin: boolean;
  /** File name inside `<data>/templates` (user templates only). */
  file?: string;
  meta: Required<Pick<DocumentMeta, 'title' | 'category'>> & DocumentMeta;
  doc(): TaslakDocument;
}

const cache = new Map<string, TaslakDocument>();

export function builtinTemplates(): TemplateEntry[] {
  return ORDER.filter((id) => files[`./files/${id}.taslak`]).map((id) => {
    const text = files[`./files/${id}.taslak`]!;
    const parsed = cache.get(id) ?? deserialize(text);
    cache.set(id, parsed);
    return {
      id,
      builtin: true,
      meta: { title: parsed.meta?.title ?? id, category: parsed.meta?.category ?? 'diagram', ...parsed.meta },
      // Sample dates are moved to today on every open (TARIH.md 2.2), so a gallery left open past midnight stays current.
      doc: () => deserialize(rebaseSampleDates(text)),
    };
  });
}
