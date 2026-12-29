/**
 * The grids of all countries, for whatever feels them (docs/SPEC_CLEAR_PLAY.md 4). store/grid works them out and publishes; nothing here loads a store, so anything can read
 * it (the same shape as sim/damageChannel).
 */
import { drawsGw, GRID, groupOfWorks, makesGw, POWER_GROUPS, ATOM_STATION, type Fire, type PowerGroup } from '@/config/grid';

export interface Grid {
  /** GW it needs, by who needs it, and in all. */
  need: Record<PowerGroup, number>; asked: number;
  /** GW all its stations could make today, what comes from abroad and what it sold; and what of it is used. */
  can: number; bought: number; sold: number; used: number;
  /** Share of its need each of the three gets, 0..1. */
  fed: Record<PowerGroup, number>;
  /** GW by where it comes from, at full work with the fuel there is. */
  from: { old: number; atom: number; clean: number; gas: number; coal: number; oil: number };
  /** The stations that burn something: GW they could make at full work, GW used of them, and what of which good they burn for it a turn. */
  fires: Record<Fire, { cap: number; used: number; id: 'POWER' | 'OIL'; per: number }>;
  /** GW that stand still for want of Energy or uranium. */
  still: number;
  /** What all its stations burn a turn, old and new: Energy and oil. */
  burn: { POWER: number; OIL: number };
  /** Share of full work the Energy, the oil and the uranium there is allow. */
  energy: number; oil: number; atom: number;
}
const ALL = { towns: 1, civil: 1, arms: 1 } as const;
export const NO_GRID: Grid = { need: { towns: 0, civil: 0, arms: 0 }, asked: 0, can: 0, bought: 0, sold: 0, used: 0, fed: { ...ALL }, from: { old: 0, atom: 0, clean: 0, gas: 0, coal: 0, oil: 0 }, fires: { gas: { cap: 0, used: 0, id: 'POWER', per: 0 }, coal: { cap: 0, used: 0, id: 'POWER', per: 0 }, old: { cap: 0, used: 0, id: 'POWER', per: 0 }, oil: { cap: 0, used: 0, id: 'OIL', per: 0 } }, still: 0, burn: { POWER: 0, OIL: 0 }, energy: 1, oil: 1, atom: 1 };
let grids: ReadonlyMap<string, Grid> = new Map(), rev = 0;
export function publishGrids(m: ReadonlyMap<string, Grid>): void { grids = m; rev++; }
/** It changes whenever a grid may have: for what is kept for the day. */
export const gridRev = (): number => rev;
export const gridOf = (nation: string): Grid => grids.get(nation) ?? NO_GRID;
/** Works the grids out and publishes them (store/grid sets it), and does so again within the turn. */
export const gridWork = { run: (_t: number): void => {}, again: (): void => {}, of: gridOf };
export const allGrids = (): ReadonlyMap<string, Grid> => grids;
/** Share of its work the Power it gets allows, 0..1; a station by its fuel. */
export function poweredShare(nation: string, code: string): number {
  const g = grids.get(nation); if (!g) return 1;
  if (makesGw(code) > 0) return code === ATOM_STATION ? g.atom : GRID.fires[code] ? (GRID.fires[code].id === 'OIL' ? g.oil : g.energy) : 1;
  return drawsGw(code) > 0 ? g.fed[groupOfWorks(code)] : 1;
}
/** Shares what there is: whoever is cut first goes without first, then the others. */
export function shareOut(need: Record<PowerGroup, number>, there: number, first: PowerGroup): Record<PowerGroup, number> {
  let lack = Math.max(0, POWER_GROUPS.reduce((n, g) => n + need[g], 0) - there); const fed: Record<PowerGroup, number> = { ...ALL };
  if (lack <= 1e-9) return fed;
  for (const g of [first, ...(['civil', 'arms', 'towns'] as const).filter((x) => x !== first)]) { const cut = Math.min(lack, need[g]); if (need[g] > 0) fed[g] = 1 - cut / need[g]; lack -= cut; }
  return fed;
}
/** What a dark grid leaves of the country's output: idle works and dark towns both cost it. */
export const powerMult = (nation: string): number => { const f = grids.get(nation)?.fed; return f ? 1 - GRID.output * (1 - f.civil) - GRID.earn * GRID.output * (1 - f.towns) : 1; };
export const townsDark = (nation: string): number => 1 - (grids.get(nation)?.fed.towns ?? 1);
export const worksDark = (nation: string): number => 1 - (grids.get(nation)?.fed.civil ?? 1);
/** "Half speed: short of Power", or null. */
export function powerSays(nation: string, code: string): string | null {
  const s = poweredShare(nation, code), what = makesGw(code) > 0 ? (code === ATOM_STATION ? 'uranium' : GRID.fires[code]?.id === 'OIL' ? 'oil' : 'Energy') : 'Power';
  if (s >= GRID.says) return null;
  if (s <= 0.01) return `Stands still: no ${what}`;
  return `${s > 0.45 && s < 0.55 ? 'Half speed' : `${Math.round(s * 100)}% speed`}: short of ${what}`;
}
