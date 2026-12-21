/** Ammunition factories: every army starts with a few at its bases, and more can be built (Build, Military). Only an intact
 *  one makes anything, so a strike that hits it stops production until it is repaired. */
import { BUILDING_BY_CODE } from '@/config/buildings';
import { AMMO_RULES } from '@/config/stockpiles';
import { useBuildingStore, freeZone } from '@/store/buildings';
import { useSimStore } from '@/store/simStore';
import type { Installation } from '@/sim/orbat';

export const FACTORY = 'MIL-06';

/** Stand up a nation's starting factories where its bases are, once. */
export function ensureArsenals(nation: string, installations: readonly Installation[]): void {
  const def = BUILDING_BY_CODE.get(FACTORY)!;
  const sites = useBuildingStore.getState().sites;
  if (Object.values(sites).some((l) => l.some((s) => s.code === FACTORY && s.nation === nation))) return;
  const order = { ACADEMY: 0, AIR_BASE: 1, NAVAL_YARD: 2 } as const;
  const mine = installations.filter((i) => i.nation === nation).sort((a, b) => order[a.kind] - order[b.kind] || a.province - b.province);
  const pids = [...new Set(mine.map((i) => i.province))].slice(0, AMMO_RULES.startFactories);
  const t = useSimStore.getState().gameHours;
  for (const pid of pids) {
    const zone = freeZone(def.name, pid).zone?.id;
    useBuildingStore.setState((s) => ({ seq: s.seq + 1, sites: { ...s.sites, [pid]: [...(s.sites[pid] ?? []), { id: `${pid}:${FACTORY}#${s.seq + 1}`, code: FACTORY, pid, nation, since: t, doneAt: t, zone, cost: def.cost, days: def.days, seed: true }] } }));
  }
}

/** The provinces where a factory is working today, one entry a factory. */
export function workingArsenals(hours: number): number[] {
  const { sites, hurt } = useBuildingStore.getState();
  const out: number[] = [];
  for (const [pid, list] of Object.entries(sites)) for (const s of list) if (s.code === FACTORY && hours >= s.doneAt && !hurt[s.id]) out.push(Number(pid));
  return out;
}
