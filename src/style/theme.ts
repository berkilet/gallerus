import { cssVariables, type ChromeTheme } from './tokens';

export type ThemePref = 'light' | 'dark' | 'system';

export function isThemePref(v: unknown): v is ThemePref {
  return v === 'light' || v === 'dark' || v === 'system';
}

export function systemTheme(): ChromeTheme {
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function resolveTheme(pref: ThemePref): ChromeTheme {
  return pref === 'system' ? systemTheme() : pref;
}

/** Writes the token CSS variables onto :root and marks the active theme. */
export function applyTheme(theme: ChromeTheme, root: HTMLElement = document.documentElement): void {
  for (const [k, v] of Object.entries(cssVariables(theme))) root.style.setProperty(k, v);
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}
