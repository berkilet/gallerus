import { create } from 'zustand';
import { getLanguage, isLanguage, setLanguage, t, type Language } from '../i18n';
import { createLauncher } from '../host/launcher';
import { backend } from '../host/platform';
import { ExternalFileSettingsProvider, OwnSettingsProvider } from '../host/settings';
import type { HostSettings, LaunchArgs, ModuleEntry, ModuleLauncher, ModulesConfig } from '../host/types';
import { ensureFontsReady } from '../text/fonts';
import { applyTheme, isThemePref, resolveTheme, type ThemePref } from '../style/theme';
import type { ChromeTheme } from '../style/tokens';

export type Mode = 'diagram' | 'wireframe' | 'card';

export interface Tab {
  id: string;
  title: string;
  /** Absolute path of the .taslak file, when opened from disk. */
  path: string | null;
  /** Raw parsed document (the real document model arrives in Phase 1). */
  doc: unknown;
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

  init(): Promise<void>;
  setThemePref(pref: ThemePref, persist?: boolean): void;
  toggleTheme(): void;
  setMode(mode: Mode): void;
  newTab(): void;
  openFile(path: string): Promise<void>;
  closeTab(id: string): void;
  activateTab(id: string): void;
  launchModule(m: ModuleEntry): Promise<void>;
  showToast(message: string, kind?: 'info' | 'error'): void;
}

let tabSeq = 0;
const newId = () => `tab-${++tabSeq}`;
const ownSettings = new OwnSettingsProvider();
let launcher: ModuleLauncher = createLauncher([]);
let toastTimer: ReturnType<typeof setTimeout> | undefined;

function fileTitle(path: string): string {
  return path.split(/[\\/]/).pop()?.replace(/\.taslak$/i, '') || path;
}

/** Theme precedence: --theme CLI > external --settings file > own settings > system. */
export function pickInitialSettings(args: LaunchArgs, own: HostSettings, external: HostSettings | null): HostSettings & { theme: ThemePref } {
  const cli = isThemePref(args.theme) ? args.theme : undefined;
  const theme = cli ?? external?.theme ?? own.theme ?? 'system';
  const language = external?.language ?? own.language ?? 'tr';
  return { theme, language };
}

export const useApp = create<AppState>((set, get) => ({
  ready: false,
  themePref: 'system',
  theme: 'light',
  language: 'tr',
  mode: 'diagram',
  tabs: [{ id: newId(), title: t('app.untitled'), path: null, doc: null }],
  activeTabId: 'tab-1',
  modules: { position: 'right', modules: [] },
  toast: null,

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

    await ensureFontsReady();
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

  newTab() {
    const tab: Tab = { id: newId(), title: t('app.untitled'), path: null, doc: null };
    set((s) => ({ tabs: [...s.tabs, tab], activeTabId: tab.id }));
  },

  async openFile(path) {
    const existing = get().tabs.find((tab) => tab.path === path);
    if (existing) return set({ activeTabId: existing.id });
    try {
      const doc = JSON.parse(await backend.readTextFile(path));
      if (!doc || typeof doc !== 'object') throw new Error(t('file.invalid', { name: fileTitle(path) }));
      const tab: Tab = { id: newId(), title: fileTitle(path), path, doc };
      set((s) => {
        // Replace a pristine untitled tab instead of stacking an empty one.
        const only = s.tabs.length === 1 && !s.tabs[0]!.path && !s.tabs[0]!.doc;
        return { tabs: only ? [tab] : [...s.tabs, tab], activeTabId: tab.id };
      });
    } catch (e) {
      get().showToast(t('file.openFailed', { error: e instanceof Error ? e.message : String(e) }), 'error');
    }
  },

  closeTab(id) {
    set((s) => {
      if (s.tabs.length === 1) return { tabs: [{ id: newId(), title: t('app.untitled'), path: null, doc: null }], activeTabId: `tab-${tabSeq}` };
      const idx = s.tabs.findIndex((tab) => tab.id === id);
      const tabs = s.tabs.filter((tab) => tab.id !== id);
      const activeTabId = s.activeTabId === id ? tabs[Math.max(0, idx - 1)]!.id : s.activeTabId;
      return { tabs, activeTabId };
    });
  },

  activateTab(id) {
    set({ activeTabId: id });
  },

  async launchModule(m) {
    try {
      await launcher.launch(m);
    } catch (e) {
      get().showToast(t('modules.launchFailed', { name: m.name, error: e instanceof Error ? e.message : String(e) }), 'error');
    }
  },

  showToast(message, kind = 'info') {
    clearTimeout(toastTimer);
    set({ toast: { id: Date.now(), message, kind } });
    toastTimer = setTimeout(() => set({ toast: null }), 5000);
  },
}));

export { getLanguage };
