/**
 * The one list of keyboard shortcuts and mouse gestures (POLISH 2.4). The shortcut guide, tooltips, menus,
 * the command palette and the README table all read it; key handlers test events with `hit(e, id)`.
 *
 * Every entry is wired to real behaviour, checked by registry.test.ts:
 * - `tool` entries: the letter is in `toolKeysFor(mode)` for each of their modes;
 * - other key entries: a handler calls `hit(e, '<id>')`;
 * - gesture entries (with `gesture`): the handling code carries a `shortcut: <id>` comment.
 */
import type { Tool } from '../canvas/tools';
import { t, type MessageKey } from '../i18n';

export type ShortcutCategory = 'basic' | 'draw' | 'connect' | 'edit' | 'view' | 'file' | 'wireframe' | 'card';
export type ShortcutMode = 'diagram' | 'wireframe' | 'card';

export interface Shortcut {
  id: string;
  category: ShortcutCategory;
  label: MessageKey;
  /** Alternatives, each like "Ctrl+Shift+E". "Arrows" stands for the four arrow keys. */
  keys: string[];
  /** Mouse part, shown as a word after the keys ("sürükle", "çift tık"). */
  gesture?: MessageKey;
  /** Single-letter tool shortcut. */
  tool?: Tool;
  /** Only in these modes (default: all). */
  modes?: ShortcutMode[];
  /** Extra search words. */
  words?: string;
}

const ALL: ShortcutMode[] = ['diagram', 'wireframe', 'card'];

export const SHORTCUTS = [
  // Basics
  { id: 'select-tool', category: 'basic', label: 'tool.select', keys: ['V'], tool: 'select' },
  { id: 'hand-tool', category: 'basic', label: 'tool.hand', keys: ['H'], tool: 'hand' },
  { id: 'palette', category: 'basic', label: 'menu.palette', keys: ['Ctrl+K'], words: 'ara search command komut' },
  { id: 'shortcuts', category: 'basic', label: 'help.shortcuts', keys: ['F1'], words: 'yardım help' },
  { id: 'undo', category: 'basic', label: 'edit.undo', keys: ['Ctrl+Z'] },
  { id: 'redo', category: 'basic', label: 'edit.redo', keys: ['Ctrl+Shift+Z', 'Ctrl+Y'] },
  { id: 'select-all', category: 'basic', label: 'sc.selectAll', keys: ['Ctrl+A'] },
  { id: 'delete', category: 'basic', label: 'sc.delete', keys: ['Delete', 'Backspace'] },
  { id: 'deselect', category: 'basic', label: 'sc.deselect', keys: ['Esc'] },
  { id: 'copy', category: 'basic', label: 'sc.copy', keys: ['Ctrl+C'], words: 'kopyala copy word outlook powerpoint görsel' },
  { id: 'cut', category: 'basic', label: 'sc.cut', keys: ['Ctrl+X'] },
  { id: 'paste', category: 'basic', label: 'sc.paste', keys: ['Ctrl+V'], words: 'excel grafik chart' },
  // Drawing
  { id: 'tool-rect', category: 'draw', label: 'shape.rect', keys: ['R'], tool: 'rect' },
  { id: 'tool-ellipse', category: 'draw', label: 'shape.ellipse', keys: ['O'], tool: 'ellipse', modes: ['diagram', 'card'] },
  { id: 'tool-diamond', category: 'draw', label: 'shape.diamond', keys: ['D'], tool: 'diamond', modes: ['diagram', 'card'], words: 'karar decision' },
  { id: 'tool-text', category: 'draw', label: 'tool.text', keys: ['T'], tool: 'text' },
  { id: 'tool-sticky', category: 'draw', label: 'shape.sticky', keys: ['N'], tool: 'sticky', words: 'not note' },
  { id: 'library-drag', category: 'draw', label: 'sc.libraryDrag', keys: [], gesture: 'sc.g.clickDrag', words: 'kütüphane library swimlane kulvar' },
  { id: 'dblclick-new', category: 'draw', label: 'sc.dblclickNew', keys: [], gesture: 'sc.g.dblclick' },
  { id: 'edit-text', category: 'draw', label: 'sc.editText', keys: ['Enter'], words: 'metin yaz text' },
  { id: 'finish-text', category: 'draw', label: 'sc.finishText', keys: ['Esc', 'Ctrl+Enter'] },
  { id: 'mind-child', category: 'draw', label: 'sc.mindChild', keys: ['Tab'], modes: ['diagram'], words: 'mind map' },
  { id: 'mind-sibling', category: 'draw', label: 'sc.mindSibling', keys: ['Enter'], modes: ['diagram'], words: 'mind map' },
  // Connections
  { id: 'tool-connector', category: 'connect', label: 'tool.connector', keys: ['A'], tool: 'connector', words: 'arrow bağlayıcı' },
  { id: 'quick-add', category: 'connect', label: 'sc.quickAdd', keys: ['Ctrl+Arrows'] },
  { id: 'plus-buttons', category: 'connect', label: 'sc.plus', keys: [], gesture: 'sc.g.clickDrag' },
  { id: 'hover-dot', category: 'connect', label: 'sc.hoverDot', keys: [], gesture: 'sc.g.drag', words: 'ok arrow' },
  { id: 'picker-pick', category: 'connect', label: 'sc.pickerPick', keys: ['1-9'] },
  { id: 'route-drag', category: 'connect', label: 'sc.routeDrag', keys: [], gesture: 'sc.g.drag' },
  { id: 'label-slide', category: 'connect', label: 'sc.labelSlide', keys: [], gesture: 'sc.g.drag' },
  { id: 'arrow-no-snap', category: 'connect', label: 'sc.noSnap', keys: ['Alt'], gesture: 'sc.g.drag' },
  { id: 'arrow-label', category: 'connect', label: 'sc.arrowLabel', keys: [], gesture: 'sc.g.dblclick', words: 'etiket label' },
  // Editing
  { id: 'duplicate', category: 'edit', label: 'sc.duplicate', keys: ['Ctrl+D'], words: 'kopyala' },
  { id: 'copy-style', category: 'edit', label: 'sc.copyStyle', keys: ['Ctrl+Alt+C'], words: 'kopyala' },
  { id: 'paste-style', category: 'edit', label: 'sc.pasteStyle', keys: ['Ctrl+Alt+V'] },
  { id: 'nudge', category: 'edit', label: 'sc.nudge', keys: ['Arrows', 'Shift+Arrows'], words: 'taşı move' },
  { id: 'front', category: 'edit', label: 'sc.front', keys: ['Ctrl+]'] },
  { id: 'back', category: 'edit', label: 'sc.back', keys: ['Ctrl+['] },
  { id: 'auto-layout', category: 'edit', label: 'layout.run', keys: ['Ctrl+Shift+L'], words: 'yerleşim layout hizala' },
  { id: 'container-drop', category: 'edit', label: 'sc.containerDrop', keys: [], gesture: 'sc.g.drag', words: 'kulvar swimlane çerçeve frame grup' },
  { id: 'keep-ratio', category: 'edit', label: 'sc.keepRatio', keys: ['Shift'], gesture: 'sc.g.resize' },
  { id: 'no-grid', category: 'edit', label: 'sc.noGrid', keys: ['Alt'], gesture: 'sc.g.hold' },
  // View
  { id: 'pan', category: 'view', label: 'sc.pan', keys: ['Space'], gesture: 'sc.g.drag', words: 'pan el' },
  { id: 'zoom', category: 'view', label: 'sc.zoom', keys: ['Ctrl'], gesture: 'sc.g.wheel', words: 'zoom' },
  { id: 'fit', category: 'view', label: 'zoom.fit', keys: ['Shift+1'], words: 'zoom' },
  // File
  { id: 'new', category: 'file', label: 'menu.new', keys: ['Ctrl+N'] },
  { id: 'open', category: 'file', label: 'menu.open', keys: ['Ctrl+O'] },
  { id: 'save', category: 'file', label: 'menu.save', keys: ['Ctrl+S'] },
  { id: 'save-as', category: 'file', label: 'menu.saveAs', keys: ['Ctrl+Shift+S'] },
  { id: 'close-tab', category: 'file', label: 'sc.closeTab', keys: ['Ctrl+W'] },
  { id: 'next-tab', category: 'file', label: 'sc.nextTab', keys: ['Ctrl+Tab', 'Ctrl+Shift+Tab'] },
  { id: 'export', category: 'file', label: 'menu.export', keys: ['Ctrl+Shift+E'], words: 'png pdf svg jpg' },
  { id: 'copy-image', category: 'file', label: 'clipboard.copy', keys: ['Ctrl+Shift+C'], words: 'panoya kopyala görsel kopyala word outlook powerpoint' },
  // Wireframe
  { id: 'wf-button', category: 'wireframe', label: 'wf.button', keys: ['B'], tool: 'wf:button', modes: ['wireframe'] },
  { id: 'wf-input', category: 'wireframe', label: 'wf.input', keys: ['I'], tool: 'wf:input', modes: ['wireframe'] },
  { id: 'wf-image', category: 'wireframe', label: 'wf.image', keys: ['X'], tool: 'wf:image', modes: ['wireframe'] },
  { id: 'wf-date', category: 'wireframe', label: 'sc.wfDate', keys: [], gesture: 'sc.g.click', modes: ['wireframe'], words: 'tarih takvim date calendar' },
  { id: 'wf-avatar', category: 'wireframe', label: 'wf.avatar', keys: ['O'], tool: 'wf:avatar', modes: ['wireframe'] },
  // Cards
  { id: 'card', category: 'card', label: 'card.plain', keys: ['C'], tool: 'card', modes: ['card'] },
  { id: 'column', category: 'card', label: 'card.column', keys: ['S'], tool: 'column', modes: ['card'], words: 'kanban sütun' },
  { id: 'card-editor', category: 'card', label: 'sc.cardEditor', keys: [], gesture: 'sc.g.dblclick', modes: ['card'] },
  { id: 'checklist', category: 'card', label: 'sc.checklist', keys: [], gesture: 'sc.g.click', modes: ['card'] },
  { id: 'prio-high', category: 'card', label: 'sc.prioHigh', keys: ['3'], modes: ['card'], words: 'öncelik yüksek acil priority' },
  { id: 'prio-medium', category: 'card', label: 'sc.prioMedium', keys: ['2'], modes: ['card'], words: 'öncelik orta priority' },
  { id: 'prio-low', category: 'card', label: 'sc.prioLow', keys: ['1'], modes: ['card'], words: 'öncelik düşük priority' },
  { id: 'prio-none', category: 'card', label: 'sc.prioNone', keys: ['0'], modes: ['card'], words: 'öncelik yok kaldır priority' },
  { id: 'card-field', category: 'card', label: 'sc.cardField', keys: [], gesture: 'sc.g.click', modes: ['card'], words: 'etiket tarih kişi bayrak öncelik' },
] as const satisfies readonly Shortcut[];

export type ShortcutId = (typeof SHORTCUTS)[number]['id'];

const BY_ID = new Map<string, Shortcut>(SHORTCUTS.map((s) => [s.id, s]));

export function shortcut(id: ShortcutId): Shortcut {
  return BY_ID.get(id)!;
}

export const modesOf = (s: Shortcut): ShortcutMode[] => s.modes ?? ALL;

/** Category order for the guide: the current mode's own category first. */
export function categoryOrder(mode: ShortcutMode): ShortcutCategory[] {
  const base: ShortcutCategory[] = ['basic', 'draw', 'connect', 'edit', 'view', 'file'];
  return mode === 'wireframe' ? ['wireframe', ...base] : mode === 'card' ? ['card', ...base] : base;
}

// ---- Matching ----

interface KeyLike {
  key: string;
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

interface Combo {
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  key: string;
}

export function parseCombo(combo: string): Combo {
  const parts = combo.split('+');
  const key = parts.pop()!;
  return { ctrl: parts.includes('Ctrl'), shift: parts.includes('Shift'), alt: parts.includes('Alt'), key };
}

function keyMatches(key: string, e: KeyLike): boolean {
  if (key === 'Arrows') return e.key.startsWith('Arrow');
  if (key === 'Esc') return e.key === 'Escape';
  if (key === '1-9') return /^[1-9]$/.test(e.key);
  if (/^\d$/.test(key)) return e.code === `Digit${key}` || e.key === key;
  if (key.length === 1) return e.key.toLowerCase() === key.toLowerCase();
  return e.key === key;
}

/** True when the event is one of the shortcut's key combinations (modifiers must match exactly). */
export function hit(e: KeyLike, id: ShortcutId): boolean {
  const s = BY_ID.get(id);
  if (!s || s.tool || s.gesture) return false;
  const ctrl = e.ctrlKey || e.metaKey;
  return s.keys.some((k) => {
    const c = parseCombo(k);
    return c.ctrl === ctrl && c.shift === e.shiftKey && c.alt === e.altKey && keyMatches(c.key, e);
  });
}

// ---- Display ----

/** Keycap labels of one combination, e.g. ["Ctrl", "Shift", "E"]. */
export function keycaps(combo: string): string[] {
  return combo.split('+').map((k) => (k === 'Arrows' ? '←↑→↓' : k === 'Space' ? t('sc.k.space') : k === '1-9' ? '1–9' : k));
}

/** Plain text of the first combination, for tooltips and menus ("Ctrl+Shift+E"). */
export function keyText(id: ShortcutId): string {
  const s = shortcut(id);
  return s.keys[0] ? keycaps(s.keys[0]).join('+') : '';
}

/** "Label (Ctrl+Z)" for tooltips. */
export function withKey(label: string, id: ShortcutId): string {
  const k = keyText(id);
  return k ? `${label} (${k})` : label;
}

/** The single-letter shortcut of a tool in a mode, if any. */
export function toolKey(tool: Tool, mode: ShortcutMode): string | undefined {
  return SHORTCUTS.find((s) => 'tool' in s && s.tool === tool && modesOf(s).includes(mode))?.keys[0];
}

/** Menu labels end with "…" (they open a dialog); the guide lists actions without it. */
export const plainLabel = (s: Shortcut) => t(s.label).replace(/…$/, '');

/** Searchable text of an entry: label, keys, gesture words and extra words. */
export function searchText(s: Shortcut): string {
  return [plainLabel(s), ...s.keys.map((k) => keycaps(k).join(' ')), s.gesture ? t(s.gesture) : '', s.words ?? ''].join(' ');
}
