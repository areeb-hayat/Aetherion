/**
 * What governing changes for the layers below it (S12): how far a country is called up, whether its factories work for the war, and how much of its yield we get from
 * angry ground. Asked for, never pushed: the stores that decide say where they are, so a loaded save is right from its first hour. It imports nothing.
 */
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
let settle: (from: string, to: string) => number = () => 1;
export const setSettleSource = (f: typeof settle): void => { settle = f; };
/** How long a people taken from `from` minds the flag of `to`, against the usual. */
export const settleShare = (from: string, to: string): number => settle(from, to);
let moodAt: (pid: number) => number = () => 0;
export const setRegionMood = (f: typeof moodAt): void => { moodAt = f; };
/** Unrest the running of its region adds to a province of ours (a good minister calms), in points. */
export const regionMood = (pid: number): number => moodAt(pid);
