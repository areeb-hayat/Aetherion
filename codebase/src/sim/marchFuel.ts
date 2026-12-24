/** What a brigade burns on the way (owner, 2026-12-24): barrels by the kilometre, most across open ground, about half on a road, a fifth by rail. An American tank brigade (90 tanks and some 800 other vehicles) burns about
 *  1,000 gallons a mile across country, near 15 barrels a kilometre; brigades on wheels and marching infantry with its trucks follow from that. Aircraft and ships burn theirs in their upkeep (config/unitSpecs): they are never still. */
import type { UnitType } from '@/config/units';
import { specOf, type Mobility } from '@/config/unitSpecs';
import { REAL } from '@/config/realGoods';
import { distanceKm, roadTier, type BuiltRoads } from '@/sim/movement';
import { hopCost } from '@/sim/zoneMove';
import { groundOf } from '@/sim/terrain';
import { linkTier } from '@/sim/roadChannel';
import { canalLift } from '@/sim/roads';
import { riverLift } from '@/sim/reaches';

export const MARCH = {
  /** Barrels a kilometre across open ground, for a whole brigade. */
  perKm: { tracked: 15, wheeled: 9, foot: 3 } as Partial<Record<Mobility, number>>,
  /** The share of it on each kind of way. `lanes`: the ordinary roads a province's own infrastructure gives (from level 2 at both ends). */
  way: { open: 1, lanes: 0.75, road: 0.55, highway: 0.5, rail: 0.2, barge: 0.25 },
  /** Hard ground costs more off the road, up to this. */
  ground: 2,
  /** How many hours longer a way may take to save a thousand barrels, when the way is chosen for us. */
  hoursPerK: 8,
} as const;
export type Way = keyof typeof MARCH.way;
export const WAY_WORDS: Record<Way, string> = { open: 'across country', lanes: 'on country roads', road: 'by road', highway: 'by highway', rail: 'by rail', barge: 'by barge' };

/** How a leg between two neighbouring provinces is made. */
export function wayBetween(a: number, b: number, built?: BuiltRoads): Way {
  const t = linkTier(a, b);
  if (t === 3) return 'rail';
  if (Math.max(riverLift(a, b), canalLift(a, b)) > 0) return 'barge';
  return t === 2 ? 'highway' : t === 1 ? 'road' : Math.min(roadTier(a, built), roadTier(b, built)) >= 2 ? 'lanes' : 'open';
}
/** Units of oil (1,000 barrels) one leg takes at full strength. */
export function legFuel(type: UnitType, model: string | undefined, a: number, b: number, built?: BuiltRoads): number {
  const per = MARCH.perKm[specOf({ type, model })?.mob ?? 'air'];
  if (!per) return 0;
  const km = distanceKm(a, b), way = wayBetween(a, b, built), t = way === 'open' ? groundOf(b).terrain : undefined;
  return Number.isFinite(km) ? (per * km * MARCH.way[way] * (t ? Math.min(MARCH.ground, Math.max(1, hopCost({ terrain: t }))) : 1)) / REAL.OIL.per : 0;
}
/** The whole way: its oil, and how most of it is made. */
export function pathFuel(type: UnitType, model: string | undefined, path: readonly number[], built?: BuiltRoads): { oil: number; way: Way } {
  let oil = 0; const by = new Map<Way, number>();
  for (let i = 1; i < path.length; i++) { oil += legFuel(type, model, path[i - 1], path[i], built); const w = wayBetween(path[i - 1], path[i], built); by.set(w, (by.get(w) ?? 0) + distanceKm(path[i - 1], path[i])); }
  return { oil, way: [...by].sort((x, y) => y[1] - x[1])[0]?.[0] ?? 'open' };
}
/** Soldiers on foot get there without a drop; vehicles do not. */
export const needsFuel = (type: UnitType, model?: string): boolean => { const m = specOf({ type, model })?.mob; return m === 'tracked' || m === 'wheeled'; };
