/**
 * ============================================================================
 *  AETHERION — SIEGE RULES  (slice S4; spec 3.3, 12.3 and 17)
 * ============================================================================
 *  Pure rules: when a city is surrounded, how long its food lasts, what a day of siege does (deaths, morale, standing), when a garrison gives up, what an
 *  assault costs, and the odds of breaking out. Numbers are config/combatDictionary SIEGE. store/siegeWar calls these once a day for each city with an enemy at
 *  it; nothing here reads a store.
 */
import { SIEGE, SUPPLY, MORALE } from '@/config/combatDictionary';
import { fireFactor } from '@/sim/competence';

/* -- the ring ----------------------------------------------------------------------------------------------------------------------------------- */

/** One zone that touches the city: a way in and out. */
export interface Approach {
  id: number;
  /** An enemy brigade stands on it. */
  enemyOn: boolean;
  /** An enemy brigade stands on a zone beside it (it is contested). */
  enemyBeside: boolean;
  /** Ground the holder cannot use: held by the enemy, or a neutral's. */
  shutGround: boolean;
  /** A brigade of the holder's side stands on it (a road kept open, or a relieving force). */
  ownOn: boolean;
}
/** Is this way into the city closed? Held by the enemy, or contested with nobody of ours standing on it. */
export const shut = (a: Approach): boolean => a.enemyOn || (!a.ownOn && (a.enemyBeside || a.shutGround));
/** The ways still open; a city with no land around it (an island town) cannot be surrounded by land. */
export const waysOpen = (approaches: readonly Approach[]): number[] => approaches.filter((a) => !shut(a)).map((a) => a.id);
export const surrounded = (approaches: readonly Approach[]): boolean => approaches.length > 0 && approaches.every(shut);

/**
 * The zones to stand on so that every approach is held or contested: the zone that shuts the most of what is still open, again and again. `touch(z)` is the
 * zones beside z. Returns null when no choice of the zones offered can close the ring.
 */
export function ringPlan(open: readonly number[], stand: readonly number[], touch: (zone: number) => readonly number[]): number[] | null {
  const left = new Set(open);
  const out: number[] = [];
  while (left.size) {
    let best = -1, most = 0;
    for (const z of [...stand].sort((a, b) => a - b)) {
      const n = (left.has(z) ? 1 : 0) + touch(z).filter((q) => q !== z && left.has(q)).length;
      if (n > most) { most = n; best = z; }
    }
    if (best < 0) return null;
    out.push(best);
    left.delete(best);
    for (const q of touch(best)) left.delete(q);
  }
  return out;
}

/* -- food --------------------------------------------------------------------------------------------------------------------------------------- */

/** Turns of food in a city when the ring closes: more in a big city, a capital and a fortified one. */
export const storesFor = (people: number, capital: boolean, fortTier: number): number => {
  const s = SIEGE.stores;
  return Math.min(s.max, s.base + s.big * Math.min(1, Math.sqrt(Math.max(0, people) / s.bigAt)) + (capital ? s.capital : 0) + s.perFort * Math.max(0, fortTier));
};

/** Share of a city's needs that `transports` air transports bring in, 0..1. */
export const airliftShare = (transports: number, people: number): number => (people <= 0 ? 1 : Math.min(1, (transports * SIEGE.airliftFeeds) / people));

/* -- a day of it --------------------------------------------------------------------------------------------------------------------------------- */

export interface SiegeState {
  /** Turns of food left, and the most it holds. */
  stores: number;
  full: number;
  /** Days since the food ran out. */
  hungryDays: number;
  /** Days in a row a road into the city has been open. */
  openDays: number;
  /** Civilians dead so far. */
  dead: number;
}
export interface SiegeDayIn {
  /** A road is open today, or ships reach its port. */
  road: boolean;
  sea: boolean;
  /** Share of its needs flown in. */
  air: number;
  /** The besieger lets civilians out. */
  corridor: boolean;
  /** Guns fell on it in the last day. */
  shelled: boolean;
  people: number;
  /** What the city weighs (sim/centre centreWeight). */
  weight: number;
}
export interface SiegeDay extends SiegeState {
  /** Civilians who died today, and who left by the corridor. */
  died: number;
  left: number;
  /** Morale the garrison loses today. */
  morale: number;
  /** Legitimacy each government loses today for it. */
  shame: { besieger: number; holder: number };
}

export function dayOfSiege(s: SiegeState, d: SiegeDayIn): SiegeDay {
  const fed = d.road || d.sea;
  const cor = SIEGE.corridor;
  const eaten = fed ? -SIEGE.refillPerTurn : (1 - Math.min(1, Math.max(0, d.air))) * (d.corridor ? cor.eats : 1);
  const stores = Math.min(s.full, Math.max(0, s.stores - eaten / 7));
  // flown in full, a city lives from day to day on what lands
  const hungry = !fed && stores <= 0 && d.air < 1;
  const hungryDays = hungry ? s.hungryDays + 1 : 0;
  const openDays = d.road ? s.openDays + 1 : 0;
  if (d.road) return { stores, full: s.full, hungryDays, openDays, dead: s.dead, died: 0, left: 0, morale: 0, shame: { besieger: 0, holder: 0 } };
  const turnsHungry = hungryDays / 7;
  const perTurn = (hungry ? Math.min(SIEGE.deaths.hungryMax, SIEGE.deaths.hungryPerTurn * Math.max(1, turnsHungry)) : SIEGE.deaths.fed) + (d.shelled ? SIEGE.deaths.shelled : 0);
  const died = (Math.max(0, d.people) * perTurn * (d.corridor ? cor.deaths : 1)) / 7;
  const shame = ((hungry ? SIEGE.shame.hungry : SIEGE.shame.fed) * Math.min(1, d.weight)) / 7;
  return {
    stores, full: s.full, hungryDays, openDays, dead: s.dead + died, died,
    left: d.corridor ? (Math.max(0, d.people) * cor.leavePerTurn) / 7 : 0,
    morale: ((hungry ? SUPPLY.moraleLossPerTurn : SIEGE.morale.fed) + (d.shelled ? SIEGE.morale.shelled : 0)) / 7,
    shame: { besieger: shame * (d.corridor ? cor.shame : 1), holder: shame * (d.corridor ? cor.shame : 1) },
  };
}

/** Does the garrison give the city up? Never while there is food; after that when its heart is gone, or at the end of what men can go without. */
export const givesUp = (s: Pick<SiegeState, 'stores' | 'hungryDays'>, morale: number): boolean =>
  s.stores <= 0 && s.hungryDays > 0 && (morale <= SIEGE.giveUpMorale || s.hungryDays >= SIEGE.lastTurns * 7);

/** Turns a siege with nobody coming lasts, played out by the rules above: a garrison starting at `morale`, shelled or not. For the checks and the forecast. */
export function turnsToFall(s: SiegeState, morale: number, day: Omit<SiegeDayIn, 'road'>): number {
  let st: SiegeState = s, m = morale;
  for (let n = 1; n <= 7 * 104; n++) {
    const r = dayOfSiege(st, { ...day, road: false });
    st = r; m = Math.max(0, m - r.morale);
    if (givesUp(st, m)) return n / 7;
  }
  return Infinity;
}

/** Unrest in a besieged province, in points: it rises with every turn of hunger. */
export const siegeUnrest = (hungryDays: number): number => Math.min(SIEGE.unrest.max, SIEGE.unrest.surrounded + SIEGE.unrest.perHungryTurn * (hungryDays / 7));

/** The share of a province's output that is its city's, lost while the ring is closed. */
export const cityShare = (cityPeople: number, provincePeople: number): number =>
  Math.min(SIEGE.cityShare[1], Math.max(SIEGE.cityShare[0], provincePeople > 0 ? cityPeople / provincePeople : 0));

/* -- assault and breakout ----------------------------------------------------------------------------------------------------------------------- */

/** The multiplier on the attackers' fire in the streets: `skill` is the mean siege rating of the units there that are trained for it, null when none is. */
export const assaultFire = (skill: number | null): number => SIEGE.assault.fire * (skill === null ? SIEGE.assault.untrained : fireFactor(skill));

/** The odds of a garrison cutting its way out through the thinnest part of the ring. */
export function breakoutOdds(garrison: number, ring: number, stacks: number): number {
  const b = SIEGE.breakout;
  const wall = ring / Math.max(1, stacks);
  if (garrison <= 0) return b.least;
  if (wall <= 0) return b.most;
  return Math.max(b.least, Math.min(b.most, b.even + b.perDoubling * Math.log2(garrison / wall)));
}

/* -- words -------------------------------------------------------------------------------------------------------------------------------------- */

/** How the food stands, in words. */
export function foodWords(s: Pick<SiegeState, 'stores' | 'hungryDays'>, sea: boolean): string {
  if (sea) return 'Ships still feed it through its port.';
  if (s.stores <= 0) return s.hungryDays >= 7 ? `The food ran out ${Math.floor(s.hungryDays / 7) === 1 ? 'a turn' : `${Math.floor(s.hungryDays / 7)} turns`} ago.` : 'The food has run out.';
  const t = Math.max(1, Math.round(s.stores));
  return `Food for about ${t === 1 ? 'one more turn' : `${t} more turns`}.`;
}

export function siegeSelfCheck(): boolean {
  const ok = (c: boolean, w: string) => { if (!c) throw new Error(`siege self-check failed: ${w}`); };
  ok(!surrounded([]) && MORALE.full > SIEGE.giveUpMorale, 'an island town is not surrounded by land');
  return true;
}
