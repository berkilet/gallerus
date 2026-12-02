import { useLayoutEffect, useRef } from 'react';
import type { Element } from '../model/types';
import { fontSpecOf } from '../shapes/ElementSvg';
import { textBox } from '../shapes/outline';
import { deleteElements, setText } from '../store/commands';
import { FONT_FAMILIES } from '../text/fonts';
import { layoutText, LINE_HEIGHT } from '../text/layout';
import { useDocStore } from './docContext';
import { takeEditIntent } from './tools';
import { quickAdd } from '../store/quickAdd';
import { addMindNode, applyMindLayout, isMindNode, mindChildren, mindParent, mindRootOf } from '../store/mindmap';
import type { TaslakDocument } from '../model/types';

const hasMindEdges = (doc: TaslakDocument, id: string) => !!mindParent(doc, id) || mindChildren(doc, id).length > 0;
import { useInteraction } from './interaction';
import type { Side } from '../model/types';

export const ARROW_SIDE: Record<string, Side> = { ArrowUp: 'top', ArrowDown: 'bottom', ArrowLeft: 'left', ArrowRight: 'right' };

/**
 * Inline plain-text editor placed exactly over the element's text box (inside the rotated node, so it follows
 * zoom and rotation). The whole editing session is one undo step.
 */
export function TextEditor({ el, color }: { el: Element; color: string }) {
  const store = useDocStore();
  const ref = useRef<HTMLTextAreaElement>(null);
  const started = useRef(false);
  const done = useRef(false);

  useLayoutEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!store.inGesture()) store.beginGesture('Metin');
    const intent = takeEditIntent();
    const ta = ref.current!;
    if (intent.type === 'append') {
      const text = (store.getState().doc.elements[el.id]?.text ?? '') + intent.text;
      setText(store, el.id, text);
      ta.value = text;
    } else if (intent.type === 'replace') {
      setText(store, el.id, intent.text);
      ta.value = intent.text;
    }
    ta.focus({ preventScroll: true });
    if (intent.type === 'selectAll') ta.select();
    else ta.setSelectionRange(ta.value.length, ta.value.length);
  }, [store, el.id]);

  const finish = () => {
    if (done.current) return;
    done.current = true;
    const cur = store.getState().doc.elements[el.id];
    if (cur?.type === 'text' && cur.text.trim() === '') {
      // An empty text element is not kept. If it was created in this gesture it vanishes without any history.
      store.cancelGesture();
      if (store.getState().doc.elements[el.id]) deleteElements(store, [el.id]);
    } else {
      // Mind-map nodes change width with their text: re-arrange the tree in the same undo step.
      if (isMindNode(cur) && hasMindEdges(store.getState().doc, el.id)) applyMindLayout(store, mindRootOf(store.getState().doc, el.id));
      store.endGesture();
    }
    store.setEditing(null);
  };

  const kind = el.type === 'shape' ? el.shape : 'text';
  const spec = fontSpecOf(el);
  const box = textBox(kind, el.w, el.h);
  const lh = spec.size * LINE_HEIGHT;
  const height = Math.max(lh, layoutText(el.text, spec, box.w).height);
  const { valign, align } = el.style;
  const top = valign === 'top' ? box.y : valign === 'bottom' ? box.y + box.h - height : box.y + (box.h - height) / 2;

  return (
    <textarea
      ref={ref}
      className="text-editor nodrag nopan nowheel"
      defaultValue={el.text}
      spellCheck={false}
      style={{
        left: box.x,
        top,
        width: box.w,
        height,
        fontFamily: `"${FONT_FAMILIES[spec.font].css}"`,
        fontSize: spec.size,
        fontWeight: spec.weight,
        lineHeight: LINE_HEIGHT,
        textAlign: align,
        color,
      }}
      onChange={(e) => setText(store, el.id, e.target.value)}
      onBlur={finish}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
          e.preventDefault();
          finish();
        }
        // Mind map: Enter finishes, Tab finishes and adds a child.
        if (isMindNode(el) && ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab')) {
          e.preventDefault();
          finish();
          if (e.key === 'Tab') {
            const id = addMindNode(store, el.id, 'child');
            if (id) {
              useInteraction.getState().markFresh([id]);
              store.setSelection([id]);
              store.setEditing(id);
            }
          }
          return;
        }
        // Ctrl+Arrow: finish and quick-add a connected shape in that direction (keyboard-only flowcharts).
        const side = (e.ctrlKey || e.metaKey) && ARROW_SIDE[e.key];
        if (side) {
          e.preventDefault();
          finish();
          const id = quickAdd(store, el.id, side);
          if (id) useInteraction.getState().markFresh([id]);
        }
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    />
  );
}
