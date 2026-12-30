/**
 * ============================================================================
 *  AETHERION — FIGHTS IN THE AIR  (slice S5; spec 4 and 24.2; pure)
 * ============================================================================
 *  What sim/air's strike sequence does not cover, all from config/combatDictionary AIR_WAR:
 *    the contest of a sky   fighters on patrol over the same air wear each other down, day by day
 *    the way in             the shield sites a strike crosses fire on it too, and a stealthy or low-flying aircraft is found less
 *    the salvo              each missile is shot at on its own, seeded; every shot is one fewer that site has this turn; the rest leak through
 *    the shield             a strong site draws part of the blow on itself
 *  Nothing here reads a store.
 */
import { airRoleOf } from '@/config/unitJobs';
import { AIR } from '@/config/air';
import { AIR_WAR, SUPPLY } from '@/config/combatDictionary';
import { codeOf, modelByCode } from '@/config/models';
import type { UnitType } from '@/config/units';
import { roll } from '@/sim/luck';

type Kind = { type: UnitType; model?: string };

/** Share of an air-defence site's fire that finds this aircraft: 1 for most, less for stealth and for those that fly low. */
export const exposureOf = (u: Kind): number => AIR_WAR.exposure[codeOf(u)] ?? 1;
export const isStealthy = (u: Kind): boolean => exposureOf(u) <= AIR_WAR.stealthy;
/** The generation of what it flies. */
export const generationOf = (u: Kind): number => modelByCode.get(codeOf(u))?.gen ?? 3;

/** How many of its aircraft a base gets up with its runways at this health (1 whole; `shut` or less is shut, which refuses flying altogether). */
export function sortiesAt(health: number, shut: number): number {
  const hurt = Math.max(0, Math.min(1, (1 - health) / (1 - shut)));
  return 1 - hurt * (1 - AIR_WAR.crateredSorties);
}

/** Fire of a side short of ammunition: full with none unmet, down to the same floor a brigade out of supply has. */
export const supplyFire = (unmet: number): number => 1 - (1 - SUPPLY.fireWhenOut) * Math.max(0, Math.min(1, unmet));

/* -- the contest of a sky ------------------------------------------------------------------------------------------------ */

export interface Patrol {
  id: string;
  nation: string;
  type: UnitType;
  /** Where it holds its patrol. */
  station: number;
  /** Worth in the air now (what it can lose from). */
  power: number;
  /** Multiplier on its fire: skill, supply, luck, early warning. */
  fire: number;
}
const punch = (x: Patrol) => x.power * (airRoleOf(x)?.airToAir ?? 0) * x.fire;

export interface SkyDay {
  /** Share of strength lost, by squadron. */
  losses: Map<string, number>;
  /** Worth shot down, by the squadron that did it. */
  downedBy: Map<string, number>;
  /** Whom each squadron fought. */
  met: Map<string, string[]>;
}

/** One day of patrols meeting: each squadron shares its fire among the enemy patrols near enough, by their size. `meet` says whether two are enemies over the same air. */
export function contestSky(all: readonly Patrol[], meet: (a: Patrol, b: Patrol) => boolean): SkyDay {
  const losses = new Map<string, number>(), downedBy = new Map<string, number>(), met = new Map<string, string[]>();
  const hits = new Map<string, { by: string; fire: number }[]>();
  for (const x of all) {
    const foes = all.filter((y) => y.power > 0 && meet(x, y));
    if (!foes.length) continue;
    met.set(x.id, foes.map((y) => y.id));
    const total = foes.reduce((n, y) => n + y.power, 0);
    for (const y of foes) {
      const list = hits.get(y.id) ?? [];
      list.push({ by: x.id, fire: (punch(x) * y.power) / total });
      hits.set(y.id, list);
    }
  }
  for (const y of all) {
    const from = hits.get(y.id);
    if (!from || y.power <= 0) continue;
    const fire = from.reduce((n, h) => n + h.fire, 0);
    if (fire <= 0) continue;
    const loss = Math.min(AIR_WAR.contestMost, (AIR.dailyLoss * fire) / y.power);
    losses.set(y.id, loss);
    for (const h of from) downedBy.set(h.by, (downedBy.get(h.by) ?? 0) + (loss * y.power * h.fire) / fire);
  }
  return { losses, downedBy, met };
}

export type SkyState = 'ours' | 'theirs' | 'contested';
/** Who holds a sky, from each side's fighting strength over it; null when nobody flies there. */
export function holderOf(ours: number, theirs: number): SkyState | null {
  const t = ours + theirs;
  if (t <= 0) return null;
  return ours / t >= AIR_WAR.holdsAt ? 'ours' : theirs / t >= AIR_WAR.holdsAt ? 'theirs' : 'contested';
}

/* -- the way in ---------------------------------------------------------------------------------------------------------- */

/** Whether a straight flight from `a` to `b` (map points, the map wrapping every `period`) passes within `radius` of `c`. */
export function crosses(a: readonly [number, number], b: readonly [number, number], c: readonly [number, number], radius: number, period: number): boolean {
  const near = (x: number) => x - Math.round(x / period) * period;
  const bx = near(b[0] - a[0]), by = b[1] - a[1], len2 = bx * bx + by * by;
  // the circle may lie on the map's other edge: try it from both ends of the flight
  for (const cx of [near(c[0] - a[0]), bx + near(c[0] - b[0])]) {
    const cy = c[1] - a[1];
    const t = len2 > 0 ? Math.max(0, Math.min(1, (cx * bx + cy * by) / len2)) : 0;
    if (Math.hypot(cx - t * bx, cy - t * by) <= radius) return true;
  }
  return false;
}

/* -- missiles against the shield ------------------------------------------------------------------------------------------- */

export interface Shooter {
  id: string;
  /** Shots it has left this turn. */
  shots: number;
  /** Chance one shot stops one missile. */
  chance: number;
}
export type MissileBuild = keyof typeof AIR_WAR.slips;

/** The missiles `shooters` can fire at in a turn. */
export const shotsOf = (type: string): number => AIR_WAR.shotsPerTurn[type] ?? 0;

export interface SalvoOutcome { stopped: number; spent: Map<string, number>; stoppedBy: Map<string, number> }
/** A salvo comes in: each missile meets the sites one after another, best first, until one stops it or none has a shot left. Seeded per missile and site. */
export function meetSalvo(missiles: number, shooters: readonly Shooter[], seed: string, build: MissileBuild = 'plain'): SalvoOutcome {
  const spent = new Map<string, number>(), stoppedBy = new Map<string, number>();
  const line = shooters.filter((x) => x.chance > 0 && x.shots >= 1).map((x) => ({ ...x, shots: Math.floor(x.shots) })).sort((a, b) => b.chance - a.chance || (a.id < b.id ? -1 : 1));
  let stopped = 0;
  for (let i = 0; i < missiles; i++) {
    for (const x of line) {
      if (x.shots <= 0) continue;
      x.shots--;
      spent.set(x.id, (spent.get(x.id) ?? 0) + 1);
      if (roll(`${seed}|${i}|${x.id}`) < Math.min(1, x.chance) * AIR_WAR.slips[build]) {
        stopped++;
        stoppedBy.set(x.id, (stoppedBy.get(x.id) ?? 0) + 1);
        break;
      }
    }
  }
  return { stopped, spent, stoppedBy };
}

/** Share of a strike's damage the best site over the target takes on itself, by its effectiveness. */
export const drawn = (effectiveness: number): number => (effectiveness >= AIR_WAR.absorb.least ? AIR_WAR.absorb.share * Math.min(1, effectiveness) : 0);
/** What still reaches the ground once a site has drawn its share: nothing, when what is left is too weak to matter under a strong site. */
export const reaches = (hp: number, share: number): number => { const left = hp * (1 - share); return share > 0 && left < AIR_WAR.absorb.weak ? 0 : left; };

/* -- self-check ------------------------------------------------------------------------------------------------------------ */

export function airFightSelfCheck(): boolean {
  const ok = (c: boolean, w: string) => { if (!c) throw new Error(`air fight self-check failed: ${w}`); };
  const p = (id: string, nation: string, power = 1): Patrol => ({ id, nation, type: 'FIGHTER', station: 1, power, fire: 1 });
  const foes = (a: Patrol, b: Patrol) => a.nation !== b.nation;
  const even = contestSky([p('a', 'A'), p('b', 'B')], foes);
  ok(Math.abs(even.losses.get('a')! - even.losses.get('b')!) < 1e-12 && even.losses.get('a')! > 0, 'equal patrols lose alike');
  const two = contestSky([p('a', 'A'), p('a2', 'A'), p('b', 'B')], foes);
  ok(two.losses.get('b')! > two.losses.get('a')! && contestSky([p('a', 'A'), p('c', 'A')], foes).losses.size === 0, 'numbers tell, and friends do not fight');
  ok(contestSky([p('a', 'A', 100), p('b', 'B')], foes).losses.get('b') === AIR_WAR.contestMost, 'a hopeless patrol breaks off');
  ok(crosses([0, 0], [10, 0], [5, 1], 2, 1000) && !crosses([0, 0], [10, 0], [5, 3], 2, 1000) && !crosses([0, 0], [10, 0], [14, 0], 2, 1000), 'a flight crosses only the circles on its way');
  ok(crosses([490, 0], [-490, 0], [499, 0], 2, 1000) && !crosses([490, 0], [-490, 0], [0, 0], 2, 1000), 'and it flies the short way round the map');
  const s: Shooter[] = [{ id: 's', shots: 10, chance: 1 }];
  ok(meetSalvo(10, s, 'x').stopped === 10 && meetSalvo(30, s, 'x').stopped === 10, 'a site stops what it has shots for, and the rest leak');
  ok(reaches(100, drawn(1)) < 100 && drawn(AIR_WAR.absorb.least - 0.01) === 0, 'only a strong site draws the blow');
  return true;
}
