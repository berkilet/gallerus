import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage } from '../i18n';
import { exportInfo, formatNumber } from './info';

const base = { size: { w: 1240, h: 820 }, scale: 2, page: 'fit' as const, orientation: 'landscape' as const, pages: 1 };

describe('export info line', () => {
  afterEach(() => setLanguage('tr'));

  it('uses Turkish thousands separators', () => {
    expect(formatNumber(2480, 'tr')).toBe('2.480');
    expect(formatNumber(2480, 'en')).toBe('2,480');
  });

  it('shows pixels for PNG/JPG and follows the scale', () => {
    setLanguage('tr');
    expect(exportInfo({ ...base, format: 'png' })).toBe('2.480 × 1.640 px');
    expect(exportInfo({ ...base, format: 'jpg', scale: 4 })).toBe('4.960 × 3.280 px');
    expect(exportInfo({ ...base, format: 'png', scale: 1 })).toBe('1.240 × 820 px');
  });

  it('shows page size and count for PDF', () => {
    setLanguage('tr');
    expect(exportInfo({ ...base, format: 'pdf', page: 'a4', pages: 3 })).toBe('A4 yatay · 3 sayfa');
    expect(exportInfo({ ...base, format: 'pdf', page: 'a3', orientation: 'portrait' })).toBe('A3 dikey · 1 sayfa');
    expect(exportInfo({ ...base, format: 'pdf' })).toBe('İçeriğe sığdır · 1 sayfa');
  });

  it('shows the vector size for SVG and nothing when empty', () => {
    setLanguage('tr');
    expect(exportInfo({ ...base, format: 'svg' })).toBe('Vektör · 1.240 × 820');
    expect(exportInfo({ ...base, format: 'svg', size: null })).toBe('');
    setLanguage('en');
    expect(exportInfo({ ...base, format: 'pdf', page: 'a4', pages: 2 })).toBe('A4 landscape · 2 pages');
  });
});
