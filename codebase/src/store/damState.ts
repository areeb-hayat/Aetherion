/** The dams of this campaign, as they are kept. Apart from the rules (store/dams), because the campaign's reset reads it before those are loaded. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { HomeKind } from '@/config/dams';
import { DAM } from '@/config/dams';
import { deferredStorage } from '@/lib/deferredStorage';
import { publishReservoirs } from '@/sim/findsChannel';
import { damPlace, publishWaters } from '@/sim/dams';
import { zoneProvince } from '@/config/zones';

export interface Dam {
  /** DamPlace.id, the building's own id, and who began it. */
  place: number; site: string; nation: string;
  /** raising: the wall is built and people move out; filling, full; draining: the wall is gone. */
  phase: 'raising' | 'filling' | 'full' | 'draining';
  /** Zones of the basin that lie under water now, and the hour the last of them went under or came out. */
  wet: number; at: number;
  /** Where its people went, how many, and into what kind of homes. */
  homes: number[]; people: number; kind: HomeKind; since: number;
  /** Why the water does not rise, said once. */ held?: string;
}
interface Kept { dams: Record<number, Dam>; /** Ground a lake has left: the hour it is dry. */ mud: Record<number, number>; /** Desert a desalination plant waters: the zone, by the plant's own id. */ watered: Record<string, number>; hour: number }
const fresh = (): Kept => ({ dams: {}, mud: {}, watered: {}, hour: 0 });
export const useDams = create<Kept>()(persist(fresh, { name: 'aetherion-dams', version: 1, storage: deferredStorage<Kept>() }));
export const resetDams = (): void => useDams.setState(fresh(), true);
/** What the map, the ground's rules and the grid read. */
export function publishDams(s: Kept = useDams.getState()): void {
  const flooded = new Set<number>(), homes = new Map<number, number>(), full = new Map<number, number>(), anger = new Map<number, number>(), fish: { pid: number; zone: number; res: string; points: number }[] = [];
  for (const d of Object.values(s.dams)) {
    const p = damPlace(d.place); if (!p) continue;
    for (const z of p.basin.slice(0, d.wet)) { flooded.add(z); fish.push({ pid: zoneProvince(z), zone: z, res: 'fish', points: 1 }); }
    if (d.phase === 'filling' || d.phase === 'full') full.set(p.wall, d.wet / p.basin.length);
    for (const z of d.homes) homes.set(z, (homes.get(z) ?? 0) + d.people / d.homes.length);
    const left = 1 - (s.hour - d.since) / DAM.forgive; if (d.people > 0 && left > 0) for (const pid of new Set([zoneProvince(p.wall), ...d.homes.map(zoneProvince)])) anger.set(pid, (anger.get(pid) ?? 0) + DAM.homes[d.kind].anger * left);
  }
  publishWaters({ flooded, homes, full, anger, mud: new Map(Object.entries(s.mud).map(([z, h]) => [Number(z), h])) });
  publishReservoirs([...fish, ...Object.values(s.watered).map((zone) => ({ pid: zoneProvince(zone), zone, res: 'wheat', points: 1 }))]);
}
useDams.subscribe((s) => publishDams(s));
