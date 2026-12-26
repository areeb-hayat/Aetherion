/**
 * City names, written on the map: a dot where the city is and its name beside it, light on the land with a dark edge, no box. A capital
 * has a brass star and larger letters. The renderer places them (GlobeScene.projectLabels), clear of the countries' names, the units and
 * each other; a name that would lie under a panel (anything marked [data-hud]) is left out.
 */
import type { CSSProperties } from 'react';
import { MapSheet, Pinned } from '@/map/Pinned';
import { useLayers } from './layers';
import { townAlpha } from '@/store/lod';
import { mapControl } from '@/map/mapControl';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useLabelStore, type CityLabel } from '@/store/labelStore';
import { font, z } from '@/config/tokens';
import { ON_MAP } from '@/config/mapLook';

const SIZE = { 1: 14, 2: 12, 3: 12 } as const, WEIGHT = { 1: 600, 2: 600, 3: 500 } as const;
const PLACE: Record<CityLabel['side'], CSSProperties> = {
  right: { left: 9, transform: 'translateY(-50%)' }, left: { right: 9, transform: 'translateY(-50%)' },
  over: { bottom: 7, transform: 'translateX(-50%)' }, under: { top: 7, transform: 'translateX(-50%)' },
};

function hudRects(): DOMRect[] {
  if (typeof document === 'undefined') return [];
  return Array.from(document.querySelectorAll('[data-hud]')).map((el) => el.getBoundingClientRect());
}
/** The box a city's name covers on the screen, its dot at `p`: whatever else is written on the map keeps off it. */
export function nameBox(l: CityLabel, p: { x: number; y: number }): [number, number, number, number] {
  const long = l.name.length * SIZE[l.cls] * 0.55 + 12, up = l.side === 'over' ? 24 : 10, down = l.side === 'under' ? 24 : 10;
  const x0 = l.side === 'right' ? p.x - 7 : l.side === 'left' ? p.x - long : p.x - long / 2;
  return [x0, p.y - up, x0 + long + (l.side === 'right' || l.side === 'left' ? 7 : 0), p.y + down];
}
const underPanel = (l: CityLabel, r: DOMRect) => {
  const long = l.name.length * SIZE[l.cls] * 0.6 + 12, x0 = l.side === 'right' ? l.x - 6 : l.side === 'left' ? l.x - long : l.x - long / 2, x1 = l.side === 'right' ? l.x + long : l.side === 'left' ? l.x + 6 : l.x + long / 2;
  return x1 >= r.left - 2 && x0 <= r.right + 2 && l.y >= r.top - 24 && l.y <= r.bottom + 24;
};

export function CityLabels() {
  const all = useLabelStore((s) => s.labels), shown = useLayers((s) => s.names);
  if (!shown || !all.length) return null;
  const panels = hudRects(), alt = mapControl.altitude(), st = useUnitMarkerStore.getState();
  const picked = st.selectedUnit ? st.markers.find((m) => m.unitIds.includes(st.selectedUnit!)) : undefined;
  // a name half faded in reads as a smudge: it comes when it can be read
  const seen = (l: CityLabel) => l.alpha * (l.cls === 3 ? townAlpha(alt) : 1);
  const near = (l: CityLabel) => !!picked && Math.abs(picked.x - l.x) < 40 && Math.abs(picked.y - l.y) < 30;
  return (
    <MapSheet style={{ zIndex: z.mapLabels, fontFamily: font.sans }}>
      {all.filter((l) => !panels.some((r) => underPanel(l, r)) && !near(l) && seen(l) >= 0.4).map((l) => (
        <Pinned key={l.id} at={l.at} style={{ opacity: Math.round(seen(l) * 20) / 20 }}>
          {l.cls === 1
            ? <svg viewBox="-7 -7 14 14" width={14} height={14} className="absolute -left-[7px] -top-[7px]" aria-hidden><path d="M0-6 1.7-2 6-1.7 2.7 1.1 3.8 5.3 0 3-3.8 5.3-2.7 1.1-6-1.7-1.7-2Z" fill={ON_MAP.capital} stroke={ON_MAP.edge} strokeWidth={1.4} strokeLinejoin="round" paintOrder="stroke" /></svg>
            : <i className="absolute" style={{ width: l.cls === 2 ? 6 : 5, height: l.cls === 2 ? 6 : 5, left: -3, top: -3, background: ON_MAP.text, boxShadow: `0 0 0 1px ${ON_MAP.edge}` }} />}
          <span className="absolute whitespace-nowrap" style={{ ...PLACE[l.side], fontSize: SIZE[l.cls], fontWeight: WEIGHT[l.cls], lineHeight: 1.2, color: ON_MAP.text, textShadow: ON_MAP.halo }}>{l.name}</span>
        </Pinned>
      ))}
    </MapSheet>
  );
}
