import * as Popover from '@radix-ui/react-popover';
import { toolKey } from '../shortcuts/registry';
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
}

const MAIN: ToolDef[] = [
  { tool: 'select', icon: MousePointer2, label: 'tool.select' },
  { tool: 'hand', icon: Hand, label: 'tool.hand' },
  { tool: 'rect', icon: Square, label: 'shape.rect' },
  { tool: 'ellipse', icon: Circle, label: 'shape.ellipse' },
  { tool: 'diamond', icon: Diamond, label: 'shape.diamond' },
  { tool: 'text', icon: Type, label: 'tool.text' },
  { tool: 'connector', icon: MoveUpRight, label: 'tool.connector' },
  { tool: 'sticky', icon: StickyNote, label: 'shape.sticky' },
];

/** Wireframe mode: components instead of flowchart shapes (B button, I input, X image). */
const WIREFRAME: ToolDef[] = [
  { tool: 'select', icon: MousePointer2, label: 'tool.select' },
  { tool: 'hand', icon: Hand, label: 'tool.hand' },
  { tool: 'rect', icon: Square, label: 'shape.rect' },
  { tool: 'wf:button', icon: RectangleEllipsis, label: 'wf.button' },
  { tool: 'wf:input', icon: TextCursorInput, label: 'wf.input' },
  { tool: 'wf:image', icon: ImageIcon, label: 'wf.image' },
  { tool: 'text', icon: Type, label: 'tool.text' },
  { tool: 'connector', icon: MoveUpRight, label: 'tool.connector' },
  { tool: 'sticky', icon: StickyNote, label: 'shape.sticky' },
];

/** Card mode: cards and kanban columns. */
const CARDS: ToolDef[] = [
  { tool: 'select', icon: MousePointer2, label: 'tool.select' },
  { tool: 'hand', icon: Hand, label: 'tool.hand' },
  { tool: 'card', icon: SquareKanban, label: 'card.plain' },
  { tool: 'column', icon: Columns3, label: 'card.column' },
  { tool: 'sticky', icon: StickyNote, label: 'shape.sticky' },
  { tool: 'text', icon: Type, label: 'tool.text' },
  { tool: 'connector', icon: MoveUpRight, label: 'tool.connector' },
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
      title={toolKey(d.tool, mode) ? `${t(d.label)} (${toolKey(d.tool, mode)})` : t(d.label)}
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
