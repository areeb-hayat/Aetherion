/** What a brigade is worth in a fight (docs/SPEC_CLEAR_PLAY.md 6): what it is, not what its country spends. A plain brigade of the world's middle generation, whole and rested, is 1.3 (config/units weights). */
import { genQuality } from '@/config/military';
import { weightOf } from '@/config/models';
import { commandCombat } from '@/sim/commandChannel';
import { forcesOf } from '@/sim/military';
import { effectiveness, type Unit } from '@/sim/units';

/** The generation of what it is equipped with: that of whoever made it, on the day it was formed. */
export const gearOf = (u: Pick<Unit, 'gen' | 'nation'>): number => u.gen ?? forcesOf(u.nation).generation;
export const GEAR_WORDS: [number, string][] = [[4.5, 'The newest equipment'], [4, 'Modern equipment'], [3.4, 'Ageing equipment'], [2.9, 'Old equipment'], [0, 'Very old equipment']];
export const gearWords = (u: Pick<Unit, 'gen' | 'nation'>): string => GEAR_WORDS.find(([g]) => gearOf(u) >= g - 1e-9)![1];
/** Kind and model, equipment, strength, experience, age and whoever leads it. Supply, morale, training and the ground are the day's (store/zoneFight). */
export const landWorth = (u: Unit): number => weightOf(u) * genQuality(gearOf(u)) * u.strength * effectiveness(u) * commandCombat(u.id);
