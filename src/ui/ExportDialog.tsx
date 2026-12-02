import { safeFileName } from '../model/fileName';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { backend } from '../host/platform';
import { t, type MessageKey } from '../i18n';
import { renderPdf, type Orientation, type PageSize } from '../export/pdf';
import { renderRaster } from '../export/raster';
import type { ExportBackground } from '../export/svg';
import { useApp } from '../store/appStore';

type Format = 'png' | 'jpg' | 'pdf';
type Scope = 'page' | 'selection';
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

function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: { v: T; l: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segmented segmented--small" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.v)} role="radio" aria-checked={value === o.v} onClick={() => onChange(o.v)}>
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
  const hasSelection = tab.store.getState().selection.length > 0;
  const bgValid = s.format !== 'jpg' || s.bg !== 'transparent';

  const run = async () => {
    const app = useApp.getState();
    const { doc, selection } = tab.store.getState();
    const ids = hasSelection && s.scope === 'selection' ? selection : undefined;
    const bgChoice: BgChoice = s.format === 'jpg' && s.bg === 'transparent' ? 'white' : s.bg;
    const background: ExportBackground = bgChoice === 'custom' ? (s.customBg as ExportBackground) : bgChoice;
    const base = { theme: app.theme, ids, margin: s.margin, background, grid: s.grid };
    setBusy(true);
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
      const bytes =
        s.format === 'pdf'
          ? await renderPdf(doc, { ...base, page: s.page, orientation: s.orientation })
          : await renderRaster(doc, { ...base, format: s.format, scale: s.scale });
      if (!bytes) return app.showToast(t('export.empty'), 'error');
      const path = await backend.saveDialog(`${safeFileName(tab.title)}.${s.format}`, s.format.toUpperCase(), [s.format === 'jpg' ? 'jpg' : s.format]);
      if (!path) return;
      await backend.writeBinaryFile(path, bytes);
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
        <Dialog.Content className="dialog" aria-describedby={undefined}>
          <div className="dialog__head">
            <Dialog.Title className="dialog__title">{L('export.title')}</Dialog.Title>
            <Dialog.Close className="icon-btn" aria-label={L('export.cancel')}>
              <X size={16} />
            </Dialog.Close>
          </div>
          <div className="form">
            <label>{L('export.format')}</label>
            <Seg label={L('export.format')} value={s.format} onChange={(format) => up({ format })} options={[{ v: 'png', l: 'PNG' }, { v: 'jpg', l: 'JPG' }, { v: 'pdf', l: 'PDF' }]} />

            {/* Scope is only a choice when something is selected. */}
            {hasSelection && (
              <>
                <label>{L('export.scope')}</label>
                <Seg
                  label={L('export.scope')}
                  value={s.scope}
                  onChange={(scope) => up({ scope })}
                  options={[{ v: 'page', l: L('export.scope.page') }, { v: 'selection' as Scope, l: L('export.scope.selection') }]}
                />
              </>
            )}

            {s.format !== 'pdf' && (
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
                  ...(s.format === 'png' ? [{ v: 'transparent' as BgChoice, l: L('export.bg.transparent') }] : []),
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
            <button className="btn btn--primary" onClick={run} disabled={busy}>
              {L('export.run')}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
