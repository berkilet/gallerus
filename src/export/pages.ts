/** Frames as export pages (SPEC 9: "çok sayfalı PDF'te her Frame bir sayfa"). */
import type { TaslakDocument } from '../model/types';
import { descendants } from '../store/containers';

export interface ExportPage {
  frameId: string;
  title: string;
  /** The frame, its contents and the connectors that run between them. */
  ids: string[];
}

/** Frames and wireframe device screens each make one page. */
const PAGE_KINDS = new Set(['frame', 'wfBrowser', 'wfPhone', 'wfTablet']);
const isPage = (e: TaslakDocument['elements'][string] | undefined) => e?.type === 'shape' && PAGE_KINDS.has(e.shape);

function inFrame(doc: TaslakDocument, id: string): boolean {
  let p = doc.elements[id]?.parentId;
  while (p) {
    const e = doc.elements[p];
    if (isPage(e)) return true;
    p = e?.parentId ?? null;
  }
  return false;
}

/** Element ids of one frame page. A connector belongs when both bound ends are on the page, or one is and the other is free inside the frame. */
export function frameIds(doc: TaslakDocument, frameId: string): string[] {
  const f = doc.elements[frameId];
  if (!f) return [];
  const set = new Set([frameId, ...descendants(doc, frameId)]);
  const inside = (x: number, y: number) => x >= f.x && x <= f.x + f.w && y >= f.y && y <= f.y + f.h;
  for (const e of Object.values(doc.elements)) {
    if (e.type !== 'connector' || set.has(e.id)) continue;
    const ok = [e.start, e.end].every((p) => (p.elementId ? set.has(p.elementId) : inside(p.x, p.y)));
    if (ok) set.add(e.id);
  }
  return [...set];
}

/** Top-level frames in reading order (rows top to bottom, then left to right). */
export function framePages(doc: TaslakDocument, only?: string[]): ExportPage[] {
  const frames = Object.values(doc.elements).filter(
    (e) => isPage(e) && !inFrame(doc, e.id) && (!only || only.includes(e.id)),
  );
  const rowTol = 40;
  frames.sort((a, b) => (Math.abs(a.y - b.y) > rowTol ? a.y - b.y : a.x - b.x));
  return frames.map((f) => ({ frameId: f.id, title: f.type === 'connector' ? '' : f.text, ids: frameIds(doc, f.id) }));
}
