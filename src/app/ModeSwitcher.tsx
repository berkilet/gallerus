import { t } from '../i18n';
import type { Mode } from '../store/appStore';

const MODES: { id: Mode; label: Parameters<typeof t>[0] }[] = [
  { id: 'diagram', label: 'mode.diagram' },
  { id: 'wireframe', label: 'mode.wireframe' },
  { id: 'card', label: 'mode.card' },
];

export function ModeSwitcher({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={t('mode.label')}>
      {MODES.map((m) => (
        <button key={m.id} role="radio" aria-checked={mode === m.id} onClick={() => onChange(m.id)}>
          {t(m.label)}
        </button>
      ))}
    </div>
  );
}
