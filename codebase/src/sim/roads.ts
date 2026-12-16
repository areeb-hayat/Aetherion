/**
 * ============================================================================
 *  AETHERION — ROAD AND HIGHWAY LINKS  (WAR_MODEL slice 12b; pure)
 * ============================================================================
 *  What a link costs and how long it takes, and what a link does to a march,
 *  a supply line and a district's output. The state lives in store/roadStore.
 */
import { LINKS, LINK_RULES, type LinkTier } from '@/config/roads';
import { linkTier } from '@/sim/roadChannel';

/** Dollars to lay `tier` over `km` of ground that costs `ground`× to build on
 *  (1 = average; config/terrain `roadworks`, capped), crediting an existing
 *  road when upgrading to a highway. */
export function linkCost(tier: LinkTier, km: number, ground: number, have: 0 | 1 | 2 = 0): number {
  const full = LINKS[tier].costPerKm * km * ground;
  const credit = have > 0 && have < tier ? LINKS[have as LinkTier].costPerKm * km * ground * LINK_RULES.upgradeCredit : 0;
  return Math.max(0, full - credit);
}

/** Game-days to lay it: length over crew pace, slower on bad ground. */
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
  return t ? 1 - LINKS[t].supply : 1;
}

export function roadsSelfCheck(): boolean {
  const ok = (c: boolean, w: string) => {
    if (!c) throw new Error(`roads self-check failed: ${w}`);
  };
  ok(linkCost(2, 100, 1) > linkCost(1, 100, 1) * 4, 'a highway costs several times a road');
  ok(linkCost(2, 100, 1, 1) < linkCost(2, 100, 1) && linkCost(2, 100, 1, 1) > 0, 'upgrading a road credits it');
  ok(linkCost(1, 100, 1.8) > linkCost(1, 100, 0.6), 'hills and bog cost more than plains');
  ok(linkDays(2, 200, 1) > linkDays(1, 200, 1), 'a highway takes longer than a road');
  ok(linkSpeed(1, 2) === 1 && linkSupplyCost(1, 2) === 1, 'no link, no effect');
  return true;
}
