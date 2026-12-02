import * as Tooltip from '@radix-ui/react-tooltip';
import type { ReactNode } from 'react';
import type { ModuleEntry } from '../host/types';
import { t } from '../i18n';
import { moduleIcon } from './moduleIcons';

export interface ModuleBarProps {
  appName: string;
  /** URL of the app icon. */
  appIcon?: string;
  modules: ModuleEntry[];
  /** Where the module shortcuts sit. */
  position?: 'left' | 'right';
  onLaunch: (m: ModuleEntry) => void;
  /** App menus placed right after the brand (File menu). */
  menus?: ReactNode;
  /** Centered content (mode switcher). */
  center?: ReactNode;
  /** The app's own items placed at the far right (theme toggle etc.). */
  actions?: ReactNode;
}

/**
 * Top band (SPEC 2.4): app name/icon, optional launcher shortcuts from modules.json and the app's own items.
 * With an empty module list only the app's own items are rendered.
 */
export function ModuleBar({ appName, appIcon, modules, position = 'right', onLaunch, menus, center, actions }: ModuleBarProps) {
  const shortcuts =
    modules.length > 0 ? (
      <nav className="module-bar__section" aria-label={t('modules.label')}>
        {modules.map((m) => {
          const Icon = moduleIcon(m.icon);
          return (
            <Tooltip.Root key={m.id} delayDuration={300}>
              <Tooltip.Trigger asChild>
                <button className="module-btn" onClick={() => onLaunch(m)} aria-label={m.name} data-module-id={m.id}>
                  {m.iconDataUrl ? <img src={m.iconDataUrl} alt="" draggable={false} /> : <Icon size={16} strokeWidth={1.75} />}
                  <span>{m.name}</span>
                </button>
              </Tooltip.Trigger>
              <Tooltip.Portal>
                <Tooltip.Content className="tooltip" sideOffset={6}>
                  {m.name}
                </Tooltip.Content>
              </Tooltip.Portal>
            </Tooltip.Root>
          );
        })}
      </nav>
    ) : null;

  return (
    <Tooltip.Provider>
      <header className="module-bar">
        <div className="module-bar__brand">
          {appIcon && <img src={appIcon} alt="" draggable={false} />}
          <span>{appName}</span>
        </div>
        {menus && <div className="module-bar__section">{menus}</div>}
        {position === 'left' && shortcuts}
        <div className="module-bar__center">{center}</div>
        {position === 'right' && shortcuts && (
          <>
            {shortcuts}
            <div className="module-bar__sep" />
          </>
        )}
        <div className="module-bar__section">{actions}</div>
      </header>
    </Tooltip.Provider>
  );
}
