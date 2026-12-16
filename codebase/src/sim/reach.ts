/** How far a squadron or battery reaches from where it sits (P-036). */
import { rangeFactor } from '@/config/models';
import { AIR, COASTAL_KM, MISSILE_RANGE_KM, RADIUS_KM, SAM_RANGE_KM, TANKER } from '@/config/air';
import { distanceKm } from '@/sim/movement';
import { isActive, type Unit } from '@/sim/units';

/** A gun brigade reaches the ground next to it. */
export const ARTILLERY_KM = 60;

/** The friendly tanker squadron that can top this one up, if there is one. */
export function tankerFor(units: readonly Unit[], u: Unit): Unit | undefined {
  if (!TANKER.served.includes(u.type)) return;
  return units.find((t) => t.type === 'TANKER' && t.nation === u.nation && isActive(t) && t.strength >= AIR.groundAt && distanceKm(t.location, u.location) <= TANKER.reachKm);
}

export function reachKm(units: readonly Unit[], u: Unit): number {
  const air = RADIUS_KM[u.type];
  if (air !== undefined) return (tankerFor(units, u) ? air * TANKER.boost : air) * rangeFactor(u);
  return (MISSILE_RANGE_KM[u.type] ?? SAM_RANGE_KM[u.type] ?? (u.type === 'ARTILLERY' ? ARTILLERY_KM : u.type === 'COASTAL' ? COASTAL_KM : 0)) * rangeFactor(u);
}
