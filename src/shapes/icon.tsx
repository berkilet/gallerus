/** Icon element: a Lucide outline scaled into the box, stroked with the element colour. */
import { createElement } from 'react';
import { iconNode, useIconsLoaded } from '../icons/registry';
import type { ShapeElement } from '../model/types';
import type { ThemeName } from '../style/palette';
import { roles } from '../style/resolve';

export function IconGlyph({ el, theme }: { el: ShapeElement; theme: ThemeName }) {
  useIconsLoaded();
  const node = iconNode(el.icon);
  const s = Math.min(el.w, el.h) / 24;
  const color = roles(el.style.color, theme).stroke;
  const hasFill = el.style.fill !== 'transparent';
  return (
    <>
      {hasFill && <rect width={el.w} height={el.h} rx={Math.min(el.w, el.h) * 0.22} fill={roles(el.style.color, theme).fill} />}
      {/* Transparent hit area so the whole box is clickable. */}
      <rect width={el.w} height={el.h} fill="none" pointerEvents="all" />
      {node && (
        <g
          transform={`translate(${(el.w - 24 * s * (hasFill ? 0.62 : 1)) / 2} ${(el.h - 24 * s * (hasFill ? 0.62 : 1)) / 2}) scale(${s * (hasFill ? 0.62 : 1)})`}
          fill="none"
          stroke={color}
          strokeWidth={el.style.strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {node.map(([tag, attrs], i) => createElement(tag, { key: i, ...attrs }))}
        </g>
      )}
    </>
  );
}
