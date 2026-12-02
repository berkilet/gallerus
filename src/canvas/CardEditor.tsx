/**
 * Card editor (SPEC 4.3): a TipTap editor opened in place over the card (screen space, so it stays readable at
 * any zoom). The content is written to the card's own rich-text JSON; the whole session is one undo step.
 */
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { useViewport } from '@xyflow/react';
import { Bold, Italic, Link2, List, ListChecks, ListOrdered, Underline } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { t } from '../i18n';
import { fromTiptap, toTiptap } from '../model/rich';
import type { ShapeElement } from '../model/types';
import { fitTextHeight, setText } from '../store/commands';
import type { DocStore } from '../store/docStore';
import { takeEditIntent } from './tools';

const MIN_WIDTH = 320;

export function CardEditor({ store }: { store: DocStore }) {
  const id = useStore(store, (s) => s.editingId);
  const el = useStore(store, (s) => (id ? s.doc.elements[id] : undefined));
  if (!id || !el || el.type !== 'shape' || el.shape !== 'card') return null;
  return <CardEditorPanel key={id} store={store} card={el} />;
}

function CardEditorPanel({ store, card }: { store: DocStore; card: ShapeElement }) {
  const { x: vx, y: vy, zoom } = useViewport();
  const panel = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [href, setHref] = useState('');
  const intent = useRef(takeEditIntent());

  const writeBody = (json: unknown) =>
    store.apply('Kart', (d) => {
      const c = d.elements[card.id];
      if (c?.type !== 'shape') return;
      c.body = fromTiptap(json as never);
      fitTextHeight(c);
    });

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: false, code: false, codeBlock: false, blockquote: false, horizontalRule: false, strike: false, link: { openOnClick: false, autolink: true } }),
      TaskList,
      TaskItem.configure({ nested: false }),
    ],
    content: toTiptap(card.body),
    immediatelyRender: true,
    onUpdate: ({ editor: e }) => writeBody(e.getJSON()),
  });
  const marks = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      b: e?.isActive('bold') ?? false,
      i: e?.isActive('italic') ?? false,
      u: e?.isActive('underline') ?? false,
      ul: e?.isActive('bulletList') ?? false,
      ol: e?.isActive('orderedList') ?? false,
      todo: e?.isActive('taskList') ?? false,
      link: e?.isActive('link') ?? false,
    }),
  });

  useLayoutEffect(() => {
    if (!store.inGesture()) store.beginGesture('Kart');
    const i = intent.current;
    if (i.type === 'replace') {
      setText(store, card.id, i.text);
      if (title.current) {
        title.current.value = i.text;
        title.current.focus();
        title.current.setSelectionRange(i.text.length, i.text.length);
      }
    } else if (!card.text || i.type === 'selectAll') {
      title.current?.focus();
      if (i.type === 'selectAll') title.current?.select();
    } else editor?.commands.focus('end');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = () => {
    if (done.current) return;
    done.current = true;
    store.endGesture();
    store.setEditing(null);
  };

  // Clicking anywhere outside the panel closes it.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (panel.current && !panel.current.contains(e.target as Node)) finish();
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  });

  const applyLink = () => {
    if (!editor) return;
    const url = href.trim();
    if (!url) editor.chain().focus().extendMarkRange('link').unsetLink().run();
    else editor.chain().focus().extendMarkRange('link').setLink({ href: /^[a-z]+:/i.test(url) ? url : `https://${url}` }).run();
    setLinkOpen(false);
  };

  const left = card.x * zoom + vx;
  const top = card.y * zoom + vy;
  const width = Math.max(MIN_WIDTH, card.w * zoom);
  const btn = (active: boolean, label: string, icon: React.ReactNode, run: () => void) => (
    <button
      className="ce-btn"
      aria-pressed={active}
      title={label}
      aria-label={label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={run}
    >
      {icon}
    </button>
  );

  return (
    <div
      ref={panel}
      className="card-editor nodrag nopan nowheel"
      style={{ left, top, width }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') {
          e.preventDefault();
          finish();
        }
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <textarea
        ref={title}
        className="ce-title"
        rows={1}
        defaultValue={card.text}
        placeholder={t('card.titlePlaceholder')}
        spellCheck={false}
        onChange={(e) => {
          e.target.style.height = 'auto';
          e.target.style.height = `${e.target.scrollHeight}px`;
          setText(store, card.id, e.target.value.replace(/\n/g, ' '));
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && editor) {
            e.preventDefault();
            // Synchronous focus (TipTap's focus command is deferred): the next keystroke must land in the body.
            editor.view.focus();
            editor.commands.setTextSelection(editor.state.doc.content.size);
          }
        }}
      />
      <div className="ce-toolbar" role="toolbar">
        {btn(marks?.b ?? false, t('weight.bold'), <Bold size={15} />, () => editor?.chain().focus().toggleBold().run())}
        {btn(marks?.i ?? false, t('rich.italic'), <Italic size={15} />, () => editor?.chain().focus().toggleItalic().run())}
        {btn(marks?.u ?? false, t('rich.underline'), <Underline size={15} />, () => editor?.chain().focus().toggleUnderline().run())}
        <span className="ctx-sep" />
        {btn(marks?.ul ?? false, t('rich.bullets'), <List size={15} />, () => editor?.chain().focus().toggleBulletList().run())}
        {btn(marks?.ol ?? false, t('rich.numbers'), <ListOrdered size={15} />, () => editor?.chain().focus().toggleOrderedList().run())}
        {btn(marks?.todo ?? false, t('rich.checklist'), <ListChecks size={15} />, () => editor?.chain().focus().toggleTaskList().run())}
        <span className="ctx-sep" />
        {btn(marks?.link ?? false, t('rich.link'), <Link2 size={15} />, () => {
          setHref((editor?.getAttributes('link').href as string | undefined) ?? '');
          setLinkOpen((o) => !o);
        })}
      </div>
      {linkOpen && (
        <input
          className="text-input ce-link"
          autoFocus
          value={href}
          placeholder="https://"
          onChange={(e) => setHref(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') applyLink();
            if (e.key === 'Escape') setLinkOpen(false);
          }}
        />
      )}
      <EditorContent editor={editor} className="ce-body" />
    </div>
  );
}
