/**
 * Infrastructure knocked out by strikes (WAR_MODEL slice 6, GDD 18.3), for the
 * systems that feel it: the economy (industry, ports, roads), movement and
 * supply (rail), the air war (power: air defences dark). unitStore publishes;
 * no imports, so anything can read it.
 */
export type Knocked = 'POWER' | 'RAIL' | 'PORT' | 'RUNWAY';

let down: ReadonlyMap<number, ReadonlySet<Knocked>> = new Map();

export function publishDamage(m: ReadonlyMap<number, ReadonlySet<Knocked>>) {
  down = m;
}

export const isKnockedOut = (pid: number, what: Knocked): boolean => down.get(pid)?.has(what) ?? false;
export const anyKnockedOut = (): boolean => down.size > 0;

/** Coastal provinces whose port is shut by an enemy fleet (WAR_MODEL slice
 *  7c): the port does nothing, as one knocked out does. */
let blockade: ReadonlySet<number> = new Set();
export function publishBlockade(s: ReadonlySet<number>) {
  blockade = s;
}
export const isBlockaded = (pid: number): boolean => blockade.has(pid);
export const anyBlockade = (): boolean => blockade.size > 0;

/** Every province shut by blockade, and every one with something knocked out
 *  — what the market loses today (sim/shock). */
export const blockadedNow = (): ReadonlySet<number> => blockade;
export const knockedOutNow = (): Iterable<number> => down.keys();
