/**
 * COMMAND CHANNEL (pure, no imports from stores). store/command publishes, once
 * a game day, what each unit's commander does for it; the combat and supply
 * maths read it here. Same arrangement as the other channels: the sim cannot
 * import the stores that feed it.
 */
import type { Skill } from '@/config/combatDictionary';

export interface CommandEffect {
  /** Multiplier on the unit's worth in battle, ~0.88..1.3. */
  combat: number;
  /** Share added to its supply level (a logistician's lines), 0..0.3. */
  supply: number;
  /** Points on the skills of the unit (S9), and the share of a day's morale loss spared it. */
  skills?: Partial<Record<Skill, number>>;
  steadies?: number;
}

let effects: ReadonlyMap<string, CommandEffect> = new Map();

export function publishCommand(m: ReadonlyMap<string, CommandEffect>) {
  effects = m;
}
export const commandCombat = (unitId: string): number => effects.get(unitId)?.combat ?? 1;
export const commandSupply = (unitId: string): number => effects.get(unitId)?.supply ?? 0;
export const commandSkill = (unitId: string | undefined, skill: Skill): number => (unitId === undefined ? 0 : effects.get(unitId)?.skills?.[skill] ?? 0);
export const commandSteadies = (unitId: string): number => effects.get(unitId)?.steadies ?? 0;

/** What the national doctrine adds to a skill of every unit of a nation (store/training registers it; none until then). */
let doctrine: (nation: string, skill: Skill) => number = () => 0;
export const registerDoctrine = (f: typeof doctrine): void => { doctrine = f; };
export const doctrineSkill = (nation: string | undefined, skill: Skill): number => (nation === undefined ? 0 : doctrine(nation, skill));
