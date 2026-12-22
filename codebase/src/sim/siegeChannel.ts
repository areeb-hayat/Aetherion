/**
 * What a siege does to everything outside the war (slice S4): store/siegeWar publishes once a day, the lower and later layers read. Unit orders ask whether a
 * brigade is shut in; the building store which developments the ring has stopped; the unrest scan and the regime what the hunger costs; the ledger the output lost.
 * Pure module: it imports nothing, so no store has to import another for it.
 */
export interface SiegeEffect {
  /** The city zone and the zones around it: nothing standing on them earns. */
  zones: ReadonlySet<number>;
  /** The city's share of the province's output, lost while the ring is closed. */
  share: number;
  /** Unrest points in the province (moves daily, without making a new map). */
  unrest: number;
}
let live: ReadonlyMap<number, SiegeEffect> = new Map();
let shutIn: ReadonlySet<string> = new Set();
let strain: Readonly<Record<string, { v: number; at: number }>> = {};
let halfLifeHours = 1;

export function publishSieges(effects: ReadonlyMap<number, SiegeEffect>, garrisons: ReadonlySet<string>): void {
  // the same map object is kept while no ring opened or closed: caches key on it
  const same = effects.size === live.size && [...effects].every(([pid, e]) => live.get(pid)?.share === e.share && live.get(pid)?.zones.size === e.zones.size);
  if (same) for (const [pid, e] of effects) live.get(pid)!.unrest = e.unrest;
  else live = effects;
  shutIn = garrisons;
}
export function publishStrain(s: Readonly<Record<string, { v: number; at: number }>>, halfLife: number): void { strain = s; halfLifeHours = halfLife; }

/** The sieges in force, as one object that changes only when a ring opens or closes. */
export const siegeEffects = (): ReadonlyMap<number, SiegeEffect> => live;
/** Does the ring stop what stands on this zone? */
export const stoppedBySiege = (pid: number, zone: number | undefined): boolean => { const e = live.get(pid); return !!e && (zone === undefined || e.zones.has(zone)); };
export const siegeUnrestAt = (pid: number): number => live.get(pid)?.unrest ?? 0;
/** Is this brigade shut inside a surrounded city? */
export const isShutIn = (unitId: string): boolean => shutIn.has(unitId);
/** What sieges have done to a government's standing at home, in legitimacy points: it fades with the turns. */
export function siegeLegitimacy(nation: string, gameHours: number): number {
  const s = strain[nation];
  return s ? s.v * Math.pow(0.5, Math.max(0, gameHours - s.at) / halfLifeHours) : 0;
}
