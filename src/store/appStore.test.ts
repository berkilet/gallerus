import { describe, expect, it } from 'vitest';
import { pickInitialSettings } from './appStore';

describe('initial settings precedence', () => {
  it('defaults to system theme and Turkish', () => {
    expect(pickInitialSettings({}, {}, null)).toEqual({ theme: 'system', language: 'tr' });
  });
  it('uses the app own setting when no override is given', () => {
    expect(pickInitialSettings({}, { theme: 'dark' }, null).theme).toBe('dark');
  });
  it('external settings beat own settings', () => {
    expect(pickInitialSettings({}, { theme: 'dark' }, { theme: 'light' }).theme).toBe('light');
  });
  it('--theme beats everything', () => {
    expect(pickInitialSettings({ theme: 'dark' }, { theme: 'light' }, { theme: 'light' }).theme).toBe('dark');
  });
  it('ignores an invalid --theme', () => {
    expect(pickInitialSettings({ theme: 'neon' }, { theme: 'light' }, null).theme).toBe('light');
  });
});
