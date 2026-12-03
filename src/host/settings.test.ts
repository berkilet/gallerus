import { describe, expect, it } from 'vitest';
import { getByPath, mapHostSettings } from './settings';

describe('host settings mapping', () => {
  it('reads dotted paths', () => {
    expect(getByPath({ ui: { theme: 'dark' } }, 'ui.theme')).toBe('dark');
    expect(getByPath({ ui: {} }, 'ui.theme')).toBeUndefined();
  });

  it('maps identity keys', () => {
    expect(mapHostSettings({ theme: 'dark', language: 'en' }, { theme: 'theme', language: 'language' })).toEqual({
      theme: 'dark',
      language: 'en',
    });
  });

  it('maps nested keys and host-specific values', () => {
    const raw = { appearance: { laf: 'FlatDarkLaf' }, locale: 'tr_TR' };
    const out = mapHostSettings(raw, {
      theme: 'appearance.laf',
      themeValues: { FlatDarkLaf: 'dark', FlatLightLaf: 'light' },
      language: 'locale',
    });
    expect(out).toEqual({ theme: 'dark', language: 'tr' });
  });

  it('ignores invalid values', () => {
    expect(mapHostSettings({ theme: 'neon', language: 'xx' }, { theme: 'theme', language: 'language' })).toEqual({});
  });
});
