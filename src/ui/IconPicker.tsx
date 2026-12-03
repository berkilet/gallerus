import * as Dialog from '@radix-ui/react-dialog';
import { Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { t } from '../i18n';
import { IconGrid } from '../icons/IconGrid';
import { searchIcons, useIconsLoaded } from '../icons/registry';
import { useApp } from '../store/appStore';

/** Chooses the icon of an icon element (double-click / Enter on it, or the inspector). */
export function IconPicker() {
  const id = useApp((s) => s.iconPickId);
  const setId = useApp((s) => s.setIconPick);
  const tab = useApp((s) => s.tabs.find((x) => x.id === s.activeTabId));
  const el = id && tab ? tab.store.getState().doc.elements[id] : undefined;
  const open = el?.type === 'shape' && el.shape === 'icon';
  const [query, setQuery] = useState('');
  const loaded = useIconsLoaded();
  useEffect(() => {
    if (open) setQuery('');
  }, [open]);
  const names = useMemo(() => searchIcons(query, 160), [query, loaded]);

  const pick = (name: string) => {
    if (!tab || !id) return;
    tab.store.apply('İkon', (d) => {
      const target = d.elements[id];
      if (target?.type === 'shape') target.icon = name;
    });
    setId(null);
  };

  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && setId(null)}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog" aria-describedby={undefined}>
          <div className="dialog__head">
            <Dialog.Title className="dialog__title">{t('icon.pick')}</Dialog.Title>
            <Dialog.Close className="icon-btn" aria-label={t('export.cancel')}>
              <X size={16} />
            </Dialog.Close>
          </div>
          <div className="lib-search icon-picker__search">
            <Search size={14} />
            <input
              className="lib-search__input"
              autoFocus
              value={query}
              placeholder={t('icon.search')}
              aria-label={t('icon.search')}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && names[0] && pick(names[0])}
            />
          </div>
          <div className="icon-picker__list">
            {names.length ? <IconGrid names={names} selected={el?.type === 'shape' ? el.icon : undefined} onPick={pick} /> : <p className="lib-note">{t('lib.empty')}</p>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
