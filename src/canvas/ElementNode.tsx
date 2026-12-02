import type { NodeProps } from '@xyflow/react';
import { memo } from 'react';
import { ElementSvg } from '../shapes/ElementSvg';
import { resolveColors } from '../style/resolve';
import { useApp } from '../store/appStore';
import { useDoc } from './docContext';
import { TextEditor } from './TextEditor';
import { TransformHandles } from './TransformHandles';

/** React Flow node wrapper around the shared SVG element component. */
export const ElementNode = memo(function ElementNode({ id, selected }: NodeProps) {
  const el = useDoc((s) => s.doc.elements[id]);
  const editing = useDoc((s) => s.editingId === id);
  const single = useDoc((s) => s.selection.length === 1);
  const theme = useApp((s) => s.theme);
  if (!el) return null;
  return (
    <div
      className={`el-node${selected ? ' is-selected' : ''}${el.locked ? ' is-locked' : ''}`}
      style={{ width: el.w, height: el.h, transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined }}
      data-type={el.type === 'shape' ? el.shape : 'text'}
    >
      <svg className="el-svg" width={el.w} height={el.h} overflow="visible">
        <ElementSvg el={el} theme={theme} hideText={editing} />
      </svg>
      {editing && <TextEditor el={el} color={resolveColors(el, theme).text} />}
      {selected && single && !editing && !el.locked && <TransformHandles el={el} />}
    </div>
  );
});
