import { useEffect, useMemo, useRef, useState } from 'react';
import type { Rect, TaslakDocument } from '../model/types';
import { pdfLayout, type Orientation, type PageSize } from '../export/pdf';
import { elementsMarkup, exportBox, exportElements } from '../export/svg';
import type { ThemeName } from '../style/palette';
import { tokens } from '../style/tokens';

export interface PreviewProps {
  doc: TaslakDocument;
  ids: string[] | undefined;
  /** Content bounds of `ids` (already computed by the dialog for the info line). */
  bounds: Rect | null;
  theme: ThemeName;
  margin: number;
  /** Resolved background colour; null = transparent. */
  background: string | null;
  grid: boolean;
  /** PDF page; null for the other formats. */
  pdf: { page: PageSize; orientation: Orientation } | null;
}

const DEBOUNCE_MS = 150;
/** Elements rendered per slice; slices yield to the event loop so a big page never blocks for long. */
const SLICE = 120;

/**
 * Live export preview (POLISH 2.3). The drawing itself is the export pipeline's SVG, built once per
 * content/theme (debounced); margin, background, grid and the PDF page are composed around it, so changing
 * those settings costs nothing.
 */
export function ExportPreview({ doc, ids, bounds, theme, margin, background, grid, pdf }: PreviewProps) {
  const [art, setArt] = useState<{ markup: string; box: Rect } | null>(null);
  const idsKey = ids?.join(',') ?? '*';
  const first = useRef(true);
  useEffect(() => {
    if (!bounds) return setArt(null);
    let cancelled = false;
    const build = async () => {
      const els = exportElements(doc, ids);
      let markup = '';
      for (let i = 0; i < els.length; i += SLICE) {
        if (i) await new Promise((r) => setTimeout(r));
        if (cancelled) return;
        markup += elementsMarkup(doc, els.slice(i, i + SLICE), theme);
      }
      if (!cancelled) setArt({ markup, box: exportBox(bounds, 0) });
    };
    // The first preview appears with the dialog; later changes are debounced.
    const delay = first.current ? 0 : DEBOUNCE_MS;
    first.current = false;
    const timer = setTimeout(() => void build(), delay);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, idsKey, theme, bounds]);

  const view = useMemo(() => {
    if (!art || !bounds) return null;
    const box = exportBox(bounds, margin);
    if (!pdf) return { page: null, box, viewBox: box };
    // PDF: the page in pt, the drawing placed as the PDF writer places it.
    const l = pdfLayout(box.w, box.h, pdf.page, pdf.orientation);
    const r = l.w / box.w; // pt per drawing unit
    const page = { x: box.x - l.x / r, y: box.y - l.y / r, w: l.pageW / r, h: l.pageH / r };
    return { page, box, viewBox: page };
  }, [art, bounds, margin, pdf]);

  if (!view || !art) return <div className="export-preview" aria-hidden />;
  const { box, page, viewBox: vb } = view;
  const pad = Math.max(vb.w, vb.h) * 0.02;
  const cell = Math.max(box.w, box.h) / 48;
  const dot = tokens[theme].canvasDot;
  return (
    <div className="export-preview" aria-hidden>
      <svg className="export-preview__svg" viewBox={`${vb.x - pad} ${vb.y - pad} ${vb.w + 2 * pad} ${vb.h + 2 * pad}`} preserveAspectRatio="xMidYMid meet">
        <defs>
          <pattern id="xp-check" patternUnits="userSpaceOnUse" x={box.x} y={box.y} width={cell * 2} height={cell * 2}>
            {/* Checkerboard in the export's own palette: transparent output is shown as it will usually land. */}
            <rect width={cell * 2} height={cell * 2} fill={tokens[theme].surface} />
            <rect width={cell} height={cell} fill={tokens[theme].surfaceHover} />
            <rect x={cell} y={cell} width={cell} height={cell} fill={tokens[theme].surfaceHover} />
          </pattern>
          <pattern id="xp-grid" patternUnits="userSpaceOnUse" x={-12} y={-12} width={24} height={24}>
            <circle cx={12} cy={12} r={0.8} fill={dot} />
          </pattern>
        </defs>
        {page && <rect className="export-preview__page" x={page.x} y={page.y} width={page.w} height={page.h} vectorEffect="non-scaling-stroke" />}
        <rect
          x={box.x}
          y={box.y}
          width={box.w}
          height={box.h}
          fill={background ?? (page ? 'none' : 'url(#xp-check)')}
          className={page ? undefined : 'export-preview__box'}
          vectorEffect="non-scaling-stroke"
        />
        {grid && <rect x={box.x} y={box.y} width={box.w} height={box.h} fill="url(#xp-grid)" />}
        <g dangerouslySetInnerHTML={{ __html: art.markup }} />
      </svg>
    </div>
  );
}
