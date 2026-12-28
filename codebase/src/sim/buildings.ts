/**
 * ============================================================================
 *  AETHERION — BUILDING RULES  (P-040; pure)
 * ============================================================================
 *  Can this stand here, what does it cost, how long does it take, what does it
 *  give now. Config is config/buildings.ts; state is store/buildings.ts.
 */
import type { Province } from '@/types';
import { BUILDINGS, DAMAGE, BUILD_RULES, EARLY, BUILD_PACE, groundReason, type BuildingDef } from '@/config/buildings';
import { useSimStore } from '@/store/simStore';
import { oreOf } from '@/sim/oreChannel';
import { TERRAIN_NAMES } from '@/config/terrain';
import { groundOf, costOf } from '@/sim/terrain';
import { provinceCoastal } from '@/sim/geography';
import { reachesAt } from '@/sim/reaches';
import { localCostFactor } from '@/sim/infrastructure';
import { hasZones, zonesOf } from '@/sim/zones';
import { provinceZoneBlock } from '@/sim/zoneRules';

/** A navigable river runs through or beside the province. */
export const onRiver = (pid: number): boolean => groundOf(pid).navigableRiver || reachesAt(pid).length > 0;

/** Plain reason a kind cannot stand on this ground, or null. Terrain, water, size; research is the store's. */
export function groundWhyNot(kind: string, p: Province): string | null {
  const def0 = BUILDINGS.find((b) => b.name === kind);
  // With zones baked, terrain and water are asked of the zones (P-042); size still of the province.
  if (hasZones()) {
    const z = provinceZoneBlock(kind, zonesOf(p.id));
    if (z) return z;
    if (def0?.minPop && p.data.population < def0.minPop) return `${kind} needs a town of ${def0.minPop.toLocaleString('en')} people`;
    return null;
  }
  const t = groundOf(p.id).terrain;
  const g = groundReason(kind, t, TERRAIN_NAMES);
  if (g) return g;
  const def = BUILDINGS.find((b) => b.name === kind);
  if (!def) return null;
  const coast = provinceCoastal(p);
  const river = onRiver(p.id);
  if (def.water === 'coast' && !coast) return `${kind} needs a coast`;
  if (def.water === 'river' && !river) return `${kind} needs a navigable river`;
  if (def.water === 'water' && !coast && !river) return `${kind} needs a coast or a river`;
  if (def.minPop && p.data.population < def.minPop) return `${kind} needs a town of ${def.minPop.toLocaleString('en')} people`;
  return null;
}

/** What research saves; the research store fills this in (1 = nothing). */
export const perks = { of: (_nation: string, _what: 'buildCost' | 'buildDays'): number => 1 };
export const buildingCost = (def: BuildingDef, p: Province): number => def.cost * localCostFactor(p) * costOf(p.id, 'building') * perks.of(p.nationId, 'buildCost') * (CIVIL.has(def.group) ? 1 - oreOf(p.nationId, 'timber') : 1);
/** What sawn timber makes cheaper. */
const CIVIL: ReadonlySet<string> = new Set(['Society', 'Settlement', 'State', 'Public life']);
/** Build time: the table's days, the province's cost factor, and the early-game speed-up (config EARLY). */
export const earlyFactor = (hours: number): number => EARLY.mult + (1 - EARLY.mult) * Math.min(1, Math.max(0, hours) / (EARLY.years * 8766));
export const buildingDays = (def: BuildingDef, p: Province): number => Math.max(2, Math.ceil(def.days * BUILD_PACE * perks.of(p.nationId, 'buildDays') * costOf(p.id, 'building') * earlyFactor(useSimStore.getState().gameHours) / 7)) * 7; // whole turns (weeks)
/** Damaged once, or again before it was put right: how many times the first repair it takes. */
const worse = (hits: number) => DAMAGE.worse[Math.max(0, Math.min(DAMAGE.worse.length, hits) - 1)];
export const repairShare = (hits = 1): number => Math.min(1, DAMAGE.repairCost * worse(hits));
export const repairCost = (cost: number, hits = 1): number => Math.round(cost * repairShare(hits));
export const repairDays = (days: number, hits = 1): number => Math.max(2, Math.ceil(days * Math.min(1, DAMAGE.repairDays * worse(hits)) / 7)) * 7; // whole turns

/** Output of a damaged development: pillaged, or repair progress 0..1. */
export const damagedOutput = (state: 'pillaged' | 'repairing', progress: number): number =>
  state === 'pillaged' ? DAMAGE.pillagedOutput : DAMAGE.repairingFrom + (DAMAGE.repairingTo - DAMAGE.repairingFrom) * Math.max(0, Math.min(1, progress));

/** Share of what a grid draws that it can feed: spare plus generation over draw. */
export const powerRatio = (supply: number, draw: number, spare: number): number => (draw <= 0 ? 1 : Math.max(0, Math.min(1, (supply + spare) / draw)));

export function buildingsSelfCheck(): boolean {
  const ok = (c: boolean, w: string) => { if (!c) throw new Error(`buildings self-check failed: ${w}`); };
  const codes = new Set<string>();
  for (const b of BUILDINGS) {
    ok(!codes.has(b.code), `${b.code} is listed twice`);
    codes.add(b.code);
    ok(b.cost > 0 && b.days > 0 && b.upkeep > 0 && b.max >= 1, `${b.code} has a cost, days, upkeep and a limit`);
    ok(BUILD_RULES[b.name] !== undefined, `${b.code} has a terrain rule`);
    ok(!b.only || b.only.length > 0, `${b.code}: an only-list is not empty`);
    ok(!(b.eff.power && b.eff.power > 0 && b.eff.pollution === undefined), `${b.code}: a power plant states its pollution`);
  }
  ok(BUILD_RULES['Airfield'].includes('MOUNTAINS') && BUILD_RULES['Airfield'].includes('POLAR'), 'no air base on mountains or ice');
  ok(!BUILD_RULES['Tunnel'].includes('MOUNTAINS') && BUILD_RULES['Tunnel'].includes('GRASSLAND'), 'a tunnel only goes through high ground');
  ok(damagedOutput('pillaged', 0) < damagedOutput('repairing', 0.01) + 1e-9 && damagedOutput('repairing', 1) < 1, 'repair raises output, never to whole before it is done');
  ok(powerRatio(0, 0, 0) === 1 && powerRatio(1, 2, 0) === 0.5 && powerRatio(5, 2, 0) === 1, 'the grid feeds what it can');
  return true;
}
