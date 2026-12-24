/** The zones a picked striker can hit, lit on the map: gold for any zone in range, stronger where something of theirs is known to stand, red for the one being asked about. */
import { useEffect, useMemo, useRef } from 'react';
import { DRAWINGS } from '@/config/mapArt';
import { z } from '@/config/tokens';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { placesNear, windowOnMap } from '@/map/nearby';
import { ringsOfZone } from '@/sim/zones';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import { useUIStore } from '@/store/uiStore';
import { useWarfare } from '@/store/warfare';
import { litZones, strikersPicked, type LitZone } from '@/store/clickStrike';

const LAYERS = [['open', '#e0a93c', 0.28], ['known', '#e0a93c', 0.6], ['aimed', '#c2452f', 0.6]] as const;
export function StrikeZones() {
  const one = useUnitMarkerStore((s) => s.selectedUnit), group = useUnitMarkerStore((s) => s.group), rev = useUnitStore((s) => s.rev), aimed = useUIStore((s) => s.confirm?.zone ?? null);
  const silos = useWarfare((s) => s.silos);
  const ids = useMemo(() => strikersPicked(), [one, group, rev, silos]);
  const paths = useRef<Record<string, SVGPathElement | null>>({});
  useEffect(() => {
    if (!ids.length) return;
    const known = new Map<number, LitZone[]>(), q = { x: 0, y: 0 };
    let last = '';
    const tick = () => {
      const win = mapControl.altitude() < DRAWINGS.zones ? windowOnMap() : null, d = { open: '', known: '', aimed: '' };
      if (win) for (const p of placesNear(win.x, win.y, win.reach)) {
        let zones = known.get(p.id);
        if (!zones) known.set(p.id, (zones = litZones(ids, p.id)));
        for (const { zone, something } of zones) for (const ring of ringsOfZone(zone)) {
          let run = '';
          for (let i = 0; i < ring.length; i += 2) { if (!mapControl.project(ring[i], ring[i + 1], q)) { run = ''; break; } run += `${run ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`; }
          if (run) d[zone.id === aimed ? 'aimed' : something ? 'known' : 'open'] += `${run}Z`;
        }
      }
      const sig = d.open.length + d.known + d.aimed + d.open.slice(0, 60);
      if (sig === last) return;
      last = sig;
      for (const [k] of LAYERS) paths.current[k]?.setAttribute('d', d[k]);
    };
    tick();
    return onMapFrame(tick);
  }, [ids, aimed]);
  if (!ids.length) return null;
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: z.globe }} aria-hidden data-testid="strike-zones">
      {LAYERS.map(([k, fill, o]) => <path key={k} ref={(el) => { paths.current[k] = el; }} fill={fill} fillOpacity={o} stroke="#231d18" strokeOpacity={0.55} strokeWidth={k === 'aimed' ? 3 : 1} strokeLinejoin="miter" />)}
    </svg>
  );
}
