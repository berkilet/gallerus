import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { backend } from '../host/platform';
import { t } from '../i18n';
import { useApp } from '../store/appStore';
import { saveUserTemplate, userTemplateExists } from '../templates/userTemplates';

/** "Şablon olarak kaydet": stores the active document in `<data>/templates` (SPEC 8). */
export function SaveTemplateDialog() {
  const open = useApp((s) => s.templateDialogOpen);
  const setOpen = useApp((s) => s.setTemplateDialogOpen);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setName(useApp.getState().activeTab().title);
  }, [open]);

  const submit = async () => {
    const s = useApp.getState();
    const title = name.trim();
    if (!title || busy) return;
    setBusy(true);
    try {
      if ((await userTemplateExists(title)) && !(await backend.ask(t('template.overwrite', { name: title }), t('template.save')))) return;
      const tab = s.activeTab();
      tab.store.endGesture();
      await saveUserTemplate(title, tab.store.getState().doc, s.mode);
      setOpen(false);
      s.showToast(t('template.saved', { name: title }));
    } catch (e) {
      s.showToast(t('template.saveFailed', { error: e instanceof Error ? e.message : String(e) }), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog dialog--narrow" aria-describedby={undefined}>
          <div className="dialog__head">
            <Dialog.Title className="dialog__title">{t('template.save')}</Dialog.Title>
            <Dialog.Close className="icon-btn" aria-label={t('export.cancel')}>
              <X size={16} />
            </Dialog.Close>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <label className="field">
              <span>{t('template.name')}</span>
              <input className="text-input" autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
            </label>
            <div className="dialog__foot">
              <Dialog.Close className="btn">{t('export.cancel')}</Dialog.Close>
              <button className="btn btn--primary" type="submit" disabled={!name.trim() || busy}>
                {t('template.saveButton')}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
