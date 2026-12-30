/** Who holds the air: fighters guard everything in their reach by themselves, from their base or carrier, as long as there is oil (docs/SPEC_DOMINATION.md 6). What they are worth over a place, read once and shared by the land war, the war at sea and the air war. Reads units, writes nothing. */
import { airRoleOf } from '@/config/unitJobs';
import { AIR } from '@/config/air';
import { distanceKm } from '@/sim/movement';
import { reachKm } from '@/sim/reach';
import { oilRefusal } from '@/sim/stockChannel';
import { forcesOf } from '@/sim/military';
import { domainWeight, fightPower, isActive, type Unit } from '@/sim/units';

/** Fighters with no other order, or flying cover over a place, guard. Ground attack aircraft, bombers and drones do not. */
export const onGuard = (u: Unit): boolean => u.type === 'FIGHTER' && isActive(u) && u.strength >= AIR.groundAt && (!u.order || (u.order.kind === 'MISSION' && u.order.mission === 'ESCORT')) && !oilRefusal(u.nation);
/** Where it guards from: the place it covers, or its base or carrier. */
export const stationOf = (u: Unit): number => (u.order?.kind === 'MISSION' ? u.order.target : u.location);
/** How much of it is over a place: all of it near its station, less towards the edge of its reach. */
export const guardShare = (km: number, reach: number): number => (km <= AIR.patrolRadiusKm ? 1 : reach <= AIR.patrolRadiusKm ? 0 : Math.max(0, 1 - (km - AIR.patrolRadiusKm) / (reach - AIR.patrolRadiusKm)));

export type SkyOver = (pid: number, side: (nation: string) => boolean) => number;
/** The fighting strength in the air over a place of the nations `side` picks. Lazy: nothing is counted until it is asked. */
export function skyReader(units: readonly Unit[]): SkyOver {
  let patrols: { nation: string; target: number; reach: number; power: number }[] | null = null;
  return (pid, side) => {
    if (!patrols) {
      patrols = [];
      const per = new Map<string, number>();
      for (const u of units) {
        if (!onGuard(u)) continue;
        let p = per.get(u.nation);
        if (p === undefined) { const w = domainWeight(units, u.nation, 'air'); p = w > 0 ? forcesOf(u.nation).air / w : 0; per.set(u.nation, p); }
        patrols.push({ nation: u.nation, target: stationOf(u), reach: u.order ? 0 : reachKm(u), power: fightPower(u, p, 1) * (airRoleOf(u)?.airToAir ?? 0) });
      }
    }
    let n = 0;
    for (const x of patrols) if (side(x.nation)) n += x.power * guardShare(distanceKm(x.target, pid), x.reach);
    return n;
  };
}
