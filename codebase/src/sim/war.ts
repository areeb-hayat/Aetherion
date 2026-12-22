/**
 * ============================================================================
 *  AETHERION — WAR  (GDD Ch.18, operational warfare)
 * ============================================================================
 *  A war used to be a flag. `wars[pair] = true` cut trade, coloured a chip and
 *  then sat there for ever: nothing advanced, nothing was decided, and nothing
 *  could end it. That is why the AI's menu stops at sanctions — a war nobody
 *  can fight is worse than no war.
 *
 *  A war here is a FRONT and two exhausted countries:
 *
 *      front   -100 .. +100   where the fighting is, against the aggressor's aims
 *      exhaustion  0 .. 1     per side: what it is costing them at home
 *
 *  Each day the front moves by the log of the effective power ratio — effective
 *  meaning after the defender's edge and the distance the attacker has to
 *  reach. Both sides tire, the one losing ground faster. A war ends when
 *  someone takes what they came for, or when both sides have had enough, and
 *  the second is far more common — which is the point.
 *
 *  Since GDD Ch.05 a side can be more than one country (`sim/coalition`). The
 *  PRINCIPALS still define the war — the front runs between them, the two
 *  exhaustion figures are theirs, and they sign the peace — while
 *  co-belligerents add strength at the front and feel the war at home at a
 *  share. Keeping the principals distinct is what lets one front and two
 *  numbers describe a war of seventeen countries.
 *
 *  Pure: every function takes the war and returns what it becomes. The state
 *  lives in diplomacyStore, which is where the rest of the relationship lives.
 */
import { WAR_RULES } from '@/config/war';
import { COALITION } from '@/config/coalition';
import { forcesOf } from '@/sim/military';
import { getNationStat } from '@/features/menu/nationStats';

export interface War {
  /** Who declared it. The PRINCIPALS: the front runs between these two, the
   *  exhaustion figures are theirs, and the peace is signed by them. */
  attacker: string;
  defender: string;
  /** Co-belligerents (GDD Ch.05, sim/coalition). They add their strength at
   *  the front, they feel the war at home at a reduced share, and the peace
   *  reaches them — but the war is still fought BETWEEN the principals, which
   *  is what keeps a single front able to describe it. */
  attackerAllies: string[];
  defenderAllies: string[];
  /** gameHours the war began. */
  since: number;
  /** -100 (defender at the aggressor's gates) .. +100 (aggressor has won). */
  front: number;
  /** 0..1 each, what the war is costing them at home. */
  attackerExhaustion: number;
  defenderExhaustion: number;
  /** The AGGRESSOR's share of global support, 0..1, fixed when the coalitions
   *  settle on day 2 (sim/coalition.globalSupport). What decides who sanctions
   *  whom — GDD 5.2's central realism fix, that an asset freeze is a coalition
   *  action and not an automatic global response. Undefined until day 2. */
  support?: number;
  /** How ready the DEFENDER was, 0..1 — its Strategic Warning Index against
   *  this attacker when the war began (GDD 19, `sim/intelligence.warningOf`),
   *  climbing to 1 over `WAR_RULES.mobilisationDays`. A defender that saw it
   *  coming is dug in on day one; one that did not fights its first weeks
   *  without the edge its own ground should give it. Undefined = fully ready
   *  (a war from an older save, or a prospect the AI is weighing). */
  ready?: number;
  /** GDD Ch.27: attacked without a declaration AND without grounds — every
   *  week it goes on costs the attacker with the world (diplomacyStore
   *  `unprovokedBleed`). Undefined = a war fought over a casus belli. */
  unprovoked?: boolean;
  /** How good the attacker's reason was, 0 to 1 (D2 GROUNDS): what the world weighs when it picks a side (S7). Undefined = an older save. */
  cause?: number;
}

/** Which side of a war a nation is on. */
export type Side = 'attacker' | 'defender';

/** Everyone fighting on `side`, principal first. */
export function belligerents(war: War, side: Side): string[] {
  return side === 'attacker'
    ? [war.attacker, ...war.attackerAllies]
    : [war.defender, ...war.defenderAllies];
}

/** Which side `id` is on, or null if it is not in this war. */
export function sideOf(war: War, id: string): Side | null {
  if (war.attacker === id || war.attackerAllies.includes(id)) return 'attacker';
  if (war.defender === id || war.defenderAllies.includes(id)) return 'defender';
  return null;
}

export type WarOutcome =
  /** Still being fought. */
  | { kind: 'ongoing' }
  /** The front reached the line: someone took what they came for, or was
   *  driven back to their own gates. */
  | { kind: 'conquest'; winner: string; loser: string }
  /** Nobody reached the line; one side simply could not go on. Named apart
   *  from conquest because it is a different thing — a country can hold its
   *  ground and still lose the war at home, and most do. */
  | { kind: 'capitulation'; winner: string; loser: string }
  /** Both sides had enough. The commonest ending, by design. */
  | { kind: 'negotiated' };

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** How far apart two nations are, in `projectionRange` units. Population-
 *  weighted centroids, which is where a country's weight actually is. */
export function reachBetween(a: string, b: string): number {
  const ca = getNationStat(a)?.centroid;
  const cb = getNationStat(b)?.centroid;
  if (!ca || !cb) return 1;
  return Math.hypot(ca[0] - cb[0], ca[1] - cb[1]) / WAR_RULES.projectionRange;
}

/** Effective strength at the front: what a nation's forces are worth once the
 *  distance it has to reach and the ground it is standing on are counted. */
export function effectiveStrength(
  id: string,
  opts: { defending: boolean; reach: number; years: number; ready?: number },
): number {
  const raw = forcesOf(id, opts.years).total;
  // Surprise takes the defender's edge, not its army: the positions are not
  // dug and the reserves are not called up, but the soldiers are still there.
  if (opts.defending) return raw * (1 + (WAR_RULES.defenderEdge - 1) * clamp(opts.ready ?? 1, 0, 1));
  return raw / (1 + WAR_RULES.projectionSlope * opts.reach);
}

/** What a whole side is worth at the front.
 *
 *  ONE rule covers principals and allies alike: only the DEFENDER is standing
 *  on its own ground, and everyone else pays the distance to the theatre. The
 *  theatre is the defender's country, because that is where the fighting is.
 *  So the defender alone takes `defenderEdge`, and its allies pay the reach
 *  from their own centre of gravity to it exactly as the invader does.
 *
 *  An alliance is therefore worth what it can actually GET TO, and a guarantee
 *  from the far side of the world is worth a fraction of one from next door —
 *  without any separate rule having to say so. */
export function coalitionStrength(war: War, side: Side, years: number): number {
  let total = 0;
  for (const id of belligerents(war, side)) {
    const home = side === 'defender' && id === war.defender;
    total += effectiveStrength(id, {
      defending: home,
      reach: home ? 0 : reachBetween(id, war.defender),
      years,
      ready: war.ready,
    });
  }
  return total;
}

/** The daily movement of the front, positive toward the aggressor's aims.
 *  Logarithmic in the power ratio: ten times the strength is about three times
 *  the speed, not ten. */
export function frontRate(war: War, years: number): number {
  const att = coalitionStrength(war, 'attacker', years);
  const def = coalitionStrength(war, 'defender', years);
  if (att <= 0 && def <= 0) return 0;
  if (def <= 0) return WAR_RULES.frontPerDay;
  if (att <= 0) return -WAR_RULES.frontPerDay;
  const advantage = Math.log(att / def) / WAR_RULES.advantageScale;
  // A tired army does not advance, however strong it looked on paper.
  const drive = 1 - clamp(war.attackerExhaustion, 0, 1);
  const resistance = 1 - clamp(war.defenderExhaustion, 0, 1);
  const scaled = advantage >= 0 ? advantage * drive : advantage * resistance;
  return clamp(scaled, -1, 1) * WAR_RULES.frontPerDay;
}

/** How heavily this war weighs on `id`, given who it is fighting.
 *
 *  Measured against ECONOMIES, not armies. The first version compared forces,
 *  and it had the United States exhausting China into capitulation in eighteen
 *  months because the American military is four times the size — but a war is
 *  paid for out of national output, and China's economy is two thirds of
 *  America's, not a quarter of its army. Same war, three and a half years and
 *  a badly strained winner, which is what a great-power attrition war is. */
function burden(war: War, side: Side): number {
  // Measured against the whole OPPOSING COALITION rather than the principal
  // alone: a war against thirty-two countries is a heavier thing to carry than
  // a war against one, and the exhaustion clock is the only place in the model
  // that can say so. Own weight stays the principal's — an ally's economy is
  // not carrying this country's war effort.
  const mine = getNationStat(side === 'attacker' ? war.attacker : war.defender)?.gdp ?? 0;
  const foes = belligerents(war, side === 'attacker' ? 'defender' : 'attacker');
  const theirs = foes.reduce((n, id) => n + (getNationStat(id)?.gdp ?? 0), 0);
  if (mine <= 0) return WAR_RULES.burdenCap;
  return clamp(theirs / mine, 1 / WAR_RULES.burdenCap, WAR_RULES.burdenCap);
}

/** Advance a war by `days` of fighting. Pure — returns the war it becomes. */
export function advanceWar(war: War, days: number, years: number): War {
  const move = frontRate(war, years) * days;
  const front = clamp(war.front + move, -100, 100);

  const losingAttacker = move < 0;
  const cost = (side: Side, losing: boolean) =>
    WAR_RULES.exhaustionPerDay * days * burden(war, side) * (losing ? WAR_RULES.losingMultiplier : 1);

  return {
    ...war,
    front,
    ready: war.ready === undefined ? undefined : Math.min(1, war.ready + days / WAR_RULES.mobilisationDays),
    attackerExhaustion: clamp(war.attackerExhaustion + cost('attacker', losingAttacker), 0, 1),
    defenderExhaustion: clamp(war.defenderExhaustion + cost('defender', !losingAttacker), 0, 1),
  };
}

/** Has this war ended, and how? Wars are decided at the front or at home, and
 *  at home is the usual answer. */
export function outcomeOf(war: War, now: number): WarOutcome {
  if (now - war.since < WAR_RULES.minimumDays * 24) return { kind: 'ongoing' };
  if (war.front >= 100) return { kind: 'conquest', winner: war.attacker, loser: war.defender };
  if (war.front <= -100) return { kind: 'conquest', winner: war.defender, loser: war.attacker };

  // One side has broken: it accepts whatever ends the fighting, and the other
  // takes the win even if the front never reached the line.
  const { wearyEnough, breakingPoint } = WAR_RULES;
  if (war.attackerExhaustion >= breakingPoint && war.defenderExhaustion < breakingPoint) {
    return { kind: 'capitulation', winner: war.defender, loser: war.attacker };
  }
  if (war.defenderExhaustion >= breakingPoint && war.attackerExhaustion < breakingPoint) {
    return { kind: 'capitulation', winner: war.attacker, loser: war.defender };
  }
  if (war.attackerExhaustion >= wearyEnough && war.defenderExhaustion >= wearyEnough) {
    return { kind: 'negotiated' };
  }
  return { kind: 'ongoing' };
}

/** War weariness this war adds to the unrest of `id`'s provinces.
 *
 *  A co-belligerent feels it at a SHARE (`COALITION.allyWearinessShare`): an
 *  expeditionary war and a war of survival are not the same thing to live
 *  through, and a model that gave an ally the principal's exhaustion whole
 *  would be saying they were. Derived from the principal's figure rather than
 *  tracked per nation — one number a side is what a war IS here, and a second
 *  set of clocks would be state for a distinction this coarse. */
export function wearinessOf(war: War, id: string): number {
  if (id === war.attacker) return war.attackerExhaustion * WAR_RULES.unrestPerExhaustion;
  if (id === war.defender) return war.defenderExhaustion * WAR_RULES.unrestPerExhaustion;
  const side = sideOf(war, id);
  if (!side) return 0;
  const e = side === 'attacker' ? war.attackerExhaustion : war.defenderExhaustion;
  return e * WAR_RULES.unrestPerExhaustion * COALITION.allyWearinessShare;
}

/** Peacetime healing: exhaustion fades, but over years rather than months. */
export function recoverExhaustion(value: number, days: number): number {
  const years = days / 360;
  return Math.max(0, value * Math.pow(1 - WAR_RULES.recoveryPerYear, years));
}

/** A fresh war, at the border and unspent. */
export function newWar(attacker: string, defender: string, now: number, warning?: number): War {
  return {
    ready: warning,
    attacker,
    defender,
    attackerAllies: [],
    defenderAllies: [],
    since: now,
    front: 0,
    attackerExhaustion: 0,
    defenderExhaustion: 0,
  };
}

/* ---- Self-check ----------------------------------------------------------
 * The claims this model is making, each one checkable: a war can be won, a war
 * can be lost, defending is easier than attacking, distance matters, and no
 * war runs for ever. */
export function warSelfCheck(): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`war self-check failed: ${what}`);
  };
  const DAY = 24;
  const run = (attacker: string, defender: string, maxYears = 30) => {
    let war = newWar(attacker, defender, 0);
    let now = 0;
    for (let d = 0; d < maxYears * 360; d++) {
      war = advanceWar(war, 1, now / (360 * DAY));
      now += DAY;
      const out = outcomeOf(war, now);
      if (out.kind !== 'ongoing') return { out, days: d + 1, war };
    }
    return { out: { kind: 'ongoing' } as WarOutcome, days: maxYears * 360, war };
  };

  // Defending is easier than attacking: the same nation attacking itself makes
  // no headway, because the defender's edge is real.
  const mirror = newWar('FRA', 'FRA', 0);
  ok(frontRate(mirror, 0) < 0, 'an evenly matched attacker loses ground, not gains it');

  // Distance is felt. An invasion across the world goes worse than one next
  // door, for the same two sets of forces.
  ok(reachBetween('FRA', 'DEU') < reachBetween('FRA', 'JPN'), 'the map knows who is far away');

  // A great power beats a small neighbour, and it takes seasons, not days.
  const strong = run('USA', 'CUB');
  ok(strong.out.kind !== 'ongoing' && (strong.out as { winner: string }).winner === 'USA',
    `an overwhelming attacker prevails (${strong.out.kind})`);
  ok(strong.days >= 180, `and not in an afternoon (${(strong.days / 360).toFixed(1)} years)`);
  // And it ends AT THE FRONT. Conquest has to be reachable or it is a branch
  // the model can describe and never take.
  ok(strong.out.kind === 'conquest', `an overwhelming war is decided at the front (${strong.out.kind})`);

  // The reverse is hopeless: a small state attacking a great power never wins.
  const weak = run('CUB', 'USA');
  ok(weak.out.kind !== 'ongoing' && (weak.out as { winner: string }).winner === 'USA',
    `a hopeless attacker loses (${weak.out.kind})`);
  ok(weak.days < 2 * 360, `and finds out inside two years (${(weak.days / 360).toFixed(1)})`);

  // The front is not decoration. A lopsided war moves it many times faster
  // than a close one; if everything saturated the same clamp, exhaustion would
  // be deciding every war and the front would be scenery.
  ok(
    Math.abs(frontRate(newWar('USA', 'CUB', 0), 0)) > 5 * Math.abs(frontRate(newWar('RUS', 'UKR', 0), 0)),
    'the front moves faster the more lopsided the war',
  );
  ok(
    Math.abs(frontRate(newWar('IND', 'CHN', 0), 0)) < 0.8 * WAR_RULES.frontPerDay,
    'and a war between real powers does not run at the ceiling',
  );

  // Two comparable powers exhaust each other rather than conquering.
  const even = run('RUS', 'UKR');
  ok(even.out.kind !== 'ongoing', 'even a stalemate ends');
  ok(even.days > 360, `and a peer war takes years (${(even.days / 360).toFixed(1)})`);

  // NO WAR RUNS FOR EVER — the property that makes any of this safe to ship.
  for (const [a, b] of [['USA', 'CHN'], ['RUS', 'UKR'], ['IND', 'PAK'], ['EST', 'RUS'], ['PRK', 'KOR'], ['CHE', 'AUT']]) {
    const r = run(a, b, 60);
    ok(r.out.kind !== 'ongoing', `${a} vs ${b} reaches a conclusion (${r.days} days)`);
  }

  // Exhaustion is bounded, and peace heals it over years rather than never.
  const spent = run('RUS', 'UKR').war;
  ok(spent.attackerExhaustion <= 1 && spent.defenderExhaustion <= 1, 'exhaustion stays on its scale');
  ok(recoverExhaustion(1, 360) < 0.6 && recoverExhaustion(1, 360) > 0.2, 'a year of peace heals about half of it');
  ok(recoverExhaustion(1, 3600) < 0.02, 'a decade heals nearly all');

  // Weariness reaches the country, and only the countries fighting.
  const w = { ...newWar('RUS', 'UKR', 0), attackerExhaustion: 0.5 };
  ok(
    Math.abs(wearinessOf(w, 'RUS') - 0.5 * WAR_RULES.unrestPerExhaustion) < 1e-9,
    'weariness tracks exhaustion, not the declaration',
  );
  ok(wearinessOf(w, 'DEU') === 0, 'and only the belligerents feel it');
  ok(WAR_RULES.unrestPerExhaustion > 0, 'a long war is felt at home at all');
  return true;
}
