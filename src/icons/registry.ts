/**
 * Searchable icon set (SPEC 4.1 "İkonlar"): Lucide (ISC licence, bundled, no CDN). The ~2500 icon outlines are a
 * separate chunk loaded once at start-up; until then icons draw as an empty frame. Names are kebab-case
 * ("chart-bar"), stored in `ShapeElement.icon`.
 */
import { useSyncExternalStore } from 'react';
import { fold } from '../ui/search';
import { ICON_KEYWORDS } from './keywords';

export type IconNode = [tag: string, attrs: Record<string, string | number>][];

let nodes: Map<string, IconNode> | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

export const kebab = (pascal: string) =>
  pascal
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
    .replace(/([a-zA-Z])(\d)/g, '$1-$2')
    .toLowerCase();

export function loadIcons(): Promise<void> {
  if (!loading) {
    loading = import('lucide').then((m) => {
      const map = new Map<string, IconNode>();
      for (const [k, v] of Object.entries(m.icons)) map.set(kebab(k), v as unknown as IconNode);
      nodes = map;
      listeners.forEach((l) => l());
    });
  }
  return loading;
}

export function iconNode(name: string | undefined): IconNode | null {
  return (name && nodes?.get(name)) || null;
}

export const iconsLoaded = () => nodes !== null;

/** Re-renders when the icon set has arrived. */
export function useIconsLoaded(): boolean {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    iconsLoaded,
    iconsLoaded,
  );
}

export function allIconNames(): string[] {
  return nodes ? [...nodes.keys()] : [];
}

/**
 * Search by Turkish / English words and icon names. Curated icons (with Turkish keywords) rank first; an empty
 * query returns the curated set.
 */
export function searchIcons(query: string, limit = 120): string[] {
  const q = fold(query.trim());
  const curated = Object.keys(ICON_KEYWORDS).filter((n) => !nodes || nodes.has(n));
  if (!q) return curated.slice(0, limit);
  const words = q.split(/\s+/);
  const scored: { name: string; score: number }[] = [];
  const consider = (name: string, extra: string, bonus: number) => {
    const hay = `${name.replace(/-/g, ' ')} ${fold(extra)}`;
    if (!words.every((w) => hay.includes(w))) return;
    const exact = hay.split(' ').some((t) => t === q) ? 4 : hay.split(' ').some((t) => t.startsWith(words[0]!)) ? 2 : 0;
    scored.push({ name, score: bonus + exact - name.length / 100 });
  };
  for (const n of curated) consider(n, ICON_KEYWORDS[n]!, 3);
  for (const n of allIconNames()) if (!(n in ICON_KEYWORDS)) consider(n, '', 0);
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.name);
}
