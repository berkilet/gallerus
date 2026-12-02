import { create } from 'zustand';
import type { ShapeKind } from '../model/types';

export type Tool = 'select' | 'hand' | 'text' | ShapeKind;

interface ToolState {
  tool: Tool;
  setTool(t: Tool): void;
}

export const useTool = create<ToolState>((set) => ({
  tool: 'select',
  setTool: (tool) => set({ tool }),
}));

/** Single-key tool shortcuts (SPEC 6.4). A, C, P arrive with connectors, cards and the pen. */
export const TOOL_KEYS: Record<string, Tool> = {
  v: 'select',
  h: 'hand',
  r: 'rect',
  o: 'ellipse',
  d: 'diamond',
  t: 'text',
  n: 'sticky',
};

/** How the inline editor should start (set right before `setEditing`). */
export type EditIntent = { type: 'replace'; text: string } | { type: 'end' } | { type: 'selectAll' };
let intent: EditIntent = { type: 'end' };
export function setEditIntent(i: EditIntent): void {
  intent = i;
}
export function takeEditIntent(): EditIntent {
  const i = intent;
  intent = { type: 'end' };
  return i;
}
