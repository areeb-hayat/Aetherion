/**
 * ============================================================================
 *  AETHERION — THE SUPPLY-SHOCK CASCADE  (GDD 14.2)
 * ============================================================================
 *  "War in a major producer region spikes global commodity prices within
 *  days, cascading to every dependent industry worldwide."
 *
 *  Since WAR_MODEL slice 8b every war is fought on the map, so a war has a
 *  geography: provinces occupied, power grids and railheads knocked out, ports
 *  shut by blockade. Whatever the ground under those provinces produces does
 *  not reach the market. Each day:
 *
 *    1  each nation loses the share of its output of each commodity that lies
 *       in its disrupted provinces (by deposit points; by area where the map
 *       holds none of a commodity the nation really produces)
 *    2  the world loses the producer-weighted sum of those shares —
 *       config/market PRODUCERS, the real producers, because the deposit
 *       index tracks acreage, not extraction
 *    3  the price answers: lost share over (supply + demand elasticity),
 *       config/market SHOCK
 *
 *  Pure: everything here is a function of who holds what, what is knocked out
 *  and what is blockaded today — all of it already state — so a reloaded game
 *  prices the world exactly as the running one did. The result is published
 *  to sim/market, which every ledger reads.
 */
import { PRODUCERS, SHOCK } from '@/config/market';
import { RESOURCES, resourceById } from '@/config/resources';
import { nationStatsMap } from '@/features/menu/nationStats';
import { useWorldStore } from '@/store/worldStore';

export interface Shock {
  /** resource id -> price multiplier above what it would otherwise be (0 = none). */
  price: Map<string, number>;
  /** resource id -> share of world supply off the market, 0..1. */
  lost: Map<string, number>;
  /** "NATION|resource" -> share of that nation's own output off the market. */
  nationLost: Map<string, number>;
}

export const NO_SHOCK: Shock = { price: new Map(), lost: new Map(), nationLost: new Map() };

/** The rest of the world's points per commodity — everyone not named in
 *  PRODUCERS — and each nation's land area: what the residual share and the
 *  area fallback are spread over. Rebuilt when the map's owners change. */
let base: { key: string; residualPoints: Map<string, number>; area: Map<string, number> } | null = null;
export function baseline() {
  const w = useWorldStore.getState();
  const key = `${w.provinceCount}:${w.sovereigntyRev}`;
  if (base?.key === key) return base;
  const residualPoints = new Map<string, number>();
  for (const stat of nationStatsMap().values()) {
    for (const [r, pts] of Object.entries(stat.resourceTotals)) {
      if (PRODUCERS[r]?.[stat.id] !== undefined) continue;
      residualPoints.set(r, (residualPoints.get(r) ?? 0) + pts);
    }
  }
  const area = new Map<string, number>();
  w.provinces.forEach((p) => {
    if (p.isSea || !p.nationId) return;
    area.set(p.nationId, (area.get(p.nationId) ?? 0) + (p.data.area ?? 0));
  });
  base = { key, residualPoints, area };
  return base;
}

/** A nation's share of world supply of `r`. */
export function worldShare(nation: string, r: string, points: number, residualPoints: number): number {
  const named = PRODUCERS[r];
  if (named?.[nation] !== undefined) return named[nation];
  const rest = named ? Math.max(0, 1 - Object.values(named).reduce((a, b) => a + b, 0)) : 1;
  return residualPoints > 0 ? (rest * points) / residualPoints : 0;
}

/** Today's shock, from the provinces whose output does not reach the market (all of it, or the share given). */
export function computeShock(disrupted: Iterable<number> | ReadonlyMap<number, number>): Shock {
  const shares: Iterable<[number, number]> = disrupted instanceof Map ? disrupted : [...(disrupted as Iterable<number>)].map((p) => [p, 1] as [number, number]);
  const world = useWorldStore.getState().provinces;
  const stats = nationStatsMap();
  const b = baseline();
  // What each nation has off the market: points by commodity, and area.
  const lostPts = new Map<string, Map<string, number>>();
  const lostArea = new Map<string, number>();
  const seen = new Set<number>();
  for (const [pid, share] of shares) {
    if (seen.has(pid)) continue;
    seen.add(pid);
    const p = world.get(pid);
    if (!p || p.isSea || !p.nationId) continue;
    const n = p.nationId;
    lostArea.set(n, (lostArea.get(n) ?? 0) + (p.data.area ?? 0) * share);
    const res = p.data.resources;
    if (!res) continue;
    let m = lostPts.get(n);
    if (!m) lostPts.set(n, (m = new Map()));
    for (const [r, pts] of Object.entries(res)) m.set(r, (m.get(r) ?? 0) + pts * share);
  }
  if (!lostArea.size) return NO_SHOCK;

  const nationLost = new Map<string, number>();
  const lost = new Map<string, number>();
  for (const [n, areaLost] of lostArea) {
    const stat = stats.get(n);
    if (!stat) continue;
    const areaFrac = Math.min(1, areaLost / Math.max(1e-12, b.area.get(n) ?? 0));
    const mine = lostPts.get(n);
    for (const r of RESOURCES) {
      const have = stat.resourceTotals[r.id] ?? 0;
      const named = PRODUCERS[r.id]?.[n] !== undefined;
      // By deposit points where the map has them; a real producer the map
      // gave none of this commodity loses it in proportion to ground lost.
      const frac = have > 0 ? Math.min(1, (mine?.get(r.id) ?? 0) / have) : named ? areaFrac : 0;
      if (frac <= 0) continue;
      nationLost.set(`${n}|${r.id}`, frac);
      const share = worldShare(n, r.id, have, b.residualPoints.get(r.id) ?? 0);
      lost.set(r.id, (lost.get(r.id) ?? 0) + share * frac);
    }
  }
  const price = new Map<string, number>();
  for (const [r, share] of lost) {
    const def = resourceById.get(r);
    if (!def) continue;
    const up = Math.min(SHOCK.maxMult - 1, share / (SHOCK.elasticity[def.category] ?? 0.3));
    if (up > 1e-6) price.set(r, up);
  }
  return { price, lost, nationLost };
}

/* ---- Self-check ---------------------------------------------------------- */
export function shockSelfCheck(): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`shock self-check failed: ${what}`);
  };
  for (const [r, named] of Object.entries(PRODUCERS)) {
    ok(resourceById.has(r), `${r} is a commodity in the catalogue`);
    const sum = Object.values(named).reduce((a, b) => a + b, 0);
    ok(sum <= 1 + 1e-9, `${r}: the named producers make no more than the world (${sum.toFixed(3)})`);
  }
  ok(computeShock([]).price.size === 0, 'nothing disrupted, nothing moves');
  return true;
}
