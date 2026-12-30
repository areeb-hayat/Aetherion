/**
 * What the buildings (store/buildings) add up to, for the systems that feel
 * them, and the one door war walks through to pillage them. The store
 * publishes; no imports, so anything can read it (as damageChannel).
 */
import type { Duty } from '@/config/buildingWork';
export interface NationEffects {
  living: number; stability: number; legitimacy: number; pollution: number;
  research: number; security: number;
  /** GW generated, GW drawn, and the share of the draw the grid can feed (0..1). */
  powerSupply: number; powerDraw: number; powerRatio: number;
  /** $ a year the buildings add to output and trade (the economy adds these to the ledger). */
  gdp: number; trade: number; upkeep: number;
  /** $ a year landmarks and natural wonders bring: visitors, before what a blockade keeps away, and the business round them. They have always stood there, so nothing new is burnt for them. */
  visitors: number; known: number;
  /** People the developments' jobs draw into the nation's provinces (they join its population), and the people they put to work (config/developments). */
  people: number; jobs: number;
}
export const NO_EFFECTS: NationEffects = { living: 0, stability: 0, legitimacy: 0, pollution: 0, research: 0, security: 0, powerSupply: 0, powerDraw: 0, powerRatio: 1, gdp: 0, trade: 0, upkeep: 0, visitors: 0, known: 0, people: 0, jobs: 0 };

let effects: ReadonlyMap<string, NationEffects> = new Map();
export const publishEffects = (m: ReadonlyMap<string, NationEffects>) => { effects = m; };
export const effectsOf = (nation: string): NationEffects => effects.get(nation) ?? NO_EFFECTS;

/** What the developments of one province add to its unrest, in points (negative calms): the province's own, and what its nation's state buildings spread over
 *  every province. The building store publishes it (config/developments); the unrest model reads it for every province, every day, so it is one lookup. */
let devMood: (pid: number, nation: string) => number = () => 0;
export const setDevMood = (fn: typeof devMood) => { devMood = fn; };
export const devUnrestOf = (pid: number, nation: string): number => devMood(pid, nation);

/** Output (0..1) of damaged developments: pid -> kind -> output. Absent = whole. */
let hurt: ReadonlyMap<number, ReadonlyMap<string, number>> = new Map();
export const publishHurt = (m: ReadonlyMap<number, ReadonlyMap<string, number>>) => { hurt = m; };
/** Output of the kind (a plain name: 'Industry', 'Rail hub', 'Hospital'...) here: 1 whole, less when damaged. */
export const outputOf = (pid: number, kind: string): number => hurt.get(pid)?.get(kind) ?? 1;
export const anyHurt = (): boolean => hurt.size > 0;

/** What certain buildings do besides money and mood (config/buildingWork; store/buildingWork answers). Asked through here, so that the stores, the wars and the spies need not load the buildings. */
export interface BuildingWork {
  /** Room supply depots add to a nation's store of a good. */ room: (nation: string, id: string) => number;
  /** How many times as fast brigades here get their losses back. */ heal: (nation: string, pid: number) => number;
  /** km closer to home that troops here are fed. */ closer: (nation: string, pid: number) => number;
  /** A radar station watches the sky here. */ warned: (nation: string, pid: number) => boolean;
  /** Share of the interest on its debt a state still pays. */ interest: (nation: string) => number;
  /** What the town's and the zone's own buildings do (config/buildingWork DUTIES), 0 when there is none: here, where a province is named, or for the whole country. */ duty: (nation: string, key: Duty, pid?: number) => number;
  /** What police, prisons and cyber commands add to the chance of catching foreign agents. */ guard: (nation: string) => number;
}
export const work: BuildingWork = { room: () => 0, heal: () => 1, closer: () => 0, warned: () => false, interest: () => 1, guard: () => 0, duty: () => 0 };
export const setBuildingWork = (w: BuildingWork) => { Object.assign(work, w); };

/** Does anything with health of its own stand on a zone (store/zoneSiege), and marks that change when that may have changed. */
export const standing: { on: (pid: number, zone: number) => boolean; mark: () => readonly unknown[] } = { on: () => false, mark: () => [] };

export type PillageCause = 'raid' | 'strike' | 'sabotage' | 'nuke' | 'flood' | 'disaster';
let handler: (pid: number, cause: PillageCause, gameHours: number) => number | void = () => {};
export const onPillage = (fn: typeof handler) => { handler = fn; };
/** War calls this when a district is taken, raided or struck. */
export const pillage = (pid: number, cause: PillageCause, gameHours: number) => handler(pid, cause, gameHours);
