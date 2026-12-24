/**
 * Infrastructure knocked out by strikes (WAR_MODEL slice 6, GDD 18.3), for the
 * systems that feel it: the economy (industry, ports, roads), movement and
 * supply (rail), the air war (power: air defences dark). unitStore publishes;
 * no imports, so anything can read it.
 */
export type Knocked = 'POWER' | 'RAIL' | 'PORT' | 'RUNWAY' | /** an army base */ 'CAMP';

let down: ReadonlyMap<number, ReadonlySet<Knocked>> = new Map();

export function publishDamage(m: ReadonlyMap<number, ReadonlySet<Knocked>>) {
  down = m;
}

export const isKnockedOut = (pid: number, what: Knocked): boolean => down.get(pid)?.has(what) ?? false;
export const anyKnockedOut = (): boolean => down.size > 0;
/** Every province where `what` is knocked out, in id order. */
export const knockedOut = (what: Knocked): number[] => [...down].filter(([, s]) => s.has(what)).map(([p]) => p).sort((a, b) => a - b);

/** Coastal provinces whose shipping an enemy fleet holds back, and the share of it that is stopped, 0..1 (slice S6; store/blockades sets it). */
let blockade: ReadonlyMap<number, number> = new Map();
/** A set means each of them is shut completely. */
export function publishBlockade(s: ReadonlyMap<number, number> | ReadonlySet<number>, seaTrade: ReadonlyMap<string, SeaCut> = new Map(), gates: readonly StraitHeld[] = []) {
  blockade = s instanceof Map ? s : new Map([...(s as ReadonlySet<number>)].map((p) => [p, 1]));
  seaCut = seaTrade;
  straits = gates;
}
/** Share of a country's whole sea trade a blockade stops (its ports by the size of their harbours), and who does it; and the straits held today. */
export interface SeaCut { share: number; by: string }
export interface StraitHeld { cell: number; by: string; /** a country, or '*' for everyone */ against: string; share: number }
let seaCut: ReadonlyMap<string, SeaCut> = new Map();
let straits: readonly StraitHeld[] = [];
export const seaCutOf = (nation: string): SeaCut | undefined => seaCut.get(nation);
export const seaCuts = (): ReadonlyMap<string, SeaCut> => seaCut;
export const straitsHeld = (): readonly StraitHeld[] => straits;
export const isBlockaded = (pid: number): boolean => blockade.has(pid);
export const anyBlockade = (): boolean => blockade.size > 0;
/** Share of a province's shipping that is stopped today, 0..1. */
export const blockadeCut = (pid: number): number => blockade.get(pid) ?? 0;
export const blockadeCuts = (): ReadonlyMap<number, number> => blockade;

/** Every province with something knocked out: what the market loses today (sim/shock). */
export const knockedOutNow = (): Iterable<number> => down.keys();
