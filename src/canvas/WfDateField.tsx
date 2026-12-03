/**
 * Wireframe date picker on the canvas (TARIH.md 2.3; shortcut: wf-date): once the component is selected, a click on
 * its text or calendar icon opens the shared calendar and the chosen day is written into the text as `gg.aa.yyyy`.
 * The text stays free: double-click edits it as before. Screen only, never part of exports.
 */
import * as Popover from '@radix-ui/react-popover';
import { useRef, useState } from 'react';
import { t } from '../i18n';
import { formatTr, parseIso, parseTrDate } from '../model/dates';
import type { ShapeElement } from '../model/types';
import { DatePicker } from '../ui/DatePicker';
import { useDocStore } from './docContext';

export function WfDateField({ el }: { el: ShapeElement }) {
  const store = useDocStore();
  const [open, setOpen] = useState(false);
  // A click opens the calendar; a press that moved (dragging the component) does not.
  const down = useRef<{ x: number; y: number } | null>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const label = t('wf.datepicker');
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Anchor asChild>
        <div
          ref={anchor}
          className="wf-date-hit"
          style={{ left: 0, top: 0, width: el.w, height: el.h }}
          role="button"
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={open}
          title={label}
          onPointerDown={(e) => {
            down.current = e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
          }}
          onClick={(e) => {
            const d = down.current;
            down.current = null;
            if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) return;
            e.stopPropagation();
            setOpen((o) => !o);
          }}
          // Double-click keeps editing the free text.
          onDoubleClick={() => setOpen(false)}
        />
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content className="popover card-popover" side="bottom" align="start" sideOffset={6} collisionPadding={12}
          onPointerDown={(e) => e.stopPropagation()}
          // A click on the component itself toggles; it must not first count as "outside".
          onInteractOutside={(e) => anchor.current?.contains(e.target as Node) && e.preventDefault()}
        >
          <DatePicker
            key={el.text}
            value={parseTrDate(el.text)}
            label={label}
            onChange={(iso) => {
              const d = parseIso(iso);
              if (d)
                store.apply(label, (doc) => {
                  const x = doc.elements[el.id];
                  if (x && x.type === 'shape') x.text = formatTr(d);
                });
              setOpen(false);
            }}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
