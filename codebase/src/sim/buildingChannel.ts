/**
 * What the buildings (store/buildings) add up to, for the systems that feel
 * them, and the one door war walks through to pillage them. The store
 * publishes; no imports, so anything can read it (as damageChannel).
 */
export interface NationEffects {
  living: number; stability: number; legitimacy: number; pollution: number;
  research: number; security: number;
  /** GW generated, GW drawn, and the share of the draw the grid can feed (0..1). */
  powerSupply: number; powerDraw: number; powerRatio: number;
  /** $ a year the buildings add to output and trade (the economy adds these to the ledger). */
  gdp: number; trade: number; upkeep: number;
}
export const NO_EFFECTS: NationEffects = { living: 0, stability: 0, legitimacy: 0, pollution: 0, research: 0, security: 0, powerSupply: 0, powerDraw: 0, powerRatio: 1, gdp: 0, trade: 0, upkeep: 0 };

let effects: ReadonlyMap<string, NationEffects> = new Map();
export const publishEffects = (m: ReadonlyMap<string, NationEffects>) => { effects = m; };
export const effectsOf = (nation: string): NationEffects => effects.get(nation) ?? NO_EFFECTS;

/** Output (0..1) of damaged developments: pid -> kind -> output. Absent = whole. */
let hurt: ReadonlyMap<number, ReadonlyMap<string, number>> = new Map();
export const publishHurt = (m: ReadonlyMap<number, ReadonlyMap<string, number>>) => { hurt = m; };
/** Output of the kind (a plain name: 'Industry', 'Rail hub', 'Hospital'...) here: 1 whole, less when damaged. */
export const outputOf = (pid: number, kind: string): number => hurt.get(pid)?.get(kind) ?? 1;
export const anyHurt = (): boolean => hurt.size > 0;

export type PillageCause = 'capture' | 'raid' | 'strike';
let handler: (pid: number, cause: PillageCause, gameHours: number) => number | void = () => {};
export const onPillage = (fn: typeof handler) => { handler = fn; };
/** War calls this when a district is taken, raided or struck. */
export const pillage = (pid: number, cause: PillageCause, gameHours: number) => handler(pid, cause, gameHours);
