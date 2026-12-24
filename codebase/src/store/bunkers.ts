/** Bunkers: what they do for whoever holds the ground (config/levels BUNKER). Built and raised like any other development (store/buildings). */
import { BUNKER, levelOf, lineOf } from '@/config/levels';
import { isActive, type Unit } from '@/sim/units';
import { neighbours } from '@/sim/graph';
import { isSovereign } from '@/sim/sovereignty';
import { zoneProvince } from '@/sim/zones';
import { build, upgrade, useBuildingStore, type Site } from '@/store/buildings';
import { mapWars } from '@/store/landWar';
import { playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { controllerOf, mapEnemies } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';

const isBunker = (s: Site) => lineOf(s.code)?.id === 'bunkers';
/** The bunkers of a province that are finished and in order. */
function standing(pid: number): Site[] {
  const { sites, hurt } = useBuildingStore.getState(), list = sites[pid];
  if (!list) return [];
  const t = useSimStore.getState().gameHours;
  return list.filter((s) => isBunker(s) && t >= s.doneAt && !hurt[s.id]);
}
/** Level of the bunkers on a zone, 0 for none. */
export const bunkerOn = (zone: number): number => { const s = standing(zoneProvince(zone)).find((x) => x.zone === zone); return s ? levelOf(s.code) : 0; };
/** What the province's bunkers add to its defence, in fort levels. */
export const bunkerTier = (pid: number): number => Math.min(BUNKER.most, standing(pid).reduce((n, s) => n + BUNKER.levels[levelOf(s.code) - 1].fort, 0));
/** What the bunkers a brigade stands in do for it, or null: only for the side that holds the ground. */
export function shelterOf(u: Unit): (typeof BUNKER.levels)[number] | null {
  if (u.zone === undefined || zoneProvince(u.zone) !== u.location || !isActive(u) || mapEnemies(controllerOf(u.location), u.nation)) return null;
  const n = bunkerOn(u.zone);
  return n ? BUNKER.levels[n - 1] : null;
}

/** Once a month: a government at war digs in where the enemy stands next door, and raises what it has dug. */
export function aiBunkers(): void {
  const me = playerActor(), P = useWorldStore.getState().provinces;
  for (const n of new Set(mapWars().flatMap((w) => [...w.attackers, ...w.defenders]))) {
    if (n === me || !isSovereign(n)) continue;
    const front = provincesOf(n).filter((p) => !P.get(p)?.isSea && controllerOf(p) === n && [...neighbours(p)].some((q) => !P.get(q)?.isSea && mapEnemies(controllerOf(q), n)))
      .sort((a, b) => (P.get(b)?.data.population ?? 0) - (P.get(a)?.data.population ?? 0) || a - b).slice(0, 6);
    const dug = front.flatMap((p) => (useBuildingStore.getState().sites[p] ?? []).filter(isBunker));
    if (dug.some((s) => levelOf(s.code) < 2 && upgrade(s.id, n).ok)) continue;
    for (const p of front) if (!dug.some((s) => s.pid === p) && build('MIL-09', p, n).ok) break;
  }
}
