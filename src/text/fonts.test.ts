import { join } from 'node:path';
import * as fontkit from 'fontkit';
import { describe, expect, it } from 'vitest';
import { TURKISH_SAMPLE } from './fonts';

const dir = join(__dirname, '../assets/fonts');
const files = [
  'Inter_400Regular_Italic.ttf', 'Inter_700Bold_Italic.ttf',
  'Inter_400Regular.ttf', 'Inter_500Medium.ttf', 'Inter_700Bold.ttf',
  'SourceSerif4_400Regular.ttf', 'SourceSerif4_700Bold.ttf',
  'JetBrainsMono_400Regular.ttf', 'JetBrainsMono_700Bold.ttf',
  'Caveat_400Regular.ttf', 'Caveat_700Bold.ttf',
];

describe('bundled fonts cover Turkish', () => {
  for (const file of files) {
    it(`${file} has ç ğ ı İ ö ş ü (upper and lower case)`, () => {
      const font = fontkit.openSync(join(dir, file)) as fontkit.Font;
      const missing = [...'çÇğĞıIİiöÖşŞüÜ'].filter((ch) => !font.hasGlyphForCodePoint(ch.codePointAt(0)!));
      expect(missing).toEqual([]);
    });
  }

  it('sample string used to force the latin-ext subset contains all special letters', () => {
    for (const ch of 'çÇğĞıİöÖşŞüÜ') expect(TURKISH_SAMPLE).toContain(ch);
  });
});

describe('Turkish case conversion', () => {
  it('uses the tr-TR locale (i -> İ, ı -> I)', () => {
    expect('istanbul ışık'.toLocaleUpperCase('tr-TR')).toBe('İSTANBUL IŞIK');
    expect('İSTANBUL IŞIK'.toLocaleLowerCase('tr-TR')).toBe('istanbul ışık');
  });
});
