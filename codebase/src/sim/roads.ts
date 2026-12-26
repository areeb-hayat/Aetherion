/**
 * ============================================================================
 *  AETHERION — ROAD AND HIGHWAY LINKS  (WAR_MODEL slice 12b; pure)
 * ============================================================================
 *  What a link costs and how long it takes, and what a link does to a march,
 *  a supply line and a district's output. The state lives in store/roadStore.
 */
import { LIFT_MOST } from '@/config/infrastructure';
import { LINKS, LINK_RULES, CANAL, type LinkTier } from '@/config/roads';
import { linkTier, canalBetween } from '@/sim/roadChannel';

/** Dollars to lay `tier` over `km` of ground that costs `ground`× to build on
 *  (1 = average; config/terrain `roadworks`, capped), crediting an existing
 *  road when upgrading to a highway. */
export function linkCost(tier: LinkTier, km: number, ground: number, have: 0 | 1 | 2 | 3 = 0): number {
  const full = LINKS[tier].costPerKm * km * ground;
  const credit = have > 0 && have < tier ? LINKS[have as LinkTier].costPerKm * km * ground * LINK_RULES.upgradeCredit : 0;
  return Math.max(0, full - credit);
}

/** Game-days to lay it: length over crew pace, slower on bad ground. */
/** The part of what a place at its end makes that a road lifts: all of it, or as much as the road's price can bear (half at each end, LIFT_MOST). */
export const roadWorth = (made: number, tier: LinkTier, cost: number): number => Math.min(made, (cost * LIFT_MOST) / 2 / LINKS[tier].gdp);

export function linkDays(tier: LinkTier, km: number, ground: number): number {
  return Math.max(10, Math.ceil((km * ground) / LINKS[tier].kmPerDay));
}

/** Multiplier on a march's speed over the link a→b (≥ 1). */
export function linkSpeed(a: number, b: number): number {
  const t = linkTier(a, b);
  return t ? 1 + LINKS[t].speed : 1;
}

/** Multiplier on a supply line's cost over a→b (≤ 1). */
export function linkSupplyCost(a: number, b: number): number {
  const t = linkTier(a, b);
  const land = t ? 1 - LINKS[t].supply : 1;
  return canalBetween(a, b) ? Math.min(land, 1 - LINKS[4].supply) : land;
}

/** Barge pace over a canal between two neighbours (km/day), or 0 (and its supply discount in linkSupplyCost). */
export const canalLift = (a: number, b: number): number => canalBetween(a, b) ? CANAL.bargeKmPerDay : 0;

export function roadsSelfCheck(): boolean {
  const ok = (c: boolean, w: string) => {
    if (!c) throw new Error(`roads self-check failed: ${w}`);
  };
  ok(linkCost(2, 100, 1) > linkCost(1, 100, 1) * 4, 'a highway costs several times a road');
  ok(linkCost(2, 100, 1, 1) < linkCost(2, 100, 1) && linkCost(2, 100, 1, 1) > 0, 'upgrading a road credits it');
  ok(linkCost(1, 100, 1.8) > linkCost(1, 100, 0.6), 'hills and bog cost more than plains');
  ok(linkDays(2, 200, 1) > linkDays(1, 200, 1), 'a highway takes longer than a road');
  ok(linkSpeed(1, 2) === 1 && linkSupplyCost(1, 2) === 1, 'no link, no effect');
  ok(linkCost(3, 100, 1) > linkCost(2, 100, 1) && LINKS[3].speed > LINKS[2].speed && LINKS[3].supply > LINKS[2].supply, 'a railway costs more and carries more than a highway');
  ok(linkCost(3, 100, 1, 2) < linkCost(3, 100, 1), 'rail on a highway credits it');
  ok(LINKS[4].speed === 0 && CANAL.bargeKmPerDay > 100, 'a canal moves barges, not marches');
  return true;
}
