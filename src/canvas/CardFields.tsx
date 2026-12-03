/**
 * Direct editing on a card (KART.md 3.3–3.4; shortcut: card-field): its labels, date, flag and avatar are click targets, and a selected
 * card shows quiet "add" buttons for the missing fields just below its bottom edge. Screen only — HTML over the
 * node, never part of the SVG, so exports, clipboard pictures and thumbnails cannot contain any of it.
 *
 * A click on an unselected card only selects it (the targets let the pointer through to React Flow); once the card
 * is selected one click opens the field's popover.
 */
import * as Popover from '@radix-ui/react-popover';
import { Calendar, Flag, Tag, User, X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { create } from 'zustand';
import { t } from '../i18n';
import type { ShapeElement } from '../model/types';
import { cardLayout, type Box } from '../shapes/card';
import { removeLabel } from '../store/cardCommands';
import { AssigneeEditor, DueEditor, LabelEditor, PriorityMenu, priorityName } from '../ui/CardEditors';
import { useDocStore } from './docContext';

export type CardField = 'label' | 'due' | 'assignee' | 'priority';

interface OpenField {
  cardId: string;
  field: CardField;
  /** Existing label to edit; none = add a label. */
  index?: number;
  /** Card-local box the popover points at. */
  at: Box;
}

export const useCardPopover = create<{ open: OpenField | null; set(open: OpenField | null): void }>((set) => ({
  open: null,
  set: (open) => set({ open }),
}));

const LABEL_H = 20;
const ADD_ROW_GAP = 6;
const ADD_ROW_H = 24;

/** Click target over a drawn field. */
function Target({ box, selected, label, onOpen, children, className = '' }: { box: Box; selected: boolean; label: string; onOpen: () => void; children?: ReactNode; className?: string }) {
  // Whether the card was already selected when the press started (the press itself may select it).
  const armed = useRef(false);
  return (
    <div
      className={`card-hit ${className}${selected ? ' nodrag nopan is-live' : ''}`}
      style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
      title={label}
      role={selected ? 'button' : undefined}
      aria-label={selected ? label : undefined}
      onPointerDown={(e) => {
        armed.current = selected && e.button === 0;
        if (selected) e.stopPropagation();
      }}
      onClick={(e) => {
        if (!armed.current) return;
        e.stopPropagation();
        onOpen();
      }}
      onDoubleClick={(e) => selected && e.stopPropagation()}
    >
      {children}
    </div>
  );
}

export function CardFields({ el, selected, single }: { el: ShapeElement; selected: boolean; single: boolean }) {
  const store = useDocStore();
  const open = useCardPopover((s) => (s.open?.cardId === el.id ? s.open : null));
  const setOpen = useCardPopover((s) => s.set);
  const g = cardLayout(el);
  const f = g.footer;
  const show = (field: CardField, at: Box, index?: number) => setOpen({ cardId: el.id, field, at, index });

  // Deselecting the card closes its popover.
  useEffect(() => {
    if (!selected && useCardPopover.getState().open?.cardId === el.id) setOpen(null);
  }, [selected, el.id, setOpen]);

  const missing: { field: CardField; icon: typeof Tag; label: string }[] = [];
  if (!el.labels?.length) missing.push({ field: 'label', icon: Tag, label: t('card.newLabel') });
  if (!el.due) missing.push({ field: 'due', icon: Calendar, label: t('card.due') });
  if (!el.assignee) missing.push({ field: 'assignee', icon: User, label: t('card.assignee') });
  if (!el.priority) missing.push({ field: 'priority', icon: Flag, label: t('card.priority') });
  const rowVisible = selected && single && missing.length > 0;
  const rowTop = el.h + ADD_ROW_GAP;

  const ids = [el.id];
  const done = () => setOpen(null);
  return (
    <>
      {g.labels.map((l, i) => (
        <Target key={`l${i}`} box={{ x: l.x, y: l.y, w: l.w, h: LABEL_H }} selected={selected} label={l.text} className="card-hit--label" onOpen={() => show('label', { x: l.x, y: l.y, w: l.w, h: LABEL_H }, i)}>
          {selected && (
            <button
              className="card-hit__x"
              aria-label={`${t('card.removeLabel')}: ${l.text}`}
              title={t('card.removeLabel')}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                removeLabel(store, el.id, i);
              }}
            >
              <X size={10} strokeWidth={2.5} />
            </button>
          )}
        </Target>
      ))}
      {f.flag && el.priority && <Target box={f.flag} selected={selected} label={t('prio.tooltip', { p: priorityName(el.priority) })} onOpen={() => show('priority', f.flag!)} />}
      {f.due && <Target box={f.due} selected={selected} label={t('card.due')} onOpen={() => show('due', f.due!)} />}
      {f.avatar && el.assignee && <Target box={f.avatar} selected={selected} label={el.assignee} className="card-hit--round" onOpen={() => show('assignee', f.avatar!)} />}

      <div className={`card-add-row nodrag nopan${rowVisible ? ' is-visible' : ''}`} style={{ top: rowTop, width: el.w }} aria-hidden={!rowVisible}>
        {missing.map((m) => (
          <button
            key={m.field}
            className="card-add-row__btn"
            tabIndex={rowVisible ? 0 : -1}
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              // Layout offsets are in card units (the zoom is a transform above).
              const b = e.currentTarget;
              show(m.field, { x: b.offsetLeft, y: rowTop, w: b.offsetWidth, h: ADD_ROW_H });
            }}
          >
            <m.icon size={13} aria-hidden /> {m.label}
          </button>
        ))}
      </div>

      <Popover.Root open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <Popover.Anchor asChild>
          <div className="card-anchor" style={open ? { left: open.at.x, top: open.at.y, width: open.at.w, height: open.at.h } : undefined} />
        </Popover.Anchor>
        <Popover.Portal>
          <Popover.Content className="popover card-popover" side="bottom" align="start" sideOffset={6} collisionPadding={12} onPointerDown={(e) => e.stopPropagation()}>
            {open?.field === 'priority' && <PriorityMenu ids={ids} onDone={done} />}
            {open?.field === 'label' && <LabelEditor key={`${open.index}`} ids={ids} index={open.index} onDone={done} />}
            {open?.field === 'due' && <DueEditor ids={ids} onDone={done} />}
            {open?.field === 'assignee' && <AssigneeEditor ids={ids} onDone={done} />}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </>
  );
}
