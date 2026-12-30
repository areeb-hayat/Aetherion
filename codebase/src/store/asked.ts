/**
 * A stock or a figure of the country, asked for on the top bar, shown on the map: every place that makes it stands in full colour, every
 * place that has it in the ground and is not worked yet stands a shade paler, and all the rest of the world is grey (the map paints it:
 * map/core/OverlayController). It reads and changes nothing.
 */
import { create } from 'zustand';
import { WORKS } from '@/config/armsDictionary';
import { useBuildingStore } from '@/store/buildings';
import { useSimStore } from '@/store/simStore';
import { givers } from '@/sim/stockpiles';
import { depositsOf } from '@/store/deposits';
import { forcePlaces } from '@/store/forceBook';
import { DAM } from '@/config/dams';
import { zoneProvince } from '@/config/zones';
import { damPlaces } from '@/sim/dams';
import { useDams } from '@/store/damState';
import { FIND_ITEMS, foundPlaces, useFind } from '@/store/mapFind';
import { playerActor } from '@/store/diplomacyStore';
import { ourStations } from '@/store/gridWays';
import { placesOf, sourcesOf } from '@/store/sources';
import type { Subject } from '@/store/uiStore';
import { provincesOf } from '@/store/worldStore';

export interface Asked { made: ReadonlySet<number>; could: ReadonlySet<number>; /** Each place in its own colour instead: how much there is of it. */ tint?: ReadonlyMap<number, string> }
/** The very zones of a good: those with works on them, and those where works could stand, each with the kind of ground it is. By-products too. */
export interface AskedZones { made: Map<number, string>; could: Map<number, string> }
export function zonesAsked(s: Subject, me = playerActor() ?? ''): AskedZones {
  const made = new Map<number, string>(), could = new Map<number, string>(); if (s.kind === 'find') return findZones(made, could); if (s.kind !== 'stock') return { made, could };
  const from = givers(s.id), sites = useBuildingStore.getState().sites, h = useSimStore.getState().gameHours, maker = s.id === 'AMMO' ? 'MIL-06' : s.id in WORKS ? WORKS[s.id as keyof typeof WORKS].code : null;
  for (const pid of provincesOf(me)) {
    const here = sites[pid] ?? [], done = new Set(here.filter((x) => x.doneAt <= h).map((x) => x.zone));
    for (const d of depositsOf(pid)) if (from.includes(d.res)) (done.has(d.zone) ? made : could).set(d.zone, d.res);
    if (maker) for (const x of here) if (x.code === maker && x.zone !== undefined && x.doneAt <= h) made.set(x.zone, maker);
  }
  return { made, could };
}
/** What is ticked under "Find on the map", zone by zone. For the whole world the provinces are light enough. */
function findZones(made: Map<number, string>, could: Map<number, string>): AskedZones {
  const { ticks, whose } = useFind.getState(); if (whose === 'all' || !ticks.length) return { made, could };
  const { sites, hurt } = useBuildingStore.getState(), h = useSimStore.getState().gameHours, codes = new Set(ticks.flatMap((t) => FIND_ITEMS.get(t)?.codes ?? [])), { dams } = useDams.getState(), spots = ticks.includes('dams') ? damPlaces() : [];
  const lit = new Set(foundPlaces().map((x) => x.pid));
  for (const pid of lit) {
    const here = sites[pid] ?? [], runs = (x: { id: string; doneAt: number }) => x.doneAt <= h && !hurt[x.id], done = new Set(here.filter(runs).map((x) => x.zone));
    for (const d of depositsOf(pid)) if (ticks.includes(d.res)) (done.has(d.zone) ? made : could).set(d.zone, d.res);
    for (const x of here) if (x.zone !== undefined && codes.has(x.code)) (runs(x) ? made : could).set(x.zone, x.code);
  }
  for (const d of spots) if (lit.has(zoneProvince(d.wall))) (dams[d.id] && dams[d.id].phase !== 'raising' ? made : could).set(d.wall, DAM.code);
  return { made, could };
}
export const useAsked = create<{ asked: Asked | null; rev: number }>(() => ({ asked: null, rev: 0 }));
export const showAsked = (asked: Asked | null): void => { if (asked || useAsked.getState().asked) useAsked.setState((s) => ({ asked, rev: s.rev + 1 })); };

export function askedOf(s: Subject, me = playerActor() ?? ''): Asked {
  if (s.kind === 'force') { const l = forcePlaces(s.id, me); return { made: new Set(l.filter((x) => x.kind !== 'launcher').map((x) => x.pid)), could: new Set(l.filter((x) => x.kind === 'launcher').map((x) => x.pid)) }; }
  if (s.kind === 'find') { const l = foundPlaces(); return { made: new Set(l.filter((x) => x.items.some((i) => i.works)).map((x) => x.pid)), could: new Set(l.filter((x) => !x.items.some((i) => i.works)).map((x) => x.pid)) }; }
  if (s.kind === 'grid') { const l = ourStations(me); return { made: new Set(l.filter((x) => !x.soon).map((x) => x.pid)), could: new Set(l.filter((x) => x.soon).map((x) => x.pid)) }; }
  if (s.kind === 'value') return { made: new Set(placesOf(s.id, me, 400).map((x) => x.pid)), could: new Set() };
  const sources = sourcesOf(s.id, me), from = givers(s.id);
  if (!from.length) return { made: new Set(sources.map((x) => x.pid)), could: new Set() };
  const made = new Set(sources.filter((x) => x.works).map((x) => x.pid)), could = new Set<number>();
  for (const pid of new Set([...sources.map((x) => x.pid), ...provincesOf(me)])) if (!made.has(pid) && (sources.some((x) => x.pid === pid) || depositsOf(pid).some((d) => from.includes(d.res)))) could.add(pid);
  return { made, could };
}
