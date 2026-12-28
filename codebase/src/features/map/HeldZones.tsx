/** Ground an enemy brigade holds inside a province that is not lost: that zone wears its flag's colour in stripes, as a lost province does whole. */
import { useEffect, useMemo, useRef } from 'react';
import { DRAWINGS } from '@/config/mapArt';
import { z } from '@/config/tokens';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { ringsOfZone, zoneById } from '@/sim/zones';
import { playerActor } from '@/store/diplomacyStore';
import { controllerOf, coBelligerents, useUnitStore } from '@/store/unitStore';
import { useSettingsStore } from '@/store/settingsStore';
import { countryColour } from '@/config/countryColours';
import { heldZones } from '@/store/zoneHold';

/** Only what we may know: on our own ground and our friends', and what we and they hold ourselves. */
function shown(): { id: number; by: string }[] {
  const me = playerActor(); if (!me) return [];
  return [...heldZones()].filter(([id, by]) => { const h = controllerOf(zoneById(id)?.p ?? -1); return by === me || h === me || coBelligerents(by, me) || coBelligerents(h, me); }).map(([id, by]) => ({ id, by }));
}
export function HeldZones() {
  const units = useUnitStore((s) => s.units), control = useUnitStore((s) => s.control);
  const list = useMemo(shown, [units, control]), sig = list.map((x) => `${x.id}${x.by}`).join(), paths = useRef(new Map<number, SVGPathElement>());
  useEffect(() => {
    if (!list.length) return; let last = '';
    const tick = () => {
      const far = mapControl.altitude() >= DRAWINGS.zones, q = { x: 0, y: 0 }, out = list.map(({ id }) => {
        const zone = far ? undefined : zoneById(id); if (!zone) return '';
        return ringsOfZone(zone).map((ring) => { let run = ''; for (let i = 0; i < ring.length; i += 2) { if (!mapControl.project(ring[i], ring[i + 1], q, id)) return ''; run += `${run ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`; } return run ? `${run}Z` : ''; }).join('');
      });
      const now = out.join('|'); if (now === last) return; last = now; list.forEach((x, i) => paths.current.get(x.id)?.setAttribute('d', out[i]));
    };
    tick(); return onMapFrame(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  if (!list.length) return null;
  const blind = useSettingsStore.getState().colourBlind, colour = (by: string) => countryColour(by, blind), colours = [...new Set(list.map((x) => x.by))];
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: z.globe }} aria-hidden data-testid="held-zones">
      <defs>{colours.map((by) => <pattern key={by} id={`held-${by}`} width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="9" height="18" fill={colour(by)} fillOpacity="0.62" /></pattern>)}</defs>
      {list.map((x) => <path key={x.id} ref={(el) => { if (el) paths.current.set(x.id, el); else paths.current.delete(x.id); }} fill={`url(#held-${x.by})`} stroke={colour(x.by)} strokeWidth={2.5} strokeLinejoin="miter" />)}
    </svg>
  );
}
