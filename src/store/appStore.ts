import { safeFileName } from '../model/fileName';
import { create } from 'zustand';
import { setLanguage, t, isLanguage, type Language } from '../i18n';
import { createLauncher } from '../host/launcher';
import { backend } from '../host/platform';
import { ExternalFileSettingsProvider, OwnSettingsProvider } from '../host/settings';
import type { HostSettings, LaunchArgs, ModuleEntry, ModuleLauncher, ModulesConfig } from '../host/types';
import { createDocument, deserialize, FILE_EXTENSION, serialize } from '../model/document';
import { ensureFontsReady } from '../text/fonts';
import { createBestMeasurer, setMeasurer } from '../text/layout';
import { applyTheme, isThemePref, resolveTheme, type ThemePref } from '../style/theme';
import type { ChromeTheme } from '../style/tokens';
import { createDocStore, setDefaultNormalizer, type DocStore } from './docStore';
import { normalizeColumns } from './columns';
import { loadRecent, pushRecent, saveRecent, type RecentFile } from './recent';
import { AUTOSAVE_MS, clearRecovery, readRecovery, writeRecovery, type RecoveredTab, type RecoveryData } from './recovery';
import type { TemplateEntry } from '../templates/registry';
import { createDocument as freshDocument } from '../model/document';
import type { TaslakDocument } from '../model/types';

setDefaultNormalizer(normalizeColumns);

export type Mode = 'diagram' | 'wireframe' | 'card';

export interface Tab {
  id: string;
  title: string;
  /** Absolute path of the .taslak file, null while unsaved. */
  path: string | null;
  store: DocStore;
  /** False while the tab shows the start screen (new tab / app start without a file). */
  started: boolean;
}

interface ToastOptions {
  /** How long it stays (ms); default 4000. */
  ms?: number;
  /** Small leading check mark for quiet confirmations. */
  icon?: 'check';
  /** One follow-up action, e.g. "Dışa aktar…" after a failed copy. */
  action?: { label: string; run: () => void };
}

interface ToastState extends ToastOptions {
  id: number;
  message: string;
  kind: 'info' | 'error';
}

interface AppState {
  ready: boolean;
  themePref: ThemePref;
  theme: ChromeTheme;
  language: Language;
  mode: Mode;
  tabs: Tab[];
  activeTabId: string;
  modules: ModulesConfig;
  toast: ToastState | null;
  exportOpen: boolean;
  /** Format the export dialog opens with (command palette presets). */
  exportFormat: 'png' | 'jpg' | 'pdf' | 'svg' | null;
  libraryOpen: boolean;
  inspectorOpen: boolean;
  recent: RecentFile[];
  /** Unsaved work found at start-up, offered on the start screen. */
  recovery: RecoveryData | null;
  templateDialogOpen: boolean;
  paletteOpen: boolean;
  /** Keyboard shortcut guide (F1). */
  guideOpen: boolean;
  /** Text of the "diagram from text" dialog; null when closed. */
  mermaidText: string | null;
  /** Chart element whose data editor is open. */
  chartEditId: string | null;
  /** Icon element whose icon picker is open. */
  iconPickId: string | null;

  init(): Promise<void>;
  startBlank(mode: Mode): void;
  startFromTemplate(entry: TemplateEntry): void;
  showStart(): void;
  forgetRecent(path: string): void;
  restoreRecovery(): void;
  discardRecovery(): void;
  autosave(): Promise<void>;
  setTemplateDialogOpen(open: boolean): void;
  setPaletteOpen(open: boolean): void;
  openMermaid(text?: string): void;
  closeMermaid(): void;
  setChartEdit(id: string | null): void;
  setIconPick(id: string | null): void;
  togglePanel(which: 'library' | 'inspector'): void;
  setThemePref(pref: ThemePref, persist?: boolean): void;
  toggleTheme(): void;
  setMode(mode: Mode): void;
  activeTab(): Tab;
  newTab(): void;
  openFile(path: string): Promise<void>;
  openWithDialog(): Promise<void>;
  save(saveAs?: boolean): Promise<boolean>;
  closeTab(id: string): Promise<void>;
  activateTab(id: string): void;
  setExportOpen(open: boolean, format?: 'png' | 'jpg' | 'pdf' | 'svg'): void;
  launchModule(m: ModuleEntry): Promise<void>;
  setGuideOpen(open: boolean): void;
  showToast(message: string, kind?: 'info' | 'error', opts?: ToastOptions): void;
  /** Copies the selection (or the whole page) to the system clipboard as a PNG. */
  copyImage(selection?: string[]): Promise<boolean>;
  rememberFile(path: string): void;
}

let tabSeq = 0;
let untitledSeq = 0;
const ownSettings = new OwnSettingsProvider();
let launcher: ModuleLauncher = createLauncher([]);
let toastTimer: ReturnType<typeof setTimeout> | undefined;

function untitledTitle(): string {
  untitledSeq++;
  return untitledSeq === 1 ? t('app.untitled') : `${t('app.untitled')} ${untitledSeq}`;
}

function makeTab(path: string | null = null, title = untitledTitle(), store = createDocStore(createDocument()), started = true): Tab {
  return { id: `tab-${++tabSeq}`, title, path, store, started };
}

const MODES: Mode[] = ['diagram', 'wireframe', 'card'];
const asMode = (m: unknown): Mode | null => (MODES.includes(m as Mode) ? (m as Mode) : null);

/** Mode a document asks for: its own meta, else its template category. */
export function docMode(doc: TaslakDocument): Mode | null {
  return asMode(doc.meta?.mode) ?? asMode(doc.meta?.category);
}

export function fileTitle(path: string): string {
  return path.replace(/^(browser|download):/, '').split(/[\\/]/).pop()?.replace(/\.taslak$/i, '') || path;
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Theme precedence: --theme CLI > external --settings file > own settings > system. */
export function pickInitialSettings(args: LaunchArgs, own: HostSettings, external: HostSettings | null): HostSettings & { theme: ThemePref } {
  const cli = isThemePref(args.theme) ? args.theme : undefined;
  const theme = cli ?? external?.theme ?? own.theme ?? 'system';
  const language = external?.language ?? own.language ?? 'tr';
  return { theme, language };
}

const firstTab = makeTab(null, untitledTitle(), undefined, false);

export const useApp = create<AppState>((set, get) => ({
  ready: false,
  themePref: 'system',
  theme: 'light',
  language: 'tr',
  mode: 'diagram',
  tabs: [firstTab],
  activeTabId: firstTab.id,
  modules: { position: 'right', modules: [] },
  toast: null,
  guideOpen: false,
  exportOpen: false,
  exportFormat: null,
  libraryOpen: readFlag('taslak.libraryOpen', true),
  // The contextual toolbar is the main path; detailed settings open on demand.
  inspectorOpen: readFlag('taslak.inspectorOpen', false),
  recent: [],
  recovery: null,
  templateDialogOpen: false,
  paletteOpen: false,
  mermaidText: null,
  chartEditId: null,
  iconPickId: null,

  togglePanel(which) {
    const key = which === 'library' ? 'libraryOpen' : 'inspectorOpen';
    const next = !get()[key];
    set({ [key]: next } as Partial<AppState>);
    try {
      localStorage.setItem(`taslak.${key}`, next ? '1' : '0');
    } catch {
      /* optional */
    }
  },

  async init() {
    const args = await backend.launchArgs().catch((): LaunchArgs => ({}));
    const own = await ownSettings.load();
    const external = args.settings ? await new ExternalFileSettingsProvider(args.settings).load() : null;
    const initial = pickInitialSettings(args, own, external);

    const lang = isLanguage(initial.language) ? initial.language : 'tr';
    setLanguage(lang);
    const modules = await backend.loadModules().catch((): ModulesConfig => ({ position: 'right', modules: [] }));
    launcher = createLauncher(modules.modules);

    const theme = resolveTheme(initial.theme);
    applyTheme(theme);
    set({ themePref: initial.theme, theme, language: lang, modules });
    set((s) => ({ tabs: s.tabs.map((tab) => (tab.path ? tab : { ...tab, title: t('app.untitled') })) }));

    if (typeof matchMedia === 'function') {
      matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        if (get().themePref === 'system') get().setThemePref('system', false);
      });
    }
    await backend.onSecondInstance((a) => {
      if (a.file) void get().openFile(a.file);
    });
    await backend.onCloseRequested(
      () => {
        void get().autosave();
        return get().tabs.some((tab) => tab.store.isDirty() && !isPristine(tab));
      },
      () => backend.ask(t('file.unsavedApp'), t('file.unsavedTitle')),
    );

    // TextLayout must measure with the real fonts (SPEC 6.2).
    await ensureFontsReady();
    const best = createBestMeasurer();
    setMeasurer(best.measurer);
    document.documentElement.dataset.measurer = best.kind;
    const [recent, recovery] = await Promise.all([loadRecent(), readRecovery()]);
    set({ ready: true, recent, recovery });
    if (args.file) await get().openFile(args.file);
    setInterval(() => void get().autosave(), AUTOSAVE_MS);
  },

  startBlank(mode) {
    const tab = get().activeTab();
    set((s) => ({ mode, tabs: s.tabs.map((x) => (x.id === tab.id ? { ...x, started: true } : x)) }));
  },

  startFromTemplate(entry) {
    const doc = entry.doc();
    const mode = docMode(doc) ?? get().mode;
    doc.id = freshDocument().id;
    doc.meta = { mode };
    const tab = makeTab(null, entry.meta.title, createDocStore(doc));
    const current = get().activeTab();
    set((s) => ({
      mode,
      tabs: !current.started && isPristine(current) ? s.tabs.map((x) => (x.id === current.id ? tab : x)) : [...s.tabs, tab],
      activeTabId: tab.id,
    }));
  },

  showStart() {
    const current = get().activeTab();
    if (!current.started) return;
    const tab = makeTab(null, untitledTitle(), undefined, false);
    set((s) => ({ tabs: [...s.tabs, tab], activeTabId: tab.id }));
  },

  forgetRecent(path) {
    const recent = get().recent.filter((r) => r.path !== path);
    set({ recent });
    void saveRecent(recent);
  },

  restoreRecovery() {
    const data = get().recovery;
    if (!data) return;
    const tabs = data.tabs.map((r) => {
      const store = createDocStore(r.doc);
      store.setState({ savedHeadId: -1 }); // restored work is not saved anywhere yet
      return makeTab(r.path, r.title || untitledTitle(), store);
    });
    const mode = asMode(data.tabs[0]?.mode) ?? docMode(data.tabs[0]!.doc) ?? get().mode;
    set((s) => {
      const keep = s.tabs.filter((x) => x.started || !isPristine(x));
      return { recovery: null, mode, tabs: [...keep, ...tabs], activeTabId: tabs[0]!.id };
    });
    void get().autosave();
  },

  discardRecovery() {
    set({ recovery: null });
    void clearRecovery().then(() => get().autosave());
  },

  async autosave() {
    const s = get();
    const dirty: RecoveredTab[] = s.tabs
      .filter((tab) => tab.store.isDirty() && !isPristine(tab))
      .map((tab) => ({ title: tab.title, path: tab.path, mode: s.mode, doc: tab.store.getState().doc }));
    // Never overwrite an offer the user has not answered yet: keep it next to the new work.
    const pending = s.recovery?.tabs ?? [];
    await writeRecovery([...pending, ...dirty]).catch(() => {});
  },

  setTemplateDialogOpen(open) {
    set({ templateDialogOpen: open });
  },

  setPaletteOpen(open) {
    set({ paletteOpen: open });
  },

  openMermaid(text = '') {
    set({ mermaidText: text });
  },

  closeMermaid() {
    set({ mermaidText: null });
  },

  setChartEdit(id) {
    set({ chartEditId: id });
  },

  setIconPick(id) {
    set({ iconPickId: id });
  },

  setThemePref(pref, persist = true) {
    const theme = resolveTheme(pref);
    applyTheme(theme);
    set({ themePref: pref, theme });
    if (persist) void ownSettings.save({ theme: pref }).catch(() => {});
  },

  toggleTheme() {
    get().setThemePref(get().theme === 'dark' ? 'light' : 'dark');
  },

  setMode(mode) {
    set({ mode });
  },

  activeTab() {
    const s = get();
    return s.tabs.find((tab) => tab.id === s.activeTabId) ?? s.tabs[0]!;
  },

  newTab() {
    const tab = makeTab(null, untitledTitle(), undefined, false);
    set((s) => ({ tabs: [...s.tabs, tab], activeTabId: tab.id }));
  },

  async openFile(path) {
    const existing = get().tabs.find((tab) => tab.path === path);
    if (existing) return set({ activeTabId: existing.id });
    try {
      const doc = deserialize(await backend.readTextFile(path));
      const tab = makeTab(path, fileTitle(path), createDocStore(doc));
      const mode = docMode(doc);
      set((s) => {
        // Replace a pristine untitled tab (or the start screen) instead of stacking an empty one.
        const current = s.tabs.find((x) => x.id === s.activeTabId);
        const replace = current && isPristine(current) && (!current.started || s.tabs.length === 1);
        return { tabs: replace ? s.tabs.map((x) => (x.id === current.id ? tab : x)) : [...s.tabs, tab], activeTabId: tab.id, ...(mode ? { mode } : {}) };
      });
      get().rememberFile(path);
    } catch (e) {
      get().showToast(t('file.openFailed', { error: errorText(e) }), 'error');
    }
  },

  async openWithDialog() {
    const path = await backend.openDialog(t('file.filterName'), [FILE_EXTENSION]);
    if (path) await get().openFile(path);
  },

  async save(saveAs = false) {
    const tab = get().activeTab();
    let path = tab.path;
    if (!path || saveAs || path.startsWith('browser:')) {
      path = await backend.saveDialog(`${safeFileName(tab.title)}.${FILE_EXTENSION}`, t('file.filterName'), [FILE_EXTENSION]);
      if (!path) return false;
      if (!path.toLowerCase().endsWith(`.${FILE_EXTENSION}`) && !path.startsWith('download:')) path += `.${FILE_EXTENSION}`;
    }
    try {
      tab.store.endGesture();
      await backend.writeTextFile(path, serialize(tab.store.getState().doc));
      tab.store.markSaved();
      const realPath = path.startsWith('download:') ? null : path;
      if (realPath) get().rememberFile(realPath);
      void get().autosave();
      const title = realPath ? fileTitle(realPath) : tab.title;
      set((s) => ({ tabs: s.tabs.map((x) => (x.id === tab.id ? { ...x, path: realPath, title } : x)) }));
      return true;
    } catch (e) {
      get().showToast(t('file.saveFailed', { error: errorText(e) }), 'error');
      return false;
    }
  },

  async closeTab(id) {
    const tab = get().tabs.find((x) => x.id === id);
    if (!tab) return;
    if (tab.store.isDirty() && !isPristine(tab)) {
      const ok = await backend.ask(t('file.unsavedTab', { name: tab.title }), t('file.unsavedTitle'));
      if (!ok) return;
    }
    set((s) => {
      if (s.tabs.length === 1) {
        const fresh = makeTab(null, untitledTitle(), undefined, false);
        return { tabs: [fresh], activeTabId: fresh.id };
      }
      const idx = s.tabs.findIndex((x) => x.id === id);
      const tabs = s.tabs.filter((x) => x.id !== id);
      const activeTabId = s.activeTabId === id ? tabs[Math.max(0, idx - 1)]!.id : s.activeTabId;
      return { tabs, activeTabId };
    });
    void get().autosave();
  },

  activateTab(id) {
    set({ activeTabId: id });
  },

  setExportOpen(open, format) {
    set({ exportOpen: open, exportFormat: open ? (format ?? null) : null });
  },

  async launchModule(m) {
    try {
      await launcher.launch(m);
    } catch (e) {
      get().showToast(t('modules.launchFailed', { name: m.name, error: errorText(e) }), 'error');
    }
  },

  rememberFile(path) {
    const recent = pushRecent(get().recent, { path, title: fileTitle(path), at: Date.now() });
    set({ recent });
    void saveRecent(recent);
  },

  setGuideOpen(open) {
    set({ guideOpen: open });
  },

  showToast(message, kind = 'info', opts = {}) {
    clearTimeout(toastTimer);
    set({ toast: { id: Date.now(), message, kind, ...opts } });
    toastTimer = setTimeout(() => set({ toast: null }), opts.ms ?? 4000);
  },

  async copyImage(only) {
    const tab = get().activeTab();
    if (!tab.started) return false;
    const { doc, selection: current } = tab.store.getState();
    const selection = only ?? current;
    try {
      const { copyImage } = await import('../export/clipboard');
      if (!(await copyImage(doc, selection))) {
        get().showToast(t('clipboard.empty'), 'info', { ms: 1500 });
        return false;
      }
      get().showToast(t('clipboard.done'), 'info', { ms: 1500, icon: 'check' });
      return true;
    } catch (e) {
      console.error(e);
      get().showToast(t('clipboard.failed'), 'error', { ms: 6000, action: { label: t('menu.export'), run: () => get().setExportOpen(true) } });
      return false;
    }
  },
}));

function readFlag(key: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === '1';
  } catch {
    return fallback;
  }
}

/** An untitled tab with nothing in it — never worth a "save changes?" question. */
function isPristine(tab: Tab): boolean {
  return !tab.path && Object.keys(tab.store.getState().doc.elements).length === 0;
}
