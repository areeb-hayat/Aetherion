/** What a picked striker could be sent against: every place where something of the enemy's is known to stand, and why not where it cannot go (features/map/StrikeZones draws the signs). */
import { kmApart } from '@/sim/reach';
import { landZones, type Zone } from '@/sim/zones';
import { playerActor } from '@/store/diplomacyStore';
import { withWings } from '@/store/carriers';
import { launcherById } from '@/store/silos';
import { isTown } from '@/store/townHealth';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { enemyAt, knownOn, placeOf, strikerOf, strikerWhyNot, zoneReach, type ZoneReach } from '@/store/zoneStrike';
import type { Unit } from '@/sim/units';

export interface Target { zone: Zone; /** Why it cannot be hit now; null: it can. */ why: string | null; /** The town of its province. */ town: boolean }
export interface Party { us: { u: Unit; r: ZoneReach; at: readonly [number, number] | undefined }[]; /** All of them are spent or not able: the first one's reason. */ idle: string | null }

/** Everything of ours that is picked and strikes, whether or not it can today. */
export function partyPicked(): Party | null {
  const { selectedUnit, group } = useUnitMarkerStore.getState(), me = playerActor(), us = withWings(group.length > 1 ? group : selectedUnit ? [selectedUnit] : []).map((id) => launcherById(id));
  if (!us.length || !us.every((u) => u && u.nation === me && strikerOf(u))) return null;
  const able = us.filter((u) => !strikerWhyNot(u!));
  return { us: (able.length ? able : us).map((u) => ({ u: u!, r: zoneReach(u!), at: placeOf(u!) })), idle: able.length ? null : strikerWhyNot(us[0]!) };
}
export const inReachOf = (p: Party, z: Zone): boolean => p.us.some((x) => x.r.has(z));
/** The known targets of a province for this party. */
export function targetsIn(p: Party, pid: number): Target[] {
  const me = p.us[0].u.nation;
  return landZones(pid).flatMap((zone) => {
    if (enemyAt(zone, me) === null) return [];
    const town = isTown(pid, zone.id); if (!town && !knownOn(zone, me)) return [];
    const far = !inReachOf(p, zone), km = Math.round(Math.min(...p.us.map((x) => (x.at ? kmApart(x.at, zone.c) : Infinity))));
    return [{ zone, town, why: far ? `Out of reach: ${km.toLocaleString('en-US')} km away, it reaches ${Math.round(Math.max(...p.us.map((x) => x.r.km))).toLocaleString('en-US')} km` : p.idle }];
  });
}
