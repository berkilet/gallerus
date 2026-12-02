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

setDefaultNormalizer(normalizeColumns);

export type Mode = 'diagram' | 'wireframe' | 'card';

export interface Tab {
  id: string;
  title: string;
  /** Absolute path of the .taslak file, null while unsaved. */
  path: string | null;
  store: DocStore;
}

interface ToastState {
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
  libraryOpen: boolean;
  inspectorOpen: boolean;

  init(): Promise<void>;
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
  setExportOpen(open: boolean): void;
  launchModule(m: ModuleEntry): Promise<void>;
  showToast(message: string, kind?: 'info' | 'error'): void;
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

function makeTab(path: string | null = null, title = untitledTitle(), store = createDocStore(createDocument())): Tab {
  return { id: `tab-${++tabSeq}`, title, path, store };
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

const firstTab = makeTab();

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
  exportOpen: false,
  libraryOpen: readFlag('taslak.libraryOpen', true),
  // The contextual toolbar is the main path; detailed settings open on demand.
  inspectorOpen: readFlag('taslak.inspectorOpen', false),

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
      () => get().tabs.some((tab) => tab.store.isDirty() && !isPristine(tab)),
      () => backend.ask(t('file.unsavedApp'), t('file.unsavedTitle')),
    );

    // TextLayout must measure with the real fonts (SPEC 6.2).
    await ensureFontsReady();
    const best = createBestMeasurer();
    setMeasurer(best.measurer);
    document.documentElement.dataset.measurer = best.kind;
    set({ ready: true });
    if (args.file) await get().openFile(args.file);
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
    const tab = makeTab();
    set((s) => ({ tabs: [...s.tabs, tab], activeTabId: tab.id }));
  },

  async openFile(path) {
    const existing = get().tabs.find((tab) => tab.path === path);
    if (existing) return set({ activeTabId: existing.id });
    try {
      const doc = deserialize(await backend.readTextFile(path));
      const tab = makeTab(path, fileTitle(path), createDocStore(doc));
      set((s) => {
        // Replace a pristine untitled tab instead of stacking an empty one.
        const only = s.tabs.length === 1 && isPristine(s.tabs[0]!);
        return { tabs: only ? [tab] : [...s.tabs, tab], activeTabId: tab.id };
      });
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
      path = await backend.saveDialog(`${tab.title}.${FILE_EXTENSION}`, t('file.filterName'), [FILE_EXTENSION]);
      if (!path) return false;
      if (!path.toLowerCase().endsWith(`.${FILE_EXTENSION}`) && !path.startsWith('download:')) path += `.${FILE_EXTENSION}`;
    }
    try {
      tab.store.endGesture();
      await backend.writeTextFile(path, serialize(tab.store.getState().doc));
      tab.store.markSaved();
      const realPath = path.startsWith('download:') ? null : path;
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
        const fresh = makeTab();
        return { tabs: [fresh], activeTabId: fresh.id };
      }
      const idx = s.tabs.findIndex((x) => x.id === id);
      const tabs = s.tabs.filter((x) => x.id !== id);
      const activeTabId = s.activeTabId === id ? tabs[Math.max(0, idx - 1)]!.id : s.activeTabId;
      return { tabs, activeTabId };
    });
  },

  activateTab(id) {
    set({ activeTabId: id });
  },

  setExportOpen(open) {
    set({ exportOpen: open });
  },

  async launchModule(m) {
    try {
      await launcher.launch(m);
    } catch (e) {
      get().showToast(t('modules.launchFailed', { name: m.name, error: errorText(e) }), 'error');
    }
  },

  showToast(message, kind = 'info') {
    clearTimeout(toastTimer);
    set({ toast: { id: Date.now(), message, kind } });
    toastTimer = setTimeout(() => set({ toast: null }), 4000);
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
