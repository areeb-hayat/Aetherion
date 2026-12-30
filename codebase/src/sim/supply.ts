/**
 * ============================================================================
 *  AETHERION — SUPPLY LINES  (WAR_MODEL slice 4, GDD 18.2)
 * ============================================================================
 *  How far each province is from home along ground a side holds — a
 *  multi-source Dijkstra over the province graph from every province the
 *  side holds at home, through every province it (or an ally) holds. A
 *  province it cannot reach that way is CUT: encircled, or behind a line the
 *  enemy has severed. That is the GDD's "encirclement exploitation" with no
 *  special case: take the ground behind a front and the units in front of it
 *  are cut off.
 */
import { SUPPLY } from '@/config/combat';
import { SUPPLY as REACH } from '@/config/combatDictionary';
import { perDay } from '@/sim/bits';
import { neighbours } from '@/sim/graph';
import { zonesBetween, roadTier } from '@/sim/movement';
import { costOf, crossingSupplyCost } from '@/sim/terrain';
import { linkSupplyCost } from '@/sim/roads';

/** km beyond home for every province a side can supply, searched outward
 *  from `sources` (its capital: the domestic hub). Home ground costs nothing
 *  to cross, so every home province joined to the capital is at 0 and a
 *  pocket cut off from it is not reached at all. `passable`: held by the side
 *  or an ally. `head`: zones a source reaches further than a depot does (a logistics hub, S7b). */
const legFull = perDay((cur, nb) =>
  zonesBetween(cur, nb) * costOf(nb, 'logistics') * crossingSupplyCost(cur, nb, roadTier(cur), roadTier(nb)) * linkSupplyCost(cur, nb));
const legCost = (cur: number, nb: number, half: boolean): number => legFull(cur, nb) * (half ? 0.5 : 1);

/** How far down the line a force stands that is on ground its side does not hold: the shortest leg in from supplied ground beside it. Undefined when none of
 *  that ground is its side's: it is encircled (spec 2: "no friendly zone on any approach"). An army that has just crossed a border is not cut off by having done so. */
export function reachFrom(field: SupplyLines, pid: number, isHome: (pid: number) => boolean): number | undefined {
  let best: number | undefined;
  for (const nb of neighbours(pid)) {
    const d = field.get(nb);
    if (d === undefined) continue;
    const all = d + legCost(nb, pid, isHome(nb));
    if (best === undefined || all < best) best = all;
  }
  return best;
}

/** The lines of one side, traced only as far as they are asked about: in a war of a hundred countries most of them never leave home, and tracing every line to the
 *  end of the connected world each day was half the game-day (S11). An answer is the same as with everything traced on the same ground: a province is settled when nothing nearer is left. */
/** Places in a pocket that is still walked through from the inside. */
const POCKET = 60;
export interface SupplyLines { get(pid: number): number | undefined; has(pid: number): boolean }
export function supplyField(sources: readonly number[], passable: (pid: number) => boolean, isHome: (pid: number) => boolean, head?: (pid: number) => number): SupplyLines {
  const dist = new Map<number, number>();
  // A small binary heap of [km, pid].
  const hk: number[] = [];
  const hv: number[] = [];
  const push = (k: number, v: number) => {
    hk.push(k);
    hv.push(v);
    let i = hk.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (hk[p] < k || (hk[p] === k && hv[p] <= v)) break;
      hk[i] = hk[p];
      hv[i] = hv[p];
      i = p;
    }
    hk[i] = k;
    hv[i] = v;
  };
  const pop = (): [number, number] => {
    const top: [number, number] = [hk[0], hv[0]];
    const lk = hk.pop()!;
    const lv = hv.pop()!;
    if (hk.length) {
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        let mk = lk;
        let mv = lv;
        if (l < hk.length && (hk[l] < mk || (hk[l] === mk && hv[l] < mv))) { m = l; mk = hk[l]; mv = hv[l]; }
        if (r < hk.length && (hk[r] < mk || (hk[r] === mk && hv[r] < mv))) { m = r; mk = hk[r]; mv = hv[r]; }
        if (m === i) break;
        hk[i] = hk[m];
        hv[i] = hv[m];
        i = m;
      }
      hk[i] = lk;
      hv[i] = lv;
    }
    return top;
  };
  for (const pid of sources) {
    const from = -(head?.(pid) ?? 0);
    dist.set(pid, from);
    push(from, pid);
  }
  const step = () => {
    const [d, cur] = pop();
    if (d > (dist.get(cur) ?? Infinity)) return;
    for (const nb of neighbours(cur)) {
      if (!passable(nb)) continue;
      // A kilometre of line costs what the ground it runs over makes it, and a
      // river or a crest on the way costs more until a road has bridged it.
      // The first leg out of home ground starts at the border, not at the home
      // centroid: half a hop (provinces are ~100-200 km across, GDD 18.2 radius 150).
      const nd = d + (isHome(nb) ? 0 : legCost(cur, nb, isHome(cur)));
      if (nd < (dist.get(nb) ?? Infinity)) {
        dist.set(nb, nd);
        push(nd, nb);
      }
    }
  };
  /** Looked at from the other end: a beachhead or a pocket is a few places wide, and to walk through it is quicker than to trace the lines to the end of the world. */
  const shut = new Set<number>();
  const pocketed = (pid: number): boolean => {
    if (shut.has(pid)) return true;
    const all = [pid], seen = new Set(all);
    for (let i = 0; i < all.length; i++) for (const nb of neighbours(all[i])) {
      if (seen.has(nb)) continue;
      if (dist.has(nb)) return false;
      if (!passable(nb)) continue;
      seen.add(nb); all.push(nb);
      if (all.length > POCKET) return false;
    }
    for (const p of all) shut.add(p);
    return true;
  };
  const get = (pid: number) => {
    // ground nobody of ours may cross has no line, and no search to the end of the world is needed to say so
    if (!dist.has(pid) && (!passable(pid) || (hk.length && pocketed(pid)))) return undefined;
    let d = dist.get(pid);
    while (hk.length && (d === undefined || hk[0] < d)) { step(); d = dist.get(pid); }
    return d;
  };
  return { get, has: (pid) => get(pid) !== undefined };
}

/** Supply at `km` beyond home: full, then the GDD's partial band, never
 *  below its floor while the line holds. undefined (unreachable): cut. */
/** Zones of a held line a depot serves in full, and where the partial band ends (config/combatDictionary SUPPLY). */
const FULL = REACH.reach.depot;
const FLOOR = REACH.reach.depot * REACH.bandFactor;

export function supplyLevel(km: number | undefined): number {
  if (km === undefined) return 0;
  if (km <= FULL) return 1;
  const t = Math.min(1, (km - FULL) / (FLOOR - FULL));
  return 1 - (1 - SUPPLY.partialFloor) * t;
}

/** What a unit fights at: its supply, or — cut off — what is left after
 *  `cutDays` hungry days at the GDD's 5% a day (what it carries feeds it first). */
export function supplyFactor(level: number, cutDays: number): number {
  return Math.max(0, (level > 0 ? level : 1) - SUPPLY.cutDecayPerDay * cutDays);
}

export function supplySelfCheck(): boolean {
  const ok = (c: boolean, w: string) => {
    if (!c) throw new Error(`supply self-check failed: ${w}`);
  };
  ok(supplyLevel(0) === 1 && supplyLevel(FULL) === 1, 'near home, full supply');
  ok(supplyLevel(FLOOR) === SUPPLY.partialFloor && supplyLevel(5000) === SUPPLY.partialFloor, 'far out, the partial floor');
  const mid = supplyLevel((FULL + FLOOR) / 2);
  ok(mid > 0.5 && mid < 1, 'and between, partial');
  ok(supplyLevel(undefined) === 0, 'no line, no supply');
  ok(supplyFactor(0, 10) === 0.5 && supplyFactor(0, SUPPLY.surrenderDays) === 0, 'cut off: 5% a day, nothing left by the 20th');
  return true;
}
