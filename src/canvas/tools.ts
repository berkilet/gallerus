import { create } from 'zustand';
import type { ShapeKind } from '../model/types';

export type Tool = 'select' | 'hand' | 'text' | 'connector' | ShapeKind;

interface ToolState {
  tool: Tool;
  setTool(t: Tool): void;
}

export const useTool = create<ToolState>((set) => ({
  tool: 'select',
  setTool: (tool) => set({ tool }),
}));

/** Single-key tool shortcuts (SPEC 6.4). C and P arrive with cards and the pen. */
export const TOOL_KEYS: Record<string, Tool> = {
  v: 'select',
  h: 'hand',
  r: 'rect',
  o: 'ellipse',
  d: 'diamond',
  t: 'text',
  n: 'sticky',
  a: 'connector',
};

/** How the inline editor should start (set right before `setEditing`). */
export type EditIntent = { type: 'replace'; text: string } | { type: 'append'; text: string } | { type: 'end' } | { type: 'selectAll' };
let intent: EditIntent = { type: 'end' };
export function setEditIntent(i: EditIntent): void {
  intent = i;
}
/** Keys typed after editing started but before the editor got focus are buffered, never lost. */
export function bufferTyped(text: string): void {
  if (intent.type === 'replace' || intent.type === 'append') intent = { ...intent, text: intent.text + text };
  else if (intent.type === 'selectAll') intent = { type: 'replace', text };
  else intent = { type: 'append', text };
}
export function takeEditIntent(): EditIntent {
  const i = intent;
  intent = { type: 'end' };
  return i;
}
