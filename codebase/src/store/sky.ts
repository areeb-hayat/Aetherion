/** Who holds the air (slice S5): the patrols over a place, read once and shared by the land war, the war at sea and the air war. Reads units, writes nothing. */
import { AIR, AIR_ROLE } from '@/config/air';
import { distanceKm } from '@/sim/movement';
import { forcesOf } from '@/sim/military';
import { domainWeight, fightPower, isActive, type Unit } from '@/sim/units';

export const onPatrol = (u: Unit): boolean => u.order?.kind === 'MISSION' && u.order.mission === 'PATROL' && isActive(u) && u.strength >= AIR.groundAt && (AIR_ROLE[u.type]?.airToAir ?? 0) > 0;

export type SkyOver = (pid: number, side: (nation: string) => boolean) => number;
/** The fighting strength in the air over a place of the nations `side` picks. Lazy: nothing is counted until it is asked. */
export function skyReader(units: readonly Unit[]): SkyOver {
  let patrols: { nation: string; target: number; power: number }[] | null = null;
  return (pid, side) => {
    if (!patrols) {
      patrols = [];
      const per = new Map<string, number>();
      for (const u of units) {
        if (!onPatrol(u) || u.order?.kind !== 'MISSION') continue;
        let p = per.get(u.nation);
        if (p === undefined) { const w = domainWeight(units, u.nation, 'air'); p = w > 0 ? forcesOf(u.nation).air / w : 0; per.set(u.nation, p); }
        patrols.push({ nation: u.nation, target: u.order.target, power: fightPower(u, p, 1) * (AIR_ROLE[u.type]?.airToAir ?? 0) });
      }
    }
    let n = 0;
    for (const x of patrols) if (side(x.nation) && distanceKm(x.target, pid) <= AIR.patrolRadiusKm) n += x.power;
    return n;
  };
}
