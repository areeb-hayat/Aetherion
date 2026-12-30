/** Where a camp shall stand, asked on the map (docs/SPEC_DOMINATION.md 14D.1): the zones that will do light up, on the small map too; the next click says where, and Confirm builds it. */
import { CAMP } from '@/config/camps';
import { useZoneSelect } from '@/features/units3d/zoneSelect';
import { compact } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { mapControl } from '@/map/mapControl';
import { zoneById, zoneName } from '@/sim/zones';
import { priceOfBuild } from '@/store/buildings';
import { campFor, placesFor } from '@/store/camps';
import { useCamps } from '@/store/campState';
import { depositOn } from '@/store/deposits';
import { closePage, openPage } from '@/store/pages';
import { useUIStore } from '@/store/uiStore';
import { order } from '@/store/undo';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useWorldStore } from '@/store/worldStore';
import { oreName } from '@/store/producers';

export function askCamp(id: string): void {
  const g = useCamps.getState().groups[id]; if (!g) return; const places = placesFor(g), name = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
  const zoneAt = (pid: number): number | null => { const z = useZoneSelect.getState(), l = places.get(pid); if (!l) return null; return z.pid === pid && l.some((x) => x.id === z.zone) ? z.zone : null; };
  closePage(); useUnitMarkerStore.getState().selectUnit(null);
  useUIStore.setState({ topic: null, thing: null, subject: null, confirm: null, selectedProvinceId: null, pick: {
    label: `Where shall the camp for ${compact(g.n)} people stand?`, valid: new Set(places.keys()), zones: (pid) => (places.get(pid) ?? []).map((zone) => ({ zone, something: false })),
    hint: (pid, zone) => { const z = zone === null ? undefined : zoneById(zone); if (!z || !places.get(pid)?.some((x) => x.id === zone)) return null; const d = depositOn(pid, z.id); return `Room for a camp${d ? `. ${oreName(d.res)} lies under it` : ''}`; },
    says: (pid) => { const zone = zoneAt(pid); if (zone === null) return { title: `Not here: ${name(pid)}`, why: places.has(pid) ? 'Click one of the zones that are lit' : 'It has to stand near those who need it' }; const z = zoneById(zone)!, p = priceOfBuild(CAMP.code, pid, zone); return { title: `A camp at ${zoneName(z) ?? name(pid)}`, detail: `It stands in ${turnsText(p?.turns ?? 1)}, and the people move in at once.`, zones: [zone], yes: 'Build it here' }; },
    go: (pid) => { const zone = zoneAt(pid); if (zone === null) return; const r = order('Build a camp', () => campFor(id, zone)); useUIStore.getState().setPick(null); openPage({ kind: 'camps', at: r.ok ? undefined : id, said: r.ok ? `The camp in ${name(pid)} is being built.` : r.reason }); },
  } });
  const c = useWorldStore.getState().provinces.get(g.pid)?.centroid; if (c) mapControl.focus(c[0], c[1], 'close');
}
