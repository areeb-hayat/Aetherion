/**
 * ============================================================================
 *  AETHERION — DIFFICULTY  (dictionary D6; spec 24.8)
 * ============================================================================
 *  Easy, Normal and Hard change ONLY four knobs; Normal is the calibrated baseline (every multiplier 1). The four:
 *    1. AI aggression and skill      how readily an AI nation goes to war (aggression) and how well it fights and plans (skill)
 *    2. costs and prices             what the PLAYER pays to build, raise and keep up (costs) and to borrow (interest)
 *    3. luck spread                  how wide a day's swing is (not how often an upset happens: that stays one in a hundred)
 *    4. warnings and help            how much the game shows before and after an order: odds, previews, advisor
 *  Nothing else (reserves, income, the world's wealth) moves with difficulty. The checks `difficulty:` hold this table to those rules.
 */
import type { Difficulty } from '@/config/ui';

export type Help = 'full' | 'standard' | 'thin';
export interface Knobs {
  /** How readily an AI nation goes to war: its appetite is read at this multiple (1 = as calibrated). */
  aggression: number;
  /** How well an AI fights and plans: its fire and its campaign planning are read at this multiple. */
  skill: number;
  /** The player's prices to build, raise and keep up units and works. */
  costs: number;
  /** The player's loan interest. */
  interest: number;
  /** The width of a day's luck swing. */
  luckSpread: number;
  /** Easy shows odds, previews and the advisor; Hard hides some. */
  help: Help;
}

export const DIFFICULTY_KNOBS: Record<Difficulty, Knobs> = {
  easy: { aggression: 0.7, skill: 0.9, costs: 0.85, interest: 0.8, luckSpread: 0.75, help: 'full' },
  normal: { aggression: 1, skill: 1, costs: 1, interest: 1, luckSpread: 1, help: 'standard' },
  hard: { aggression: 1.3, skill: 1.1, costs: 1.2, interest: 1.3, luckSpread: 1.25, help: 'thin' },
};

/** Where the running campaign's level and player come from (the session store registers itself; the sim never imports it). */
let source: () => { level: Difficulty; player: string | null } = () => ({ level: 'normal', player: null });
export const registerDifficultySource = (fn: typeof source): void => { source = fn; };

/** The knobs of the running campaign. */
export const knobs = (): Knobs => DIFFICULTY_KNOBS[source().level] ?? DIFFICULTY_KNOBS.normal;
/** The cost multiplier for what `nation` pays: the player's follows the level, every AI nation pays the calibrated price. */
/** How much the game shows before an order: full (odds and previews), standard (odds), thin (the order's cost, not its odds: Grim hides them). */
export const helpLevel = (): Help => knobs().help;
export const costsFor = (nation: string | null | undefined): number => (nation && nation === source().player ? knobs().costs : 1);
/** How well `nation` fights and plans: an AI nation's ratings are read at this multiple, the player's at 1. */
export const skillFor = (nation: string | null | undefined): number => (nation && source().player && nation !== source().player ? knobs().skill : 1);
export const interestFor = (nation: string | null | undefined): number => (nation && nation === source().player ? knobs().interest : 1);
