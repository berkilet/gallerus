/** "Şablon olarak kaydet": user templates are plain `.taslak` files in `<data>/templates` (SPEC 8). */
import { backend } from '../host/platform';
import { createDocument, deserialize, serialize } from '../model/document';
import type { TaslakDocument } from '../model/types';
import type { Mode } from '../store/appStore';
import type { TemplateEntry } from './registry';
import { safeFileName } from '../model/fileName';

const DIR = 'templates';

/** File-system safe template file name. */
export function templateFileName(name: string): string {
  return `${safeFileName(name, 'Şablon')}.taslak`;
}

export function templateDocument(doc: TaslakDocument, title: string, mode: Mode): TaslakDocument {
  return { ...doc, id: createDocument().id, meta: { title, category: 'mine', mode } };
}

export async function listUserTemplates(): Promise<TemplateEntry[]> {
  const names = await backend.listDataFiles(DIR).catch(() => [] as string[]);
  const out: TemplateEntry[] = [];
  for (const name of names.filter((n) => n.toLowerCase().endsWith('.taslak'))) {
    const text = await backend.readDataFile(`${DIR}/${name}`).catch(() => null);
    if (!text) continue;
    try {
      const doc = deserialize(text);
      out.push({
        id: `user:${name}`,
        builtin: false,
        file: name,
        meta: { ...doc.meta, title: doc.meta?.title ?? name.replace(/\.taslak$/i, ''), category: 'mine' },
        doc: () => deserialize(text),
      });
    } catch {
      /* unreadable files are simply not listed */
    }
  }
  return out;
}

export async function userTemplateExists(name: string): Promise<boolean> {
  const names = await backend.listDataFiles(DIR).catch(() => [] as string[]);
  const file = templateFileName(name).toLowerCase();
  return names.some((n) => n.toLowerCase() === file);
}

export async function saveUserTemplate(name: string, doc: TaslakDocument, mode: Mode): Promise<void> {
  await backend.writeDataFile(`${DIR}/${templateFileName(name)}`, serialize(templateDocument(doc, name.trim(), mode)));
}

export async function deleteUserTemplate(file: string): Promise<void> {
  await backend.deleteDataFile(`${DIR}/${file}`);
}
