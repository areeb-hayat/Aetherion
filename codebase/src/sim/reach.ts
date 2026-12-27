/** How far a squadron or battery reaches from where it sits (P-036). */
import { rangeFactor } from '@/config/models';
import { AIR, COASTAL_KM, MISSILE_RANGE_KM, RADIUS_KM, SAM_RANGE_KM, TANKER } from '@/config/air';
import { HOP_KM, MISSILES, type MissileId } from '@/config/armsDictionary';
import { distanceKm } from '@/sim/movement';
import { isActive, type Unit } from '@/sim/units';

/** A gun brigade reaches the ground next to it. */
export const ARTILLERY_KM = 60;

/** The friendly tanker squadron that can top this one up, if there is one. */
let fleet: { of: unknown; tankers: Unit[] } = { of: null, tankers: [] };
/** The tankers in the list, kept until it changes: every aircraft in the air asks for one. */
const tankersOf = (units: readonly Unit[]): Unit[] => (fleet.of === units ? fleet : (fleet = { of: units, tankers: units.filter((t) => t.type === 'TANKER') })).tankers;
export function tankerFor(units: readonly Unit[], u: Unit): Unit | undefined {
  if (!TANKER.served.includes(u.type)) return;
  return tankersOf(units).find((t) => t.nation === u.nation && isActive(t) && t.strength >= AIR.groundAt && distanceKm(t.location, u.location) <= TANKER.reachKm);
}

/** What a launcher carries: the type loaded, or the plain one of its kind. A ship's tubes take cruise missiles. */
export const plainMissile = (type: Unit['type']): MissileId => (type === 'BALLISTIC' ? 'SRBM' : 'CRUISE');
export const missileOf = (u: Unit): MissileId => u.missile ?? plainMissile(u.type);
/** How far a launcher sends a type: the type's own reach, less from a small ship (its plain missile's reach against the land launcher's). */
export const missileKm = (u: Unit, id: MissileId): number => MISSILES[id].reach * HOP_KM * ((MISSILE_RANGE_KM[u.type] ?? 0) / (MISSILES[plainMissile(u.type)].reach * HOP_KM)) * rangeFactor(u);

export function reachKm(units: readonly Unit[], u: Unit): number {
  const air = RADIUS_KM[u.type];
  if (air !== undefined) return (tankerFor(units, u) ? air * TANKER.boost : air) * rangeFactor(u);
  if (MISSILE_RANGE_KM[u.type] !== undefined) return missileKm(u, missileOf(u));
  return (SAM_RANGE_KM[u.type] ?? (u.type === 'ARTILLERY' ? ARTILLERY_KM : u.type === 'COASTAL' ? COASTAL_KM : 0)) * rangeFactor(u);
}
