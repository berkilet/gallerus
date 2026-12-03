import { createElement, memo } from 'react';
import { LIBRARY_MIME } from '../library/LibraryPanel';
import { ICON_ITEM_PREFIX } from '../library/items';
import { iconNode, useIconsLoaded } from './registry';

export const IconPreview = memo(function IconPreview({ name, size = 20 }: { name: string; size?: number }) {
  useIconsLoaded();
  const node = iconNode(name);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {node?.map(([tag, attrs], i) => createElement(tag, { key: i, ...attrs }))}
    </svg>
  );
});

/** Grid of icon buttons; `draggable` lets them be dropped on the canvas (library). */
export function IconGrid({ names, selected, onPick, draggable }: { names: string[]; selected?: string; onPick: (name: string) => void; draggable?: boolean }) {
  return (
    <div className="icon-grid" role="listbox">
      {names.map((n) => (
        <button
          key={n}
          className="icon-grid__btn"
          role="option"
          aria-selected={n === selected}
          title={n}
          aria-label={n}
          data-icon={n}
          draggable={draggable}
          onDragStart={
            draggable
              ? (e) => {
                  e.dataTransfer.setData(LIBRARY_MIME, ICON_ITEM_PREFIX + n);
                  e.dataTransfer.effectAllowed = 'copy';
                }
              : undefined
          }
          onClick={() => onPick(n)}
        >
          <IconPreview name={n} />
        </button>
      ))}
    </div>
  );
}
