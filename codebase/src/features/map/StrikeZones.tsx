/** The zones a picked striker can hit, lit on the map: a thin gold for any zone in range, a red outline where something of theirs is known to stand, red all over for the one being asked about. */
import { useEffect, useMemo, useRef } from 'react';
import { DRAWINGS } from '@/config/mapArt';
import { z } from '@/config/tokens';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { placesNear, windowOnMap } from '@/map/nearby';
import { ringsOfZone, zonesOf } from '@/sim/zones';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import { useUIStore } from '@/store/uiStore';
import { useWarfare } from '@/store/warfare';
import { zoneAtScreen } from '@/store/askNuke';
import { useZoneSelect } from '@/features/units3d/zoneSelect';
import { litZones, strikersPicked, type LitZone } from '@/store/clickStrike';

/** What stands on a zone has to be seen through it: a thin wash, and the zones worth a strike by their outline. */
const LAYERS = [['open', '#e0a93c', 0.16, '#231d18', 0.4, 1], ['known', '#c2452f', 0.06, '#c2452f', 0.95, 2.5], ['aimed', '#c2452f', 0.4, '#231d18', 1, 3]] as const;
export function StrikeZones() {
  const one = useUnitMarkerStore((s) => s.selectedUnit), group = useUnitMarkerStore((s) => s.group), rev = useUnitStore((s) => s.rev), confirm = useUIStore((s) => s.confirm), ask = useUIStore((s) => s.pick?.zones);
  const aimed = useMemo(() => new Set(confirm?.zones ?? (confirm?.zone === undefined ? [] : [confirm.zone])), [confirm]);
  const silos = useWarfare((s) => s.silos);
  const ids = useMemo(() => strikersPicked(), [one, group, rev, silos]);
  const land = !!confirm?.attack && !ids.length, on = ids.length > 0 || !!ask || (land && aimed.size > 0);
  const paths = useRef<Record<string, SVGPathElement | null>>({});
  useEffect(() => {
    if (!on) return;
    const known = new Map<number, LitZone[]>(), q = { x: 0, y: 0 };
    let last = '';
    const tick = () => {
      const win = mapControl.altitude() < DRAWINGS.zones ? windowOnMap() : null, d = { open: '', known: '', aimed: '' };
      if (win) for (const p of placesNear(win.x, win.y, win.reach)) {
        let zones = known.get(p.id);
        if (!zones) known.set(p.id, (zones = ask ? ask(p.id) : land ? [] : litZones(ids, p.id)));
        // what a blast takes beyond the enemy's border is marked too
        const extra = aimed.size > 1 || land ? zonesOf(p.id).filter((q) => aimed.has(q.id) && !zones!.some((l) => l.zone.id === q.id)).map((zone) => ({ zone, something: true })) : [];
        for (const { zone, something } of extra.length ? [...zones, ...extra] : zones) for (const ring of ringsOfZone(zone)) {
          let run = '';
          for (let i = 0; i < ring.length; i += 2) { if (!mapControl.project(ring[i], ring[i + 1], q, zone.id)) { run = ''; break; } run += `${run ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`; }
          if (run) d[aimed.has(zone.id) ? 'aimed' : something ? 'known' : 'open'] += `${run}Z`;
        }
      }
      const sig = d.open.length + d.known + d.aimed + d.open.slice(0, 60);
      if (sig === last) return;
      last = sig;
      for (const [k] of LAYERS) paths.current[k]?.setAttribute('d', d[k]);
    };
    tick();
    return onMapFrame(tick);
  }, [ids, aimed, ask, land, on]);
  // a drawing standing on a lit zone (their tanks, a base) takes the click before the map does: it means the zone it stands on
  useEffect(() => {
    if (!on || land) return;
    let from: [number, number] | null = null;
    const down = (e: PointerEvent) => { from = e.button === 0 && e.target instanceof Element && e.target.closest('.paper-art') ? [e.clientX, e.clientY] : null; };
    const up = (e: PointerEvent) => {
      if (!from || Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 5) return;
      const win = windowOnMap();
      for (const p of win ? placesNear(win.x, win.y, win.reach) : []) {
        const under = zoneAtScreen(p.id, e.clientX, e.clientY);
        if (!under) continue;
        if (!(ask ? ask(p.id) : litZones(ids, p.id)).some((l) => l.zone.id === under.id)) return;
        useZoneSelect.setState({ pid: p.id, zone: under.id });
        useUIStore.getState().select(p.id);
        return;
      }
    };
    window.addEventListener('pointerdown', down, true); window.addEventListener('pointerup', up, true);
    return () => { window.removeEventListener('pointerdown', down, true); window.removeEventListener('pointerup', up, true); };
  }, [ids, ask, land, on]);
  if (!on) return null;
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: z.globe }} aria-hidden data-testid="strike-zones">
      {LAYERS.map(([k, fill, o, ink, clear, w]) => <path key={k} ref={(el) => { paths.current[k] = el; }} fill={fill} fillOpacity={o} stroke={ink} strokeOpacity={clear} strokeWidth={w} strokeLinejoin="miter" />)}
    </svg>
  );
}
