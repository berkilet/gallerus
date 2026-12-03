/**
 * Composite shapes that need more than one outline path (SPEC 4.1): stacked documents, cylinder, subprocess,
 * note, table, frame, group box, swimlane pool, person card, company box, sequence participant / actor /
 * activation / fragment. Pure SVG, shared by screen and export.
 */
import type { ReactNode } from 'react';
import type { ShapeElement } from '../model/types';
import { mix, readableOn } from '../style/color';
import type { ThemeName } from '../style/palette';
import { roles } from '../style/resolve';
import { tokens } from '../style/tokens';
import { FONT_FAMILIES, effectiveWeight, type FontKey, type FontWeight } from '../text/fonts';
import { baselineOffset, layoutText, LINE_HEIGHT, type FontSpec } from '../text/layout';
import { ACTOR_HEADER, cylinderRy, PARTICIPANT_HEADER, POOL_HEADER, shapeOutline } from './outline';
import { poolLanes } from './pool';
import { renderChart } from './chart';
import { IconGlyph } from './icon';

const r2 = (n: number) => Math.round(n * 100) / 100;
const DASH: Record<string, string | undefined> = { solid: undefined, dashed: '6 4', dotted: '1.5 3' };

export interface Paint {
  fill: string;
  stroke: string;
  text: string;
}

/** A block of wrapped text at (x, y) with width w. Returns null for empty text. */
export function TextLines(props: {
  text: string;
  x: number;
  y: number;
  w: number;
  font: FontKey;
  size: number;
  weight: FontWeight;
  color: string;
  align?: 'left' | 'center' | 'right';
  /** Clip to this many lines (adds an ellipsis). */
  maxLines?: number;
  rotate?: { angle: number; cx: number; cy: number };
}) {
  const spec: FontSpec = { font: props.font, size: props.size, weight: effectiveWeight(props.font, props.weight) };
  const layout = layoutText(props.text, spec, Math.max(8, props.w));
  let lines = layout.lines;
  if (props.maxLines && lines.length > props.maxLines) lines = lines.slice(0, props.maxLines).map((l, i, a) => (i === a.length - 1 ? { ...l, text: l.text.replace(/\s*\S?$/, '…') } : l));
  if (!props.text) return null;
  const align = props.align ?? 'left';
  const xOf = (lw: number) => (align === 'left' ? props.x : align === 'right' ? props.x + props.w - lw : props.x + (props.w - lw) / 2);
  return (
    <text
      fontFamily={FONT_FAMILIES[spec.font].css}
      fontSize={spec.size}
      fontWeight={spec.weight}
      fill={props.color}
      xmlSpace="preserve"
      transform={props.rotate ? `rotate(${props.rotate.angle} ${r2(props.rotate.cx)} ${r2(props.rotate.cy)})` : undefined}
    >
      {lines.map((line, i) => (
        <tspan key={i} x={r2(xOf(line.width))} y={r2(props.y + baselineOffset(spec, layout.lineHeight, i))}>
          {line.text}
        </tspan>
      ))}
    </text>
  );
}

export function textHeight(text: string, font: FontKey, size: number, weight: FontWeight, w: number): number {
  return layoutText(text, { font, size, weight: effectiveWeight(font, weight) }, Math.max(8, w)).height;
}

/** Initials for the avatar, Turkish-aware (i → İ). */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const pick = parts.length > 1 ? [parts[0]!, parts[parts.length - 1]!] : parts.slice(0, 1);
  return pick.map((p) => [...p][0] ?? '').join('').toLocaleUpperCase('tr-TR');
}

interface Ctx {
  el: ShapeElement;
  paint: Paint;
  theme: ThemeName;
  hideText?: boolean;
}

function baseStroke(el: ShapeElement, stroke: string) {
  return {
    stroke,
    strokeWidth: stroke === 'none' ? undefined : el.style.strokeWidth,
    strokeDasharray: stroke === 'none' ? undefined : DASH[el.style.stroke],
    strokeLinejoin: 'round' as const,
  };
}

/** Returns the composite rendering, or null when the kind is a plain outline shape. */
export function renderSpecial({ el, paint, theme, hideText }: Ctx): ReactNode | null {
  const { w, h } = el;
  const st = baseStroke(el, paint.stroke);
  const r = roles(el.style.color, theme);
  const { font } = el.style;
  switch (el.shape) {
    case 'chart':
      return renderChart(el, theme, hideText);
    case 'icon':
      return <IconGlyph el={el} theme={theme} />;
    case 'documents': {
      const d = shapeOutline('document', w - 12, h - 12);
      return (
        <>
          <path d={d} transform="translate(12 0)" fill={paint.fill} {...st} />
          <path d={d} transform="translate(6 6)" fill={paint.fill} {...st} />
          <path d={d} transform="translate(0 12)" fill={paint.fill} {...st} />
        </>
      );
    }
    case 'cylinder': {
      const ry = cylinderRy(h);
      return (
        <>
          <path d={shapeOutline('cylinder', w, h)} fill={paint.fill} {...st} />
          <path d={`M0 ${r2(ry)} A${r2(w / 2)} ${r2(ry)} 0 0 0 ${r2(w)} ${r2(ry)}`} fill="none" {...st} />
        </>
      );
    }
    case 'subprocess':
      return (
        <>
          <path d={shapeOutline('subprocess', w, h)} fill={paint.fill} {...st} />
          <path d={`M10 0 V${r2(h)} M${r2(w - 10)} 0 V${r2(h)}`} fill="none" {...st} />
        </>
      );
    case 'note': {
      const c = Math.min(16, w / 4, h / 4);
      return (
        <>
          <path d={shapeOutline('note', w, h)} transform="translate(0 2)" fill="#000000" fillOpacity={0.06} />
          <path d={shapeOutline('note', w, h)} fill={paint.fill} {...st} />
          <path d={`M${r2(w - c)} 0 V${r2(c)} H${r2(w)}`} fill={mix(paint.fill === 'none' ? r.bg : paint.fill, '#000000', 0.06)} {...st} />
        </>
      );
    }
    case 'frame': {
      const surface = theme === 'light' ? '#FFFFFF' : tokens.dark.surface;
      return <path d={shapeOutline('frame', w, h)} fill={surface} stroke={tokens[theme].borderStrong} strokeWidth={1} />;
    }
    case 'activation':
      return <path d={shapeOutline('activation', w, h)} fill={theme === 'light' ? '#FFFFFF' : tokens.dark.surface} {...st} stroke={r.stroke} />;
    case 'participant': {
      const hh = Math.min(PARTICIPANT_HEADER, h);
      return (
        <>
          <line x1={w / 2} y1={hh} x2={w / 2} y2={h} stroke={r.stroke} strokeWidth={1.25} strokeDasharray="5 4" />
          <path d={`M0 6 A6 6 0 0 1 6 0 H${r2(w - 6)} A6 6 0 0 1 ${r2(w)} 6 V${r2(hh - 6)} A6 6 0 0 1 ${r2(w - 6)} ${r2(hh)} H6 A6 6 0 0 1 0 ${r2(hh - 6)} Z`} fill={paint.fill} {...st} />
        </>
      );
    }
    case 'actor': {
      const cx = w / 2;
      const s = { stroke: r.stroke, strokeWidth: 1.75, fill: 'none', strokeLinecap: 'round' as const };
      return (
        <>
          <line x1={cx} y1={ACTOR_HEADER} x2={cx} y2={h} stroke={r.stroke} strokeWidth={1.25} strokeDasharray="5 4" />
          <circle cx={cx} cy={14} r={10} fill={theme === 'light' ? '#FFFFFF' : tokens.dark.surface} stroke={r.stroke} strokeWidth={1.75} />
          <path d={`M${cx} 24 V46 M${cx - 16} 32 H${cx + 16} M${cx} 46 L${cx - 13} 62 M${cx} 46 L${cx + 13} 62`} {...s} />
        </>
      );
    }
    case 'fragment': {
      const tagW = 64;
      const op = el.operator ?? 'loop';
      return (
        <>
          <path d={shapeOutline('fragment', w, h)} fill="none" stroke={r.stroke} strokeWidth={1.25} />
          <path d={`M0 0 H${tagW} V14 L${tagW - 8} 22 H0 Z`} fill={r.bg} stroke={r.stroke} strokeWidth={1.25} strokeLinejoin="round" />
          <TextLines text={op} x={6} y={2} w={tagW - 14} font="inter" size={12} weight={700} color={r.text} />
          {op === 'alt' && <line x1={0} x2={w} y1={h / 2} y2={h / 2} stroke={r.stroke} strokeWidth={1.25} strokeDasharray="6 4" />}
        </>
      );
    }
    case 'person': {
      const lines = el.text.split('\n');
      const [name = '', title = '', unit = ''] = lines;
      const tw = w - 76;
      const muted = mix(paint.text, paint.fill === 'none' ? tokens[theme].canvasBg : paint.fill, 0.3);
      const blocks = [
        { t: name, size: 14, weight: 700 as FontWeight, color: paint.text },
        { t: title, size: 12, weight: 400 as FontWeight, color: muted },
        { t: unit, size: 12, weight: 400 as FontWeight, color: muted },
      ].filter((b) => b.t);
      const heights = blocks.map((b) => Math.min(textHeight(b.t, font, b.size, b.weight, tw), b.size * LINE_HEIGHT * 2));
      let y = (h - heights.reduce((a, b) => a + b, 0)) / 2;
      return (
        <>
          <path d={shapeOutline('person', w, h)} transform="translate(0 2)" fill="#000000" fillOpacity={0.05} />
          <path d={shapeOutline('person', w, h)} fill={paint.fill} {...st} />
          <circle cx={32} cy={h / 2} r={20} fill={r.stroke} />
          <TextLines text={initials(name) || '?'} x={12} y={h / 2 - 9} w={40} font="inter" size={13} weight={700} color={theme === 'light' ? '#FFFFFF' : '#0B1220'} align="center" />
          {!hideText &&
            blocks.map((b, i) => {
              const node = <TextLines key={i} text={b.t} x={64} y={y} w={tw} font={font} size={b.size} weight={b.weight} color={b.color} maxLines={2} />;
              y += heights[i]!;
              return node;
            })}
        </>
      );
    }
    case 'company':
      return (
        <>
          <path d={shapeOutline('company', w, h)} fill={paint.fill} {...st} />
          <path d={`M${CR} 0 H${r2(w - CR)} A${CR} ${CR} 0 0 1 ${r2(w)} ${CR} V6 H0 V${CR} A${CR} ${CR} 0 0 1 ${CR} 0 Z`} fill={r.stroke} />
          {el.tag && <Tag text={el.tag} right={w - 8} top={12} color={r.stroke} />}
        </>
      );
    case 'table':
      return <Table el={el} paint={paint} theme={theme} />;
    case 'pool':
      return <Pool el={el} paint={paint} theme={theme} hideText={hideText} />;
    default:
      return null;
  }
}

const CR = 6;

function Tag({ text, right, top, color }: { text: string; right: number; top: number; color: string }) {
  const spec: FontSpec = { font: 'inter', size: 11, weight: 700 };
  const tw = layoutText(text, spec, 400).width + 12;
  return (
    <>
      <rect x={r2(right - tw)} y={top} width={r2(tw)} height={18} rx={9} fill={color} />
      <TextLines text={text} x={right - tw} y={top + 1} w={tw} font="inter" size={11} weight={700} color={readableOn(color, '#FFFFFF', '#0B1220')} align="center" />
    </>
  );
}

export const TABLE_PAD = 8;

/** Row heights for a table (each row as tall as its tallest wrapped cell). */
export function tableRows(el: ShapeElement): number[] {
  const cells = el.cells ?? [];
  const cols = Math.max(1, ...cells.map((r) => r.length));
  const cw = el.w / cols;
  return cells.map((row, ri) =>
    Math.max(
      el.style.fontSize * LINE_HEIGHT + 2 * TABLE_PAD,
      ...row.map((c) => textHeight(c, el.style.font, el.style.fontSize, ri === 0 ? 700 : el.style.fontWeight, cw - 2 * TABLE_PAD) + 2 * TABLE_PAD),
    ),
  );
}

function Table({ el, paint, theme }: { el: ShapeElement; paint: Paint; theme: ThemeName }) {
  const r = roles(el.style.color, theme);
  const cells = el.cells ?? [];
  const cols = Math.max(1, ...cells.map((row) => row.length));
  const cw = el.w / cols;
  const rows = tableRows(el);
  const total = rows.reduce((a, b) => a + b, 0);
  const scale = total > 0 ? el.h / total : 1;
  let y = 0;
  const out: ReactNode[] = [];
  const bodyFill = theme === 'light' ? '#FFFFFF' : tokens.dark.surface;
  out.push(<rect key="bg" x={0} y={0} width={el.w} height={el.h} rx={CR} fill={bodyFill} />);
  rows.forEach((rh0, ri) => {
    const rh = rh0 * scale;
    if (ri === 0) out.push(<path key="hd" d={`M0 ${CR} A${CR} ${CR} 0 0 1 ${CR} 0 H${r2(el.w - CR)} A${CR} ${CR} 0 0 1 ${r2(el.w)} ${CR} V${r2(rh)} H0 Z`} fill={r.fill} />);
    for (let ci = 0; ci < cols; ci++) {
      const text = cells[ri]?.[ci] ?? '';
      out.push(
        <TextLines key={`${ri}-${ci}`} text={text} x={ci * cw + TABLE_PAD} y={y + TABLE_PAD} w={cw - 2 * TABLE_PAD} font={el.style.font} size={el.style.fontSize} weight={ri === 0 ? 700 : el.style.fontWeight} color={ri === 0 ? r.text : paint.text} align={el.style.align} />,
      );
    }
    y += rh;
    if (ri < rows.length - 1) out.push(<line key={`h${ri}`} x1={0} x2={el.w} y1={r2(y)} y2={r2(y)} stroke={r.stroke} strokeOpacity={0.45} strokeWidth={1} />);
  });
  for (let ci = 1; ci < cols; ci++) out.push(<line key={`v${ci}`} x1={r2(ci * cw)} x2={r2(ci * cw)} y1={0} y2={el.h} stroke={r.stroke} strokeOpacity={0.45} strokeWidth={1} />);
  out.push(<rect key="border" x={0} y={0} width={el.w} height={el.h} rx={CR} fill="none" stroke={r.stroke} strokeWidth={el.style.strokeWidth} />);
  return <>{out}</>;
}

function Pool({ el, paint, theme, hideText }: Ctx) {
  const r = roles(el.style.color, theme);
  const horizontal = el.orientation !== 'vertical';
  const lanes = poolLanes(el);
  const head = horizontal ? { x: 0, y: 0, w: POOL_HEADER, h: el.h } : { x: 0, y: 0, w: el.w, h: POOL_HEADER };
  const bodyFill = theme === 'light' ? '#FFFFFF' : tokens.dark.surface;
  return (
    <>
      <rect x={0} y={0} width={el.w} height={el.h} rx={2} fill={bodyFill} />
      <rect x={head.x} y={head.y} width={head.w} height={head.h} fill={r.fill} />
      {lanes.map((l) => (
        <g key={l.lane.id}>
          <rect x={l.title.x} y={l.title.y} width={l.title.w} height={l.title.h} fill={l.index % 2 ? r.bg : mix(r.bg, r.fill, 0.5)} />
          {l.index > 0 &&
            (horizontal ? (
              <line x1={POOL_HEADER} x2={el.w} y1={l.band.y} y2={l.band.y} stroke={r.stroke} strokeWidth={1} />
            ) : (
              <line y1={POOL_HEADER} y2={el.h} x1={l.band.x} x2={l.band.x} stroke={r.stroke} strokeWidth={1} />
            ))}
          {horizontal ? (
            <>
              <line x1={l.title.x + l.title.w} x2={l.title.x + l.title.w} y1={l.band.y} y2={l.band.y + l.band.h} stroke={r.stroke} strokeOpacity={0.5} strokeWidth={1} />
              {/* rotate(-90): local (u, v) → screen (v, -u), so u runs along -y and v is the band's x. */}
              <TextLines text={l.lane.title} x={-(l.title.y + l.title.h) + 6} y={l.title.x + 7} w={l.title.h - 12} font={el.style.font} size={12} weight={500} color={r.text} align="center" maxLines={1}
                rotate={{ angle: -90, cx: 0, cy: 0 }} />
            </>
          ) : (
            <>
              <line y1={l.title.y + l.title.h} y2={l.title.y + l.title.h} x1={l.band.x} x2={l.band.x + l.band.w} stroke={r.stroke} strokeOpacity={0.5} strokeWidth={1} />
              <TextLines text={l.lane.title} x={l.title.x + 6} y={l.title.y + 7} w={l.title.w - 12} font={el.style.font} size={12} weight={500} color={r.text} align="center" maxLines={1} />
            </>
          )}
        </g>
      ))}
      {horizontal ? <line x1={POOL_HEADER} x2={POOL_HEADER} y1={0} y2={el.h} stroke={r.stroke} strokeWidth={1} /> : <line x1={0} x2={el.w} y1={POOL_HEADER} y2={POOL_HEADER} stroke={r.stroke} strokeWidth={1} />}
      <rect x={0} y={0} width={el.w} height={el.h} rx={2} fill="none" stroke={r.stroke} strokeWidth={el.style.strokeWidth} />
      {!hideText &&
        (horizontal ? (
          <TextLines text={el.text} x={-el.h + 8} y={9} w={el.h - 16} font={el.style.font} size={el.style.fontSize} weight={el.style.fontWeight} color={paint.text} align="center" maxLines={1} rotate={{ angle: -90, cx: 0, cy: 0 }} />
        ) : (
          <TextLines text={el.text} x={8} y={9} w={el.w - 16} font={el.style.font} size={el.style.fontSize} weight={el.style.fontWeight} color={paint.text} align="center" maxLines={1} />
        ))}
    </>
  );
}
