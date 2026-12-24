/**
 * ============================================================================
 *  AETHERION — THE URBAN CENTRE  (P-050; pure)
 * ============================================================================
 *  Every province has exactly one urban centre: the zone that holds its largest
 *  city (the one that contains the province's centroid, else the nearest). It
 *  is the hardest ground in the province to take, and taking it is what makes
 *  the province change hands: control, income, morale, stability, war score.
 *  Its WEIGHT says how much it matters: a village centre is small, a
 *  3-million city is 1.35, a capital 1 more.
 */
import { CENTRE } from '@/config/hardWar';
import { hasZones, landZones, ringsOfZone, type Zone } from '@/sim/zones';

export const centreWeight = (population: number, capital: boolean): number =>
  CENTRE.minWeight + Math.min(1, Math.max(0, population) / CENTRE.bigCityPop) + (capital ? CENTRE.capital : 0);

/** Resistance a centre of this weight adds, with `manned` brigades of the holder standing on it. */
export const centreResistance = (weight: number, manned = 0): number =>
  CENTRE.resist * weight * (1 + CENTRE.manned * Math.min(CENTRE.mannedMax, Math.max(0, manned)));

const inside = (rings: Float32Array[], x: number, y: number): boolean => {
  let in_ = false;
  for (const r of rings) for (let i = 0, j = r.length / 2 - 1; i < r.length / 2; j = i++) {
    const ax = r[2 * i], ay = r[2 * i + 1], bx = r[2 * j], by = r[2 * j + 1];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) in_ = !in_;
  }
  return in_;
};

const memo = new Map<string, number>();
/** The urban centre zone of a province whose centroid (its largest city) is at `at`, or null when zones are not loaded. */
export function centreOf(pid: number, at: [number, number] | undefined): Zone | null {
  if (!hasZones() || !at) return null;
  const zs = landZones(pid);
  if (!zs.length) return null;
  const key = `${pid}:${at[0].toFixed(4)},${at[1].toFixed(4)}:${zs.length}`;
  const hit = memo.get(key);
  if (hit !== undefined) return zs.find((z) => z.id === hit) ?? zs[0];
  // The city's own zone is tagged 'urban' (the bake); a province without one falls back to the zone under the centroid.
  const pool = zs.some((z) => z.g.includes('urban')) ? zs.filter((z) => z.g.includes('urban')) : zs;
  let best = pool.find((z) => inside(ringsOfZone(z), at[0], at[1]));
  if (!best) { let bd = Infinity; for (const z of pool) { const d = Math.hypot(z.c[0] - at[0], z.c[1] - at[1]); if (d < bd) { bd = d; best = z; } } }
  memo.set(key, best!.id);
  return best!;
}
export const resetCentres = () => memo.clear();

export function centreSelfCheck(): boolean {
  const ok = (c: boolean, w: string) => { if (!c) throw new Error(`centre self-check failed: ${w}`); };
  ok(centreWeight(0, false) < centreWeight(3e6, false) && centreWeight(3e6, false) < centreWeight(3e6, true), 'a bigger city and a capital weigh more');
  ok(centreResistance(1, 2) > centreResistance(1, 0) && centreResistance(1, 99) === centreResistance(1, CENTRE.mannedMax), 'brigades on the centre raise it, to a cap');
  return true;
}
