/**
 * Statecraft's channel (S7). No imports of stores, for the reason fearChannel has none: the diplomacy store, recruiting and
 * the coalition rules ask it questions, and store/statecraft, which reads all of them, answers. Every question has a safe
 * answer while nobody has registered (a check that loads only part of the game).
 */
import type { GroundId } from '@/config/diplomacyDictionary';
import type { TermItem } from '@/sim/peaceTerms';
import type { DemandId } from '@/sim/dialogue';

export interface Statecraft {
  /** How the person at the head of `them` bends an act that reaches them (1: not at all). */
  bend(them: string, verb: string): number;
  /** Why `actor` cannot do this to `them` now, in plain words, or null. */
  verbBlock(actor: string, them: string, verb: string): string | null;
  /** What this act would cost and risk, in plain words, where there is more to say than the act's own line; or null. */
  verbNote(actor: string, them: string, verb: string): string | null;
  /** Why `a` may not raise its duty on `b`'s goods, or null. */
  dutyBlock(a: string, b: string): string | null;
  /** Why `actor` may not start a war at all, or null (a vassal starts none). */
  warBlock(actor: string, them: string): string | null;
  /** The best reason for war the state of the world gives `a` against `b`, beyond the ones on record. */
  liveGround(a: string, b: string): GroundId | null;
  /** 0 to 100: does `a` believe `b` keeps its word. */
  trust(a: string, b: string): number;
  /** Points of infamy a country carries now; and something was done that adds to it. */
  infamy(nation: string): number;
  shame(nation: string, points: number): void;
  /** Would going to war with `them` tear up a settlement that bound nobody? */
  resuming(actor: string, them: string): boolean;
  /** Is `id` in a coalition against `attacker`, so that it defends `defender`? */
  coalitionBinds(id: string, defender: string, attacker: string): boolean;
  /** Why a country under an arms limit may not raise another unit, or null. */
  armsLimit(nation: string): string | null;
  /** Must `nation` keep its troops out of this province? */
  demilitarised(pid: number, nation: string): boolean;
  /** Which provinces that is so for today, as words: a memory of which roads are shut is kept by it. */
  demilNow(): string;
  /** `who` is making good on a demand that was refused: the war is for that and no more. */
  limited(who: string, them: string, demand: DemandId): void;
  /** A war has begun, over this reason. */
  warBegan(pk: string, attacker: string, defender: string, ground: GroundId): void;
  /** What a verb does beyond regard, trust and fear (help arrives, a mission closes). */
  verbDone(actor: string, them: string, verb: string): void;
  /** Somebody else leads this country now (a coup or a vote): part of what the last one felt is gone. */
  newLeader(nation: string): void;
  /** Agreed terms are signed: the store has moved the border and set the payments; this does the rest. */
  signed(pk: string, attacker: string, defender: string, items: readonly TermItem[], binding: boolean, now: number): void;
  /** Talks somebody hosted have ended, signed or not. */
  hosted(pk: string, mediator: string, signed: boolean): void;
}
const quiet: Statecraft = {
  bend: () => 1, verbBlock: () => null, verbNote: () => null, dutyBlock: () => null, warBlock: () => null, liveGround: () => null, trust: () => 50, infamy: () => 0, shame: () => {}, resuming: () => false,
  coalitionBinds: () => false, armsLimit: () => null, demilitarised: () => false, demilNow: () => '', limited: () => {}, warBegan: () => {}, verbDone: () => {}, newLeader: () => {}, signed: () => {}, hosted: () => {},
};
let live: Statecraft = quiet;
export const setStatecraft = (s: Partial<Statecraft>) => { live = { ...live, ...s }; };
export const statecraft = (): Statecraft => live;
