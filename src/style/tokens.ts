/**
 * SINGLE SOURCE OF TRUTH for all UI-chrome design values (SPEC 2.2, 6.3).
 * - `tokens.json` is generated from this file (`npm run tokens`).
 * - A host launcher integration only needs to map its own colors onto these values.
 * The diagram palette (palette.ts) is intentionally independent from this file.
 */

export interface ChromeColors {
  /** App window background behind everything. */
  appBg: string;
  /** Panels, module bar, popovers. */
  surface: string;
  /** Hover / subtle fills on surfaces. */
  surfaceHover: string;
  /** Pressed / active fills. */
  surfaceActive: string;
  /** Hairline borders. */
  border: string;
  /** Stronger borders (inputs, focus-less outlines). */
  borderStrong: string;
  text: string;
  textMuted: string;
  textOnAccent: string;
  /** The single, app-wide selection / primary color. */
  accent: string;
  accentHover: string;
  /** Soft tint of the accent (selected rows, selection rectangle fill). */
  accentSoft: string;
  danger: string;
  /** Infinite canvas background. */
  canvasBg: string;
  /** Canvas dot-grid dots. */
  canvasDot: string;
  /** Module bar (top band) background. */
  barBg: string;
  barText: string;
  barBorder: string;
  /** Very light shadow color. */
  shadow: string;
  /** Smart alignment guides and equal-gap markers. */
  guide: string;
}

export const tokens = {
  light: {
    appBg: '#F6F5F2',
    surface: '#FFFFFF',
    surfaceHover: '#F1F0EC',
    surfaceActive: '#E8E6E0',
    border: '#E4E2DC',
    borderStrong: '#CFCCC4',
    text: '#1F2430',
    textMuted: '#667085',
    textOnAccent: '#FFFFFF',
    accent: '#2F6DB5',
    accentHover: '#285E9D',
    accentSoft: 'rgba(47, 109, 181, 0.12)',
    danger: '#B8433C',
    canvasBg: '#FAF9F6',
    canvasDot: '#D8D5CC',
    barBg: '#FFFFFF',
    barText: '#1F2430',
    barBorder: '#E4E2DC',
    shadow: 'rgba(16, 24, 40, 0.10)',
    guide: '#D6457E',
  } satisfies ChromeColors,
  dark: {
    appBg: '#171B24',
    surface: '#1F2430',
    surfaceHover: '#283040',
    surfaceActive: '#323B4D',
    border: '#2E3646',
    borderStrong: '#3D475B',
    text: '#E8EBF2',
    textMuted: '#9AA3B5',
    textOnAccent: '#0B1220',
    accent: '#7FB2EA',
    accentHover: '#9AC2EE',
    accentSoft: 'rgba(127, 178, 234, 0.16)',
    danger: '#F0908A',
    canvasBg: '#1A202C',
    canvasDot: '#2E3748',
    barBg: '#1F2430',
    barText: '#E8EBF2',
    barBorder: '#2E3646',
    shadow: 'rgba(0, 0, 0, 0.40)',
    guide: '#EE8DB8',
  } satisfies ChromeColors,
  font: {
    ui: "'Inter', system-ui, 'Segoe UI', sans-serif",
    serif: "'Source Serif 4', Georgia, serif",
    mono: "'JetBrains Mono', Consolas, monospace",
    hand: "'Caveat', 'Segoe Print', cursive",
    sizeSm: '12px',
    sizeMd: '13px',
    sizeLg: '15px',
  },
  /** 8px spacing system (SPEC 6.3). Values are px. */
  space: { unit: 8, xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
  radius: { sm: 4, md: 6, lg: 10, pill: 999 },
  size: { barHeight: 44, tabHeight: 34, control: 28, strokeWidth: 1.5 },
  motion: { fast: '120ms', normal: '180ms', ease: 'cubic-bezier(0.22, 1, 0.36, 1)' },
} as const;

export type ChromeTheme = keyof Pick<typeof tokens, 'light' | 'dark'>;

/** Converts camelCase to --kebab-case CSS variable names. */
export function cssVarName(key: string, prefix = 'tk'): string {
  return `--${prefix}-${key.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}`;
}

/** Returns the CSS custom properties for a theme (colors + theme independent values). */
export function cssVariables(theme: ChromeTheme): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [k, v] of Object.entries(tokens[theme])) vars[cssVarName(k)] = v;
  for (const [k, v] of Object.entries(tokens.font)) vars[cssVarName('font-' + k)] = v;
  for (const [k, v] of Object.entries(tokens.radius)) vars[cssVarName('radius-' + k)] = `${v}px`;
  for (const [k, v] of Object.entries(tokens.space)) vars[cssVarName('space-' + k)] = `${v}px`;
  for (const [k, v] of Object.entries(tokens.size)) vars[cssVarName('size-' + k)] = `${v}px`;
  for (const [k, v] of Object.entries(tokens.motion)) vars[cssVarName('motion-' + k)] = v;
  return vars;
}
