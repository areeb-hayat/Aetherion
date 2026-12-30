/** How hard the other countries play (docs/SPEC_DOMINATION.md 13): how often they act, how many choices they weigh, how well they judge and how much they bring together. They never get anything for
 *  nothing: prices, goods, odds and rules are ours at every level. Chosen before the start; a leaf. */
import { useSessionStore } from '@/store/sessionStore';

export type Hardness = 'easy' | 'normal' | 'hard';
export interface Hard {
  label: string; says: string;
  /** How often they build, and how many things they weigh when they do. */ builds: number; choices: number;
  /** Turns between two times a country has its say with the others. */ round: number;
  /** How far they misjudge a war. */ errs: number;
  /** Units ordered a month on top of the usual; brigades a staff sends together to the place it means to attack. */ raises: number; gathers: number;
  /** How strictly research follows the plan. */ focus: number;
}
export const HARDNESS: Record<Hardness, Hard> = {
  easy: { label: 'Easy', says: 'The others build slowly, misjudge wars and seldom work together.', builds: 0.6, choices: 4, round: 6, errs: 1.4, raises: 0, gathers: 4, focus: 0.4 },
  normal: { label: 'Normal', says: 'The others follow their plans and make the mistakes leaders make.', builds: 1, choices: 8, round: 4, errs: 1, raises: 0, gathers: 6, focus: 1 },
  hard: { label: 'Hard', says: 'The others act often, weigh more choices, judge well and strike together. They pay for everything, as we do.', builds: 1.7, choices: 16, round: 3, errs: 0.45, raises: 1, gathers: 10, focus: 1.6 },
};
export const hard = (): Hard => HARDNESS[useSessionStore.getState().options.hardness ?? 'normal'];
