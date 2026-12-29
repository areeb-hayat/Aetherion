/** How far a squadron or battery reaches from where it sits (P-036). */
import { rangeFactor } from '@/config/models';
import { COASTAL_KM, MISSILE_RANGE_KM, RADIUS_KM, SAM_RANGE_KM } from '@/config/air';
import { HOP_KM, MISSILES, type MissileId } from '@/config/armsDictionary';
import type { Unit } from '@/sim/units';

/** A gun brigade reaches the ground next to it. */
export const ARTILLERY_KM = 60;

/** What a launcher carries: the type loaded, or the plain one of its kind. A ship's tubes take cruise missiles. */
export const plainMissile = (type: Unit['type']): MissileId => (type === 'BALLISTIC' ? 'SRBM' : 'CRUISE');
export const missileOf = (u: Unit): MissileId => u.missile ?? plainMissile(u.type);
/** How far a launcher sends a type: the type's own reach, less from a small ship (its plain missile's reach against the land launcher's). */
export const missileKm = (u: Unit, id: MissileId): number => MISSILES[id].reach * HOP_KM * ((MISSILE_RANGE_KM[u.type] ?? 0) / (MISSILES[plainMissile(u.type)].reach * HOP_KM)) * rangeFactor(u);

export function reachKm(u: Unit): number {
  const air = RADIUS_KM[u.type];
  if (air !== undefined) return air * rangeFactor(u);
  if (MISSILE_RANGE_KM[u.type] !== undefined) return missileKm(u, missileOf(u));
  return (SAM_RANGE_KM[u.type] ?? (u.type === 'ARTILLERY' ? ARTILLERY_KM : u.type === 'COASTAL' ? COASTAL_KM : 0)) * rangeFactor(u);
}
