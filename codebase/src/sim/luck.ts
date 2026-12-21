/**
 * ============================================================================
 *  AETHERION — SEEDED LUCK  (slice S1; spec 1 and 12 item 4)
 * ============================================================================
 *  One generator per engagement: the seed is the turn, the battle and the day. Same save, same result. Draws are independent (nothing is smoothed, so a
 *  streak of upsets and a long stretch of none are both possible); the swing is small and bounded; an UPSET needs several lined-up factors to be
 *  eligible and then happens about one time in a hundred. Reads config/combatDictionary LUCK only.
 */
import { LUCK } from '@/config/combatDictionary';
import { knobs } from '@/config/difficulty';

/** A 32-bit hash of a string (FNV-1a then a mixing round), the one source of every draw. */
export function hash32(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;
  return h >>> 0;
}
/** A draw in [0, 1) for a seed string. */
export const roll = (seed: string): number => hash32(seed) / 4294967296;

/** The seed of one engagement on one day. */
export const engagementSeed = (turn: number, battle: string, day: number): string => `${turn}|${battle}|${day}`;

/** The multiplier on a side's fire for the day: near 1, swinging by at most `maxSwing`, wider the more uncertain the fight (fog, bad weather, surprise, new doctrine, low competence, bad supply). */
export function swing(seed: string, uncertainty = 0): number {
  // the difficulty widens or narrows the day's swing (D6) but never past the bound: an upset stays one in a hundred
  const width = Math.min(LUCK.maxSwing, (LUCK.swing + LUCK.perUncertainty * Math.max(0, uncertainty)) * knobs().luckSpread);
  return 1 + (roll(`${seed}|swing`) * 2 - 1) * width;
}

/** Factors a weaker side needs lined up for an upset over a stronger one `gap` generations ahead. */
export const factorsNeeded = (gap: number): number => LUCK.factorsNeeded[Math.min(3, Math.max(0, Math.round(gap)))] ?? LUCK.factorsNeeded[3];

/** Can the weaker side win against the odds at all? Only when enough factors line up: competence gap, exercises, terrain, surprise, enemy air-defence failure, enemy supply failure. */
export const upsetEligible = (gap: number, factors: readonly string[]): boolean => new Set(factors).size >= factorsNeeded(gap);

/** An upset, drawn independently for this engagement: false unless eligible, then one time in `upsetRate`. The factors that made it are returned for the report. */
export function upset(seed: string, gap: number, factors: readonly string[]): { happens: boolean; factors: string[] } {
  const f = [...new Set(factors)];
  return { happens: upsetEligible(gap, f) && roll(`${seed}|upset`) < LUCK.upsetRate, factors: f };
}

/** A bonus from one cause, cut to the single-factor cap: no one cause beats a two-generation gap alone. */
export const capFactor = (bonus: number): number => Math.min(LUCK.singleFactorCap, Math.max(-LUCK.singleFactorCap, bonus));
