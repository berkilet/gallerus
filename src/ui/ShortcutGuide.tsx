import * as Dialog from '@radix-ui/react-dialog';
import { Search, X } from 'lucide-react';
import { Fragment, useMemo, useRef, useState } from 'react';
import { t } from '../i18n';
import { categoryOrder, keycaps, modesOf, plainLabel, searchText, SHORTCUTS, type Shortcut } from '../shortcuts/registry';
import { useApp } from '../store/appStore';
import { matches } from './search';

function Keys({ s }: { s: Shortcut }) {
  return (
    <span className="guide__keys">
      {s.keys.map((combo, i) => (
        <Fragment key={combo}>
          {i > 0 && <span className="guide__or">/</span>}
          {keycaps(combo).map((k, j) => (
            <kbd key={j} className="keycap">
              {k}
            </kbd>
          ))}
        </Fragment>
      ))}
      {s.gesture && <span className="guide__gesture">{t(s.gesture)}</span>}
    </span>
  );
}

/** Keyboard shortcut guide (F1, help icon, File menu, command palette). Opened by no character key. */
export function ShortcutGuide() {
  const open = useApp((s) => s.guideOpen);
  const setOpen = useApp((s) => s.setGuideOpen);
  const mode = useApp((s) => s.mode);
  const [query, setQuery] = useState('');
  const search = useRef<HTMLInputElement>(null);

  const groups = useMemo(() => {
    const visible = (SHORTCUTS as readonly Shortcut[]).filter((s) => modesOf(s).includes(mode) && matches(searchText(s), query));
    return categoryOrder(mode)
      .map((cat) => ({ cat, items: visible.filter((s) => s.category === cat) }))
      .filter((g) => g.items.length);
  }, [mode, query]);

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setQuery('');
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content
          className="dialog dialog--guide"
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            search.current?.focus();
          }}
        >
          <div className="dialog__head">
            <Dialog.Title className="dialog__title">{t('help.shortcuts')}</Dialog.Title>
            <Dialog.Close className="icon-btn" aria-label={t('export.cancel')}>
              <X size={16} />
            </Dialog.Close>
          </div>
          <label className="guide__search">
            <Search size={14} aria-hidden />
            <input ref={search} className="guide__input" value={query} placeholder={t('help.search')} aria-label={t('help.search')} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <div className="guide__body">
            {groups.map(({ cat, items }) => (
              <section key={cat} className="guide__group" aria-label={t(`sc.cat.${cat}`)}>
                <h3 className="guide__cat">{t(`sc.cat.${cat}`)}</h3>
                <dl className="guide__list">
                  {items.map((s) => (
                    <div key={s.id} className="guide__row">
                      <dt>{plainLabel(s)}</dt>
                      <dd>
                        <Keys s={s} />
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
            {!groups.length && <p className="guide__empty">{t('help.empty')}</p>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
