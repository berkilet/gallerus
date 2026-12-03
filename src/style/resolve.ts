/** Resolves an element's palette references into concrete colors for a theme. */
import type { ColorRef, Element, ElementStyle } from '../model/types';
import { contrast, mix, readableOn } from './color';
import { autoTextColor, HUES, PALETTE, type FillStyle, type Hue, type HueColors, type ThemeName } from './palette';
import { tokens } from './tokens';

export interface ResolvedColors {
  fill: string;
  stroke: string;
  text: string;
}

export function isHue(c: ColorRef): c is Hue {
  return (HUES as readonly string[]).includes(c);
}

/** Palette roles for a custom hex color, derived so it behaves like a hue family. */
export function customRoles(hex: string, theme: ThemeName): HueColors {
  if (theme === 'light') {
    const bg = mix(hex, '#ffffff', 0.86);
    const text = contrast(mix(hex, '#000000', 0.6), bg) >= 4.5 ? mix(hex, '#000000', 0.6) : '#111827';
    return { bg, fill: mix(hex, '#ffffff', 0.65), stroke: hex, text };
  }
  const base = tokens.dark.canvasBg;
  const bg = mix(hex, base, 0.75);
  const text = contrast(mix(hex, '#ffffff', 0.8), bg) >= 4.5 ? mix(hex, '#ffffff', 0.8) : '#F3F4F6';
  return { bg, fill: mix(hex, base, 0.55), stroke: hex, text };
}

export function roles(color: ColorRef, theme: ThemeName): HueColors {
  return isHue(color) ? PALETTE[theme][color] : customRoles(color, theme);
}

/** Single color for a ColorRef used as text. */
export function textColorOf(color: ColorRef, theme: ThemeName): string {
  return roles(color, theme).text;
}

export function resolveColors(el: Pick<Element, 'type'> & { style: ElementStyle; shape?: string }, theme: ThemeName): ResolvedColors {
  const s = el.style;
  const r = roles(s.color, theme);
  const canvas = tokens[theme].canvasBg;
  const fillStyle: FillStyle = el.type === 'text' ? 'transparent' : s.fill;
  let fill = 'none';
  let stroke = 'none';
  switch (fillStyle) {
    case 'tint':
      fill = el.shape === 'sticky' ? r.fill : r.bg;
      stroke = el.shape === 'sticky' ? 'none' : r.stroke;
      break;
    case 'solid':
      fill = r.stroke;
      stroke = r.stroke;
      break;
    case 'outline':
      stroke = r.stroke;
      break;
    case 'transparent':
      break;
  }
  let text: string;
  if (s.textColor) text = textColorOf(s.textColor, theme);
  else if (isHue(s.color)) text = autoTextColor(s.color, fillStyle, theme, canvas);
  else if (fillStyle === 'solid') text = readableOn(r.stroke, '#FFFFFF', '#111827');
  else text = fillStyle === 'tint' ? r.text : contrast(r.text, canvas) >= 4.5 ? r.text : readableOn(canvas);
  if (el.type === 'text' && !s.textColor && s.color === 'gray') text = tokens[theme].text;
  return { fill, stroke, text };
}
