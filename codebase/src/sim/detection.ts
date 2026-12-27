/**
 * ============================================================================
 *  AETHERION — WHAT EACH SIDE CAN SEE  (WAR_MODEL slice 7b; pure)
 * ============================================================================
 *  An enemy brigade is SEEN by a side when:
 *
 *    on our ground       it stands in a province we hold — the people there
 *                        report it
 *    next to us          it stands beside a province we hold, or our brigades are
 *                        in its province or the next one
 *    in radar range      an air defence battery or a warship of ours has it within
 *                        its reach
 *    told by agents      a share equal to half our agents' coverage of that country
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
  radars: readonly { at: number; km: number }[] = [],
  spies = 0,
): Set<string> {
  const near = new Set<number>();
  for (const u of ours) {
    near.add(u.location);
    for (const nb of neighbours(u.location)) near.add(nb);
  }
  const seen = new Set<string>(), known = new Map<number, boolean>();
  /** On ground we hold, or right beside it. */
  const besides = (pid: number) => { let v = known.get(pid); if (v === undefined) { v = holdsHere(pid); if (!v) for (const n of neighbours(pid)) if (holdsHere(n)) { v = true; break; } known.set(pid, v); } return v; };
  /** Under a satellite's track or in reach of a radar: the same for all who stand there. */
  const afar = new Map<number, boolean>(), fromAfar = (pid: number) => { let v = afar.get(pid); if (v === undefined) afar.set(pid, (v = isrOrbits.some((o) => distanceKm(o, pid) <= DETECTION.isrRadiusKm) || radars.some((r) => distanceKm(r.at, pid) <= r.km))); return v; };
  for (const e of enemies) {
    if (near.has(e.location) || besides(e.location) || idFraction(e.id) < geoint || (spies > 0 && idFraction(`${e.id}|spy`) < spies)
      || fromAfar(e.location)) seen.add(e.id);
  }
  return seen;
}
