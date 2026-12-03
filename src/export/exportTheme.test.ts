import { describe, expect, it } from 'vitest';
import { exportTheme } from './svg';

describe('export colours follow the background', () => {
  it('uses the light palette on white or transparent, whatever the app theme', () => {
    expect(exportTheme('white', 'dark')).toBe('light');
    expect(exportTheme('transparent', 'dark')).toBe('light');
  });
  it('keeps the app theme on "theme background"', () => {
    expect(exportTheme('theme', 'dark')).toBe('dark');
    expect(exportTheme('theme', 'light')).toBe('light');
  });
  it('picks by brightness for a custom colour', () => {
    expect(exportTheme('#101820', 'light')).toBe('dark');
    expect(exportTheme('#F5E6C8', 'dark')).toBe('light');
  });
});
