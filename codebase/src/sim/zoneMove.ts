/**
 * ============================================================================
 *  AETHERION — MOVEMENT AND SUPPLY IN ZONES  (slice S2 rules; spec 2 and 16)
 * ============================================================================
 *  The pure rules of how a unit crosses ground and what it costs to be far from supply, read from config/combatDictionary. A hop is zone to zone: its cost is
 *  the ground's, cut by a road or a railway, raised by a river with no bridge and by the season; a unit covers `speed` of those a turn and the leftover
 *  carries over. A stack moves at its slowest unit. Past supply reach a unit bleeds, loses morale and fire; when what it carries is gone it cannot go on.
 *  A raider may slip through a screen or be caught (seeded). Nothing here reads a store: the order, preview and refusal code call it with what they know.
 */
import { HOP_COST, HOP_LINK, HOP_WEAK, SEASON_MOVE, SUPPLY, WEATHER, MORALE, type Season } from '@/config/combatDictionary';
import type { TerrainId } from '@/config/terrain';
import { roll } from '@/sim/luck';

export interface Hop {
  terrain: TerrainId;
  road?: boolean;
  rail?: boolean;
  /** A river on the way in with no bridge or ford. */
  river?: boolean;
}

const MUD: ReadonlySet<TerrainId> = new Set(['SWAMP', 'WETLAND', 'MANGROVE', 'RAINFOREST', 'GRASSLAND', 'STEPPE', 'SAVANNA', 'FOREST', 'TAIGA', 'HILLS', 'HIGHLANDS']);
const SNOW: ReadonlySet<TerrainId> = new Set(['TUNDRA', 'POLAR', 'ALPINE']);

/** The season for a latitude (degrees, north positive) on a game day: a southern country's winter is a northern one's summer; the tropics keep two seasons (dry and wet) and count as summer and autumn. */
export function seasonOf(latitude: number, gameHours: number): Season {
  const day = Math.floor(gameHours / 24) % 360;
  const north: Season = day < 90 ? 'winter' : day < 180 ? 'spring' : day < 270 ? 'summer' : 'autumn';
  if (Math.abs(latitude) < 15) return day % 360 < 180 ? 'summer' : 'autumn';
  if (latitude >= 0) return north;
  return ({ winter: 'summer', spring: 'autumn', summer: 'winter', autumn: 'spring' } as Record<Season, Season>)[north];
}

/** What one hop costs, in the units a speed is counted in. */
export function hopCost(h: Hop, season: Season = 'summer'): number {
  const s = SEASON_MOVE[season];
  const weather = SNOW.has(h.terrain) ? s.snow : h.terrain === 'DESERT' ? s.desert : MUD.has(h.terrain) ? s.mud : s.other;
  const link = h.rail ? HOP_LINK.rail : h.road ? HOP_LINK.road : 1;
  const ground = HOP_COST[h.terrain] * weather * link;
  // a road or railway crosses a river on a bridge; open country must ford it, which costs a hop more
  return ground + (h.river && !h.road && !h.rail ? HOP_LINK.riverCrossing : 0);
}

/** A stack moves at its slowest unit. */
export const stackSpeed = (speeds: readonly number[]): number => (speeds.length ? Math.min(...speeds) : 0);

/** A unit's effective speed: below half strength or out of supply it is slower. */
export const effectiveSpeed = (speed: number, strength: number, inSupply: boolean): number => speed * (strength < 0.5 || !inSupply ? HOP_WEAK : 1);

/** Turns to cross a path at `speed` (whole turns, leftover movement carries over: the last turn counts if any of it is used) and the fraction of the last turn left. */
export function turnsFor(path: readonly Hop[], speed: number, season: Season = 'summer'): { turns: number; cost: number } {
  const cost = path.reduce((n, h) => n + hopCost(h, season), 0);
  if (speed <= 0) return { turns: Infinity, cost };
  return { turns: Math.max(cost > 0 ? 1 : 0, Math.ceil(cost / speed - 1e-9)), cost };
}

/** How far a unit gets in one turn along a path: the hops it pays for with `speed`, and what it has left over for the next turn. */
export function advance(path: readonly Hop[], speed: number, carry: number, season: Season = 'summer'): { hops: number; carry: number } {
  let budget = speed + carry, hops = 0;
  for (const h of path) {
    const c = hopCost(h, season);
    if (c > budget + 1e-9) break;
    budget -= c; hops++;
  }
  return { hops, carry: hops === path.length ? 0 : budget };
}

/* -- supply ------------------------------------------------------------------------------------------------------------------------------------ */

export type SupplyMob = keyof typeof SUPPLY.bleedPerTurn;
export interface SupplyState {
  /** Within reach of a depot, base, port or airhead: no penalty. */
  inReach: boolean;
  /** Turns it has been out of reach. */
  turnsOut: number;
  /** Strength bled this turn, morale lost this turn, and the multiplier on its fire. */
  bleed: number;
  moraleLoss: number;
  fire: number;
  /** What it carried is gone: it cannot go further from supply, only turn round. */
  mustTurnBack: boolean;
  /** Ammunition is gone before fuel or food. */
  noAmmo: boolean;
}

/** The state of a unit `zonesFromSource` from its nearest source (`reach` zones is the most a source serves), `turnsOut` turns into being past it. */
export function supplyState(zonesFromSource: number, reach: number, mob: SupplyMob, turnsOut: number): SupplyState {
  if (zonesFromSource <= reach) return { inReach: true, turnsOut: 0, bleed: 0, moraleLoss: 0, fire: 1, mustTurnBack: false, noAmmo: false };
  const carry = SUPPLY.carryTurns[mob] ?? 3;
  return {
    inReach: false, turnsOut,
    bleed: SUPPLY.bleedPerTurn[mob] ?? 0.05,
    moraleLoss: SUPPLY.moraleLossPerTurn,
    fire: turnsOut >= SUPPLY.ammoTurns ? SUPPLY.fireWhenOut : 1,
    mustTurnBack: turnsOut >= carry,
    noAmmo: turnsOut >= SUPPLY.ammoTurns,
  };
}

/** Turns from full morale to a rout out of supply (the push collapses). */
export const collapseTurns = (): number => Math.ceil((MORALE.full - MORALE.rout) / SUPPLY.moraleLossPerTurn);

/* -- contact: slipping through a screen -------------------------------------------------------------------------------------------------------- */

export interface Screen {
  /** Strength of the enemy units in the zones passed (0..~6 brigades), their reconnaissance (0..1), their air cover (0..1). */
  strength: number;
  recon: number;
  air: number;
  /** The raider's speed in zones a turn and its stealth (0..1; special forces and drones high, armour low). */
  speed: number;
  stealth: number;
  /** The ground the screen stands on: forest, hills and rivers help the screen; open ground and roads help the raider. */
  cover: number;
  /** Fog on the screen's side, 0..1 (1 = it sees nothing). */
  fog: number;
}

/** The chance a raider is caught passing a screen, 0.02..0.95. */
export function catchChance(s: Screen): number {
  const eyes = s.recon * 0.5 + s.air * 0.3 + (1 - s.fog) * 0.2;
  const raw = 0.08 * s.strength * (0.5 + eyes) * (0.6 + s.cover * 0.8) * (1 - 0.5 * s.stealth) * (4 / Math.max(2, s.speed + 2));
  return Math.max(0.02, Math.min(0.95, raw));
}

/** Seeded: is the raider caught? If so a meeting engagement opens where it stands. */
export const caught = (seed: string, s: Screen): boolean => roll(`${seed}|screen`) < catchChance(s);

/* -- plain refusals and previews ----------------------------------------------------------------------------------------------------------------- */

/** "arrives in 3 turns", "arrives next turn" (never a day or a distance in km). */
export function arrivesIn(turns: number): string {
  if (!Number.isFinite(turns)) return 'cannot get there';
  return turns <= 1 ? 'arrives next turn' : `arrives in ${turns} turns`;
}

/** The reason an order is refused, in plain words, and what to do instead. */
export function refusal(kind: 'noRoute' | 'outOfSupply' | 'noBerth' | 'outOfRange' | 'atWar' | 'beyondZone', detail = ''): string {
  switch (kind) {
    case 'noRoute': return `There is no way through${detail ? ` to ${detail}` : ''}. Pick a place we can reach.`;
    case 'outOfSupply': return 'Out of supply: it cannot go further from its supply. It can turn back, or we can open a supply line first.';
    case 'noBerth': return `No free berth${detail ? ` at ${detail}` : ''}. Pick a base with room, or build more berths.`;
    case 'outOfRange': return `Out of range${detail ? ` of ${detail}` : ''}. Pick a closer base or base it nearer first.`;
    case 'atWar': return `We are at war with ${detail || 'the host'}: that base cannot be used.`;
    case 'beyondZone': return `Too many units: a zone holds ${detail || 'only a few'} here. Wait in the next zone until there is room.`;
  }
}

export const WEATHER_BAD_AIR = WEATHER.airSorties;
