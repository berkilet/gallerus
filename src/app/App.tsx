import { Check, Moon, PanelLeft, PanelRight, Sun } from 'lucide-react';
import { useEffect } from 'react';
import { Canvas } from '../canvas/Canvas';
import { t } from '../i18n';
import { useApp } from '../store/appStore';
import { ExportDialog } from '../ui/ExportDialog';
import { SaveTemplateDialog } from '../ui/SaveTemplateDialog';
import { MermaidDialog } from '../ui/MermaidDialog';
import { ChartEditor } from '../ui/ChartEditor';
import { IconPicker } from '../ui/IconPicker';
import { CommandPalette } from '../ui/CommandPalette';
import { StartScreen } from './StartScreen';
import { autoLayoutActive, Inspector } from '../ui/Inspector';
import { LibraryPanel } from '../library/LibraryPanel';
import { FileMenu } from './FileMenu';
import { ModeSwitcher } from './ModeSwitcher';
import { ModuleBar } from './ModuleBar';
import { TabBar } from './TabBar';
import { installWebviewGuards } from './webviewGuards';

/** App-level shortcuts (file + tabs). Canvas shortcuts live in the canvas. */
function useAppShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const s = useApp.getState();
      const k = e.key.toLowerCase();
      const run = (f: () => unknown) => {
        e.preventDefault();
        void f();
      };
      if (k === 'k' && !e.shiftKey) return run(() => s.setPaletteOpen(!s.paletteOpen));
      if (k === 's') return run(() => s.save(e.shiftKey));
      if (k === 'o') return run(s.openWithDialog);
      if (k === 'n') return run(s.newTab);
      if (k === 'w') return run(() => s.closeTab(s.activeTabId));
      if (k === 'e' && e.shiftKey) return run(() => s.setExportOpen(true));
      if (k === 'c' && e.shiftKey && !document.querySelector('.dialog')) return run(() => s.copyImage());
      if (k === 'l' && e.shiftKey) return run(() => autoLayoutActive());
      if (e.key === 'Tab') {
        const i = s.tabs.findIndex((x) => x.id === s.activeTabId);
        const n = s.tabs[(i + (e.shiftKey ? -1 : 1) + s.tabs.length) % s.tabs.length]!;
        return run(() => s.activateTab(n.id));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

export function App() {
  const s = useApp();

  useEffect(() => installWebviewGuards(), []);
  useEffect(() => {
    void s.init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useAppShortcuts();

  useEffect(() => {
    document.title = t('app.name');
  }, [s.language]);

  if (!s.ready) return null;
  const ThemeIcon = s.theme === 'dark' ? Sun : Moon;
  const tab = s.activeTab();

  return (
    <div className="app" data-mode={s.mode}>
      <ModuleBar
        appName={t('app.name')}
        appIcon="/icon.png"
        modules={s.modules.modules}
        position={s.modules.position}
        onLaunch={(m) => void s.launchModule(m)}
        menus={<FileMenu />}
        center={<ModeSwitcher mode={s.mode} onChange={s.setMode} />}
        actions={
          <>
          <button className="icon-btn" aria-label={t('panel.library')} title={t('panel.library')} aria-pressed={s.libraryOpen} onClick={() => s.togglePanel('library')}>
            <PanelLeft size={16} strokeWidth={1.75} />
          </button>
          <button className="icon-btn" aria-label={t('panel.inspector')} title={t('panel.inspector')} aria-pressed={s.inspectorOpen} onClick={() => s.togglePanel('inspector')}>
            <PanelRight size={16} strokeWidth={1.75} />
          </button>
          <button className="icon-btn" aria-label={t('theme.toggle')} title={s.theme === 'dark' ? t('theme.light') : t('theme.dark')} onClick={s.toggleTheme}>
            <ThemeIcon size={16} strokeWidth={1.75} />
          </button>
          </>
        }
      />
      <TabBar tabs={s.tabs} activeId={s.activeTabId} onActivate={s.activateTab} onClose={(id) => void s.closeTab(id)} onNew={s.newTab} />
      <main className="workspace">
        {tab.started ? (
          <>
            {s.libraryOpen && <LibraryPanel />}
            <div className="canvas-area">
              <Canvas key={tab.id} store={tab.store} theme={s.theme} />
            </div>
            {s.inspectorOpen && <Inspector />}
          </>
        ) : (
          <StartScreen key={tab.id} />
        )}
        {s.toast && (
          <div className={`toast${s.toast.kind === 'error' ? ' toast--error' : ''}`} role="status" key={s.toast.id}>
            {s.toast.icon === 'check' && <Check size={14} className="toast__icon" aria-hidden />}
            <span>{s.toast.message}</span>
            {s.toast.action && (
              <button
                className="toast__action"
                onClick={() => {
                  s.toast?.action?.run();
                  useApp.setState({ toast: null });
                }}
              >
                {s.toast.action.label}
              </button>
            )}
          </div>
        )}
      </main>
      <ExportDialog />
      <SaveTemplateDialog />
      <MermaidDialog />
      <ChartEditor />
      <IconPicker />
      <CommandPalette />
    </div>
  );
}
