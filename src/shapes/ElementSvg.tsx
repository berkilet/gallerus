/**
 * The ONE visual definition of every element (SPEC 3.1). Rendered inside React Flow nodes on screen and with
 * `renderToStaticMarkup` for export. No foreignObject: text is <text>/<tspan> from TextLayout.
 */
import { memo } from 'react';
import type { Element } from '../model/types';
import type { ThemeName } from '../style/palette';
import { resolveColors } from '../style/resolve';
import { FONT_FAMILIES, effectiveWeight } from '../text/fonts';
import { baselineOffset, layoutText, type FontSpec } from '../text/layout';
import { shapeOutline, elementTextBox, textBox } from './outline';
import { renderSpecial } from './special';
import { renderDevice, renderWireframe } from './wireframe';
import { renderCard, renderColumn } from './card';
import { tokens } from '../style/tokens';

const DASH: Record<string, string | undefined> = { solid: undefined, dashed: '6 4', dotted: '1.5 3' };

export interface ElementSvgProps {
  el: Element;
  theme: ThemeName;
  /** Hide the text while the inline editor is open. */
  hideText?: boolean;
  /** Number of children (kanban column counter). */
  childCount?: number;
}

export function fontSpecOf(el: Element): FontSpec {
  return { font: el.style.font, size: el.style.fontSize, weight: effectiveWeight(el.style.font, el.style.fontWeight) };
}

/** Kinds that draw their own text inside the special renderer. */
const OWN_TEXT = new Set(['person', 'table', 'pool', 'activation', 'wf', 'wfBrowser', 'wfPhone', 'wfTablet', 'card', 'column', 'chart', 'icon']);

export const ElementSvg = memo(function ElementSvg({ el, theme, hideText, childCount }: ElementSvgProps) {
  if (el.type === 'connector') return null;
  const colors = resolveColors(el, theme);
  const kind = el.type === 'shape' ? el.shape : 'text';
  const special =
    el.type !== 'shape'
      ? null
      : el.shape === 'card'
        ? renderCard(el, theme, hideText)
        : el.shape === 'column'
          ? renderColumn(el, theme, childCount ?? 0, hideText)
          : el.shape === 'wf'
        ? renderWireframe(el, theme, hideText)
        : el.shape === 'wfBrowser' || el.shape === 'wfPhone' || el.shape === 'wfTablet'
          ? renderDevice(el, theme, hideText)
          : renderSpecial({ el, paint: colors, theme, hideText });
  return (
    <g>
      {el.type === 'shape' && (special ?? <ShapeBody el={el} fill={colors.fill} stroke={colors.stroke} />)}
      {!hideText && el.text && !OWN_TEXT.has(kind) && <TextBlock el={el} kind={kind} color={kind === 'frame' ? tokens[theme].textMuted : colors.text} />}
    </g>
  );
});

function ShapeBody({ el, fill, stroke }: { el: Extract<Element, { type: 'shape' }>; fill: string; stroke: string }) {
  const d = shapeOutline(el.shape, el.w, el.h);
  const sw = el.style.strokeWidth;
  return (
    <>
      {el.shape === 'sticky' && <path d={d} transform="translate(0 2)" fill="#000000" fillOpacity={0.08} />}
      <path
        d={d}
        fill={fill}
        stroke={stroke}
        strokeWidth={stroke === 'none' ? undefined : sw}
        strokeDasharray={stroke === 'none' ? undefined : DASH[el.style.stroke]}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </>
  );
}

function TextBlock({ el, kind, color }: { el: Exclude<Element, { type: 'connector' }>; kind: Parameters<typeof textBox>[0]; color: string }) {
  const spec = fontSpecOf(el);
  const box = kind === 'text' ? textBox(kind, el.w, el.h) : elementTextBox(el);
  const layout = layoutText(el.text, spec, box.w);
  const { align, valign } = el.style;
  const top = valign === 'top' ? box.y : valign === 'bottom' ? box.y + box.h - layout.height : box.y + (box.h - layout.height) / 2;
  // Lines are positioned with TextLayout's own widths (always text-anchor start), so screen, PNG and PDF share
  // exactly one measurement source.
  const xOf = (w: number) => (align === 'left' ? box.x : align === 'right' ? box.x + box.w - w : box.x + (box.w - w) / 2);
  return (
    <text fontFamily={FONT_FAMILIES[spec.font].css} fontSize={spec.size} fontWeight={spec.weight} fill={color} xmlSpace="preserve">
      {layout.lines.map((line, i) => (
        <tspan key={i} x={round(xOf(line.width))} y={round(top + baselineOffset(spec, layout.lineHeight, i))}>
          {line.text}
        </tspan>
      ))}
    </text>
  );
}

const round = (n: number) => Math.round(n * 100) / 100;
