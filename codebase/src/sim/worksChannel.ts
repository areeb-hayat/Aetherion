/**
 * What is being built and made, as the one till that pays for all of it sees it (store/works). Each store that builds something says here how its works are found, named and
 * put back; nothing here imports a store, so every one of them can write to it while it loads.
 */
import type { Bag } from '@/config/stockpiles';
import type { MoneyCause } from '@/config/notices';

/** One kind of work with an end: a building, a raise, a repair, a base, a road, a wonder. */
export interface JobKind {
  /** The hour it is done, or null when there is nothing of that name any more. */
  until: (id: string) => number | null;
  /** Put the end of these back (or, with a figure below zero, forward again) by so many hours. */
  shift: (ids: ReadonlySet<string>, hours: number) => void;
  name: (id: string) => string;
  pid: (id: string) => number | undefined;
}
export const jobKinds: Record<string, JobKind> = {};

/** One bill of the turn: what it asks, and what follows when it is paid or cannot be. */
export interface Due {
  id: string; nation: string; since: number; money: number; bag: Bag; cause: MoneyCause;
  paid: () => void;
  /** Told what was missing: 'money', or the good. */
  unpaid?: (why: string) => void;
}
/** The factories' bills (store/plants): of the turn that is being settled, and as they should be next turn. */
export const factoryBills = {
  now: function* (_turns: number): Generator<undefined, Due[], void> { return []; },
  next: (_nation: string): Due[] => [],
  name: (_id: string): string => '', pid: (_id: string): number | undefined => undefined,
};
/** The bills of the enrichment and warhead plants (store/warheads), under names that begin with `atom:`; '' for everybody's. */
export const atomBill = { next: (_nation: string): Due[] => [], name: (_id: string): string => '', pid: (_id: string): number | undefined => undefined };
/** What our universities ask next turn (store/research): paid when they have worked. */
export const labBills = { next: (_nation: string): number => 0 };
export const isAtom = (id: string): boolean => id.startsWith('atom:');
/** What the player's treasury should hold when the next turn's makers are paid (store/nextTurn), and the goods left in the depot by then (store/stockpiles). */
export const nextTurnHas = { money: (): number => 0, goods: (_nation: string): Bag => ({}),
  /** The deals we shall not be able to pay next turn: their sellers wait and send nothing. */
  waiting: (): ReadonlySet<string> => new Set() };
/** How much longer building takes a country, as a share: its offices go unpaid (store/economyStore). */
export const officesSlow = { of: (_nation: string): number => 0 };
