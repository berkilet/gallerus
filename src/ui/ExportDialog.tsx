import { safeFileName } from '../model/fileName';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { backend } from '../host/platform';
import { t, type MessageKey } from '../i18n';
import { framePages, frameIds } from '../export/pages';
import { renderPdfPages, type Orientation, type PageSize } from '../export/pdf';
import { renderRaster } from '../export/raster';
import { backgroundColor, contentBounds, exportTheme, exportBox, exportElements, renderSvgFile, type ExportBackground } from '../export/svg';
import { exportInfo } from '../export/info';
import { ExportPreview } from './ExportPreview';
import { useApp } from '../store/appStore';
import { loadIcons } from '../icons/registry';

type Format = 'png' | 'jpg' | 'pdf' | 'svg';
type Scope = 'page' | 'selection' | 'frames';
type BgChoice = 'transparent' | 'white' | 'theme' | 'custom';

interface Settings {
  format: Format;
  scope: Scope;
  scale: number;
  margin: number;
  bg: BgChoice;
  customBg: string;
  grid: boolean;
  page: PageSize;
  orientation: Orientation;
}

const KEY = 'taslak.exportSettings';
const DEFAULTS: Settings = {
  format: 'png', scope: 'page', scale: 2, margin: 24, bg: 'white', customBg: '#FFFFFF', grid: false, page: 'fit', orientation: 'landscape',
};

function load(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return DEFAULTS;
  }
}

/** Radio group: one tab stop, arrow keys move the choice (WAI-ARIA radio pattern). */
function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: { v: T; l: string }[]; onChange: (v: T) => void; label: string }) {
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const i = Math.max(0, options.findIndex((o) => o.v === value));
    const next = options[(i + d + options.length) % options.length]!;
    onChange(next.v);
    const buttons = e.currentTarget.querySelectorAll('button');
    (buttons[options.indexOf(next)] as HTMLButtonElement | undefined)?.focus();
  };
  const active = options.some((o) => o.v === value) ? value : options[0]?.v;
  return (
    <div className="segmented segmented--small" role="radiogroup" aria-label={label} onKeyDown={onKey}>
      {options.map((o) => (
        <button key={String(o.v)} role="radio" aria-checked={value === o.v} tabIndex={o.v === active ? 0 : -1} onClick={() => onChange(o.v)}>
          {o.l}
        </button>
      ))}
    </div>
  );
}

/** Export dialog: PNG / JPG / PDF through the single model → SVG pipeline (SPEC 9). */
export function ExportDialog() {
  const open = useApp((s) => s.exportOpen);
  const setOpen = useApp((s) => s.setExportOpen);
  const [s, setS] = useState<Settings>(load);
  const [busy, setBusy] = useState(false);
  const up = (patch: Partial<Settings>) => setS((cur) => ({ ...cur, ...patch }));
  const preset = useApp((x) => x.exportFormat);
  useEffect(() => {
    if (open && preset) up({ format: preset, ...(preset === 'jpg' ? { bg: 'white' as BgChoice } : {}) });
  }, [open, preset]);

  const tab = useApp.getState().activeTab();
  const { doc: curDoc, selection: curSel } = tab.store.getState();
  const hasSelection = curSel.length > 0;
  const frameCount = open ? framePages(curDoc).length : 0;
  // "One page per frame" is a PDF choice; other formats fall back to the whole page.
  const scope: Scope = s.scope === 'frames' && (s.format !== 'pdf' || !frameCount) ? 'page' : s.scope === 'selection' && !hasSelection ? 'page' : s.scope;
  const bgValid = s.format !== 'jpg' || s.bg !== 'transparent';
  const bgChoice: BgChoice = s.format === 'jpg' && s.bg === 'transparent' ? 'white' : s.bg;
  const background: ExportBackground = bgChoice === 'custom' ? (s.customBg as ExportBackground) : bgChoice;
  const appTheme = useApp((x) => x.theme);
  const theme = exportTheme(background, appTheme);
  const primary = useRef<HTMLButtonElement>(null);

  // Preview + info: the first page of what will be exported (selection, whole page or first frame).
  const pages = useMemo(() => (open && scope === 'frames' ? framePages(curDoc).map((p) => p.ids) : null), [open, scope, curDoc]);
  const previewIds = useMemo(
    () => (scope === 'selection' ? [...new Set(curSel.flatMap((id) => frameIds(curDoc, id)))] : pages ? pages[0] : undefined),
    [scope, curSel, curDoc, pages],
  );
  // Bounds route every connector: computed after the dialog has painted, once per content.
  const [bounds, setBounds] = useState<ReturnType<typeof contentBounds>>(null);
  useEffect(() => {
    if (!open) return setBounds(null);
    const timer = setTimeout(() => setBounds(contentBounds(exportElements(curDoc, previewIds), curDoc)));
    return () => clearTimeout(timer);
  }, [open, curDoc, previewIds]);
  const box = bounds ? exportBox(bounds, s.margin) : null;
  const pageCount = pages ? pages.length : 1;
  const info = exportInfo({ format: s.format, size: box, scale: s.scale, page: s.page, orientation: s.orientation, pages: pageCount });

  const run = async () => {
    const app = useApp.getState();
    const { doc, selection } = tab.store.getState();
    // A selected container brings its contents along.
    const ids = scope === 'selection' ? [...new Set(selection.flatMap((id) => frameIds(doc, id)))] : undefined;
    const base = { theme, ids, margin: s.margin, background, grid: s.grid };
    setBusy(true);
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
      await loadIcons();
      const pages = scope === 'frames' ? framePages(doc).map((p) => p.ids) : [ids];
      const bytes =
        s.format === 'svg'
          ? await renderSvgFile(doc, base)
          : s.format === 'pdf'
            ? await renderPdfPages(doc, { ...base, page: s.page, orientation: s.orientation }, pages)
            : await renderRaster(doc, { ...base, format: s.format, scale: s.scale });
      if (!bytes) return app.showToast(t('export.empty'), 'error');
      const path = await backend.saveDialog(`${safeFileName(tab.title)}.${s.format}`, s.format.toUpperCase(), [s.format]);
      if (!path) return;
      if (typeof bytes === 'string') await backend.writeTextFile(path, bytes);
      else await backend.writeBinaryFile(path, bytes);
      setOpen(false);
      app.showToast(t('export.done', { name: path.replace(/^download:/, '').split(/[\\/]/).pop() ?? '' }));
    } catch (e) {
      app.showToast(t('export.failed', { error: e instanceof Error ? e.message : String(e) }), 'error');
    } finally {
      setBusy(false);
    }
  };

  const L = (k: MessageKey) => t(k);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content
          className="dialog dialog--export"
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            primary.current?.focus();
          }}
          onKeyDown={(e) => {
            // Enter exports from anywhere except the other buttons and the colour field.
            const el = e.target as HTMLElement;
            if (e.key !== 'Enter' || el.closest('.dialog__foot, .dialog__head') || el instanceof HTMLInputElement) return;
            e.preventDefault();
            if (!busy) void run();
          }}
        >
          <div className="dialog__head">
            <Dialog.Title className="dialog__title">{L('export.title')}</Dialog.Title>
            <Dialog.Close className="icon-btn" aria-label={L('export.cancel')}>
              <X size={16} />
            </Dialog.Close>
          </div>
          <figure className="export-figure">
            <ExportPreview
              doc={curDoc}
              ids={previewIds}
              bounds={bounds}
              theme={theme}
              margin={s.margin}
              background={backgroundColor(background, theme)}
              grid={s.grid}
              pdf={s.format === 'pdf' ? { page: s.page, orientation: s.orientation } : null}
            />
            <figcaption className="export-figure__info">
              {pages && pages.length > 1 && <span>1 / {pages.length}</span>}
              <span>{info}</span>
            </figcaption>
          </figure>
          <div className="form">
            <label>{L('export.format')}</label>
            <Seg label={L('export.format')} value={s.format} onChange={(format) => up({ format })} options={[{ v: 'png', l: 'PNG' }, { v: 'jpg', l: 'JPG' }, { v: 'pdf', l: 'PDF' }, { v: 'svg', l: 'SVG' }]} />

            {/* Scope is only a choice when there is more than the whole page to choose from. */}
            {(hasSelection || (s.format === 'pdf' && frameCount > 0)) && (
              <>
                <label>{L('export.scope')}</label>
                <Seg
                  label={L('export.scope')}
                  value={scope}
                  onChange={(scope) => up({ scope })}
                  options={[
                    { v: 'page', l: L('export.scope.page') },
                    ...(hasSelection ? [{ v: 'selection' as Scope, l: L('export.scope.selection') }] : []),
                    ...(s.format === 'pdf' && frameCount > 0 ? [{ v: 'frames' as Scope, l: t('export.scope.frames', { n: frameCount }) }] : []),
                  ]}
                />
              </>
            )}

            {(s.format === 'png' || s.format === 'jpg') && (
              <>
                <label>{L('export.scale')}</label>
                <Seg label={L('export.scale')} value={s.scale} onChange={(scale) => up({ scale })} options={[1, 2, 3, 4].map((v) => ({ v, l: `${v}x` }))} />
              </>
            )}

            <label>{L('export.margin')}</label>
            <Seg label={L('export.margin')} value={s.margin} onChange={(margin) => up({ margin })} options={[0, 16, 24, 48].map((v) => ({ v, l: `${v}px` }))} />

            <label>{L('export.background')}</label>
            <div className="form__row">
              <Seg
                label={L('export.background')}
                value={bgValid ? s.bg : 'white'}
                onChange={(bg) => up({ bg })}
                options={[
                  ...(s.format === 'png' || s.format === 'svg' ? [{ v: 'transparent' as BgChoice, l: L('export.bg.transparent') }] : []),
                  { v: 'white', l: L('export.bg.white') },
                  { v: 'theme', l: L('export.bg.theme') },
                  { v: 'custom', l: L('export.bg.custom') },
                ]}
              />
              {s.bg === 'custom' && <input type="color" className="color-input" value={s.customBg} onChange={(e) => up({ customBg: e.target.value })} />}
            </div>

            <label htmlFor="exp-grid">{L('export.grid')}</label>
            <input id="exp-grid" type="checkbox" className="checkbox" checked={s.grid} onChange={(e) => up({ grid: e.target.checked })} />

            {s.format === 'pdf' && (
              <>
                <label>{L('export.page')}</label>
                <Seg label={L('export.page')} value={s.page} onChange={(page) => up({ page })} options={[{ v: 'fit', l: L('export.page.fit') }, { v: 'a4', l: 'A4' }, { v: 'a3', l: 'A3' }]} />
                {s.page !== 'fit' && (
                  <>
                    <label>{L('export.orientation')}</label>
                    <Seg
                      label={L('export.orientation')}
                      value={s.orientation}
                      onChange={(orientation) => up({ orientation })}
                      options={[{ v: 'portrait', l: L('export.portrait') }, { v: 'landscape', l: L('export.landscape') }]}
                    />
                  </>
                )}
              </>
            )}
          </div>
          <div className="dialog__foot">
            <Dialog.Close className="btn">{L('export.cancel')}</Dialog.Close>
            <button
              className="btn"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const ok = await useApp.getState().copyImage(scope === 'selection' ? tab.store.getState().selection : []);
                setBusy(false);
                if (ok) setOpen(false);
              }}
            >
              {L('clipboard.copy')}
            </button>
            <button ref={primary} className="btn btn--primary" onClick={run} disabled={busy}>
              {L('export.run')}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
