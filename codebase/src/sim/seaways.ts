/**
 * WHERE SHIPS MAY GO (spec 1 and 2; numbers in config/seaways). A hull has a size; the water it enters has one too (sim/waterZones). On top of that the law of
 * the day, published by store/seaways: which straits and canals are shut to a country, and whose rivers it may enter. Pure: no store of its own.
 */
import { ICE, type Hull, type SeaGate } from '@/config/seaways';
import { FLEET_CARRIER, SUPERCARRIER } from '@/config/carriers';
import { invEqualEarth } from '@/map/data/sphere';
import { shipLinks, waterClass, isWaterZone, allWaterZones } from '@/sim/waterZones';
import { useWorldStore } from '@/store/worldStore';
import type { UnitType } from '@/config/units';

export interface Vessel { type: UnitType; model?: string }
export function hullOf(u: Vessel): Hull {
  if (u.type === 'SUBMARINE') return 'sea';
  if (u.type === 'CARRIER') return !u.model || u.model === FLEET_CARRIER || u.model === SUPERCARRIER ? 'sea' : 'mouth';
  return u.type === 'FRIGATE' || u.type === 'AUXILIARY' || u.type === 'AMPHIBIOUS' ? 'river' : 'mouth';
}
export const isSuper = (u: Vessel) => u.type === 'CARRIER' && u.model === SUPERCARRIER;
/** May this hull lie in water of this class (0 lesser, 1 great, 2 mouth)? */
export const fits = (hull: Hull, water: 0 | 1 | 2): boolean => (water === 2 ? hull !== 'sea' : water === 1 ? hull === 'river' : false);

/* ---- ice ---------------------------------------------------------------------------------------------------------------------- */

/** 0 open, 1 ice the whole year, 2 open in summer only. By cell; the sea does not move. */
let ice: { at: number; of: Map<number, 0 | 1 | 2> } = { at: -1, of: new Map() };
export function iceKind(cell: number): 0 | 1 | 2 {
  const w = useWorldStore.getState();
  if (ice.at !== w.provinceCount) ice = { at: w.provinceCount, of: new Map() };
  let k = ice.of.get(cell);
  if (k !== undefined) return k;
  const c = w.provinces.get(cell)?.centroid;
  if (!c || isWaterZone(cell)) k = 0;
  else {
    const [lng, lat] = invEqualEarth(c[0], c[1]).map((r) => (r * 180) / Math.PI), S = ICE.summer;
    const band = ICE.open.find(([a, b]) => lng >= a && lng < b);
    k = lat < ICE.pacific || (lat < ICE.pole && band && lat < band[2]) ? 0 : (lng >= S.from || lng <= S.to) && lat < S.north ? 2 : 1;
  }
  ice.of.set(cell, k);
  return k;
}
export const summerWay = (month: number): boolean => ICE.summer.months.includes(month);
export const frozen = (cell: number, month: number): boolean => { const k = iceKind(cell); return k === 1 || (k === 2 && !summerWay(month)); };

/* ---- the law of the day ---------------------------------------------------------------------------------------------------------- */

/** What is shut to one country today, with the words for it. */
export interface SeaLaw {
  /** Two countries with the same key may go the same ways. */
  key: string;
  month: number;
  /** Strait cells it may not enter. */
  shut: ReadonlyMap<number, string>;
  /** The canals, and why it may not pass (null: it may). */
  gates: readonly { gate: SeaGate; why: string | null }[];
  /** Whose river water this is, if it may not be entered. */
  river: (zone: number) => string | null;
}
export const FREE: SeaLaw = { key: '', month: 7, shut: new Map(), gates: [], river: () => null };
let lawOf: (nation: string) => SeaLaw = () => FREE;
export const setSeaLaw = (f: (nation: string) => SeaLaw) => { lawOf = f; };
export const seaLaw = (nation: string): SeaLaw => lawOf(nation);

/** A way of going to sea: the ship's size and the law it sails under. */
export interface Course { hull: Hull; big: boolean; law: SeaLaw }
export const courseFor = (nation: string, u?: Vessel): Course => ({ hull: u ? hullOf(u) : 'mouth', big: u ? isSuper(u) : false, law: lawOf(nation) });
export const courseKey = (c: Course): string => `${c.hull}${c.big ? '!' : ''}|${c.law.key}`;

const canals = (c: Course) => c.law.gates.filter((g) => !g.why && (c.big ? g.gate.super : c.hull === 'sea' ? g.gate.deep : true));
/** Every way on from `cell` besides the open sea beside it: river water and canals. */
export function waysOn(cell: number, c: Course, mouths: ReadonlyMap<number, readonly number[]>): number[] {
  const out: number[] = [];
  if (c.hull !== 'sea') for (const z of isWaterZone(cell) ? [...shipLinks(cell), ...(mouths.get(cell) ?? [])] : mouths.get(cell) ?? []) if (!isWaterZone(z) || (fits(c.hull, waterClass(z)) && !c.law.river(z))) out.push(z);
  for (const g of canals(c)) { const [a, b] = g.gate.ends; if (cell === a) out.push(b); else if (cell === b) out.push(a); }
  return out;
}
/** May a ship go from `a` into the stretch of open sea `b`? Out of the ice always; into it, or into a strait that is shut to it, never. */
export const mayEnter = (a: number, b: number, c: Course): boolean => !c.law.shut.has(b) && (!frozen(b, c.law.month) || frozen(a, c.law.month));
export const riverZones = () => allWaterZones().filter(([, z]) => z.w);
