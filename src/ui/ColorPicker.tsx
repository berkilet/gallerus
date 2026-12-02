import { useState } from 'react';
import { t, type MessageKey } from '../i18n';
import type { ColorRef, ElementStyle, StrokeStyle } from '../model/types';
import { HUES, PALETTE, type FillStyle, type Hue } from '../style/palette';
import { roles } from '../style/resolve';
import { useApp } from '../store/appStore';

const RECENT_KEY = 'taslak.recentColors';
const FILL_ROWS: { fill: FillStyle; label: MessageKey }[] = [
  { fill: 'tint', label: 'fill.tint' },
  { fill: 'solid', label: 'fill.solid' },
  { fill: 'outline', label: 'fill.outline' },
];

export function loadRecent(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 8) : [];
  } catch {
    return [];
  }
}

function pushRecent(hex: string): string[] {
  const list = [hex, ...loadRecent().filter((h) => h.toLowerCase() !== hex.toLowerCase())].slice(0, 8);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    /* storage optional */
  }
  return list;
}

function swatchStyle(color: ColorRef, fill: FillStyle, theme: 'light' | 'dark') {
  const r = roles(color, theme);
  if (fill === 'solid') return { background: r.stroke, borderColor: r.stroke };
  if (fill === 'outline') return { background: 'transparent', borderColor: r.stroke };
  return { background: r.bg, borderColor: r.stroke };
}

const HUE_LABEL: Record<Hue, MessageKey> = {
  gray: 'hue.gray', blue: 'hue.blue', navy: 'hue.navy', purple: 'hue.purple', pink: 'hue.pink',
  red: 'hue.red', orange: 'hue.orange', yellow: 'hue.yellow', green: 'hue.green', teal: 'hue.teal',
};

interface Props {
  style: ElementStyle;
  showFill: boolean;
  onChange: (patch: Partial<ElementStyle>) => void;
}

/** Palette grid (hues × fill styles), stroke style, custom color and recent colors (SPEC 6.1). */
export function ColorPicker({ style, showFill, onChange }: Props) {
  const theme = useApp((s) => s.theme);
  const [recent, setRecent] = useState(loadRecent);
  const [hex, setHex] = useState(style.color.startsWith('#') ? style.color : PALETTE[theme][style.color as Hue].stroke);

  const applyCustom = (value: string) => {
    if (!/^#[0-9a-fA-F]{6}$/.test(value)) return;
    setRecent(pushRecent(value.toUpperCase()));
    onChange({ color: value.toUpperCase() as ColorRef, ...(style.fill === 'transparent' ? { fill: 'tint' } : {}) });
  };

  const rows = showFill ? FILL_ROWS : [FILL_ROWS[0]!];
  return (
    <div className="color-picker">
      {rows.map((row) => (
        <div className="color-picker__row" key={row.fill} role="group" aria-label={t(row.label)}>
          <span className="color-picker__label">{t(row.label)}</span>
          {HUES.map((h) => (
            <button
              key={h}
              className="swatch"
              style={swatchStyle(h, showFill ? row.fill : 'tint', theme)}
              aria-pressed={style.color === h && (!showFill || style.fill === row.fill)}
              title={`${t(HUE_LABEL[h])} – ${t(row.label)}`}
              onClick={() => onChange(showFill ? { color: h, fill: row.fill } : { color: h })}
            />
          ))}
        </div>
      ))}
      {showFill && (
        <div className="color-picker__row">
          <span className="color-picker__label">{t('stroke.label')}</span>
          <button className="chip" aria-pressed={style.fill === 'transparent'} onClick={() => onChange({ fill: 'transparent' })}>
            {t('fill.transparent')}
          </button>
          {(['solid', 'dashed', 'dotted'] as StrokeStyle[]).map((s) => (
            <button key={s} className="chip" aria-pressed={style.stroke === s} onClick={() => onChange({ stroke: s })} title={t(`stroke.${s}`)}>
              <svg width="28" height="8" aria-hidden>
                <line x1="2" y1="4" x2="26" y2="4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeDasharray={s === 'dashed' ? '5 3' : s === 'dotted' ? '1.5 3' : undefined} />
              </svg>
            </button>
          ))}
        </div>
      )}
      <div className="color-picker__row">
        <span className="color-picker__label">{t('color.custom')}</span>
        <input type="color" className="color-input" value={hex} onChange={(e) => setHex(e.target.value)} onBlur={() => applyCustom(hex)} aria-label={t('color.custom')} />
        <input
          className="text-input text-input--hex"
          value={hex}
          maxLength={7}
          onChange={(e) => setHex(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && applyCustom(hex)}
          aria-label="Hex"
        />
        <button className="chip" onClick={() => applyCustom(hex)}>
          {t('color.apply')}
        </button>
      </div>
      {recent.length > 0 && (
        <div className="color-picker__row">
          <span className="color-picker__label">{t('color.recent')}</span>
          {recent.map((c) => (
            <button key={c} className="swatch" style={{ background: c, borderColor: c }} title={c} onClick={() => applyCustom(c)} />
          ))}
        </div>
      )}
    </div>
  );
}
