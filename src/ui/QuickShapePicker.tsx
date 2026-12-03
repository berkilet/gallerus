import { Circle, Cloud, Diamond, Hexagon, MessageSquare, RectangleHorizontal, Square, Star, StickyNote, Triangle, type LucideIcon } from 'lucide-react';
import { hit } from '../shortcuts/registry';
import { useEffect } from 'react';
import { useStore } from 'zustand';
import { useDocStore } from '../canvas/docContext';
import { useInteraction } from '../canvas/interaction';
import { pickShape } from '../canvas/useConnectorDrag';
import { t, type MessageKey } from '../i18n';
import type { ShapeKind } from '../model/types';

const ITEMS: { kind: ShapeKind; icon: LucideIcon; label: MessageKey }[] = [
  { kind: 'rect', icon: Square, label: 'shape.rect' },
  { kind: 'roundRect', icon: RectangleHorizontal, label: 'shape.roundRect' },
  { kind: 'ellipse', icon: Circle, label: 'shape.ellipse' },
  { kind: 'diamond', icon: Diamond, label: 'shape.diamond' },
  { kind: 'triangle', icon: Triangle, label: 'shape.triangle' },
  { kind: 'hexagon', icon: Hexagon, label: 'shape.hexagon' },
  { kind: 'star', icon: Star, label: 'shape.star' },
  { kind: 'cloud', icon: Cloud, label: 'shape.cloud' },
  { kind: 'speech', icon: MessageSquare, label: 'shape.speech' },
  { kind: 'sticky', icon: StickyNote, label: 'shape.sticky' },
];

/** Small grid shown where an arrow was dropped on empty canvas (SPEC 5 "hızlı şekil seçici"). */
export function QuickShapePicker() {
  const store = useDocStore();
  const picker = useStore(useInteraction, (s) => s.picker);
  useEffect(() => {
    if (!picker) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        pickShape(store, null);
      }
      const n = Number(e.key);
      if (hit(e, 'picker-pick') && n <= ITEMS.length) {
        e.preventDefault();
        e.stopPropagation();
        pickShape(store, ITEMS[n - 1]!.kind);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [picker, store]);
  if (!picker) return null;
  return (
    <>
      <div className="picker-backdrop" onPointerDown={() => pickShape(store, null)} />
      <div className="quick-picker popover" style={{ left: picker.screen.x, top: picker.screen.y }} role="menu" aria-label={t('picker.title')}>
        {ITEMS.map((it, i) => (
          <button key={it.kind} className="rail-btn" role="menuitem" title={`${t(it.label)} (${i + 1})`} aria-label={t(it.label)} onClick={() => pickShape(store, it.kind)}>
            <it.icon size={18} strokeWidth={1.75} />
          </button>
        ))}
      </div>
    </>
  );
}
