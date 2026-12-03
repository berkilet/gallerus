/**
 * Cards and kanban columns (SPEC 4.3). `cardLayout` is the single geometry source for the SVG rendering, the
 * height of the card, the on-canvas checklist hit areas and the editor overlay.
 */
import type { ReactNode } from 'react';
import { checklistProgress, type RichDoc } from '../model/rich';
import type { ShapeElement } from '../model/types';
import { PALETTE, type Hue, type ThemeName } from '../style/palette';
import { roles } from '../style/resolve';
import { tokens } from '../style/tokens';
import { FONT_FAMILIES, hasItalic } from '../text/fonts';
import { baselineOffset, layoutText, LINE_HEIGHT } from '../text/layout';
import { layoutRich, type RichLayout } from '../text/richLayout';
import { initials, TextLines } from './special';
import { stripeHue } from './cardFields';
import { Icon } from './wireframe';

export const CARD_PAD = 14;
export const STRIPE = 4;
export const TITLE_SIZE = 15;
const LABEL_H = 20;
const FOOTER_H = 24;

export interface CardGeometry {
  height: number;
  labels: { x: number; y: number; w: number; text: string; color: Hue }[];
  titleY: number;
  titleLines: number;
  bodyY: number;
  body: RichLayout;
  footerY: number | null;
  /** Footer items (card-local boxes), also the on-canvas click targets. */
  footer: { flag?: Box; due?: Box; progress?: Box; avatar?: Box };
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const AVATAR_R = 12;
const FLAG = 14;
const DATE_FONT = { font: 'inter', size: 12, weight: 400 } as const;

/** dd.mm.yyyy from an ISO date (left untouched if not ISO). */
export function formatDate(iso: string | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  return m ? `${m[3]}.${m[2]}.${m[1]}` : (iso ?? '');
}

export function hasFooter(el: ShapeElement): boolean {
  return !!el.due || !!el.assignee || !!el.priority || checklistProgress(el.body).total > 0;
}

export function cardLayout(el: ShapeElement, theme: ThemeName = 'light'): CardGeometry {
  const inner = el.w - 2 * CARD_PAD;
  let y = (stripeHue(el) ? STRIPE : 0) + CARD_PAD;
  const labels: CardGeometry['labels'] = [];
  if (el.labels?.length) {
    let x = CARD_PAD;
    for (const l of el.labels) {
      const w = layoutText(l.text || ' ', { font: 'inter', size: 11, weight: 500 }, 1000).width + 16;
      if (x > CARD_PAD && x + w > el.w - CARD_PAD) ((x = CARD_PAD), (y += LABEL_H + 6));
      labels.push({ x, y, w, text: l.text, color: l.color });
      x += w + 6;
    }
    y += LABEL_H + 10;
    void theme;
  }
  const titleLayout = layoutText(el.text || ' ', { font: el.style.font, size: TITLE_SIZE, weight: 700 }, inner);
  const titleY = y;
  y += el.text ? titleLayout.height : 0;
  const body = layoutRich((el.body ?? []) as RichDoc, inner, el.style.font, el.style.fontSize);
  const bodyY = y + (el.text && body.lines.length ? 6 : 0);
  y = bodyY + body.height;
  let footerY: number | null = null;
  const footer: CardGeometry['footer'] = {};
  if (hasFooter(el)) {
    y += 12;
    footerY = y;
    let x = CARD_PAD;
    if (el.priority) {
      footer.flag = { x: x - 2, y: footerY + 2, w: FLAG + 4, h: 20 };
      x += FLAG + 8;
    }
    if (el.due) {
      const w = 20 + layoutText(formatDate(el.due), DATE_FONT, 1000).width;
      footer.due = { x: x - 2, y: footerY + 2, w: w + 4, h: 20 };
      x += w + 14;
    }
    const prog = checklistProgress(el.body);
    if (prog.total) {
      const tw = layoutText(`${prog.done}/${prog.total}`, { font: 'inter', size: 12, weight: 500 }, 1000).width;
      footer.progress = { x: x - 4, y: footerY + 2, w: tw + 30, h: 20 };
    }
    if (el.assignee) footer.avatar = { x: el.w - CARD_PAD - 2 * AVATAR_R, y: footerY, w: 2 * AVATAR_R, h: 2 * AVATAR_R };
    y += FOOTER_H;
  }
  return { height: Math.ceil(Math.max(y + CARD_PAD, 48)), labels, titleY, titleLines: titleLayout.lines.length, bodyY, body, footerY, footer };
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function renderCard(el: ShapeElement, theme: ThemeName, hideText?: boolean): ReactNode {
  const g = cardLayout(el, theme);
  const { w, h } = el;
  const light = theme === 'light';
  const surface = light ? '#FFFFFF' : tokens.dark.surface;
  const border = light ? '#E3E4E8' : '#3A4354';
  const text = light ? '#262B35' : '#E6E9EF';
  const muted = light ? '#6B7280' : '#9AA3B2';
  const accent = roles(el.style.color, theme).stroke;
  const strip = stripeHue(el);
  const font = FONT_FAMILIES[el.style.font].css;
  const size = el.style.fontSize;
  const spec = { font: el.style.font, size, weight: 400 as const };
  const prog = checklistProgress(el.body);
  const out: ReactNode[] = [];
  out.push(<rect key="sh" x={0} y={2} width={r2(w)} height={r2(h)} rx={8} fill="#000000" fillOpacity={light ? 0.06 : 0.25} />);
  out.push(<rect key="bg" x={0} y={0} width={r2(w)} height={r2(h)} rx={8} fill={surface} stroke={border} strokeWidth={1} />);
  if (strip) out.push(<path key="st" d={`M0 8 A8 8 0 0 1 8 0 H${r2(w - 8)} A8 8 0 0 1 ${r2(w)} 8 V${STRIPE} H0 Z`} fill={roles(strip, theme).stroke} />);
  g.labels.forEach((l, i) => {
    const pr = roles(l.color, theme);
    out.push(<rect key={`l${i}`} x={r2(l.x)} y={r2(l.y)} width={r2(l.w)} height={LABEL_H} rx={LABEL_H / 2} fill={pr.fill} />);
    out.push(<TextLines key={`lt${i}`} text={l.text} x={l.x} y={l.y + 2.5} w={l.w} font="inter" size={11} weight={500} color={pr.text} align="center" maxLines={1} />);
  });
  if (!hideText && el.text) out.push(<TextLines key="t" text={el.text} x={CARD_PAD} y={g.titleY} w={w - 2 * CARD_PAD} font={el.style.font} size={TITLE_SIZE} weight={700} color={text} />);
  if (!hideText)
    g.body.lines.forEach((line, li) => {
      const by = g.bodyY + line.y + baselineOffset(spec, g.body.lineHeight, 0);
      const checked = line.marker?.kind === 'check' && line.marker.checked;
      const item = line.marker ? `${line.marker.block}-${line.marker.item}` : null;
      const done = item && checkedItems(el.body).has(item);
      if (line.marker?.kind === 'bullet') out.push(<circle key={`b${li}`} cx={CARD_PAD + 6} cy={r2(g.bodyY + line.y + g.body.lineHeight / 2)} r={2.2} fill={muted} />);
      if (line.marker?.kind === 'number')
        out.push(
          <text key={`n${li}`} x={CARD_PAD} y={r2(by)} fontFamily={font} fontSize={size} fontWeight={400} fill={muted}>
            {line.marker.label}
          </text>,
        );
      if (line.marker?.kind === 'check') {
        const y0 = g.bodyY + line.y + (g.body.lineHeight - 14) / 2;
        out.push(<rect key={`c${li}`} x={CARD_PAD} y={r2(y0)} width={14} height={14} rx={3.5} fill={checked ? accent : surface} stroke={checked ? accent : muted} strokeWidth={1.25} />);
        if (checked) out.push(<path key={`ck${li}`} d={`M${CARD_PAD + 3.2} ${r2(y0 + 7.3)} l2.6 2.6 l5 -5.4`} fill="none" stroke={light ? '#FFFFFF' : '#0B1220'} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />);
      }
      const lineDone = !!done || (!line.marker && isContinuationOfChecked(g, li, el.body));
      for (const [ri, r] of line.runs.entries()) {
        const color = r.href ? accent : lineDone ? muted : text;
        const italic = r.italic && hasItalic(el.style.font);
        out.push(
          <text key={`r${li}-${ri}`} x={r2(CARD_PAD + r.x)} y={r2(by)} fontFamily={font} fontSize={size} fontWeight={r.bold ? 700 : 400} fontStyle={italic ? 'italic' : undefined} fill={color} xmlSpace="preserve">
            {r.text}
          </text>,
        );
        if (r.underline) out.push(<line key={`u${li}-${ri}`} x1={r2(CARD_PAD + r.x)} x2={r2(CARD_PAD + r.x + r.width)} y1={r2(by + 2)} y2={r2(by + 2)} stroke={color} strokeWidth={0.9} />);
      }
      if (lineDone && line.runs.length) {
        const a = line.runs[0]!;
        const b = line.runs[line.runs.length - 1]!;
        out.push(<line key={`s${li}`} x1={r2(CARD_PAD + a.x)} x2={r2(CARD_PAD + b.x + b.width)} y1={r2(by - size * 0.32)} y2={r2(by - size * 0.32)} stroke={muted} strokeWidth={1} />);
      }
    });
  const f = g.footer;
  if (f.flag && el.priority) out.push(<FlagIcon key="fl" x={f.flag.x + 2} y={f.flag.y + 3} size={FLAG} color={roles(strip ?? 'red', theme).stroke} />);
  if (f.due && el.due) {
    out.push(<Icon key="cal" name="calendar" x={f.due.x + 2} y={f.due.y + 2} size={15} color={muted} />);
    out.push(<TextLines key="due" text={formatDate(el.due)} x={f.due.x + 22} y={f.due.y + 2} w={90} font="inter" size={12} weight={400} color={muted} maxLines={1} />);
  }
  if (f.progress) {
    const complete = prog.done === prog.total;
    const bg = complete ? PALETTE[theme].green.fill : 'none';
    const col = complete ? PALETTE[theme].green.text : muted;
    const label = `${prog.done}/${prog.total}`;
    const x = f.progress.x + 4;
    out.push(<rect key="pb" x={r2(f.progress.x)} y={f.progress.y} width={r2(f.progress.w)} height={20} rx={6} fill={bg} />);
    out.push(<Icon key="pi" name="check" x={x} y={f.progress.y + 3} size={14} color={col} />);
    out.push(<TextLines key="pt" text={label} x={x + 18} y={f.progress.y + 2} w={f.progress.w - 26} font="inter" size={12} weight={500} color={col} maxLines={1} />);
  }
  if (f.avatar && el.assignee) {
    // People stay neutral grey: colour on a card means priority or the user's own choice.
    const cx = f.avatar.x + AVATAR_R;
    const cy = f.avatar.y + AVATAR_R;
    out.push(<circle key="av" cx={r2(cx)} cy={r2(cy)} r={AVATAR_R} fill={roles('gray', theme).stroke} />);
    out.push(<TextLines key="avt" text={initials(el.assignee)} x={cx - AVATAR_R} y={cy - 7.5} w={2 * AVATAR_R} font="inter" size={10.5} weight={700} color={light ? '#FFFFFF' : '#0B1220'} align="center" maxLines={1} />);
  }
  return <>{out}</>;
}

/** Lucide "flag", filled lightly so it reads at 14 px. */
function FlagIcon({ x, y, size, color }: { x: number; y: number; size: number; color: string }) {
  const s = size / 24;
  return (
    <g transform={`translate(${r2(x)} ${r2(y)}) scale(${r2(s)})`}>
      <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" fill={color} fillOpacity={0.25} stroke={color} strokeWidth={2} strokeLinejoin="round" />
      <path d="M4 22V15" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </g>
  );
}

function checkedItems(body: RichDoc | undefined): Set<string> {
  const s = new Set<string>();
  (body ?? []).forEach((b, bi) => {
    if (b.type === 'todo') b.items.forEach((it, ii) => it.checked && s.add(`${bi}-${ii}`));
  });
  return s;
}

/** Wrapped continuation lines of a checked checklist item are struck through too. */
function isContinuationOfChecked(g: CardGeometry, li: number, body: RichDoc | undefined): boolean {
  for (let k = li - 1; k >= 0; k--) {
    const m = g.body.lines[k]!.marker;
    if (m) return m.kind === 'check' && checkedItems(body).has(`${m.block}-${m.item}`);
  }
  return false;
}

/** Positions (card-local) of the checklist boxes, for click-to-toggle on the canvas. */
export function checkboxHits(el: ShapeElement): { x: number; y: number; block: number; item: number }[] {
  const g = cardLayout(el);
  return g.body.lines
    .filter((l) => l.marker?.kind === 'check')
    .map((l) => ({ x: CARD_PAD - 3, y: g.bodyY + l.y + (g.body.lineHeight - 14) / 2 - 3, block: l.marker!.block, item: l.marker!.item }));
}

// ---- Columns ----

export const COLUMN_HEADER = 48;
export const COLUMN_PAD = 12;
export const COLUMN_GAP = 10;
export const COLUMN_FOOTER = 48;

export function renderColumn(el: ShapeElement, theme: ThemeName, count: number, hideText?: boolean): ReactNode {
  const light = theme === 'light';
  const bg = light ? '#EEF0F3' : '#252C39';
  const text = light ? '#262B35' : '#E6E9EF';
  const muted = light ? '#6B7280' : '#9AA3B2';
  const accent = roles(el.style.color, theme).stroke;
  const tw = layoutText(el.text || ' ', { font: el.style.font, size: 14, weight: 700 }, el.w - 80).width;
  const countText = String(count);
  return (
    <>
      <rect x={0} y={0} width={r2(el.w)} height={r2(el.h)} rx={10} fill={bg} />
      {el.style.color !== 'gray' && <rect x={COLUMN_PAD} y={14} width={4} height={20} rx={2} fill={accent} />}
      {!hideText && <TextLines text={el.text} x={COLUMN_PAD + (el.style.color !== 'gray' ? 12 : 2)} y={(COLUMN_HEADER - 14 * LINE_HEIGHT) / 2} w={el.w - 80} font={el.style.font} size={14} weight={700} color={text} maxLines={1} />}
      <rect x={r2(COLUMN_PAD + (el.style.color !== 'gray' ? 12 : 2) + Math.min(tw, el.w - 80) + 8)} y={14} width={r2(layoutText(countText, { font: 'inter', size: 12, weight: 500 }, 99).width + 14)} height={20} rx={10} fill={light ? '#DDE1E7' : '#343D4D'} />
      <TextLines text={countText} x={COLUMN_PAD + (el.style.color !== 'gray' ? 12 : 2) + Math.min(tw, el.w - 80) + 8} y={16.5} w={layoutText(countText, { font: 'inter', size: 12, weight: 500 }, 99).width + 14} font="inter" size={12} weight={500} color={muted} align="center" maxLines={1} />
    </>
  );
}
