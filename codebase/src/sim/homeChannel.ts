/**
 * What governing changes for the layers below it (S12): how far a country is called up, whether its factories work for the war, and how much of its yield we get from
 * angry ground. Asked for, never pushed: the stores that decide say where they are, so a loaded save is right from its first hour. It imports nothing but names.
 */
import type { PopClass } from '@/config/pops';
import type { PolicyId } from '@/config/policy';
export interface HomeView {
  /** Multiplies output. */ output: number;
  /** Multiplies the turns a unit takes to raise. */ raise: number;
  /** Multiplies how strong its neighbours think it. */ fear: number;
  /** Multiply what arms plants and ammunition works make. */ arms: number; shells: number;
  /** Spirit its units get back a turn on top of rest: what the government tells them. */ heart: number;
}
const PEACE: HomeView = { output: 1, raise: 1, fear: 1, arms: 1, shells: 1, heart: 0 };
let home: (nation: string) => HomeView = () => PEACE, yieldOf: (pid: number) => number = () => 1;
export const setHomeSource = (f: typeof home): void => { home = f; };
export const setYieldSource = (f: typeof yieldOf): void => { yieldOf = f; };
export const atHome = (nation: string): HomeView => home(nation);
/** What anger leaves of an occupied province's yield, 0 to 1. */
export const angryYield = (pid: number): number => yieldOf(pid);
export const PEACETIME = PEACE;
/** Land won by war or treaty (store/assimilation): how far a place is ours at heart, the unrest its way brings and the part of its goods it gives; null for land that was always ours. */
export interface NewLand { heart: number; mood: number; gives: number }
let placeOf: (pid: number) => NewLand | null = () => null, newLand: (nation: string) => number = () => 0;
export const setPlaceSource = (f: typeof placeOf): void => { placeOf = f; };
export const setNewLandSource = (f: typeof newLand): void => { newLand = f; };
export const newLandAt = (pid: number): NewLand | null => placeOf(pid);
/** The share of a country's output that its new land does not give yet. */
export const newLandLost = (nation: string): number => newLand(nation);
let settle: (from: string, to: string) => number = () => 1;
export const setSettleSource = (f: typeof settle): void => { settle = f; };
/** How long a people taken from `from` minds the flag of `to`, against the usual. */
export const settleShare = (from: string, to: string): number => settle(from, to);

/** Politics at home (store/home), for the layers below it: what we did for people, who holds a grudge, which laws a programme that is not ours has set. */
export type Fall = 'election' | 'struggle' | 'coup';
export interface HomePolitics {
  /** Points of support earned, or faded away. */ credit: (nation: string) => number;
  /** Anger points a class holds against us (or for us) beyond how it lives. */ mood: (nation: string, cls: PopClass) => number;
  /** Why a law cannot be changed, or null. */ lock: (nation: string, dial: PolicyId) => string | null;
  /** Our government fell: these laws were set by whoever came. */ fell: (nation: string, came: Fall, dials: PolicyId[], at: number) => void;
  returned: (nation: string, at: number) => void;
  /** Wishes of our people that wait for an answer: questions of other kinds leave them room. */ asking: () => number;
}
let politics: HomePolitics = { credit: () => 0, mood: () => 0, lock: () => null, fell: () => {}, returned: () => {}, asking: () => 0 };
export const setHomePolitics = (p: HomePolitics): void => { politics = p; };
export const homePolitics = (): HomePolitics => politics;
let desk: () => number = () => 3;
export const setDeskRoom = (f: typeof desk): void => { desk = f; };
/** How many questions may lie on our desk at once, for everything that is not a story (store/stories keeps a place for the first one). */
export const deskRoom = (): number => desk();
