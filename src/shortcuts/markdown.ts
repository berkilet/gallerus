/** README shortcut table, generated from the registry (English labels). `npm run docs:shortcuts` rewrites it. */
import { t } from '../i18n';
import { categoryOrder, keycaps, plainLabel, SHORTCUTS, type Shortcut } from './registry';

export const README_START = '<!-- shortcuts:start (generated from src/shortcuts/registry.ts; npm run docs:shortcuts) -->';
export const README_END = '<!-- shortcuts:end -->';

function keysCell(s: Shortcut): string {
  const keys = s.keys.map((k) => keycaps(k).join('+')).join(' / ');
  const gesture = s.gesture ? t(s.gesture) : '';
  return [keys, gesture].filter(Boolean).join(' + ').replace(/\|/g, '\\|');
}

/** Call with the language set to English. */
export function shortcutsMarkdown(): string {
  const cats = [...new Set([...categoryOrder('diagram'), 'wireframe', 'card'] as const)];
  const out: string[] = [];
  for (const cat of cats) {
    out.push(`### ${t(`sc.cat.${cat}`)}`, '| Keys | Action |', '|---|---|');
    for (const s of (SHORTCUTS as readonly Shortcut[]).filter((x) => x.category === cat)) out.push(`| ${keysCell(s)} | ${plainLabel(s)} |`);
    out.push('');
  }
  return out.join('\n').trimEnd();
}
