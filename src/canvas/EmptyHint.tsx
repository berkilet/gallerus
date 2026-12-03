import { Fragment } from 'react';
import { t, type MessageKey } from '../i18n';
import { keycaps, shortcut } from '../shortcuts/registry';
import { useApp } from '../store/appStore';
import { useDoc } from './docContext';

const FIRST_LINE: Record<string, MessageKey> = { diagram: 'hint.diagram', wireframe: 'hint.wireframe', card: 'hint.card' };

function Caps({ combo }: { combo: string }) {
  return (
    <>
      {keycaps(combo).map((k) => (
        <kbd key={k} className="keycap">
          {k}
        </kbd>
      ))}
    </>
  );
}

/**
 * Two quiet lines in the middle of an empty page (POLISH 2.5). Screen-only overlay: exports, thumbnails and the
 * clipboard are built from the model and never see it; it lets every pointer event through to the canvas.
 */
export function EmptyHint() {
  const empty = useDoc((s) => Object.keys(s.doc.elements).length === 0);
  const mode = useApp((s) => s.mode);
  return (
    <div className={`empty-hint${empty ? '' : ' is-hidden'}`} aria-hidden={!empty}>
      <p className="empty-hint__lead">{t(FIRST_LINE[mode] ?? 'hint.diagram')}</p>
      <p className="empty-hint__keys">
        {[
          { combo: shortcut('palette').keys[0], label: t('hint.search') },
          { combo: shortcut('shortcuts').keys[0], label: t('hint.shortcuts') },
        ].map((x, i) => (
          <Fragment key={x.combo}>
            {i > 0 && <span className="empty-hint__dot">·</span>}
            <Caps combo={x.combo} /> <span>{x.label}</span>
          </Fragment>
        ))}
      </p>
    </div>
  );
}
