/**
 * Wireframe components (SPEC 4.2): lo-fi, gray tones with one accent color. Geometry is computed in pixels from
 * the current size, so corners, paddings and text positions never stretch when resized (9-slice behaviour).
 * States: selected (checked / active / on), disabled (faded), error (red).
 */
import type { ReactNode } from 'react';
import { CARD_IMAGE_RATIO, wfTextBox } from './outline';
import { initials, TextLines } from './special';
import { items, type WfIcon } from '../model/wireframe';
import type { ShapeElement } from '../model/types';
import { readableOn } from '../style/color';
import { PALETTE, type ThemeName } from '../style/palette';
import { roles } from '../style/resolve';
import { layoutText, LINE_HEIGHT } from '../text/layout';
import type { FontKey, FontWeight } from '../text/fonts';
import { t } from '../i18n';

export interface WfPalette {
  line: string;
  lineStrong: string;
  fill: string;
  fillAlt: string;
  text: string;
  muted: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  error: string;
  errorSoft: string;
  success: string;
  successSoft: string;
}

export function wfPalette(theme: ThemeName, el: ShapeElement): WfPalette {
  const r = roles(el.style.color, theme);
  const light = theme === 'light';
  return {
    line: light ? '#CDD1D8' : '#465063',
    lineStrong: light ? '#9AA1AC' : '#6B7488',
    fill: light ? '#FFFFFF' : '#222936',
    fillAlt: light ? '#F1F2F4' : '#2C3443',
    text: light ? '#2B303A' : '#E3E7EE',
    muted: light ? '#6B7280' : '#9AA3B2',
    accent: r.stroke,
    accentSoft: r.bg,
    onAccent: readableOn(r.stroke, '#FFFFFF', '#0B1220'),
    error: PALETTE[theme].red.stroke,
    errorSoft: PALETTE[theme].red.bg,
    success: PALETTE[theme].green.stroke,
    successSoft: PALETTE[theme].green.bg,
  };
}

const r2 = (n: number) => Math.round(n * 100) / 100;

interface Ctx {
  el: ShapeElement;
  p: WfPalette;
  font: FontKey;
  size: number;
  weight: FontWeight;
  hideText?: boolean;
}

function textW(text: string, c: Ctx, size = c.size, weight: FontWeight = c.weight): number {
  return layoutText(text || ' ', { font: c.font, size, weight }, 10000).width;
}

/** One centred line of text inside a band of height h starting at y. */
function Line({ c, text, x, y, h, w, color, size = c.size, weight = c.weight, align = 'left' }: { c: Ctx; text: string; x: number; y: number; h: number; w: number; color: string; size?: number; weight?: FontWeight; align?: 'left' | 'center' | 'right' }) {
  if (c.hideText || !text) return null;
  return <TextLines text={text} x={x} y={y + (h - size * LINE_HEIGHT) / 2} w={w} font={c.font} size={size} weight={weight} color={color} align={align} maxLines={1} />;
}

/** Simple 24×24 stroke icons (lo-fi, no external assets). */
export function Icon({ name, x, y, size, color }: { name: WfIcon | string; x: number; y: number; size: number; color: string }) {
  const s = size / 24;
  const st = { fill: 'none', stroke: color, strokeWidth: 2 / s > 3 ? 2 : 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const d: Record<string, ReactNode> = {
    star: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" {...st} />,
    home: <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" {...st} />,
    user: (
      <>
        <circle cx="12" cy="8" r="4" {...st} />
        <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" {...st} />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="6" {...st} />
        <path d="M20 20l-4.5-4.5" {...st} />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" {...st} />
        <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" {...st} />
      </>
    ),
    bell: <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4" {...st} />,
    mail: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" {...st} />
        <path d="M3 7l9 6 9-6" {...st} />
      </>
    ),
    heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" {...st} />,
    menu: <path d="M4 7h16M4 12h16M4 17h16" {...st} />,
    plus: <path d="M12 5v14M5 12h14" {...st} />,
    check: <path d="M5 12.5l4.5 4.5L19 7" {...st} />,
    close: <path d="M6 6l12 12M18 6L6 18" {...st} />,
    calendar: (
      <>
        <rect x="4" y="5" width="16" height="15" rx="2" {...st} />
        <path d="M4 10h16M9 3v4M15 3v4" {...st} />
      </>
    ),
    chevron: <path d="M7 10l5 5 5-5" {...st} />,
    info: (
      <>
        <circle cx="12" cy="12" r="9" {...st} />
        <path d="M12 11v6M12 7.5v.5" {...st} />
      </>
    ),
    alert: (
      <>
        <circle cx="12" cy="12" r="9" {...st} />
        <path d="M12 7v6M12 16.5v.5" {...st} />
      </>
    ),
  };
  return <g transform={`translate(${r2(x)} ${r2(y)}) scale(${r2(s)})`}>{d[name] ?? d.star}</g>;
}

function Box({ w, h, r, fill, stroke, sw = 1.25 }: { w: number; h: number; r: number; fill: string; stroke?: string; sw?: number }) {
  return <rect x={0} y={0} width={r2(w)} height={r2(h)} rx={r} fill={fill} stroke={stroke ?? 'none'} strokeWidth={stroke ? sw : undefined} />;
}

/** Field border by state: error red, selected = focused accent. */
function fieldStroke(el: ShapeElement, p: WfPalette) {
  if (el.state === 'error') return { stroke: p.error, sw: 1.5 };
  if (el.state === 'selected') return { stroke: p.accent, sw: 2 };
  return { stroke: p.lineStrong, sw: 1.25 };
}

function renderComponent(c: Ctx): ReactNode {
  const { el, p } = c;
  const { w, h } = el;
  const list = items(el.text);
  const active = el.value ?? 0;
  const on = el.state === 'selected';
  switch (el.component) {
    case 'button': {
      const v = el.variant ?? 'primary';
      const err = el.state === 'error';
      const fill = v === 'primary' ? (err ? p.error : p.accent) : v === 'secondary' ? p.fill : 'none';
      const color = v === 'primary' ? (err ? readableOn(p.error) : p.onAccent) : err ? p.error : v === 'link' ? p.accent : p.text;
      return (
        <>
          {v !== 'link' && <Box w={w} h={h} r={6} fill={fill} stroke={v === 'secondary' ? (err ? p.error : p.lineStrong) : undefined} />}
          <Line c={c} text={el.text} x={10} y={0} w={w - 20} h={h} color={color} weight={500} align="center" />
          {v === 'link' && !c.hideText && (() => {
            const tw = Math.min(w - 20, textW(el.text, c, c.size, 500));
            const y = h / 2 + c.size * 0.62;
            return <line x1={r2((w - tw) / 2)} x2={r2((w + tw) / 2)} y1={r2(y)} y2={r2(y)} stroke={color} strokeWidth={1} />;
          })()}
        </>
      );
    }
    case 'input':
    case 'search':
    case 'dropdown':
    case 'datepicker': {
      const fs = fieldStroke(el, p);
      const tb = wfTextBox(el.component, w, h);
      return (
        <>
          <Box w={w} h={h} r={6} fill={p.fill} stroke={fs.stroke} sw={fs.sw} />
          {el.component === 'search' && <Icon name="search" x={12} y={(h - 16) / 2} size={16} color={p.muted} />}
          {el.component === 'dropdown' && <Icon name="chevron" x={w - 30} y={(h - 16) / 2} size={16} color={p.muted} />}
          {el.component === 'datepicker' && <Icon name="calendar" x={w - 32} y={(h - 18) / 2} size={18} color={p.muted} />}
          <Line c={c} text={el.text} x={tb.x} y={0} w={tb.w} h={h} color={el.component === 'dropdown' || el.component === 'datepicker' ? p.text : p.muted} />
        </>
      );
    }
    case 'textarea': {
      const fs = fieldStroke(el, p);
      const tb = wfTextBox('textarea', w, h);
      return (
        <>
          <Box w={w} h={h} r={6} fill={p.fill} stroke={fs.stroke} sw={fs.sw} />
          {!c.hideText && <TextLines text={el.text} x={tb.x} y={tb.y} w={tb.w} font={c.font} size={c.size} weight={c.weight} color={p.muted} maxLines={Math.max(1, Math.floor(tb.h / (c.size * LINE_HEIGHT)))} />}
          <path d={`M${r2(w - 12)} ${r2(h - 5)} L${r2(w - 5)} ${r2(h - 12)} M${r2(w - 8)} ${r2(h - 5)} L${r2(w - 5)} ${r2(h - 8)}`} stroke={p.lineStrong} strokeWidth={1} />
        </>
      );
    }
    case 'checkbox':
    case 'radio': {
      const s = 16;
      const y = (h - s) / 2;
      const col = el.state === 'error' ? p.error : on ? p.accent : p.lineStrong;
      return (
        <>
          {el.component === 'checkbox' ? (
            <rect x={0} y={r2(y)} width={s} height={s} rx={4} fill={on ? p.accent : p.fill} stroke={col} strokeWidth={1.5} />
          ) : (
            <circle cx={s / 2} cy={r2(h / 2)} r={s / 2} fill={p.fill} stroke={col} strokeWidth={1.5} />
          )}
          {on && el.component === 'checkbox' && <path d={`M3.5 ${r2(y + 8.5)} l3 3 l6 -6.5`} fill="none" stroke={p.onAccent} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />}
          {on && el.component === 'radio' && <circle cx={s / 2} cy={r2(h / 2)} r={4} fill={p.accent} />}
          <Line c={c} text={el.text} x={28} y={0} w={w - 28} h={h} color={el.state === 'error' ? p.error : p.text} />
        </>
      );
    }
    case 'toggle': {
      const tw = 36;
      const th = 20;
      const y = (h - th) / 2;
      return (
        <>
          <rect x={0} y={r2(y)} width={tw} height={th} rx={th / 2} fill={on ? p.accent : p.line} />
          <circle cx={on ? tw - th / 2 : th / 2} cy={r2(h / 2)} r={th / 2 - 3} fill="#FFFFFF" />
          <Line c={c} text={el.text} x={48} y={0} w={w - 48} h={h} color={p.text} />
        </>
      );
    }
    case 'slider': {
      const v = Math.max(0, Math.min(100, el.value ?? 0)) / 100;
      const x = 8 + (w - 16) * v;
      return (
        <>
          <rect x={0} y={r2(h / 2 - 2)} width={r2(w)} height={4} rx={2} fill={p.line} />
          <rect x={0} y={r2(h / 2 - 2)} width={r2(x)} height={4} rx={2} fill={p.accent} />
          <circle cx={r2(x)} cy={r2(h / 2)} r={8} fill={p.fill} stroke={p.accent} strokeWidth={2} />
        </>
      );
    }
    case 'progress': {
      const v = Math.max(0, Math.min(100, el.value ?? 0)) / 100;
      const bh = Math.min(h, 8);
      const y = (h - bh) / 2;
      return (
        <>
          <rect x={0} y={r2(y)} width={r2(w)} height={r2(bh)} rx={bh / 2} fill={p.line} />
          <rect x={0} y={r2(y)} width={r2(Math.max(bh, w * v))} height={r2(bh)} rx={bh / 2} fill={el.state === 'error' ? p.error : p.accent} />
        </>
      );
    }
    case 'heading':
    case 'paragraph':
      return c.hideText ? null : <TextLines text={el.text} x={0} y={0} w={w} font={c.font} size={c.size} weight={c.weight} color={el.component === 'paragraph' ? p.muted : p.text} align={el.style.align} />;
    case 'list': {
      if (c.hideText) return null;
      let y = 0;
      return (
        <>
          {list.map((it, i) => {
            const lh = layoutText(it || ' ', { font: c.font, size: c.size, weight: c.weight }, w - 18).height;
            const node = (
              <g key={i}>
                <circle cx={5} cy={r2(y + (c.size * LINE_HEIGHT) / 2)} r={2.5} fill={p.muted} />
                <TextLines text={it} x={18} y={y} w={w - 18} font={c.font} size={c.size} weight={c.weight} color={p.text} />
              </g>
            );
            y += lh + 4;
            return node;
          })}
        </>
      );
    }
    case 'image':
      return (
        <>
          <Box w={w} h={h} r={6} fill={p.fillAlt} stroke={p.lineStrong} />
          <path d={`M0 0 L${r2(w)} ${r2(h)} M${r2(w)} 0 L0 ${r2(h)}`} stroke={p.lineStrong} strokeWidth={1} />
        </>
      );
    case 'avatar': {
      const r = Math.min(w, h) / 2;
      return (
        <>
          <circle cx={r2(w / 2)} cy={r2(h / 2)} r={r2(r)} fill={p.fillAlt} stroke={on ? p.accent : p.lineStrong} strokeWidth={on ? 2 : 1.25} />
          {el.text ? (
            <Line c={c} text={initials(el.text)} x={0} y={0} w={w} h={h} color={p.muted} size={Math.max(10, Math.round(r * 0.7))} weight={700} align="center" />
          ) : (
            <Icon name="user" x={w / 2 - r * 0.6} y={h / 2 - r * 0.6} size={r * 1.2} color={p.muted} />
          )}
        </>
      );
    }
    case 'icon': {
      const s = Math.min(w, h);
      return <Icon name={el.text.trim() || 'star'} x={(w - s) / 2} y={(h - s) / 2} size={s} color={on ? p.accent : p.text} />;
    }
    case 'badge': {
      const err = el.state === 'error';
      return (
        <>
          <Box w={w} h={h} r={h / 2} fill={err ? p.errorSoft : on ? p.accent : p.accentSoft} />
          <Line c={c} text={el.text} x={8} y={0} w={w - 16} h={h} color={err ? p.error : on ? p.onAccent : p.accent} size={Math.min(c.size, 12)} weight={500} align="center" />
        </>
      );
    }
    case 'tooltip': {
      const bh = h - 8;
      return (
        <>
          <path d={`M6 0 H${r2(w - 6)} A6 6 0 0 1 ${r2(w)} 6 V${r2(bh - 6)} A6 6 0 0 1 ${r2(w - 6)} ${r2(bh)} H${r2(w / 2 + 7)} L${r2(w / 2)} ${r2(h)} L${r2(w / 2 - 7)} ${r2(bh)} H6 A6 6 0 0 1 0 ${r2(bh - 6)} V6 A6 6 0 0 1 6 0 Z`} fill={p.text} />
          <Line c={c} text={el.text} x={10} y={0} w={w - 20} h={bh} color={p.fill} size={Math.min(c.size, 13)} align="center" />
        </>
      );
    }
    case 'alert': {
      const tone = el.state === 'error' ? { fg: p.error, bg: p.errorSoft, icon: 'alert' } : on ? { fg: p.success, bg: p.successSoft, icon: 'check' } : { fg: p.accent, bg: p.accentSoft, icon: 'info' };
      return (
        <>
          <Box w={w} h={h} r={8} fill={tone.bg} stroke={tone.fg} sw={1} />
          <rect x={0} y={0} width={4} height={r2(h)} rx={2} fill={tone.fg} />
          <Icon name={tone.icon} x={16} y={(h - 20) / 2} size={20} color={tone.fg} />
          {!c.hideText && <TextLines text={el.text} x={48} y={Math.max(6, (h - layoutText(el.text, { font: c.font, size: c.size, weight: c.weight }, w - 64).height) / 2)} w={w - 64} font={c.font} size={c.size} weight={c.weight} color={p.text} maxLines={3} />}
        </>
      );
    }
    case 'card': {
      const img = Math.round(h * CARD_IMAGE_RATIO);
      const [title = '', ...rest] = list;
      return (
        <>
          <rect x={0} y={2} width={r2(w)} height={r2(h)} rx={8} fill="#000000" fillOpacity={0.05} />
          <Box w={w} h={h} r={8} fill={p.fill} stroke={on ? p.accent : p.line} sw={on ? 2 : 1.25} />
          <path d={`M0 8 A8 8 0 0 1 8 0 H${r2(w - 8)} A8 8 0 0 1 ${r2(w)} 8 V${img} H0 Z`} fill={p.fillAlt} />
          <path d={`M0 0 L${r2(w)} ${img} M${r2(w)} 0 L0 ${img}`} stroke={p.line} strokeWidth={1} />
          <line x1={0} x2={r2(w)} y1={img} y2={img} stroke={p.line} strokeWidth={1} />
          {!c.hideText && (
            <>
              <TextLines text={title} x={16} y={img + 12} w={w - 32} font={c.font} size={c.size + 2} weight={700} color={p.text} maxLines={1} />
              <TextLines text={rest.join(' ')} x={16} y={img + 16 + (c.size + 2) * LINE_HEIGHT} w={w - 32} font={c.font} size={c.size - 1} weight={400} color={p.muted} maxLines={Math.max(1, Math.floor((h - img - 40 - (c.size + 2) * LINE_HEIGHT) / ((c.size - 1) * LINE_HEIGHT)))} />
            </>
          )}
        </>
      );
    }
    case 'modal': {
      const [title = '', ...rest] = list;
      const bw = 96;
      return (
        <>
          <rect x={0} y={4} width={r2(w)} height={r2(h)} rx={10} fill="#000000" fillOpacity={0.08} />
          <Box w={w} h={h} r={10} fill={p.fill} stroke={p.line} />
          <Icon name="close" x={w - 32} y={16} size={16} color={p.muted} />
          {!c.hideText && (
            <>
              <TextLines text={title} x={20} y={14} w={w - 64} font={c.font} size={c.size + 3} weight={700} color={p.text} maxLines={1} />
              <TextLines text={rest.join('\n')} x={20} y={22 + (c.size + 3) * LINE_HEIGHT} w={w - 40} font={c.font} size={c.size} weight={400} color={p.muted} maxLines={Math.max(1, Math.floor((h - 100) / (c.size * LINE_HEIGHT)))} />
            </>
          )}
          <g transform={`translate(${r2(w - 2 * bw - 28)} ${r2(h - 52)})`}>
            <Box w={bw} h={36} r={6} fill={p.fill} stroke={p.lineStrong} />
            <Line c={c} text={t('wf.cancel')} x={0} y={0} w={bw} h={36} color={p.text} weight={500} align="center" />
          </g>
          <g transform={`translate(${r2(w - bw - 20)} ${r2(h - 52)})`}>
            <Box w={bw} h={36} r={6} fill={p.accent} />
            <Line c={c} text={t('wf.ok')} x={0} y={0} w={bw} h={36} color={p.onAccent} weight={500} align="center" />
          </g>
        </>
      );
    }
    case 'navbar': {
      const [brand = '', ...links] = list;
      let x = w - 20;
      const placed = links
        .map((l, i) => ({ l, i, tw: textW(l, c) }))
        .reverse()
        .map((it) => {
          x -= it.tw;
          const at = x;
          x -= 28;
          return { ...it, at };
        });
      return (
        <>
          <Box w={w} h={h} r={0} fill={p.fill} />
          <line x1={0} x2={r2(w)} y1={r2(h - 0.5)} y2={r2(h - 0.5)} stroke={p.line} strokeWidth={1} />
          <rect x={16} y={r2(h / 2 - 10)} width={20} height={20} rx={5} fill={p.accent} />
          <Line c={c} text={brand} x={44} y={0} w={Math.max(40, w / 3)} h={h} color={p.text} weight={700} />
          {placed.map((it) =>
            it.at < 44 + textW(brand, c, c.size, 700) + 16 ? null : (
              <g key={it.i}>
                <Line c={c} text={it.l} x={it.at} y={0} w={it.tw + 2} h={h} color={it.i === active ? p.accent : p.muted} weight={it.i === active ? 500 : 400} />
                {it.i === active && <rect x={r2(it.at)} y={r2(h - 3)} width={r2(it.tw)} height={2} rx={1} fill={p.accent} />}
              </g>
            ),
          )}
        </>
      );
    }
    case 'sidebar': {
      const row = 40;
      return (
        <>
          <Box w={w} h={h} r={0} fill={p.fillAlt} />
          <line x1={r2(w - 0.5)} x2={r2(w - 0.5)} y1={0} y2={r2(h)} stroke={p.line} strokeWidth={1} />
          {list.map((it, i) => {
            const y = 12 + i * row;
            if (y + row > h) return null;
            const act = i === active;
            return (
              <g key={i}>
                {act && <rect x={8} y={y} width={r2(w - 16)} height={row - 4} rx={6} fill={p.accentSoft} />}
                <rect x={20} y={r2(y + (row - 4) / 2 - 6)} width={12} height={12} rx={3} fill={act ? p.accent : p.lineStrong} />
                <Line c={c} text={it} x={42} y={y} w={w - 58} h={row - 4} color={act ? p.accent : p.text} weight={act ? 500 : 400} />
              </g>
            );
          })}
        </>
      );
    }
    case 'tabs': {
      let x = 0;
      return (
        <>
          <line x1={0} x2={r2(w)} y1={r2(h - 0.5)} y2={r2(h - 0.5)} stroke={p.line} strokeWidth={1} />
          {list.map((it, i) => {
            const tw = textW(it, c) + 32;
            const at = x;
            x += tw;
            if (at + tw > w + 1) return null;
            const act = i === active;
            return (
              <g key={i}>
                <Line c={c} text={it} x={at} y={0} w={tw} h={h} color={act ? p.accent : p.muted} weight={act ? 500 : 400} align="center" />
                {act && <rect x={r2(at + 8)} y={r2(h - 2)} width={r2(tw - 16)} height={2} rx={1} fill={p.accent} />}
              </g>
            );
          })}
        </>
      );
    }
    case 'breadcrumb': {
      let x = 0;
      const out: ReactNode[] = [];
      list.forEach((it, i) => {
        const last = i === list.length - 1;
        const tw = textW(it, c, c.size, last ? 500 : 400);
        out.push(<Line key={`t${i}`} c={c} text={it} x={x} y={0} w={tw + 2} h={h} color={last ? p.text : p.accent} weight={last ? 500 : 400} />);
        x += tw + 8;
        if (!last) {
          out.push(<path key={`s${i}`} d={`M${r2(x)} ${r2(h / 2 - 4)} l4 4 l-4 4`} fill="none" stroke={p.muted} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />);
          x += 14;
        }
      });
      return <>{out}</>;
    }
    case 'pagination': {
      const s = Math.min(32, h);
      const all = ['‹', ...list, '›'];
      return (
        <>
          {all.map((it, i) => {
            const x = i * (s + 6);
            if (x + s > w + 1) return null;
            const act = i - 1 === active;
            return (
              <g key={i} transform={`translate(${r2(x)} ${r2((h - s) / 2)})`}>
                <Box w={s} h={s} r={6} fill={act ? p.accent : p.fill} stroke={act ? undefined : p.line} />
                <Line c={c} text={it} x={0} y={0} w={s} h={s} color={act ? p.onAccent : p.text} align="center" weight={act ? 500 : 400} />
              </g>
            );
          })}
        </>
      );
    }
    case 'menu': {
      const row = 36;
      return (
        <>
          <rect x={0} y={3} width={r2(w)} height={r2(h)} rx={8} fill="#000000" fillOpacity={0.07} />
          <Box w={w} h={h} r={8} fill={p.fill} stroke={p.line} />
          {list.map((it, i) => {
            const y = 6 + i * row;
            if (y + row > h) return null;
            return (
              <g key={i}>
                {i === active && <rect x={4} y={y} width={r2(w - 8)} height={row} rx={6} fill={p.fillAlt} />}
                <Line c={c} text={it} x={16} y={y} w={w - 32} h={row} color={el.state === 'error' && i === list.length - 1 ? p.error : p.text} />
              </g>
            );
          })}
        </>
      );
    }
    default:
      return <Box w={w} h={h} r={6} fill={p.fillAlt} stroke={p.line} />;
  }
}

/** A wireframe component (shape 'wf'). */
export function renderWireframe(el: ShapeElement, theme: ThemeName, hideText?: boolean): ReactNode {
  const p = wfPalette(theme, el);
  const c: Ctx = { el, p, font: el.style.font, size: el.style.fontSize, weight: el.style.fontWeight, hideText };
  const body = renderComponent(c);
  return el.state === 'disabled' ? <g opacity={0.45}>{body}</g> : body;
}

/** Device frames: browser window, phone, tablet (containers). */
export function renderDevice(el: ShapeElement, theme: ThemeName, hideText?: boolean): ReactNode {
  const p = wfPalette(theme, el);
  const { w, h } = el;
  const c: Ctx = { el, p, font: el.style.font, size: 12, weight: 400, hideText };
  if (el.shape === 'wfBrowser') {
    return (
      <>
        <rect x={0} y={3} width={r2(w)} height={r2(h)} rx={8} fill="#000000" fillOpacity={0.06} />
        <Box w={w} h={h} r={8} fill={p.fill} stroke={p.lineStrong} />
        <path d={`M0 8 A8 8 0 0 1 8 0 H${r2(w - 8)} A8 8 0 0 1 ${r2(w)} 8 V40 H0 Z`} fill={p.fillAlt} />
        <line x1={0} x2={r2(w)} y1={40} y2={40} stroke={p.line} strokeWidth={1} />
        {[18, 34, 50].map((x) => (
          <circle key={x} cx={x} cy={20} r={5} fill={p.lineStrong} />
        ))}
        <rect x={96} y={8} width={r2(Math.max(40, w - 192))} height={24} rx={12} fill={p.fill} stroke={p.line} strokeWidth={1} />
        <Line c={c} text={el.text} x={110} y={8} w={Math.max(20, w - 220)} h={24} color={p.muted} />
      </>
    );
  }
  if (el.shape === 'wfPhone') {
    const r = Math.min(40, w / 6);
    return (
      <>
        <rect x={0} y={3} width={r2(w)} height={r2(h)} rx={r} fill="#000000" fillOpacity={0.06} />
        <Box w={w} h={h} r={r} fill={p.fill} stroke={p.lineStrong} sw={2.5} />
        <rect x={r2(w / 2 - 44)} y={10} width={88} height={22} rx={11} fill={p.lineStrong} />
        <Line c={c} text={el.text} x={28} y={10} w={64} h={22} color={p.text} weight={700} />
        <rect x={r2(w - 52)} y={16} width={22} height={11} rx={3} fill="none" stroke={p.text} strokeWidth={1.25} />
        <rect x={r2(w - 50)} y={18} width={14} height={7} rx={1.5} fill={p.text} />
        <rect x={r2(w / 2 - 60)} y={r2(h - 14)} width={120} height={5} rx={2.5} fill={p.lineStrong} />
      </>
    );
  }
  const r = Math.min(28, w / 12);
  return (
    <>
      <rect x={0} y={3} width={r2(w)} height={r2(h)} rx={r} fill="#000000" fillOpacity={0.06} />
      <Box w={w} h={h} r={r} fill={p.fill} stroke={p.lineStrong} sw={2.5} />
      <circle cx={r2(w / 2)} cy={14} r={4} fill={p.lineStrong} />
    </>
  );
}
