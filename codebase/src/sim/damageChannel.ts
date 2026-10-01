/**
 * Infrastructure knocked out by strikes (WAR_MODEL slice 6, GDD 18.3), for the
 * systems that feel it: the economy (industry, ports, roads), movement and
 * supply (rail), the air war (power: air defences dark). unitStore publishes;
 * no imports, so anything can read it.
 */
export type Knocked = 'POWER' | 'RAIL' | 'PORT';

let down: ReadonlyMap<number, ReadonlySet<Knocked>> = new Map();

export function publishDamage(m: ReadonlyMap<number, ReadonlySet<Knocked>>) {
  down = m;
}

export const isKnockedOut = (pid: number, what: Knocked): boolean => down.get(pid)?.has(what) ?? false;
export const anyKnockedOut = (): boolean => down.size > 0;
