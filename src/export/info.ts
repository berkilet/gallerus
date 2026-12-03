/** One-line description of what an export will produce (POLISH 2.3): pixels, pages or vector size. */
import { getLanguage, t } from '../i18n';
import type { Orientation, PageSize } from './pdf';

export interface ExportInfoInput {
  format: 'png' | 'jpg' | 'pdf' | 'svg';
  /** Exported area (content + margin) in CSS px; null when there is nothing to export. */
  size: { w: number; h: number } | null;
  scale: number;
  page: PageSize;
  orientation: Orientation;
  pages: number;
}

export function formatNumber(n: number, lang = getLanguage()): string {
  return Math.round(n).toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US');
}

export function exportInfo(i: ExportInfoInput): string {
  if (!i.size) return '';
  const { w, h } = i.size;
  if (i.format === 'png' || i.format === 'jpg') return t('export.info.pixels', { w: formatNumber(w * i.scale), h: formatNumber(h * i.scale) });
  if (i.format === 'svg') return t('export.info.vector', { w: formatNumber(w), h: formatNumber(h) });
  const page = i.page === 'fit' ? t('export.page.fit') : `${i.page.toUpperCase()} ${t(i.orientation === 'landscape' ? 'export.info.landscape' : 'export.info.portrait')}`;
  return `${page} · ${t(i.pages === 1 ? 'export.info.page' : 'export.info.pages', { n: i.pages })}`;
}
