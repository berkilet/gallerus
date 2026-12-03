/** Shared connector rendering (screen + export): path with rounded elbows, end caps and the label. */
import { memo } from 'react';
import type { Point } from '../model/geometry';
import type { Cap, ConnectorElement } from '../model/types';
import type { ThemeName } from '../style/palette';
import { resolveColors } from '../style/resolve';
import { tokens } from '../style/tokens';
import { FONT_FAMILIES } from '../text/fonts';
import { baselineOffset, layoutText } from '../text/layout';
import { fontSpecOf } from '../shapes/ElementSvg';
import { junctionDiameter } from './overlap';
import { pointAt, type Route } from './route';

const DASH: Record<string, string | undefined> = { solid: undefined, dashed: '6 4', dotted: '1.5 3.5' };
const CORNER = 8;
const r2 = (n: number) => Math.round(n * 100) / 100;

export function capSize(strokeWidth: number): number {
  return 7 + strokeWidth * 2.4;
}

/** How far the line is pulled back from the end point so it does not poke through a filled cap. */
function capInset(cap: Cap, sw: number): number {
  const s = capSize(sw);
  switch (cap) {
    case 'triangle':
    case 'triangleOpen':
      return s * 0.9;
    case 'diamond':
    case 'diamondOpen':
      return s * 1.6;
    case 'circle':
      return s * 0.7;
    default:
      return 0;
  }
}

function pullBack(pts: Point[], d: number, atStart: boolean): Point[] {
  if (d <= 0 || pts.length < 2) return pts;
  const out = pts.map((p) => ({ ...p }));
  const [a, b] = atStart ? [out[0]!, out[1]!] : [out[out.length - 1]!, out[out.length - 2]!];
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 1e-6) return out;
  const k = Math.min(d, len - 0.5) / len;
  a.x += (b.x - a.x) * k;
  a.y += (b.y - a.y) * k;
  return out;
}

export function polylinePath(pts: Point[], rounded: boolean): string {
  if (pts.length < 2) return '';
  let d = `M${r2(pts[0]!.x)} ${r2(pts[0]!.y)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i]!;
    if (!rounded) {
      d += ` L${r2(p.x)} ${r2(p.y)}`;
      continue;
    }
    const a = pts[i - 1]!;
    const c = pts[i + 1]!;
    const la = Math.hypot(p.x - a.x, p.y - a.y);
    const lc = Math.hypot(c.x - p.x, c.y - p.y);
    const r = Math.min(CORNER, la / 2, lc / 2);
    const p1 = { x: p.x + ((a.x - p.x) / (la || 1)) * r, y: p.y + ((a.y - p.y) / (la || 1)) * r };
    const p2 = { x: p.x + ((c.x - p.x) / (lc || 1)) * r, y: p.y + ((c.y - p.y) / (lc || 1)) * r };
    d += ` L${r2(p1.x)} ${r2(p1.y)} Q${r2(p.x)} ${r2(p.y)} ${r2(p2.x)} ${r2(p2.y)}`;
  }
  const last = pts[pts.length - 1]!;
  return d + ` L${r2(last.x)} ${r2(last.y)}`;
}

export function routePath(route: Route, conn: ConnectorElement): string {
  const sw = conn.style.strokeWidth;
  if (route.bezier) {
    const [p0, c1, c2, p3] = route.bezier;
    const a = pullBack([p0, c1], capInset(conn.startCap, sw), true)[0]!;
    const b = pullBack([c2, p3], capInset(conn.endCap, sw), false)[1]!;
    return `M${r2(a.x)} ${r2(a.y)} C${r2(c1.x)} ${r2(c1.y)} ${r2(c2.x)} ${r2(c2.y)} ${r2(b.x)} ${r2(b.y)}`;
  }
  let pts = pullBack(route.points, capInset(conn.startCap, sw), true);
  pts = pullBack(pts, capInset(conn.endCap, sw), false);
  return polylinePath(pts, conn.routing === 'orthogonal');
}

/** Direction (radians) pointing OUT of the line at an end — caps are drawn along it. */
function endAngle(route: Route, atStart: boolean): number {
  if (route.bezier) {
    const [p0, c1, c2, p3] = route.bezier;
    const [from, to] = atStart ? [c1, p0] : [c2, p3];
    return Math.atan2(to.y - from.y, to.x - from.x);
  }
  const pts = route.points;
  const [from, to] = atStart ? [pts[1]!, pts[0]!] : [pts[pts.length - 2]!, pts[pts.length - 1]!];
  return Math.atan2(to.y - from.y, to.x - from.x);
}

function CapShape({ cap, at, angle, color, sw, bg }: { cap: Cap; at: Point; angle: number; color: string; sw: number; bg: string }) {
  if (cap === 'none') return null;
  const s = capSize(sw);
  const tf = `translate(${r2(at.x)} ${r2(at.y)}) rotate(${r2((angle * 180) / Math.PI)})`;
  const common = { strokeWidth: sw, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  switch (cap) {
    case 'arrow':
      return <path transform={tf} d={`M${r2(-s)} ${r2(-s * 0.6)} L0 0 L${r2(-s)} ${r2(s * 0.6)}`} fill="none" stroke={color} {...common} />;
    case 'triangle':
    case 'triangleOpen':
      return <path transform={tf} d={`M0 0 L${r2(-s)} ${r2(-s * 0.55)} L${r2(-s)} ${r2(s * 0.55)} Z`} fill={cap === 'triangle' ? color : bg} stroke={color} {...common} />;
    case 'diamond':
    case 'diamondOpen':
      return <path transform={tf} d={`M0 0 L${r2(-s * 0.8)} ${r2(-s * 0.5)} L${r2(-s * 1.6)} 0 L${r2(-s * 0.8)} ${r2(s * 0.5)} Z`} fill={cap === 'diamond' ? color : bg} stroke={color} {...common} />;
    case 'circle':
      return <circle transform={tf} cx={r2(-s * 0.35)} cy={0} r={r2(s * 0.35)} fill={color} stroke={color} {...common} />;
  }
}

export interface ConnectorSvgProps {
  conn: ConnectorElement;
  route: Route;
  theme: ThemeName;
  hideLabel?: boolean;
  /** Adds a wide transparent hit path (screen only). */
  interactive?: boolean;
  /** Overrides the line color (selection highlight on screen). */
  highlight?: string;
  /** Junction dots on this connector (document setting). */
  dots?: Point[];
}

export const ConnectorSvg = memo(function ConnectorSvg({ conn, route, theme, hideLabel, interactive, highlight, dots }: ConnectorSvgProps) {
  const colors = resolveColors(conn, theme);
  const stroke = highlight ?? (colors.stroke === 'none' ? colors.text : colors.stroke);
  const sw = conn.style.strokeWidth;
  const d = routePath(route, conn);
  const bg = tokens[theme].canvasBg;
  return (
    <g>
      {interactive && <path className="conn-hit" d={polylinePath(route.points, false)} fill="none" stroke="transparent" strokeWidth={14} />}
      <path d={d} fill="none" stroke={stroke} strokeWidth={sw} strokeDasharray={DASH[conn.style.stroke]} strokeLinejoin="round" strokeLinecap="round" />
      {dots?.map((p, i) => <circle key={i} cx={r2(p.x)} cy={r2(p.y)} r={r2(junctionDiameter(sw) / 2)} fill={stroke} />)}
      <CapShape cap={conn.startCap} at={route.points[0]!} angle={endAngle(route, true)} color={stroke} sw={sw} bg={bg} />
      <CapShape cap={conn.endCap} at={route.points[route.points.length - 1]!} angle={endAngle(route, false)} color={stroke} sw={sw} bg={bg} />
      {conn.text && !hideLabel && <Label conn={conn} route={route} color={colors.text} bg={bg} />}
    </g>
  );
});

export const LABEL_MAX_WIDTH = 160;
const LABEL_PAD_X = 6;
const LABEL_PAD_Y = 2;

export function labelBox(conn: ConnectorElement, route: Route) {
  const spec = fontSpecOf(conn);
  const layout = layoutText(conn.text || ' ', spec, LABEL_MAX_WIDTH);
  const { p } = pointAt(route, conn.labelT);
  const w = Math.max(layout.width, 8) + 2 * LABEL_PAD_X;
  const h = Math.max(layout.height, spec.size * 1.4) + 2 * LABEL_PAD_Y;
  return { cx: p.x, cy: p.y, x: p.x - w / 2, y: p.y - h / 2, w, h, layout, spec };
}

function Label({ conn, route, color, bg }: { conn: ConnectorElement; route: Route; color: string; bg: string }) {
  const b = labelBox(conn, route);
  return (
    <g>
      <rect x={r2(b.x)} y={r2(b.y)} width={r2(b.w)} height={r2(b.h)} rx={4} fill={bg} />
      <text fontFamily={FONT_FAMILIES[b.spec.font].css} fontSize={b.spec.size} fontWeight={b.spec.weight} fill={color} xmlSpace="preserve">
        {b.layout.lines.map((line, i) => (
          <tspan key={i} x={r2(b.cx - line.width / 2)} y={r2(b.y + LABEL_PAD_Y + baselineOffset(b.spec, b.layout.lineHeight, i))}>
            {line.text}
          </tspan>
        ))}
      </text>
    </g>
  );
}
