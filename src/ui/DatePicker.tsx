/**
 * The one calendar (TARIH.md 2.3), used by the card date and the wireframe date picker. Monday-first, Turkish month
 * and day names, `gg.aa.yyyy` typing, today marked with a ring, "Bugün" in one click. The month / year title opens a
 * month grid and from there a year grid; years have no fixed range, the pages move as far as needed.
 */
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { getLanguage, t } from '../i18n';
import { formatTr, monthGrid, parseIso, parseTrDate, toIso, today } from '../model/dates';

export interface DatePickerProps {
  /** Current value (ISO), or null. */
  value: string | null;
  onChange(iso: string | null): void;
  /** Label of the clear button; no button when omitted or when there is no value. */
  clearLabel?: string;
  /** Text field label (accessibility). */
  label: string;
}

type View = 'days' | 'months' | 'years';
const YEARS_PER_PAGE = 12;

export function DatePicker({ value, onChange, clearLabel, label }: DatePickerProps) {
  const now = today();
  const initial = parseIso(value) ?? now;
  const [ym, setYm] = useState<[number, number]>([initial.getFullYear(), initial.getMonth() + 1]);
  const [view, setView] = useState<View>('days');
  // First year of the visible year page; the page holding the shown year.
  const [page, setPage] = useState(() => initial.getFullYear() - (((initial.getFullYear() % YEARS_PER_PAGE) + YEARS_PER_PAGE) % YEARS_PER_PAGE));
  const [text, setText] = useState(value ? formatTr(parseIso(value) ?? now) : '');
  const [bad, setBad] = useState(false);
  const locale = getLanguage() === 'tr' ? 'tr-TR' : 'en-GB';
  const [y, m] = ym;
  const todayIso = toIso(now);
  const fmt = (o: Intl.DateTimeFormatOptions, d: Date) => new Intl.DateTimeFormat(locale, o).format(d);
  // Monday-first weekday names: walk back from today to the last Monday.
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const weekdays = Array.from({ length: 7 }, (_, i) => fmt({ weekday: 'short' }, new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)));

  const shiftMonth = (d: number) => setYm(([yy, mm]) => (mm + d < 1 ? [yy - 1, 12] : mm + d > 12 ? [yy + 1, 1] : [yy, mm + d]));
  const commitText = () => {
    if (!text.trim()) return onChange(null);
    const iso = parseTrDate(text);
    if (iso) onChange(iso);
    else setBad(true);
  };

  let title: string;
  let prev: () => void;
  let next: () => void;
  let up: (() => void) | undefined;
  if (view === 'days') {
    title = fmt({ month: 'long', year: 'numeric' }, new Date(y, m - 1, 1));
    prev = () => shiftMonth(-1);
    next = () => shiftMonth(1);
    up = () => setView('months');
  } else if (view === 'months') {
    title = String(y);
    prev = () => setYm(([yy, mm]) => [yy - 1, mm]);
    next = () => setYm(([yy, mm]) => [yy + 1, mm]);
    up = () => {
      setPage(y - (((y % YEARS_PER_PAGE) + YEARS_PER_PAGE) % YEARS_PER_PAGE));
      setView('years');
    };
  } else {
    title = `${page} – ${page + YEARS_PER_PAGE - 1}`;
    prev = () => setPage((p) => p - YEARS_PER_PAGE);
    next = () => setPage((p) => p + YEARS_PER_PAGE);
  }
  const prevLabel = view === 'days' ? t('date.prevMonth') : view === 'months' ? t('date.prevYear') : t('date.prevYears');
  const nextLabel = view === 'days' ? t('date.nextMonth') : view === 'months' ? t('date.nextYear') : t('date.nextYears');

  return (
    <div
      className="card-pop card-pop--date"
      onKeyDown={(e) => {
        if (e.key !== 'Escape') e.stopPropagation(); // Esc closes the surrounding popover
        if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
          e.preventDefault();
          commitText();
        }
      }}
    >
      <input
        className={`text-input card-pop__input${bad ? ' is-invalid' : ''}`}
        value={text}
        placeholder={t('card.datePlaceholder')}
        aria-label={label}
        aria-invalid={bad}
        onChange={(e) => {
          setText(e.target.value);
          setBad(false);
          const iso = parseTrDate(e.target.value);
          if (iso) {
            setYm([Number(iso.slice(0, 4)), Number(iso.slice(5, 7))]);
            setView('days');
          }
        }}
      />
      <div className="cal__head">
        <button className="icon-btn" title={prevLabel} aria-label={prevLabel} onClick={prev}>
          <ChevronLeft size={15} />
        </button>
        {up ? (
          <button className="cal__title" onClick={up} title={view === 'days' ? t('date.pickMonth') : t('date.pickYear')} aria-label={`${title} – ${view === 'days' ? t('date.pickMonth') : t('date.pickYear')}`}>
            {title}
          </button>
        ) : (
          <span className="cal__month">{title}</span>
        )}
        <button className="icon-btn" title={nextLabel} aria-label={nextLabel} onClick={next}>
          <ChevronRight size={15} />
        </button>
      </div>

      {view === 'days' && (
        <div className="cal__grid" role="grid" aria-label={title}>
          {weekdays.map((w, i) => (
            <span key={`w${i}`} className="cal__wd" aria-hidden>
              {w.slice(0, 2)}
            </span>
          ))}
          {monthGrid(y, m)
            .flat()
            .map((d, i) => {
              if (!d) return <span key={`e${i}`} />;
              const iso = toIso(y, m, d);
              return (
                <button key={iso} className={`cal__day${iso === todayIso ? ' is-today' : ''}`} aria-pressed={iso === value} aria-current={iso === todayIso ? 'date' : undefined} onClick={() => onChange(iso)}>
                  {d}
                </button>
              );
            })}
        </div>
      )}
      {view === 'months' && (
        <div className="cal__pick">
          {Array.from({ length: 12 }, (_, i) => (
            <button
              key={i}
              className={`cal__cell${y === now.getFullYear() && i === now.getMonth() ? ' is-today' : ''}`}
              aria-pressed={i + 1 === m}
              onClick={() => {
                setYm([y, i + 1]);
                setView('days');
              }}
            >
              {fmt({ month: 'short' }, new Date(y, i, 1))}
            </button>
          ))}
        </div>
      )}
      {view === 'years' && (
        <div className="cal__pick">
          {Array.from({ length: YEARS_PER_PAGE }, (_, i) => page + i).map((yy) => (
            <button
              key={yy}
              className={`cal__cell${yy === now.getFullYear() ? ' is-today' : ''}`}
              aria-pressed={yy === y}
              onClick={() => {
                setYm(([, mm]) => [yy, mm]);
                setView('months');
              }}
            >
              {yy}
            </button>
          ))}
        </div>
      )}

      <div className="card-pop__row">
        <button className="btn btn--small" onClick={() => onChange(todayIso)}>
          {t('card.today')}
        </button>
        {value && clearLabel && (
          <button className="btn btn--small" onClick={() => onChange(null)}>
            {clearLabel}
          </button>
        )}
      </div>
    </div>
  );
}
