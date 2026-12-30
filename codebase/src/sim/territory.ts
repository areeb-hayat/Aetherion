/**
 * ============================================================================
 *  AETHERION — TERRITORY  (GDD Ch.18/28, what a peace settles)
 * ============================================================================
 *  `sim/war.ts` decides who won and what the war cost. Until now that was the
 *  whole story: the loser paid an indemnity, carried a scar, and kept every
 *  square kilometre it started with. A war that changes nothing on the map is
 *  why `WAR_RULES.truceYears` had to exist as a stand-in — a peace that settles
 *  nothing cannot stop the same two states fighting again next year.
 *
 *  Here a peace MOVES THE BORDER:
 *
 *    how much   scales with how far the front actually got, so an armistice at
 *               the start line settles nothing and only a war carried to its
 *               conclusion annexes anything
 *    which      the loser's provinces NEAREST the winner — an invader takes
 *               the near side, and the map should not produce enclaves on the
 *               far coast because a sort was arbitrary
 *    never      the loser's capital, or its core. States do not disappear;
 *               every index in the simulation is built on the fact
 *
 *  And what is taken is HELD, at a price: a conquered province resents its new
 *  flag for a generation (`occupationUnrest`), and the loser carries a specific
 *  claim to specific ground for longer than the truce lasts. That is what makes
 *  a peace settle something.
 *
 *  Pure, apart from reading the world: no state lives here. The annexation
 *  record is diplomacyStore's, next to the rest of the settlement.
 */
import { seatWork } from '@/sim/seats';
import { useSimStore } from '@/store/simStore';
import { TERRITORY } from '@/config/territory';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { getNationStat } from '@/features/menu/nationStats';

/** One province that changed hands, as recorded in the peace. */
export interface Annexation {
  /** Who lost it. */
  from: string;
  /** Who holds it now. */
  to: string;
  /** gameHours of the peace that transferred it. */
  since: number;
}

/** How many of the loser's provinces a peace at this front position takes.
 *
 *  Zero below `minFront`, then linear to `maxShare` at a full conquest — the
 *  front is already the model's measure of how far the war got, so the
 *  settlement reads it rather than inventing a second one.
 *
 *  `front` is oriented TOWARD THE WINNER, and a negative one takes nothing.
 *  That is the whole difference between winning a war and taking ground: an
 *  invader whose enemy collapsed at home while the front stood at the border
 *  has won and holds none of it, which is the ordinary shape of a
 *  capitulation. */
export function spoilsCount(front: number, loserProvinces: number): number {
  const reach = (front - TERRITORY.minFront) / (100 - TERRITORY.minFront);
  if (reach <= 0 || loserProvinces <= 0) return 0;
  const share = Math.min(1, reach) * TERRITORY.maxShare;
  // The core the loser keeps whatever happens.
  const core = Math.max(TERRITORY.coreFloor, Math.floor(loserProvinces * TERRITORY.coreShare));
  return Math.max(0, Math.min(Math.round(loserProvinces * share), loserProvinces - core));
}

/** The province holding a nation's capital — never transferred, at any front.
 *  Read from the city layer's capital flag, falling back to the nation's most
 *  populous province, which is what a capital nearly always is. */
/* Asked for two nations in every fear and opinion reading, and walking a big
 * nation's provinces each time was a fifteenth of a game-day. The answer moves
 * only when ground changes hands (and, for the biggest-province fallback, at
 * most once a day). */
let capitals = new Map<string, number | null>();
let capitalsRev = -1, capitalsDay = -1, capitalsCount = -1;
let capitalsCities: unknown = null;
export function capitalProvinceOf(nationId: string): number | null {
  const { cities, sovereigntyRev, provinceCount } = useWorldStore.getState();
  const day = Math.floor(useSimStore.getState().gameHours / 24);
  if (sovereigntyRev !== capitalsRev || day !== capitalsDay || provinceCount !== capitalsCount || cities !== capitalsCities) {
    capitals = new Map();
    capitalsRev = sovereigntyRev; capitalsDay = day; capitalsCount = provinceCount;
    capitalsCities = cities;
  }
  let at = capitals.get(nationId);
  if (at === undefined) capitals.set(nationId, (at = findCapital(nationId)));
  return at;
}

/** Is this the seat of its country's government, or was it until an enemy took it? */
export function isSeat(pid: number): boolean {
  const n = useWorldStore.getState().provinces.get(pid)?.nationId; if (!n) return false;
  return capitalProvinceOf(n) === pid || (seatWork.of(n) !== undefined && firstSeatOf(n) === pid);
}
function findCapital(nationId: string): number | null {
  const moved = seatWork.of(nationId);
  return moved !== undefined && useWorldStore.getState().provinces.get(moved)?.nationId === nationId ? moved : firstSeatOf(nationId);
}
/** The capital by right, wherever the government sits today. */
export function firstSeatOf(nationId: string): number | null {
  const { cities, provinces } = useWorldStore.getState();
  let flagged: number | null = null;
  let flaggedPop = -1;
  for (const c of cities) {
    if (!c.cap || !c.province) continue;
    if (provinces.get(c.province)?.nationId !== nationId) continue;
    if (c.pop > flaggedPop) {
      flagged = c.province;
      flaggedPop = c.pop;
    }
  }
  if (flagged !== null) return flagged;

  let biggest: number | null = null;
  let biggestPop = -1;
  for (const id of provincesOf(nationId)) {
    const pop = provinces.get(id)?.data.population ?? 0;
    if (pop > biggestPop) {
      biggest = id;
      biggestPop = pop;
    }
  }
  return biggest;
}

/** Which provinces a victorious `winner` takes from `loser`.
 *
 *  Ranked by distance from the winner's population-weighted centroid: an army
 *  takes the ground it reached, and the ground it reached is the near side.
 *  Ties broken by province id so the same peace always transfers the same
 *  provinces — determinism is checked, and a `sort` over equal keys is not
 *  stable across engines. */
export function spoilsFrom(winner: string, loser: string, front: number): number[] {
  const held = provincesOf(loser);
  const take = spoilsCount(front, held.length);
  if (take <= 0) return [];

  const capital = capitalProvinceOf(loser);
  const { provinces } = useWorldStore.getState();
  const from = getNationStat(winner)?.centroid;
  if (!from) return [];

  const ranked = held
    .filter((id) => id !== capital)
    .map((id) => {
      const c = provinces.get(id)!.centroid;
      return { id, d: Math.hypot(c[0] - from[0], c[1] - from[1]) };
    })
    .sort((a, b) => a.d - b.d || a.id - b.id);

  return ranked.slice(0, take).map((r) => r.id);
}

/** A war fought with units settles what it TOOK (WAR_MODEL slice 3): the
 *  provinces the winner holds, never the capital, at most as many as the
 *  front allows (`spoilsCount`), the nearest-first rule replaced by the map. */
export function spoilsFromOccupation(loser: string, front: number, occupied: readonly number[]): number[] {
  const capital = capitalProvinceOf(loser);
  const take = spoilsCount(front, provincesOf(loser).length);
  return [...occupied].filter((id) => id !== capital).sort((a, b) => a - b).slice(0, Math.max(0, take));
}

/** What holding a conquered province costs, in unrest points, `now` hours into
 *  the campaign. Full weight at the annexation, nothing after a generation —
 *  linear, because there is no measurement that would justify a curve and
 *  inventing one would be a threshold pretending to be a model. */
export function occupationUnrest(a: Annexation, now: number): number {
  const years = (now - a.since) / (360 * 24);
  if (years >= TERRITORY.resentmentYears) return 0;
  return TERRITORY.resentmentUnrest * (1 - years / TERRITORY.resentmentYears);
}

/** Has `loser`'s claim on the ground it lost passed out of living politics? */
export function claimExpired(a: Annexation, now: number): boolean {
  return (now - a.since) / (360 * 24) >= TERRITORY.revanchism.years;
}

/* ---- Self-check ----------------------------------------------------------
 * The promises this model makes, each one checkable: a stalled war takes
 * nothing, a won war takes a march, no state is ever wiped off the map, the
 * ground taken is the near side, and holding it costs something that fades. */
export function territorySelfCheck(): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`territory self-check failed: ${what}`);
  };
  const DAY = 24;
  const YEAR = 360 * DAY;

  /* -- how much ---------------------------------------------------------- */
  ok(spoilsCount(0, 400) === 0, 'a front at the start line settles nothing');
  ok(spoilsCount(TERRITORY.minFront, 400) === 0, 'nor one that barely moved');
  ok(spoilsCount(100, 400) > 0, 'a war carried to its conclusion takes ground');
  ok(
    spoilsCount(100, 400) <= Math.round(400 * TERRITORY.maxShare),
    'and takes a march, not a country',
  );
  ok(spoilsCount(60, 400) < spoilsCount(100, 400), 'the further the front got, the more it takes');
  ok(spoilsCount(-100, 400) === 0, 'a winner whose front never advanced takes nothing');
  ok(spoilsCount(-1, 400) === 0, 'nor one who was pushed back a step');

  /* -- states do not disappear ------------------------------------------- */
  for (const n of [1, 2, 3, 5, 12, 400, 2369]) {
    const taken = spoilsCount(100, n);
    ok(taken < n, `a nation of ${n} provinces survives its worst defeat (lost ${taken})`);
    ok(
      n - taken >= Math.max(TERRITORY.coreFloor, Math.floor(n * TERRITORY.coreShare)),
      `and keeps its core (${n} -> ${n - taken})`,
    );
  }
  ok(spoilsCount(100, 1) === 0, 'a one-province state cannot be annexed out of existence');

  /* -- which ground ------------------------------------------------------ */
  // Requires the world; skipped before it loads (the self-check runs on boot).
  if (useWorldStore.getState().loaded) {
    const cap = capitalProvinceOf('FRA');
    ok(cap !== null, 'a nation has a capital province');
    const spoils = spoilsFrom('DEU', 'FRA', 100);
    ok(spoils.length > 0, 'a decisive war against a neighbour takes provinces');
    ok(!spoils.includes(cap as number), 'and never the capital');
    ok(new Set(spoils).size === spoils.length, 'no province is taken twice');
    const held = new Set(provincesOf('FRA'));
    ok(spoils.every((id) => held.has(id)), 'and every province taken was the loser\'s to lose');

    // The near side, not an arbitrary side: what Germany takes from France
    // sits closer to Germany than France's average province does.
    const { provinces } = useWorldStore.getState();
    const from = getNationStat('DEU')!.centroid!;
    const dist = (id: number) => {
      const c = provinces.get(id)!.centroid;
      return Math.hypot(c[0] - from[0], c[1] - from[1]);
    };
    const takenMean = spoils.reduce((s, id) => s + dist(id), 0) / spoils.length;
    const allMean = [...held].reduce((s, id) => s + dist(id), 0) / held.size;
    ok(takenMean < allMean, 'the ground taken is the ground nearest the invader');

    // Determinism: the same peace transfers the same provinces.
    ok(spoilsFrom('DEU', 'FRA', 100).join() === spoils.join(), 'the same peace takes the same ground');

    // That population MOVES with the border is proved against the real path in
    // `pnpm check`, where a transfer can actually be made: asserting it here
    // would mean a self-check that runs on every boot rearranging the world.
  }

  /* -- what it costs to hold --------------------------------------------- */
  const a: Annexation = { from: 'FRA', to: 'DEU', since: 0 };
  ok(occupationUnrest(a, 0) === TERRITORY.resentmentUnrest, 'a province resents its new flag at once');
  ok(
    occupationUnrest(a, 10 * YEAR) < occupationUnrest(a, YEAR),
    'and less as the years pass',
  );
  ok(occupationUnrest(a, TERRITORY.resentmentYears * YEAR) === 0, 'a generation forgets');
  ok(occupationUnrest(a, 100 * YEAR) === 0, 'and never resents in the negative');
  ok(!claimExpired(a, 0), 'the claim to lost ground stands at the peace');
  ok(claimExpired(a, TERRITORY.revanchism.years * YEAR), 'and lapses within a lifetime');
  return true;
}
