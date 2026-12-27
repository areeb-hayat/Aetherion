/** A turn is one week; every duration the player reads is in turns (brief 3, step 7). Light on purpose: stores, sim and screens all import it. */
import { TURN_DAYS } from '@/config/stockpiles';
import { YEAR_HOURS } from '@/config/economy';

/** Whole turns that a span of days takes, at least 1. */
export const turnsOf = (days: number) => Math.max(1, Math.ceil(days / TURN_DAYS - 1e-9));
/** "1 turn", "3 turns": the turns a span of days takes. */
export const turnWord = (days: number) => { const n = turnsOf(days); return `${n} turn${n === 1 ? '' : 's'}`; };
/** When something of ours is there, by the days left once this turn's way is made: "this turn", "in 2 turns". */
export const whenWord = (days: number) => (days <= 0.01 ? 'this turn' : `in ${turnWord(days)}`);
/** The same for a span of years. */
export const yearsWord = (years: number) => turnWord((years * YEAR_HOURS) / 24);
/** The same for a count of turns, in a sentence. */
export const turnsText = (n: number) => (n === 1 ? 'one turn' : `${n} turns`);
/** How long a stock lasts: beyond two years the count itself says nothing. */
export const forTurns = (n: number) => (n > 104 ? 'more than two years' : turnsText(n));
