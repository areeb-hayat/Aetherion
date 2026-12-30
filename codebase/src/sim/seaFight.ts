/**
 * ============================================================================
 *  AETHERION — A BATTLE AT SEA, BY PHASES  (slice S6; war spec 5, 24.2 and 24.3; pure)
 * ============================================================================
 *  Sighting     whoever finds the other first fires alone at first; submarines are found one by one, by ships that hunt them, and until then nothing fires back
 *  Engagement   the day's fire is the spec dictionary's (sim/specFire), with skill, luck and the sky over it
 *  Breaking off a side badly outmatched tries to get away; faster ships manage it more often
 *  And troops at sea: how many can be carried, and what a warship does to them.
 */
import { jobOf } from '@/config/unitJobs';
import { SEA_WAR } from '@/config/combatDictionary';
import { roll } from '@/sim/luck';
import type { UnitType } from '@/config/units';

export interface Hull { type: UnitType; strength: number }
/** A side's eyes over a stretch of sea. `sky` = it alone holds the air above. */
export const eyesOf = (ships: readonly Hull[], sky: boolean): number => ships.reduce((n, s) => n + (SEA_WAR.eyes[s.type] ?? 0) * s.strength, sky ? SEA_WAR.eyesAloft : 0);

/** Who finds whom first when two fleets come into the same water: a, b, or both at once. The better eyes usually, never always. `sight` = what the weather leaves of it: in a storm they blunder into each other. */
export function firstSight(seed: string, a: number, b: number, sight = 1): 'a' | 'b' | 'both' {
  const all = a + b;
  if (all <= 0) return 'both';
  const pa = a / all, r = roll(`${seed}|sight`);
  return r < pa * pa * sight ? 'a' : r >= 1 - (1 - pa) * (1 - pa) * sight ? 'b' : 'both';
}

/** Chance a day that a submarine is found by `hunters` full-strength ships that hunt them (their skill counted in). */
export const sonarOdds = (hunters: number, quiet: boolean): number =>
  Math.min(SEA_WAR.sonar.most, 1 - Math.pow(1 - SEA_WAR.sonar.perShip, Math.max(0, hunters))) * (quiet ? SEA_WAR.sonar.quiet : 1);
export const isFound = (seed: string, id: string, odds: number): boolean => roll(`${seed}|${id}|sonar`) < odds;

/** Does a side get away today? Only one badly outmatched tries. `pace` = its speed over the other's. */
export function breaksOff(seed: string, mine: number, theirs: number, pace: number): boolean {
  const { outmatched, chance, speed } = SEA_WAR.breakOff;
  if (mine <= 0 || theirs < mine * outmatched) return false;
  return roll(`${seed}|away`) < Math.min(0.95, Math.max(0.05, chance + speed * (pace - 1)));
}

/** Brigades a country can have at sea at once: whatever shipping can be pressed into service, and its amphibious ships by how much of them is left. */
export const seaLift = (amphibious: readonly { strength: number; model?: string }[]): number => SEA_WAR.convoy.pressed + Math.floor(amphibious.reduce((n, s) => n + s.strength * (jobOf(s)?.lift ?? SEA_WAR.convoy.perShip), 0) + 1e-9);
/** Share a brigade at sea loses in a day to enemy warships of this much force that find it unescorted. */
export const convoyLoss = (force: number): number => Math.min(1, Math.max(0, force) * SEA_WAR.convoy.dailyLoss);

export function seaFightSelfCheck(): boolean {
  const ok = (c: boolean, w: string) => { if (!c) throw new Error(`sea fight self-check failed: ${w}`); };
  ok(sonarOdds(0, false) === 0 && sonarOdds(1, false) === SEA_WAR.sonar.perShip && sonarOdds(50, false) === SEA_WAR.sonar.most, 'nobody finds a submarine without ships that hunt them, and never for certain');
  ok(sonarOdds(2, true) < sonarOdds(2, false), 'a quiet submarine is harder to find');
  let a = 0, b = 0;
  for (let i = 0; i < 2000; i++) { const s = firstSight(`t${i}`, 3, 1); if (s === 'a') a++; else if (s === 'b') b++; }
  ok(a > 5 * b && b > 0, 'the better eyes usually see first, not always');
  ok(!breaksOff('x', 2, 5, 9), 'a side that is not badly outmatched stays');
  ok(seaLift([]) === 3 && seaLift([{ strength: 1 }, { strength: 0.5 }]) === 6, 'each amphibious ship carries two brigades more');
  return true;
}
