import * as Popover from '@radix-ui/react-popover';
import { ArrowDownUp, ArrowLeftRight, ChevronDown, GitFork, Route as RouteIcon, Spline, TrendingUp, Waypoints } from 'lucide-react';
import { useStore } from 'zustand';
import { useDocStore } from '../canvas/docContext';
import { capSize } from '../connectors/ConnectorSvg';
import { overlapSituations } from '../connectors/overlap';
import { t, type MessageKey } from '../i18n';
import { STROKE_WIDTHS } from '../model/defaults';
import type { Cap, ConnectorElement, Routing, StrokeStyle } from '../model/types';
import { HUES } from '../style/palette';
import { roles } from '../style/resolve';
import { useApp } from '../store/appStore';
import { toggleDocSetting, updateConnector, updateStyle } from '../store/commands';

const CAPS: Cap[] = ['none', 'arrow', 'triangle', 'triangleOpen', 'diamond', 'diamondOpen', 'circle'];
const ROUTINGS: { r: Routing; icon: typeof Spline; label: MessageKey }[] = [
  { r: 'straight', icon: TrendingUp, label: 'conn.straight' },
  { r: 'orthogonal', icon: Waypoints, label: 'conn.orthogonal' },
  { r: 'curve', icon: Spline, label: 'conn.curve' },
];

/** Tiny preview of a cap at the right end of a line (mirrored for start caps). */
export function CapIcon({ cap, flip }: { cap: Cap; flip?: boolean }) {
  const s = capSize(1.5) * 0.8;
  const tip = 26;
  let d = '';
  let fill = 'none';
  if (cap === 'arrow') d = `M${tip - s} ${8 - s * 0.6} L${tip} 8 L${tip - s} ${8 + s * 0.6}`;
  if (cap === 'triangle' || cap === 'triangleOpen') ((d = `M${tip} 8 L${tip - s} ${8 - s * 0.55} L${tip - s} ${8 + s * 0.55} Z`), (fill = cap === 'triangle' ? 'currentColor' : 'var(--tk-surface)'));
  if (cap === 'diamond' || cap === 'diamondOpen')
    ((d = `M${tip} 8 L${tip - s * 0.8} ${8 - s * 0.5} L${tip - s * 1.6} 8 L${tip - s * 0.8} ${8 + s * 0.5} Z`), (fill = cap === 'diamond' ? 'currentColor' : 'var(--tk-surface)'));
  return (
    <svg width="30" height="16" aria-hidden style={flip ? { transform: 'scaleX(-1)' } : undefined}>
      <line x1="3" y1="8" x2={cap === 'none' ? 27 : tip - 2} y2="8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      {cap === 'circle' ? <circle cx={tip - 3} cy="8" r="3" fill="currentColor" /> : d && <path d={d} fill={fill} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />}
    </svg>
  );
}

function Pop({ trigger, label, children }: { trigger: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button className="ctx-btn" aria-label={label} title={label}>
          {trigger}
          <ChevronDown size={12} className="ctx-btn__chev" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="popover" sideOffset={8} onOpenAutoFocus={(e) => e.preventDefault()}>
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Contextual toolbar content for connectors (SPEC 5, 6.4). */
export function ConnectorToolbar({ conns }: { conns: ConnectorElement[] }) {
  const store = useDocStore();
  const theme = useApp((s) => s.theme);
  const ids = conns.map((c) => c.id);
  const first = conns[0]!;
  const doc = useStore(store, (s) => s.doc);
  // Only when this arrow is part of a junction / an opposite shared stretch.
  const situation = overlapSituations(doc, ids);
  const stroke = roles(first.style.color, theme).stroke;
  const RoutingIcon = ROUTINGS.find((r) => r.r === first.routing)!.icon;
  const widthKey = (Object.entries(STROKE_WIDTHS).find(([, v]) => v === first.style.strokeWidth)?.[0] ?? 'M') as keyof typeof STROKE_WIDTHS;

  const capList = (which: 'startCap' | 'endCap') => (
    <div className="menu-list">
      {CAPS.map((c) => (
        <button key={c} className="menu-item menu-item--row" aria-pressed={first[which] === c} onClick={() => updateConnector(store, ids, { [which]: c }, 'Ok ucu')}>
          <span>{t(`cap.${c}` as MessageKey)}</span>
          <CapIcon cap={c} flip={which === 'startCap'} />
        </button>
      ))}
    </div>
  );

  return (
    <>
      <Pop label={t('toolbar.color')} trigger={<span className="ctx-line" style={{ background: stroke }} />}>
        <div className="color-picker">
          <div className="color-picker__row">
            {HUES.map((h) => (
              <button
                key={h}
                className="swatch"
                style={{ background: roles(h, theme).stroke, borderColor: roles(h, theme).stroke }}
                aria-pressed={first.style.color === h}
                title={t(`hue.${h}` as MessageKey)}
                onClick={() => updateStyle(store, ids, { color: h }, 'Renk')}
              />
            ))}
          </div>
          <div className="color-picker__row">
            {(['solid', 'dashed', 'dotted'] as StrokeStyle[]).map((s) => (
              <button key={s} className="chip" aria-pressed={first.style.stroke === s} onClick={() => updateStyle(store, ids, { stroke: s }, 'Çizgi')} title={t(`stroke.${s}`)}>
                <svg width="28" height="8" aria-hidden>
                  <line x1="2" y1="4" x2="26" y2="4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeDasharray={s === 'dashed' ? '5 3' : s === 'dotted' ? '1.5 3' : undefined} />
                </svg>
              </button>
            ))}
            <span className="ctx-sep" />
            {(Object.keys(STROKE_WIDTHS) as (keyof typeof STROKE_WIDTHS)[]).map((k) => (
              <button key={k} className="chip" aria-pressed={widthKey === k} title={t('conn.width')} onClick={() => updateStyle(store, ids, { strokeWidth: STROKE_WIDTHS[k] }, 'Kalınlık')}>
                {k}
              </button>
            ))}
          </div>
        </div>
      </Pop>
      <span className="ctx-sep" />
      <Pop label={t('conn.routing')} trigger={<RoutingIcon size={15} />}>
        <div className="menu-list">
          {ROUTINGS.map((r) => (
            <button key={r.r} className="menu-item menu-item--row" aria-pressed={first.routing === r.r} onClick={() => updateConnector(store, ids, { routing: r.r }, 'Ok tipi')}>
              <span>{t(r.label)}</span>
              <r.icon size={15} />
            </button>
          ))}
        </div>
      </Pop>
      <Pop label={t('conn.startCap')} trigger={<CapIcon cap={first.startCap} flip />}>
        {capList('startCap')}
      </Pop>
      <Pop label={t('conn.endCap')} trigger={<CapIcon cap={first.endCap} />}>
        {capList('endCap')}
      </Pop>
      <button
        className="ctx-btn"
        title={t('conn.swap')}
        aria-label={t('conn.swap')}
        onClick={() =>
          store.apply('Yönü çevir', (d) => {
            for (const id of ids) {
              const c = d.elements[id];
              if (c?.type !== 'connector') continue;
              [c.start, c.end] = [c.end, c.start];
              c.waypoints = c.waypoints ? [...c.waypoints].reverse() : null;
              c.labelT = 1 - c.labelT;
            }
          })
        }
      >
        <ArrowLeftRight size={15} />
      </button>
      {conns.some((c) => c.waypoints) && (
        <button className="ctx-btn" title={t('conn.autoRoute')} aria-label={t('conn.autoRoute')} onClick={() => updateConnector(store, ids, { waypoints: null }, 'Otomatik yönlendir')}>
          <RouteIcon size={15} />
        </button>
      )}
      {(situation.junctions || situation.opposite) && <span className="ctx-sep" />}
      {situation.junctions && (
        <button className="ctx-btn" title={t('doc.junctions')} aria-label={t('doc.junctions')} aria-pressed={!!doc.settings?.junctionDots} onClick={() => toggleDocSetting(store, 'junctionDots', t('doc.junctions'))}>
          <GitFork size={15} />
        </button>
      )}
      {situation.opposite && (
        <button className="ctx-btn" title={t('doc.separate')} aria-label={t('doc.separate')} aria-pressed={!!doc.settings?.separateOpposite} onClick={() => toggleDocSetting(store, 'separateOpposite', t('doc.separate'))}>
          <ArrowDownUp size={15} />
        </button>
      )}
    </>
  );
}
