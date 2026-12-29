/** THE HEALTH OF A TOWN (docs/SPEC_DOMINATION.md 4). The province falls with its town, and the town falls when its health is gone and nobody of its holder's defends it. What is missing of it is
 *  `contest[province]` in the unit store: p from 0 (whole) to 1 (gone), and by whom. Troops in its streets, guns, missiles and aircraft all take from the same health; it mends when it is left alone. */
import { work } from '@/sim/buildingChannel';
import { ZONE_WAR } from '@/config/zoneWar';
import { mainZone } from '@/store/zonePlace';
import { controllerOf, mapEnemies, useUnitStore } from '@/store/unitStore';

/** 1 whole, 0 gone. */
export const townHealth = (pid: number): number => Math.max(0, 1 - (useUnitStore.getState().contest[pid]?.p ?? 0));
export const isTown = (pid: number, zone: number): boolean => mainZone(pid) === zone;
/** Has it been hurt so lately that nobody can mend it? */
export const townUnderFire = (at: number | undefined, h: number): boolean => at !== undefined && h - at < ZONE_WAR.town.quietDays * 24;
/** Fire takes `share` of its health. Returns what is left of it. */
export function hurtTown(pid: number, by: string, share: number, h: number): number {
  if (share <= 0 || !mapEnemies(by, controllerOf(pid))) return townHealth(pid);
  const was = useUnitStore.getState().contest[pid], p = Math.min(1, (was?.p ?? 0) + share * (1 - work.duty(controllerOf(pid), 'town', pid)));
  useUnitStore.setState((s) => ({ contest: { ...s.contest, [pid]: { by, p, at: h } }, rev: s.rev + 1 }));
  return 1 - p;
}
