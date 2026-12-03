import * as Dialog from '@radix-ui/react-dialog';
import { keyText } from '../shortcuts/registry';
import { Command, FileText, LayoutTemplate, Shapes } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useInteraction } from '../canvas/interaction';
import { t, type MessageKey } from '../i18n';
import { CATEGORIES, LIBRARY } from '../library/items';
import { useApp, type Mode } from '../store/appStore';
import { builtinTemplates, type TemplateEntry } from '../templates/registry';
import { listUserTemplates } from '../templates/userTemplates';
import { autoLayoutActive } from './Inspector';
import { overlapSituations } from '../connectors/overlap';
import { toggleDocSetting } from '../store/commands';
import type { DocumentSettings } from '../model/types';
import { matches, score } from './search';

type Group = 'commands' | 'elements' | 'templates';
interface PaletteItem {
  id: string;
  group: Group;
  label: string;
  /** Extra words that also match (English names, synonyms). */
  keywords?: string;
  hint?: string;
  run(): void;
}

const GROUPS: [Group, MessageKey, typeof Command][] = [
  ['commands', 'palette.commands', Command],
  ['elements', 'palette.elements', Shapes],
  ['templates', 'palette.templates', LayoutTemplate],
];
const MAX_PER_GROUP = 8;

/** Waits until the canvas of a freshly started tab has registered itself, then runs `f`. */
function whenCanvasReady(f: () => void, tries = 30) {
  if (useInteraction.getState().insertItem) return f();
  if (tries > 0) requestAnimationFrame(() => whenCanvasReady(f, tries - 1));
}

function commands(): PaletteItem[] {
  const s = useApp.getState();
  const store = () => s.activeTab().store;
  const onCanvas = (f: () => void) => () => {
    const app = useApp.getState();
    if (!app.activeTab().started) app.startBlank(app.mode);
    whenCanvasReady(f);
  };
  const cmd = (id: string, label: string, run: () => void, hint?: string, keywords?: string): PaletteItem => ({ id: `cmd:${id}`, group: 'commands', label, run, hint, keywords });
  const modes: Mode[] = ['diagram', 'wireframe', 'card'];
  // Document settings: only when the document has the situation, or the setting is on (so it can be turned off).
  const doc = store().getState().doc;
  const has = overlapSituations(doc);
  const setting = (key: keyof DocumentSettings, label: string, show: boolean, keywords: string) =>
    show || doc.settings?.[key] ? [cmd(key, label, () => toggleDocSetting(store(), key, label), doc.settings?.[key] ? t('palette.on') : undefined, keywords)] : [];
  return [
    cmd('export-pdf', t('palette.exportPdf'), () => s.setExportOpen(true, 'pdf'), undefined, 'export dışa aktar pdf yazdır'),
    cmd('export-png', t('palette.exportPng'), () => s.setExportOpen(true, 'png'), undefined, 'export dışa aktar png resim görsel'),
    cmd('export-jpg', t('palette.exportJpg'), () => s.setExportOpen(true, 'jpg'), undefined, 'export dışa aktar jpg jpeg resim'),
    cmd('export-svg', t('palette.exportSvg'), () => s.setExportOpen(true, 'svg'), undefined, 'export dışa aktar svg vektör'),
    cmd('from-text', t('menu.fromText'), () => s.openMermaid(), undefined, 'mermaid metin text kod diyagram akış flowchart'),
    cmd('shortcuts', t('help.shortcuts'), () => s.setGuideOpen(true), keyText('shortcuts'), '/yardım yardım kısayollar kısayol klavye tuşlar help shortcuts keyboard keys f1'),
    cmd('export', t('menu.export'), () => s.setExportOpen(true), keyText('export'), 'export'),
    cmd('copy-image', t('clipboard.copy'), () => void s.copyImage(), keyText('copy-image'), 'panoya kopyala görsel kopyala görsel olarak kopyala resim clipboard copy image word outlook powerpoint yapıştır'),
    cmd('new', t('menu.new'), s.newTab, keyText('new'), 'new yeni sekme belge'),
    cmd('open', t('menu.open'), () => void s.openWithDialog(), keyText('open'), 'open dosya'),
    cmd('save', t('menu.save'), () => void s.save(), keyText('save'), 'save'),
    cmd('save-as', t('menu.saveAs'), () => void s.save(true), keyText('save-as'), 'save as'),
    cmd('save-template', t('menu.saveTemplate'), () => s.setTemplateDialogOpen(true), undefined, 'template şablon'),
    cmd('start', t('menu.start'), s.showStart, undefined, 'start galeri gallery şablon'),
    cmd('layout', t('layout.run'), onCanvas(() => void autoLayoutActive()), keyText('auto-layout'), 'auto layout yerleşim hizala düzen'),
    cmd('fit', t('zoom.fit'), onCanvas(() => useInteraction.getState().fitAll?.()), keyText('fit'), 'fit zoom sığdır yakınlaştır'),
    cmd('undo', t('edit.undo'), () => store().undo(), keyText('undo'), 'undo'),
    cmd('redo', t('edit.redo'), () => store().redo(), keyText('redo'), 'redo'),
    cmd('theme', t('theme.toggle'), s.toggleTheme, undefined, 'theme dark light koyu açık tema'),
    cmd('library', t('panel.library'), () => s.togglePanel('library'), undefined, 'library panel'),
    cmd('inspector', t('panel.inspector'), () => s.togglePanel('inspector'), undefined, 'inspector panel özellikler'),
    ...modes.map((m) => cmd(`mode-${m}`, t('palette.mode', { mode: t(`mode.${m}` as MessageKey) }), () => s.setMode(m), undefined, 'mode')),
    ...setting('junctionDots', t('doc.junctions'), has.junctions, 'ayrılma nokta ok ortak yol junction dot split'),
    ...setting('separateOpposite', t('doc.separate'), has.opposite, 'zıt ters yön ok ayır paralel opposite arrows separate'),
  ];
}

function elements(): PaletteItem[] {
  const modeOf = new Map(CATEGORIES.map((c) => [c.id, c.mode]));
  return LIBRARY.map((it) => ({
    id: `el:${it.id}`,
    group: 'elements' as const,
    label: t(it.label),
    keywords: `${it.keywords} ${t(CATEGORIES.find((c) => c.id === it.category)!.label)}`,
    hint: t(`mode.${modeOf.get(it.category)}` as MessageKey),
    run: () => {
      const app = useApp.getState();
      const mode = modeOf.get(it.category) ?? app.mode;
      if (!app.activeTab().started) app.startBlank(mode);
      else if (app.mode !== mode) app.setMode(mode);
      whenCanvasReady(() => useInteraction.getState().insertItem?.(it.id, null));
    },
  }));
}

function templates(list: TemplateEntry[]): PaletteItem[] {
  return list.map((e) => ({
    id: `tpl:${e.id}`,
    group: 'templates' as const,
    label: e.meta.title,
    keywords: `şablon template ${e.meta.category === 'mine' ? t('start.mine') : t(`mode.${e.meta.category}` as MessageKey)}`,
    hint: e.meta.category === 'mine' ? t('start.mine') : t(`mode.${e.meta.category}` as MessageKey),
    run: () => useApp.getState().startFromTemplate(e),
  }));
}

/** Ctrl+K: one search box for commands, library elements and templates (SPEC 7). */
export function CommandPalette() {
  const open = useApp((s) => s.paletteOpen);
  const setOpen = useApp((s) => s.setPaletteOpen);
  const language = useApp((s) => s.language);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [mine, setMine] = useState<TemplateEntry[]>([]);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    void listUserTemplates().then(setMine);
  }, [open]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const all = useMemo(() => [...commands(), ...elements(), ...templates([...builtinTemplates(), ...mine])], [mine, language, open]);

  const groups = useMemo(() => {
    const hits = all.filter((it) => matches(`${it.label} ${it.keywords ?? ''}`, query));
    const out: { group: Group; items: PaletteItem[] }[] = [];
    for (const [g] of GROUPS) {
      let items = hits.filter((h) => h.group === g);
      if (query.trim()) items = [...items].sort((a, b) => score(a.label, query) - score(b.label, query));
      // Without a query, elements are only a click away in the library: keep the list short.
      const cap = !query.trim() ? (g === 'commands' ? items.length : 0) : MAX_PER_GROUP;
      if (items.length && cap) out.push({ group: g, items: items.slice(0, cap) });
    }
    return out;
  }, [all, query]);
  const flat = groups.flatMap((g) => g.items);

  useEffect(() => setActive(0), [query]);
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const run = (it: PaletteItem | undefined) => {
    if (!it) return;
    setOpen(false);
    // Let the dialog close (and give focus back) before the command opens its own UI.
    setTimeout(it.run, 0);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = flat.length;
      if (n) setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : -1) + n) % n);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(flat[active]);
    }
  };

  let index = -1;
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay dialog-overlay--light" />
        <Dialog.Content className="palette" aria-describedby={undefined} onKeyDown={onKey}>
          <Dialog.Title className="sr-only">{t('palette.title')}</Dialog.Title>
          <input
            className="palette__input"
            autoFocus
            placeholder={t('palette.placeholder')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            role="combobox"
            aria-expanded
            aria-controls="palette-list"
            aria-activedescendant={flat[active] ? `pal-${flat[active]!.id}` : undefined}
          />
          <div className="palette__list" id="palette-list" role="listbox" ref={listRef}>
            {groups.map(({ group, items }) => {
              const [, label, Icon] = GROUPS.find((g) => g[0] === group)!;
              return (
                <div key={group} role="group" aria-label={t(label)}>
                  <div className="palette__group">{t(label)}</div>
                  {items.map((it) => {
                    index++;
                    const i = index;
                    return (
                      <div
                        key={it.id}
                        id={`pal-${it.id}`}
                        role="option"
                        aria-selected={i === active}
                        className="palette__item"
                        onMouseMove={() => i !== active && setActive(i)}
                        onClick={() => run(it)}
                      >
                        {group === 'templates' ? <FileText size={15} /> : <Icon size={15} />}
                        <span className="palette__label">{it.label}</span>
                        {it.hint && <span className="palette__hint">{it.hint}</span>}
                      </div>
                    );
                  })}
                </div>
              );
            })}
            {!flat.length && <div className="palette__empty">{t('lib.empty')}</div>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
