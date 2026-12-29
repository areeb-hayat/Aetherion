/** Paints zones on the map, layer by layer, as long as single zones can be told apart. One painter for all who ask: the zones of a good, held ground, a strike, a reach, a lake to be. */
import { useEffect, useRef } from 'react';
import { DRAWINGS } from '@/config/mapArt';
import { z } from '@/config/tokens';
import { placesNear, windowOnMap } from '@/map/nearby';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { ringsOfZone, zoneById } from '@/sim/zones';

export interface ZoneLayer { key: string; zones: Iterable<number>; fill: string; opacity: number; line?: string; width?: number; dash?: string }
/** A zone's outline on the screen, or nothing where part of it is out of sight. */
export function zonePath(id: number): string {
  const zone = zoneById(id), q = { x: 0, y: 0 }; if (!zone) return '';
  let out = '';
  for (const ring of ringsOfZone(zone)) { let run = ''; for (let i = 0; i < ring.length; i += 2) { if (!mapControl.project(ring[i], ring[i + 1], q, id)) { run = ''; break; } run += `${run ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`; } if (run) out += `${run}Z`; }
  return out;
}
export function ZonePaint({ layers, id, always, over }: { layers: readonly ZoneLayer[]; id: string; /** Also from far away, where zones are not drawn. */ always?: boolean; /** Over the shade that lies on the rest while something is being placed. */ over?: boolean }) {
  const paths = useRef(new Map<string, SVGPathElement>()), sig = layers.map((l) => `${l.key}:${[...l.zones].join()}`).join('|');
  useEffect(() => {
    if (!layers.length) return; let last = '';
    const by = layers.map((l) => { const m = new Map<number, number[]>(); for (const zone of l.zones) { const p = zoneById(zone)?.p; if (p === undefined) continue; const x = m.get(p); if (x) x.push(zone); else m.set(p, [zone]); } return m; });
    const tick = () => {
      const win = always || mapControl.altitude() < DRAWINGS.zones ? windowOnMap() : null, out = layers.map(() => '');
      if (win) for (const p of placesNear(win.x, win.y, win.reach)) by.forEach((m, i) => { for (const zone of m.get(p.id) ?? []) out[i] += zonePath(zone); });
      const now = out.join('|'); if (now === last) return; last = now; layers.forEach((l, i) => paths.current.get(l.key)?.setAttribute('d', out[i]));
    };
    tick(); return onMapFrame(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, always]);
  if (!layers.length) return null;
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: over ? z.globe + 1 : z.globe }} aria-hidden data-testid={id}>
      {layers.map((l) => <path key={l.key} data-layer={l.key} ref={(el) => { if (el) paths.current.set(l.key, el); else paths.current.delete(l.key); }} fill={l.fill} fillOpacity={l.opacity} stroke={l.line ?? 'none'} strokeWidth={l.width ?? 1.5} strokeDasharray={l.dash} strokeLinejoin="miter" />)}
    </svg>
  );
}
