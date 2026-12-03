/**
 * Diagram palette (SPEC 6.1). Independent from the chrome tokens.
 * Ten hue families x four roles x two themes. Colors are soft and slightly desaturated.
 * Elements reference colors by token ("blue.fill"), never by hex, so themes swap automatically.
 */
import { contrast, readableOn } from './color';

export type ThemeName = 'light' | 'dark';
export const HUES = ['gray', 'blue', 'navy', 'purple', 'pink', 'red', 'orange', 'yellow', 'green', 'teal'] as const;
export type Hue = (typeof HUES)[number];
export const ROLES = ['bg', 'fill', 'stroke', 'text'] as const;
export type Role = (typeof ROLES)[number];
export type ColorToken = `${Hue}.${Role}`;
export type HueColors = Record<Role, string>;
export type Palette = Record<Hue, HueColors>;

const c = (bg: string, fill: string, stroke: string, text: string): HueColors => ({ bg, fill, stroke, text });

export const PALETTE: Record<ThemeName, Palette> = {
  light: {
    gray: c('#F3F4F6', '#E5E7EB', '#5B6472', '#1F2937'),
    blue: c('#E8F1FC', '#CFE2F8', '#2F6DB5', '#17365C'),
    navy: c('#E6EAF4', '#CBD3E8', '#34457A', '#141C3A'),
    purple: c('#F0EBFA', '#DED3F3', '#6B4FB0', '#2F1F57'),
    pink: c('#FBEAF1', '#F6CFE0', '#B53C74', '#561731'),
    red: c('#FCEBEA', '#F7D0CD', '#B8433C', '#561B17'),
    orange: c('#FDF0E3', '#FADDBC', '#A65F2B', '#55300A'),
    yellow: c('#FBF4D9', '#F3E8B5', '#7A672B', '#4A3A03'),
    green: c('#E8F5EC', '#CBE8D5', '#2F7D4F', '#14391F'),
    teal: c('#E5F4F4', '#C2E5E5', '#1F7A7A', '#0E3A3A'),
  },
  dark: {
    gray: c('#2A2F38', '#363C47', '#A3ABB8', '#ECEFF4'),
    blue: c('#1E2E45', '#27415F', '#7FB2EA', '#DCEAFB'),
    navy: c('#1F2540', '#2B3560', '#8E9CE0', '#E1E5FA'),
    purple: c('#2D2543', '#40335F', '#B49CEB', '#EBE3FB'),
    pink: c('#3E2132', '#5A2F47', '#EE8DB8', '#FBE3EE'),
    red: c('#402323', '#5C3030', '#F0908A', '#FBE2E0'),
    orange: c('#3F2B18', '#5A3E22', '#E6AA6E', '#FBEAD3'),
    yellow: c('#3B3315', '#54481F', '#E6CB5E', '#F9F0C8'),
    green: c('#1F3A2B', '#2B5039', '#7FCF9F', '#DDF3E5'),
    teal: c('#1B3A3C', '#265456', '#6FD0D0', '#D9F3F3'),
  },
};

/** Resolves "blue.fill" to a hex string for the given theme. Raw hex values pass through. */
export function resolveColor(token: string, theme: ThemeName): string {
  if (token.startsWith('#')) return token;
  const [hue, role] = token.split('.') as [Hue, Role];
  const entry = PALETTE[theme][hue]?.[role];
  if (!entry) throw new Error(`Unknown color token: ${token}`);
  return entry;
}

export type FillStyle = 'tint' | 'solid' | 'outline' | 'transparent';

/** Text color chosen automatically from the fill (SPEC 6.1). */
export function autoTextColor(hue: Hue, style: FillStyle, theme: ThemeName, canvasBg: string): string {
  const p = PALETTE[theme][hue];
  switch (style) {
    case 'tint':
      return p.text;
    case 'solid':
      return readableOn(p.stroke, '#FFFFFF', theme === 'light' ? '#111827' : '#0B1220');
    case 'outline':
    case 'transparent':
      return contrast(p.text, canvasBg) >= 4.5 ? p.text : readableOn(canvasBg);
  }
}
