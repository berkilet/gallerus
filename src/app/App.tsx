import { Moon, Sun } from 'lucide-react';
import { useEffect } from 'react';
import { Canvas } from '../canvas/Canvas';
import { t } from '../i18n';
import { useApp } from '../store/appStore';
import { ModeSwitcher } from './ModeSwitcher';
import { ModuleBar } from './ModuleBar';
import { TabBar } from './TabBar';
import { installWebviewGuards } from './webviewGuards';

export function App() {
  const s = useApp();

  useEffect(() => installWebviewGuards(), []);
  useEffect(() => {
    void s.init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    document.title = t('app.name');
  }, [s.language]);

  if (!s.ready) return null;
  const ThemeIcon = s.theme === 'dark' ? Sun : Moon;

  return (
    <div className="app" data-mode={s.mode}>
      <ModuleBar
        appName={t('app.name')}
        appIcon="/icon.svg"
        modules={s.modules.modules}
        position={s.modules.position}
        onLaunch={(m) => void s.launchModule(m)}
        center={<ModeSwitcher mode={s.mode} onChange={s.setMode} />}
        actions={
          <button className="icon-btn" aria-label={t('theme.toggle')} title={s.theme === 'dark' ? t('theme.light') : t('theme.dark')} onClick={s.toggleTheme}>
            <ThemeIcon size={16} strokeWidth={1.75} />
          </button>
        }
      />
      <TabBar tabs={s.tabs} activeId={s.activeTabId} onActivate={s.activateTab} onClose={s.closeTab} onNew={s.newTab} />
      <main className="workspace">
        <Canvas key={s.activeTabId} theme={s.theme} />
        {s.toast && (
          <div className={`toast${s.toast.kind === 'error' ? ' toast--error' : ''}`} role="status" key={s.toast.id}>
            {s.toast.message}
          </div>
        )}
      </main>
    </div>
  );
}
