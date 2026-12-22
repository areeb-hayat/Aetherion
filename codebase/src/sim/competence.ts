/**
 * ============================================================================
 *  AETHERION — COMPETENCE AND UNIT STATE  (slice S1; spec 1)
 * ============================================================================
 *  A unit's rating is per skill, 0..100, in the skills its kind uses. It is learnt in battle and drill, fades unused, and moves fire and morale. Stored as
 *  the value at `skillsAt` (game hours) and faded lazily on read, like bond and fatigue: a unit standing still is never rewritten for it.
 *  Also the unit's age and wear and its morale, kept the same way. Reads config/combatDictionary only.
 */
import { COMPETENCE, MORALE, SKILLS_OF, UNIT_STATE, type Skill } from '@/config/combatDictionary';
import type { Unit } from '@/sim/units';
import { skillFor } from '@/config/difficulty';
import { commandSkill, doctrineSkill } from '@/sim/commandChannel';

const TURN_HOURS = 7 * 24;
const YEAR_HOURS = 360 * 24;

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

/** Wear, 0..1: from age and from the fighting it has seen (the arms spec sets what it does to the unit). */
export const wearOf = (u: Pick<Unit, 'born' | 'wear'>, now: number): number => Math.min(1, UNIT_STATE.wearPerYear * ageYears(u, now) + (u.wear ?? 0));

/** Morale now, 0..100: what it was stored as, rested up for the turns since (at a rate the caller gives: rest or a base). */
export function moraleOf(u: Pick<Unit, 'morale' | 'moraleAt'>, now: number, regainPerTurn = 0): number {
  const m = u.morale ?? MORALE.full;
  return Math.min(MORALE.full, m + (regainPerTurn * Math.max(0, now - (u.moraleAt ?? now))) / TURN_HOURS);
}
