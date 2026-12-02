import { CreditCard, FileText, LayoutDashboard, RotateCcw, Search, Trash2, Workflow, X } from 'lucide-react';
import { memo, useEffect, useMemo, useState } from 'react';
import { buildSvg } from '../export/svg';
import { backend } from '../host/platform';
import { t, type MessageKey } from '../i18n';
import { useApp, type Mode } from '../store/appStore';
import { cssVariables } from '../style/tokens';
import { builtinTemplates, type TemplateEntry } from '../templates/registry';
import { deleteUserTemplate, listUserTemplates } from '../templates/userTemplates';
import { matches } from '../ui/search';

type Filter = 'all' | 'diagram' | 'wireframe' | 'card' | 'mine';
const FILTERS: [Filter, MessageKey][] = [
  ['all', 'start.all'],
  ['diagram', 'mode.diagram'],
  ['wireframe', 'mode.wireframe'],
  ['card', 'mode.card'],
  ['mine', 'start.mine'],
];
const BLANK: [Mode, MessageKey, typeof Workflow][] = [
  ['diagram', 'mode.diagram', Workflow],
  ['wireframe', 'mode.wireframe', LayoutDashboard],
  ['card', 'mode.card', CreditCard],
];

/** The gallery is always dark (SPEC 8), built from the same chrome tokens as the dark theme. */
const DARK_VARS = cssVariables('dark') as React.CSSProperties;

const thumbCache = new Map<string, string>();
/** Thumbnail = the export pipeline's SVG (SPEC 8), light theme on white. */
function thumbnail(entry: TemplateEntry): string {
  let svg = thumbCache.get(entry.id);
  if (svg === undefined) {
    const out = buildSvg(entry.doc(), { theme: 'light', margin: 24, background: 'white', grid: false });
    // Tall documents (long flows) show their beginning at a readable size instead of a thin strip.
    const fit = out && out.height / out.width > 1.1 ? 'xMidYMin slice' : 'xMidYMid meet';
    svg = out ? out.svg.replace(/^<svg([^>]*?) width="[\d.]+" height="[\d.]+"/, `<svg$1 width="100%" height="100%" preserveAspectRatio="${fit}"`) : '';
    thumbCache.set(entry.id, svg);
  }
  return svg;
}

const TemplateCard = memo(function TemplateCard({ entry, onOpen, onDelete }: { entry: TemplateEntry; onOpen: () => void; onDelete?: () => void }) {
  const category = entry.meta.category === 'mine' ? t('start.mine') : t(`mode.${entry.meta.category}` as MessageKey);
  return (
    <div className="tpl-card" role="listitem">
      <button className="tpl-card__open" onClick={onOpen} title={entry.meta.title}>
        <span className="tpl-card__thumb" aria-hidden dangerouslySetInnerHTML={{ __html: thumbnail(entry) }} />
        <span className="tpl-card__meta">
          <span className="tpl-card__title">{entry.meta.title}</span>
          <span className="tpl-card__cat">{category}</span>
        </span>
      </button>
      {onDelete && (
        <button className="icon-btn tpl-card__delete" aria-label={t('start.deleteTemplate')} title={t('start.deleteTemplate')} onClick={onDelete}>
          <Trash2 size={14} />
        </button>
      )}
    </div>
  );
});

function formatTime(ms: number): string {
  try {
    return new Date(ms).toLocaleString(t('start.locale'), { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return '';
  }
}

/** Start screen of an empty tab: blank canvas per mode, recovery offer, recent files, template gallery. */
export function StartScreen() {
  const s = useApp();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [mine, setMine] = useState<TemplateEntry[]>([]);
  const builtin = useMemo(() => builtinTemplates(), []);

  const reloadMine = () => void listUserTemplates().then(setMine);
  useEffect(reloadMine, [s.templateDialogOpen]);

  const all = useMemo(() => [...builtin, ...mine], [builtin, mine]);
  const shown = all.filter((e) => (filter === 'all' || e.meta.category === filter) && matches(`${e.meta.title} ${t(`mode.${e.meta.mode ?? 'diagram'}` as MessageKey)}`, query));

  const remove = async (entry: TemplateEntry) => {
    if (!entry.file) return;
    if (!(await backend.ask(t('start.deleteConfirm', { name: entry.meta.title }), t('start.deleteTemplate')))) return;
    await deleteUserTemplate(entry.file).catch(() => {});
    thumbCache.delete(entry.id);
    reloadMine();
  };

  return (
    <div className="start" style={DARK_VARS} data-theme="dark">
      <div className="start__inner">
        <section className="start__section">
          <h2 className="start__h">{t('start.new')}</h2>
          <div className="start__blank">
            {BLANK.map(([mode, label, Icon]) => (
              <button key={mode} className="blank-card" onClick={() => s.startBlank(mode)}>
                <Icon size={22} strokeWidth={1.5} />
                <span>{t(label)}</span>
              </button>
            ))}
          </div>
        </section>

        {s.recovery && (
          <section className="recovery" role="alert">
            <RotateCcw size={18} />
            <div className="recovery__text">
              <strong>{t('recovery.title')}</strong>
              <span>
                {t('recovery.detail', { count: s.recovery.tabs.length, time: formatTime(s.recovery.savedAt) })}
              </span>
            </div>
            <button className="btn btn--primary" onClick={s.restoreRecovery}>
              {t('recovery.restore')}
            </button>
            <button className="btn" onClick={s.discardRecovery}>
              {t('recovery.discard')}
            </button>
          </section>
        )}

        {s.recent.length > 0 && (
          <section className="start__section">
            <h2 className="start__h">{t('start.recent')}</h2>
            <ul className="recent">
              {s.recent.map((r) => (
                <li key={r.path} className="recent__row">
                  <button className="recent__open" onClick={() => void s.openFile(r.path)} title={r.path}>
                    <FileText size={15} />
                    <span className="recent__title">{r.title}</span>
                    <span className="recent__path">{r.path.replace(/^(browser|download):/, '')}</span>
                  </button>
                  <button className="icon-btn" aria-label={t('start.forget')} title={t('start.forget')} onClick={() => s.forgetRecent(r.path)}>
                    <X size={13} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="start__section">
          <div className="gallery__head">
            <h2 className="start__h">{t('start.templates')}</h2>
            <div className="gallery__filters" role="tablist">
              {FILTERS.map(([f, label]) => (
                <button key={f} role="tab" aria-selected={filter === f} className="chip" onClick={() => setFilter(f)}>
                  {t(label)}
                </button>
              ))}
            </div>
            <label className="lib-search gallery__search">
              <Search size={14} />
              <input className="lib-search__input" placeholder={t('start.search')} value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t('start.search')} />
            </label>
          </div>
          {shown.length ? (
            <div className="gallery" role="list">
              {shown.map((e) => (
                <TemplateCard key={e.id} entry={e} onOpen={() => s.startFromTemplate(e)} onDelete={e.builtin ? undefined : () => void remove(e)} />
              ))}
            </div>
          ) : (
            <p className="gallery__empty">{filter === 'mine' && !query ? t('start.mineEmpty') : t('start.noResults')}</p>
          )}
        </section>
      </div>
    </div>
  );
}
