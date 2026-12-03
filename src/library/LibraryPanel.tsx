import { ChevronDown, ChevronRight, Search } from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import { useInteraction } from '../canvas/interaction';
import { ConnectorSvg } from '../connectors/ConnectorSvg';
import { computeRoute } from '../connectors/route';
import { contentBounds } from '../export/svg';
import { t } from '../i18n';
import { createDocument } from '../model/document';
import { ElementSvg } from '../shapes/ElementSvg';
import { useApp } from '../store/appStore';
import type { ThemeName } from '../style/palette';
import { IconGrid } from '../icons/IconGrid';
import { searchIcons, useIconsLoaded } from '../icons/registry';
import { CATEGORIES, ICON_ITEM_PREFIX, LIBRARY, searchLibrary, type CategoryId, type LibraryItem } from './items';

export const LIBRARY_MIME = 'application/x-taslak-item';
const OPEN_KEY = 'taslak.libraryCategories';

/** Small preview drawn with the same SVG components as the canvas. */
const Thumb = memo(function Thumb({ item, theme }: { item: LibraryItem; theme: ThemeName }) {
  const { els, doc, box } = useMemo(() => {
    const els = item.create({ x: 0, y: 0 });
    const doc = createDocument();
    els.forEach((e, i) => ((e.z = i), (doc.elements[e.id] = e)));
    return { els, doc, box: contentBounds(els, doc)! };
  }, [item]);
  const pad = 6;
  return (
    <svg className="lib-thumb" viewBox={`${box.x - pad} ${box.y - pad} ${box.w + 2 * pad} ${box.h + 2 * pad}`} preserveAspectRatio="xMidYMid meet" aria-hidden>
      {els.map((el) =>
        el.type === 'connector' ? (
          <ConnectorSvg key={el.id} conn={{ ...el, text: '' }} route={computeRoute(el, doc)} theme={theme} />
        ) : (
          <g key={el.id} transform={`translate(${el.x} ${el.y})`}>
            <ElementSvg el={el} theme={theme} hideText={el.type === 'shape' && el.shape !== 'wf' && el.shape !== 'card' && el.w > 60} />
          </g>
        ),
      )}
    </svg>
  );
});

function loadOpen(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(OPEN_KEY) ?? '{}');
  } catch {
    return {};
  }
}

/** Left element library: search, categories, drag to the canvas or click to insert at the center (SPEC 4.1). */
export function LibraryPanel() {
  const theme = useApp((s) => s.theme);
  const mode = useApp((s) => s.mode);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>(() => ({ flowchart: true, general: true, wfFrames: true, wfForm: true, wfNav: true, wfContent: true, wfFeedback: true, cards: true, board: true, ...loadOpen() }));
  const libMode = mode;
  const results = useMemo(() => searchLibrary(query, t), [query]);
  const toggle = (id: CategoryId) => {
    const next = { ...open, [id]: !open[id] };
    setOpen(next);
    try {
      localStorage.setItem(OPEN_KEY, JSON.stringify(next));
    } catch {
      /* optional */
    }
  };
  const insert = (item: LibraryItem) => useInteraction.getState().insertItem?.(item.id, null);
  const loaded = useIconsLoaded();
  const iconsHere = libMode !== 'card';
  const icons = useMemo(() => (iconsHere ? searchIcons(query, query ? 48 : 40) : []), [query, iconsHere, loaded]);
  const insertIcon = (name: string) => useInteraction.getState().insertItem?.(ICON_ITEM_PREFIX + name, null);
  const iconSection = (
    <section className="lib-section">
      <button className="lib-section__head" onClick={() => toggle('icons' as CategoryId)} aria-expanded={!!open.icons || !!query}>
        {open.icons || query ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <span>{t('lib.cat.icons')}</span>
      </button>
      {(open.icons || query) && <IconGrid names={icons} onPick={insertIcon} draggable />}
    </section>
  );

  const tile = (item: LibraryItem) => (
    <button
      key={item.id}
      className="lib-tile"
      title={t(item.label)}
      // shortcut: library-drag
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(LIBRARY_MIME, item.id);
        e.dataTransfer.effectAllowed = 'copy';
      }}
      onClick={() => insert(item)}
      data-item={item.id}
    >
      <Thumb item={item} theme={theme} />
      <span className="lib-tile__label">{t(item.label)}</span>
    </button>
  );

  return (
    <aside className="side-panel side-panel--left" aria-label={t('lib.title')}>
      <div className="lib-search">
        <Search size={14} />
        <input className="lib-search__input" value={query} placeholder={t('lib.search')} onChange={(e) => setQuery(e.target.value)} aria-label={t('lib.search')} />
      </div>
      <div className="side-panel__scroll">
        {query ? (
          <>
            {results.length > 0 && <div className="lib-grid">{results.map(tile)}</div>}
            {icons.length > 0 && iconSection}
            {!results.length && !icons.length && <p className="lib-note">{t('lib.empty')}</p>}
          </>
        ) : (
          [...CATEGORIES.filter((c) => c.mode === libMode).map((c) => (
            <section key={c.id} className="lib-section">
              <button className="lib-section__head" onClick={() => toggle(c.id)} aria-expanded={!!open[c.id]}>
                {open[c.id] ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                <span>{t(c.label)}</span>
              </button>
              {open[c.id] && <div className="lib-grid">{LIBRARY.filter((i) => i.category === c.id).map(tile)}</div>}
            </section>
          )), iconsHere && <div key="icons">{iconSection}</div>]
        )}
      </div>
    </aside>
  );
}
