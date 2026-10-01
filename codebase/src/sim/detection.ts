/**
 * ============================================================================
 *  AETHERION — WHAT EACH SIDE CAN SEE  (WAR_MODEL slice 7b; pure)
 * ============================================================================
 *  An enemy brigade is SEEN by a side when:
 *
 *    on our ground       it stands in a province we hold — the people there
 *                        report it
 *    in contact          our brigades are in its province or the next one
 *    under a drone       a reconnaissance drone of ours on patrol has it
 *                        within its sensor radius
 *    from orbit          a share of the enemy's force equal to our GEOINT
 *                        coverage of that country (sim/intelligence) — which
 *                        units, fixed by their id, so the same ones stay seen
 *
 *  What is not seen cannot be struck, is not on the map, and — in close
 *  terrain — can ambush.
 *
 *  Fixed installations (air bases and the batteries guarding them) are known
 *  from peacetime intelligence and always seen; detection is about forces in
 *  the field.
 */
import { DETECTION } from '@/config/combat';
import { neighbours } from '@/sim/graph';
import { distanceKm } from '@/sim/movement';

export interface Spotter {
  location: number;
}

/** A stable number in [0, 1) for a unit id: which share of a force a
 *  satellite picks out. FNV-1a, then MurmurHash3's finaliser — FNV alone
 *  clusters badly on ids that differ only at the end ("PAK:INFANTRY:1",
 *  "…:2"), which is what unit ids are. */
export function idFraction(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function seenSet(
  enemies: readonly { id: string; location: number }[],
  ours: readonly Spotter[],
  holdsHere: (pid: number) => boolean,
  isrOrbits: readonly number[],
  geoint: number,
): Set<string> {
  const near = new Set<number>();
  for (const u of ours) {
    near.add(u.location);
    for (const nb of neighbours(u.location)) near.add(nb);
  }
  const seen = new Set<string>();
  for (const e of enemies) {
    if (holdsHere(e.location) || near.has(e.location) || idFraction(e.id) < geoint
      || isrOrbits.some((o) => distanceKm(o, e.location) <= DETECTION.isrRadiusKm)) seen.add(e.id);
  }
  return seen;
}
