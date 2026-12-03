import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { createShape } from '../model/defaults';
import { ElementSvg } from '../shapes/ElementSvg';
import { ICON_KEYWORDS } from './keywords';
import { iconNode, kebab, loadIcons, searchIcons } from './registry';

beforeAll(() => loadIcons());

describe('icon set', () => {
  it('names are kebab-case and every curated icon exists', () => {
    expect(kebab('Building2')).toBe('building-2');
    expect(kebab('AArrowDown')).toBe('a-arrow-down');
    expect(kebab('TriangleAlert')).toBe('triangle-alert');
    const missing = Object.keys(ICON_KEYWORDS).filter((n) => !iconNode(n));
    expect(missing).toEqual([]);
  });

  it('searches in Turkish and English', () => {
    expect(searchIcons('terazi')[0]).toBe('scale');
    expect(searchIcons('TOKMAK')[0]).toBe('gavel');
    expect(searchIcons('sozlesme')).toContain('file-text');
    expect(searchIcons('anlaşma')[0]).toBe('handshake');
    expect(searchIcons('rocket')).toContain('rocket');
    expect(searchIcons('arrow').length).toBeGreaterThan(20);
    expect(searchIcons('')).toHaveLength(Math.min(120, Object.keys(ICON_KEYWORDS).length));
    expect(searchIcons('qqqxx')).toEqual([]);
  });

  it('renders as plain SVG paths in the element colour', () => {
    const el = createShape('icon', 0, 0, { icon: 'scale', style: { color: 'blue' } as never });
    const svg = renderToStaticMarkup(<svg>{<ElementSvg el={el} theme="light" />}</svg>);
    expect(svg).toContain('M12 3v18');
    expect(svg).toMatch(/stroke="#[0-9A-Fa-f]{6}"/);
    expect(svg).not.toMatch(/foreignObject|<svg[^>]*><svg/);
  });
});
