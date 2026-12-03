import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useInteraction } from '../canvas/interaction';
import { buildSvg } from '../export/svg';
import { t } from '../i18n';
import { buildMermaid, type BuiltDiagram } from '../mermaid/build';
import { parseMermaid } from '../mermaid/parse';
import { createDocument } from '../model/document';
import { useApp } from '../store/appStore';

const EXAMPLE = `flowchart TD
  A[Başvuru] --> B{Eksik belge var mı?}
  B -->|Evet| C[Tamamlat]
  C --> B
  B -->|Hayır| D([Onay])`;

/** "Metinden diyagram": Mermaid flowchart text → shapes and connectors, with a live preview (SPEC 2). */
export function MermaidDialog() {
  const text = useApp((s) => s.mermaidText);
  const theme = useApp((s) => s.theme);
  const close = useApp((s) => s.closeMermaid);
  const open = text !== null;
  const [draft, setDraft] = useState('');
  const [built, setBuilt] = useState<BuiltDiagram | null>(null);

  useEffect(() => {
    if (open) setDraft(text ?? '');
  }, [open, text]);

  const graph = useMemo(() => parseMermaid(draft), [draft]);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    const timer = setTimeout(() => {
      void buildMermaid(graph).then((b) => alive && setBuilt(b));
    }, 200);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [graph, open]);

  const preview = useMemo(() => {
    if (!built) return null;
    const doc = createDocument();
    for (const el of built.elements) doc.elements[el.id] = structuredClone(el);
    return buildSvg(doc, { theme, margin: 8, background: 'transparent', grid: false })?.svg ?? null;
  }, [built, theme]);

  const insert = async () => {
    // Build fresh elements so a second insert never shares ids with the preview.
    const fresh = await buildMermaid(graph);
    if (!fresh) return;
    const app = useApp.getState();
    if (!app.activeTab().started) app.startBlank('diagram');
    else if (app.mode !== 'diagram') app.setMode('diagram');
    close();
    requestAnimationFrame(() => useInteraction.getState().insertElements?.(fresh.elements, 'Metinden diyagram'));
  };

  const empty = !draft.trim();
  const headerMissing = !empty && graph.errors.some((e) => e.line === 1 || e.text === '') && !graph.nodes.length;
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog dialog--wide" aria-describedby={undefined}>
          <div className="dialog__head">
            <Dialog.Title className="dialog__title">{t('mermaid.title')}</Dialog.Title>
            <Dialog.Close className="icon-btn" aria-label={t('export.cancel')}>
              <X size={16} />
            </Dialog.Close>
          </div>
          <div className="mermaid">
            <div className="mermaid__input">
              <textarea
                className="text-input mermaid__text"
                autoFocus
                spellCheck={false}
                value={draft}
                placeholder={EXAMPLE}
                aria-label={t('mermaid.title')}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void insert();
                }}
              />
              {empty ? (
                <button className="link-btn" onClick={() => setDraft(EXAMPLE)}>
                  {t('mermaid.example')}
                </button>
              ) : headerMissing ? (
                <p className="mermaid__error">{t('mermaid.header')}</p>
              ) : (
                graph.errors.length > 0 && (
                  <p className="mermaid__error">
                    {t('mermaid.skipped', { lines: graph.errors.map((e) => e.line).join(', ') })}
                  </p>
                )
              )}
            </div>
            <div className="mermaid__preview" aria-hidden>
              {preview && !empty && graph.nodes.length > 0 && <div dangerouslySetInnerHTML={{ __html: preview }} />}
            </div>
          </div>
          <div className="dialog__foot">
            <Dialog.Close className="btn">{t('export.cancel')}</Dialog.Close>
            <button className="btn btn--primary" onClick={() => void insert()} disabled={!graph.nodes.length}>
              {t('mermaid.insert')}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
