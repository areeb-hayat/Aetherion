/** How a country's government is minded (S11, spec 22.10): its leader first, its kind of government second. Bounded, and derived: nothing is saved. */
import { TEMPER } from '@/config/aiDictionary';
import { styleOf } from '@/config/doctrine';
import { YEAR_HOURS } from '@/config/economy';
import { GROUNDS } from '@/config/diplomacyDictionary';
import { SAFE_START } from '@/config/govern';
import { dirKey } from '@/sim/diplomacy';
import { governmentFor } from '@/sim/economy';
import { powerRanking } from '@/sim/military';
import { holderOf } from '@/store/peopleStore';
import { groundOf, playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { hard } from '@/store/hardness';

const TURN_H = 168;
export interface Temper { bold: number; warm: number; false: number }
export function temperOf(n: string): Temper {
  const s = holderOf(n, 'head').stats, L = TEMPER.leader;
  return {
    bold: L * (0.5 * s.ruthlessness + 0.5 * s.ambition) + (1 - L) * styleOf(governmentFor(n)),
    warm: 0.6 * s.charisma + 0.4 * (1 - s.ruthlessness),
    false: 0.5 * (1 - s.loyalty) + 0.5 * s.corruption,
  };
}
export const temperWord = (n: string): string => { const b = temperOf(n).bold; return TEMPER.words.find(([at]) => b < at)![1]; };

/** Its place among the world's armies, 1 the strongest. Read once a turn. */
let ranks: { turn: number; at: Map<string, number> } | null = null;
export function rankOf(n: string): number {
  const turn = Math.floor(useSimStore.getState().gameHours / TURN_H);
  if (ranks?.turn !== turn) ranks = { turn, at: new Map(powerRanking(turn * TURN_H / YEAR_HOURS).map((f, i) => [f.id, i + 1])) };
  return ranks.at.get(n) ?? 999;
}
export const resetTemper = (): void => { ranks = null; };

/** The first turns: nobody attacks the player unless the player began it, with a war on anybody or with sanctions on them (S12, war spec 19). */
export const earlyDays = (): boolean => useSimStore.getState().gameHours < SAFE_START.turns * TURN_H;
export function safeFrom(n: string, them: string): boolean {
  if (!earlyDays() || them !== playerActor()) return false;
  const d = useDiplomacyStore.getState();
  return !(d.sanctions[dirKey(them, n)] ?? []).length && !Object.values(d.wars).some((w) => w.attacker === them);
}

/** How much readier than the calibrated country this one is to go to war with `them` now: temperament, the quiet first years, and old hatred. */
export function warMood(n: string, them: string): number {
  if (safeFrom(n, them)) return 0;
  const [lo, hi] = TEMPER.war, S = TEMPER.safe, years = useSimStore.getState().gameHours / YEAR_HOURS;
  const quiet = Math.min(1, S.share + (1 - S.share) * (years / S.years));
  const hatred = useDiplomacyStore.getState().opinionOf(n, them) <= TEMPER.rival.regard ? 1 + TEMPER.rival.more : 1;
  return (lo + (hi - lo) * temperOf(n).bold) * quiet * hatred;
}
/** Two of the strongest do not fight each other without a good reason. */
export const greatRestraint = (a: string, b: string): boolean =>
  rankOf(a) <= TEMPER.great.rank && rankOf(b) <= TEMPER.great.rank && GROUNDS[groundOf(a, b).id].good < TEMPER.great.provoked;
/** Whose day it is to speak: every country once a round, on any day but the first of a turn, which already carries the market, the deals and the stocks. */
export const speaksNow = (i: number, day: number): boolean => day % 7 !== 0 && i % (hard().round * 6) === (Math.floor(day / 7) % hard().round) * 6 + (day % 7) - 1;
