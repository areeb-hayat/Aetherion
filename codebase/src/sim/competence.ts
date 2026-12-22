/**
 * ============================================================================
 *  AETHERION — COMPETENCE AND UNIT STATE  (slice S1; spec 1)
 * ============================================================================
 *  A unit's rating is per skill, 0..100, in the skills its kind uses. It is learnt in battle and drill, fades unused, and moves fire and morale. Stored as
 *  the value at `skillsAt` (game hours) and faded lazily on read, like bond and fatigue: a unit standing still is never rewritten for it.
 *  Also the unit's age and wear and its morale, kept the same way. Reads config/combatDictionary only.
 */
import { COMPETENCE, LIFE_BY_DOMAIN, MORALE, SKILLS_OF, UNIT_LIFE, UNIT_STATE, type Skill } from '@/config/combatDictionary';
import { PLAIN } from '@/config/models';
import { UNIT_TYPES } from '@/config/units';
import type { Unit } from '@/sim/units';
import { skillFor } from '@/config/difficulty';
import { commandSkill, doctrineSkill } from '@/sim/commandChannel';

const TURN_HOURS = 7 * 24;
export const YEAR_HOURS = 360 * 24;

export const skillsFor = (type: string): Skill[] => SKILLS_OF[type] ?? [];

/** What the unit itself has learnt: what was stored, faded towards the floor for the turns since. */
export function learntOf(u: Pick<Unit, 'type' | 'skills' | 'skillsAt'>, skill: Skill, now: number): number {
  const v = u.skills?.[skill] ?? COMPETENCE.start;
  const turns = Math.max(0, now - (u.skillsAt ?? now)) / TURN_HOURS;
  return Math.min(v, COMPETENCE.floor) + Math.max(0, v - COMPETENCE.floor) * Math.pow(1 - COMPETENCE.fadePerTurn, turns);
}
/** A skill as it fights: what it has learnt, what the national doctrine and its general add (S9), 0 to 100. */
export function skillOf(u: Pick<Unit, 'type' | 'skills' | 'skillsAt'> & { id?: string; nation?: string }, skill: Skill, now: number): number {
  // the difficulty's AI skill knob (D6): an AI nation's ratings are read at its multiple, never past 100
  return Math.max(0, Math.min(100, (learntOf(u, skill, now) + doctrineSkill(u.nation, skill) + commandSkill(u.id, skill)) * skillFor(u.nation)));
}

/** The unit's rating over the skills its kind uses (the mean), 0..100. */
export function competenceOf(u: Pick<Unit, 'type' | 'skills' | 'skillsAt'> & { id?: string; nation?: string }, now: number): number {
  const ss = skillsFor(u.type);
  return ss.length ? ss.reduce((n, s) => n + skillOf(u, s, now), 0) / ss.length : COMPETENCE.start;
}

/** The multiplier on a unit's fire for a skill: 1 at the starting rating, above for a veteran, below for a green unit. */
export function fireFactor(skill: number): number {
  const s = Math.max(0, Math.min(100, skill));
  return s >= COMPETENCE.start
    ? 1 + (COMPETENCE.fireSpread * (s - COMPETENCE.start)) / (100 - COMPETENCE.start)
    : 1 - (COMPETENCE.fireSpread * (COMPETENCE.start - s)) / COMPETENCE.start;
}

/** What a unit's morale holds at, as a multiplier on how much it can take before it breaks: veterans hold longer. */
export const moraleHold = (competence: number): number => 1 + (COMPETENCE.veteranHold * Math.max(0, Math.min(100, competence))) / 100;

/** The fields to spread onto the unit after it learns: `amount` in each of `skills` (each up to `most`), the rest faded to now. */
export function learn(u: Pick<Unit, 'type' | 'skills' | 'skillsAt'>, skills: readonly Skill[], amount: number, now: number, most = 100): { skills: Partial<Record<Skill, number>>; skillsAt: number } {
  const out: Partial<Record<Skill, number>> = {};
  for (const s of skillsFor(u.type)) out[s] = learntOf(u, s, now);
  for (const s of skills) if (s in out) out[s] = Math.max(out[s]!, Math.min(most, out[s]! + amount));
  return { skills: out, skillsAt: now };
}

/** Years old: a unit of the starting order counts as `startAgeYears`; one raised in the campaign is born on its day. */
export const ageYears = (u: Pick<Unit, 'born'>, now: number): number => (u.born === undefined ? UNIT_STATE.startAgeYears + now / YEAR_HOURS : (now - u.born) / YEAR_HOURS);

/** Years it serves before it is worn out. */
export const lifeOf = (u: Pick<Unit, 'type' | 'model'>): number => UNIT_LIFE[u.model ?? PLAIN[u.type] ?? ''] ?? LIFE_BY_DOMAIN[UNIT_TYPES[u.type].domain];
/** Wear: the share of its life its years have used up, and the fighting and damage on top. 1 is worn out (A6, SPEC_ARMS 10.5). */
export const wearOf = (u: Pick<Unit, 'type' | 'model' | 'born' | 'wear'>, now: number): number => ageYears(u, now) / lifeOf(u) + (u.wear ?? 0);
/** What it can still do of what it could when new. A unit with no birthday counts as sound. */
export function conditionOf(u: Pick<Unit, 'type' | 'model' | 'born' | 'wear'>, now: number): number {
  const S = UNIT_STATE;
  if (u.born === undefined) return 1;
  const w = wearOf(u, now);
  if (w <= S.sound) return 1;
  if (w <= S.worn) return 1 - ((1 - S.atWorn) * (w - S.sound)) / (S.worn - S.sound);
  return Math.max(S.floor, S.atWorn - ((S.atWorn - S.floor) * (w - S.worn)) / (S.spent - S.worn));
}
/** The birthday of a unit of the starting force: older in an army that is behind (generation), each its own. `roll`: 0..1, the unit's own. */
export function startBorn(u: Pick<Unit, 'type' | 'model'>, generation: number, roll: number, now: number): number {
  const A = UNIT_STATE.start, share = Math.max(A.least, Math.min(A.most, A.mid + A.perGen * (A.gen - generation) + (roll * 2 - 1) * A.spread));
  return now - share * lifeOf(u) * YEAR_HOURS;
}

/** Morale now, 0..100: what it was stored as, rested up for the turns since (at a rate the caller gives: rest or a base). */
export function moraleOf(u: Pick<Unit, 'morale' | 'moraleAt'>, now: number, regainPerTurn = 0): number {
  const m = u.morale ?? MORALE.full;
  return Math.min(MORALE.full, m + (regainPerTurn * Math.max(0, now - (u.moraleAt ?? now))) / TURN_HOURS);
}
