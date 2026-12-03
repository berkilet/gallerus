/**
 * Small popover contents for card fields (KART.md 3.3): priority, label, date, person. The canvas popovers, the
 * contextual toolbar and (for the commands) the inspector share them. Each change is one undo step; text fields
 * apply on Enter, Esc / clicking outside leaves them unchanged.
 */
import * as Popover from '@radix-ui/react-popover';
import { Calendar, ChevronLeft, ChevronRight, Flag, Tag, User, X } from 'lucide-react';
import { useMemo, useState, type KeyboardEvent } from 'react';
import { useStore } from 'zustand';
import { useDocStore } from '../canvas/docContext';
import { getLanguage, t, type MessageKey } from '../i18n';
import type { Priority, ShapeElement } from '../model/types';
import { formatDate } from '../shapes/card';
import { assigneeSuggestions, labelColor, labelSuggestions, monthGrid, parseTrDate, PRIORITIES, PRIORITY_HUE, PRIORITY_KEY, toIso } from '../shapes/cardFields';
import { HUES } from '../style/palette';
import { roles } from '../style/resolve';
import { useApp } from '../store/appStore';
import { addLabel, removeLabel, setAssignee, setDue, setPriority, updateLabel } from '../store/cardCommands';

interface EditorProps {
  ids: string[];
  /** Called after a change that finishes the edit (closes the popover). */
  onDone: () => void;
}

function useCards(ids: string[]): ShapeElement[] {
  const store = useDocStore();
  const elements = useStore(store, (s) => s.doc.elements);
  return ids.map((id) => elements[id]).filter((e): e is ShapeElement => e?.type === 'shape' && e.shape === 'card');
}

/** Keys inside a popover never reach the canvas shortcuts; Enter runs `onEnter`. */
const keys = (onEnter?: () => void) => (e: KeyboardEvent) => {
  if (e.key !== 'Escape') e.stopPropagation();
  if (e.key === 'Enter' && onEnter) {
    e.preventDefault();
    onEnter();
  }
};

export function PriorityFlag({ p, size = 15 }: { p: Priority | null; size?: number }) {
  const theme = useApp((s) => s.theme);
  const color = p ? roles(PRIORITY_HUE[p], theme).stroke : 'var(--tk-text-muted)';
  return <Flag size={size} color={color} fill={p ? color : 'none'} fillOpacity={0.25} aria-hidden />;
}

export const priorityName = (p: Priority | null) => t(p ? (`prio.${p}` as MessageKey) : 'prio.none');

export function PriorityMenu({ ids, onDone }: EditorProps) {
  const store = useDocStore();
  const cards = useCards(ids);
  const current = cards.length && cards.every((c) => c.priority === cards[0]!.priority) ? (cards[0]!.priority ?? null) : undefined;
  const pick = (p: Priority | null) => {
    setPriority(store, ids, p);
    onDone();
  };
  return (
    <div className="menu-list" role="menu" onKeyDown={keys()}>
      {[...PRIORITIES].reverse().map((p) => (
        <button key={p} className="menu-item menu-item--row" role="menuitemradio" aria-checked={current === p} aria-pressed={current === p} onClick={() => pick(p)}>
          <span className="card-pop__opt">
            <PriorityFlag p={p} /> {priorityName(p)}
          </span>
          <kbd>{PRIORITY_KEY[p]}</kbd>
        </button>
      ))}
      <div className="menu-sep" />
      <button className="menu-item menu-item--row" role="menuitemradio" aria-checked={current === null} aria-pressed={current === null} onClick={() => pick(null)}>
        <span className="card-pop__opt">
          <PriorityFlag p={null} /> {priorityName(null)}
        </span>
        <kbd>{PRIORITY_KEY.none}</kbd>
      </button>
    </div>
  );
}

/** Edit label `index` of one card, or (no index) add a label to every card in `ids`. */
export function LabelEditor({ ids, index, onDone }: EditorProps & { index?: number }) {
  const store = useDocStore();
  const doc = useStore(store, (s) => s.doc);
  const theme = useApp((s) => s.theme);
  const cards = useCards(ids);
  const label = index !== undefined ? cards[0]?.labels?.[index] : undefined;
  const [text, setText] = useState(label?.text ?? '');
  const skip = index === undefined && cards.length === 1 ? (cards[0]!.labels ?? []) : [];
  const fold = (s: string) => s.trim().toLocaleLowerCase('tr-TR');
  const suggestions = useMemo(() => labelSuggestions(doc, skip).filter((l) => !text.trim() || fold(l.text).includes(fold(text))), [doc, skip, text]);
  if (index !== undefined && !label) return null;

  const commit = () => {
    if (!text.trim()) return;
    if (label && index !== undefined) updateLabel(store, ids[0]!, index, { text });
    else addLabel(store, ids, { text, color: labelColor(doc, text) });
    onDone();
  };
  return (
    <div className="card-pop" onKeyDown={keys(commit)}>
      <input className="text-input card-pop__input" autoFocus value={text} placeholder={t('card.labelPlaceholder')} aria-label={t('card.labelPlaceholder')} onChange={(e) => setText(e.target.value)} onFocus={(e) => e.target.select()} />
      {label && index !== undefined && (
        <div className="card-pop__dots" role="radiogroup" aria-label={t('card.labelColor')}>
          {HUES.map((h) => (
            <button
              key={h}
              className="card-pop__dot"
              role="radio"
              aria-checked={label.color === h}
              title={t(`hue.${h}` as MessageKey)}
              aria-label={t(`hue.${h}` as MessageKey)}
              style={{ background: roles(h, theme).fill, borderColor: roles(h, theme).stroke }}
              onClick={() => updateLabel(store, ids[0]!, index, { color: h })}
            />
          ))}
        </div>
      )}
      {!label && suggestions.length > 0 && (
        <div className="card-pop__suggest">
          {suggestions.slice(0, 8).map((s) => (
            <button
              key={s.text}
              className="card-pop__chip"
              style={{ background: roles(s.color, theme).fill, color: roles(s.color, theme).text }}
              onClick={() => {
                addLabel(store, ids, s);
                onDone();
              }}
            >
              {s.text}
            </button>
          ))}
        </div>
      )}
      {label && index !== undefined && (
        <button
          className="menu-item card-pop__remove"
          onClick={() => {
            removeLabel(store, ids[0]!, index);
            onDone();
          }}
        >
          <X size={14} /> {t('card.removeLabel')}
        </button>
      )}
    </div>
  );
}

export function DueEditor({ ids, onDone }: EditorProps) {
  const store = useDocStore();
  const cards = useCards(ids);
  const due = cards[0]?.due;
  const today = new Date();
  const start = /^(\d{4})-(\d{2})/.exec(due ?? '');
  const [ym, setYm] = useState<[number, number]>(start ? [Number(start[1]), Number(start[2])] : [today.getFullYear(), today.getMonth() + 1]);
  const [text, setText] = useState(formatDate(due));
  const [bad, setBad] = useState(false);
  const locale = getLanguage() === 'tr' ? 'tr-TR' : 'en-GB';
  const [y, m] = ym;
  const monthName = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(new Date(y, m - 1, 1));
  // Monday-first weekday initials: 2024-01-01 was a Monday.
  const weekdays = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(new Date(2024, 0, 1 + i)));
  const todayIso = toIso(today.getFullYear(), today.getMonth() + 1, today.getDate());
  const choose = (iso: string | null) => {
    setDue(store, ids, iso);
    onDone();
  };
  const shift = (d: number) => setYm(([yy, mm]) => (mm + d < 1 ? [yy - 1, 12] : mm + d > 12 ? [yy + 1, 1] : [yy, mm + d]));
  const commitText = () => {
    if (!text.trim()) return choose(null);
    const iso = parseTrDate(text);
    if (iso) choose(iso);
    else setBad(true);
  };
  return (
    <div className="card-pop card-pop--date" onKeyDown={keys(commitText)}>
      <input
        className={`text-input card-pop__input${bad ? ' is-invalid' : ''}`}
        value={text}
        placeholder={t('card.datePlaceholder')}
        aria-label={t('card.due')}
        aria-invalid={bad}
        onChange={(e) => {
          setText(e.target.value);
          setBad(false);
          const iso = parseTrDate(e.target.value);
          if (iso) setYm([Number(iso.slice(0, 4)), Number(iso.slice(5, 7))]);
        }}
      />
      <div className="cal__head">
        <button className="icon-btn" title={t('card.prevMonth')} aria-label={t('card.prevMonth')} onClick={() => shift(-1)}>
          <ChevronLeft size={15} />
        </button>
        <span className="cal__month">{monthName}</span>
        <button className="icon-btn" title={t('card.nextMonth')} aria-label={t('card.nextMonth')} onClick={() => shift(1)}>
          <ChevronRight size={15} />
        </button>
      </div>
      <div className="cal__grid" role="grid" aria-label={monthName}>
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
              <button key={iso} className={`cal__day${iso === todayIso ? ' is-today' : ''}`} aria-pressed={iso === due} onClick={() => choose(iso)}>
                {d}
              </button>
            );
          })}
      </div>
      <div className="card-pop__row">
        <button className="btn btn--small" onClick={() => choose(todayIso)}>
          {t('card.today')}
        </button>
        {due && (
          <button className="btn btn--small" onClick={() => choose(null)}>
            {t('card.clearDue')}
          </button>
        )}
      </div>
    </div>
  );
}

export function AssigneeEditor({ ids, onDone }: EditorProps) {
  const store = useDocStore();
  const doc = useStore(store, (s) => s.doc);
  const cards = useCards(ids);
  const current = cards[0]?.assignee ?? '';
  const [text, setText] = useState(current);
  const fold = (s: string) => s.trim().toLocaleLowerCase('tr-TR');
  const suggestions = assigneeSuggestions(doc, current).filter((n) => !text.trim() || fold(text) === fold(current) || fold(n).includes(fold(text)));
  const choose = (name: string | null) => {
    setAssignee(store, ids, name);
    onDone();
  };
  return (
    <div className="card-pop" onKeyDown={keys(() => choose(text))}>
      <input className="text-input card-pop__input" autoFocus value={text} placeholder={t('card.namePlaceholder')} aria-label={t('card.namePlaceholder')} onChange={(e) => setText(e.target.value)} onFocus={(e) => e.target.select()} />
      {suggestions.length > 0 && (
        <div className="menu-list card-pop__list">
          {suggestions.slice(0, 6).map((n) => (
            <button key={n} className="menu-item" onClick={() => choose(n)}>
              {n}
            </button>
          ))}
        </div>
      )}
      {current && (
        <button className="menu-item card-pop__remove" onClick={() => choose(null)}>
          <X size={14} /> {t('card.removePerson')}
        </button>
      )}
    </div>
  );
}

/** Contextual toolbar buttons for selected cards (KART.md 3.5): each opens its editor for every selected card. */
export function CardToolbarButtons({ ids }: { ids: string[] }) {
  const cards = useCards(ids);
  const [open, setOpen] = useState<string | null>(null);
  const p = cards.length && cards.every((c) => c.priority === cards[0]!.priority) ? (cards[0]!.priority ?? null) : null;
  const items: { id: string; label: string; icon: React.ReactNode; body: React.ReactNode }[] = [
    { id: 'priority', label: t('card.priority'), icon: <PriorityFlag p={p} />, body: <PriorityMenu ids={ids} onDone={() => setOpen(null)} /> },
    { id: 'label', label: t('card.addLabel'), icon: <Tag size={15} />, body: <LabelEditor ids={ids} onDone={() => setOpen(null)} /> },
    { id: 'due', label: t('card.due'), icon: <Calendar size={15} />, body: <DueEditor ids={ids} onDone={() => setOpen(null)} /> },
    { id: 'assignee', label: t('card.assignee'), icon: <User size={15} />, body: <AssigneeEditor ids={ids} onDone={() => setOpen(null)} /> },
  ];
  return (
    <>
      {items.map((it) => (
        <Popover.Root key={it.id} open={open === it.id} onOpenChange={(o) => setOpen(o ? it.id : null)}>
          <Popover.Trigger asChild>
            <button className="ctx-btn" aria-label={it.label} title={it.label}>
              {it.icon}
            </button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content className="popover card-popover" sideOffset={8} collisionPadding={12}>
              {it.body}
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      ))}
    </>
  );
}
