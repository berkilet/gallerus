import * as Popover from '@radix-ui/react-popover';
import {
  Circle, Cloud, Columns3, Diamond, Image as ImageIcon, SquareKanban, MoveUpRight, RectangleEllipsis, TextCursorInput, Hand, Hexagon, MessageSquare, MousePointer2, RectangleHorizontal, Shapes, Square, Star,
  StickyNote, Triangle, Type, type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { useTool, type Tool } from '../canvas/tools';
import { t, type MessageKey } from '../i18n';
import { useApp } from '../store/appStore';

interface ToolDef {
  tool: Tool;
  icon: LucideIcon;
  label: MessageKey;
  key?: string;
}

const MAIN: ToolDef[] = [
  { tool: 'select', icon: MousePointer2, label: 'tool.select', key: 'V' },
  { tool: 'hand', icon: Hand, label: 'tool.hand', key: 'H' },
  { tool: 'rect', icon: Square, label: 'shape.rect', key: 'R' },
  { tool: 'ellipse', icon: Circle, label: 'shape.ellipse', key: 'O' },
  { tool: 'diamond', icon: Diamond, label: 'shape.diamond', key: 'D' },
  { tool: 'text', icon: Type, label: 'tool.text', key: 'T' },
  { tool: 'connector', icon: MoveUpRight, label: 'tool.connector', key: 'A' },
  { tool: 'sticky', icon: StickyNote, label: 'shape.sticky', key: 'N' },
];

/** Wireframe mode: components instead of flowchart shapes (B button, I input, X image). */
const WIREFRAME: ToolDef[] = [
  { tool: 'select', icon: MousePointer2, label: 'tool.select', key: 'V' },
  { tool: 'hand', icon: Hand, label: 'tool.hand', key: 'H' },
  { tool: 'rect', icon: Square, label: 'shape.rect', key: 'R' },
  { tool: 'wf:button', icon: RectangleEllipsis, label: 'wf.button', key: 'B' },
  { tool: 'wf:input', icon: TextCursorInput, label: 'wf.input', key: 'I' },
  { tool: 'wf:image', icon: ImageIcon, label: 'wf.image', key: 'X' },
  { tool: 'text', icon: Type, label: 'tool.text', key: 'T' },
  { tool: 'connector', icon: MoveUpRight, label: 'tool.connector', key: 'A' },
  { tool: 'sticky', icon: StickyNote, label: 'shape.sticky', key: 'N' },
];

/** Card mode: cards and kanban columns. */
const CARDS: ToolDef[] = [
  { tool: 'select', icon: MousePointer2, label: 'tool.select', key: 'V' },
  { tool: 'hand', icon: Hand, label: 'tool.hand', key: 'H' },
  { tool: 'card', icon: SquareKanban, label: 'card.plain', key: 'C' },
  { tool: 'column', icon: Columns3, label: 'card.column', key: 'S' },
  { tool: 'sticky', icon: StickyNote, label: 'shape.sticky', key: 'N' },
  { tool: 'text', icon: Type, label: 'tool.text', key: 'T' },
  { tool: 'connector', icon: MoveUpRight, label: 'tool.connector', key: 'A' },
];

const MORE: ToolDef[] = [
  { tool: 'roundRect', icon: RectangleHorizontal, label: 'shape.roundRect' },
  { tool: 'triangle', icon: Triangle, label: 'shape.triangle' },
  { tool: 'hexagon', icon: Hexagon, label: 'shape.hexagon' },
  { tool: 'star', icon: Star, label: 'shape.star' },
  { tool: 'cloud', icon: Cloud, label: 'shape.cloud' },
  { tool: 'speech', icon: MessageSquare, label: 'shape.speech' },
];

/** Vertical tool strip on the left of the canvas. */
export function ToolRail() {
  const { tool, setTool } = useTool();
  const mode = useApp((s) => s.mode);
  const main = mode === 'wireframe' ? WIREFRAME : mode === 'card' ? CARDS : MAIN;
  const [open, setOpen] = useState(false);
  const moreActive = MORE.some((m) => m.tool === tool);
  const btn = (d: ToolDef) => (
    <button
      key={d.tool}
      className="rail-btn"
      aria-pressed={tool === d.tool}
      aria-label={t(d.label)}
      title={d.key ? `${t(d.label)} (${d.key})` : t(d.label)}
      onClick={() => {
        setTool(d.tool);
        setOpen(false);
      }}
    >
      <d.icon size={18} strokeWidth={1.75} />
    </button>
  );
  return (
    <div className="tool-rail" role="toolbar" aria-orientation="vertical">
      {main.slice(0, 2).map(btn)}
      <span className="tool-rail__sep" />
      {main.slice(2).map(btn)}
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <button className="rail-btn" aria-pressed={moreActive} aria-label={t('tool.moreShapes')} title={t('tool.moreShapes')}>
            <Shapes size={18} strokeWidth={1.75} />
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content className="popover popover--grid" side="right" sideOffset={10} align="start">
            {MORE.map(btn)}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
