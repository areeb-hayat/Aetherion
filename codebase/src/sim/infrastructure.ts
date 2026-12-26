/**
 * ============================================================================
 *  AETHERION — PROVINCE DEVELOPMENT  (infrastructure derivation + effects)
 * ============================================================================
 *  Turns a province's static data into its STARTING development (base tiers),
 *  merges in the player's built tiers, aggregates the economic/military effect
 *  of a slot loadout, and prices the next tier + annual upkeep. All rules come
 *  from `config/infrastructure.ts`; this file is the pure logic that reads them.
 */
import type { Province, InfraLevels, InfraEffects } from '@/types';
import {
  DEV_SLOTS,
  DEV_SLOT_ORDER,
  DEV_BASE,
  DEV_TIME,
  type DevSlotId,
  LIFT_MOST,
} from '@/config/infrastructure';
import { sortedDeposits } from '@/config/resources';
import { devIndex, priceLevel } from '@/config/economy';
import { perCapitaFor } from '@/sim/economy';
import { provinceCoastal } from '@/sim/geography';
import { costOf, groundOf } from '@/sim/terrain';
import { TERRAIN_EFFECTS, TERRAIN_NAMES } from '@/config/terrain';
import { SLOT_KIND, groundReason, BUILD_PACE } from '@/config/buildings';
import { hasZones, zonesOf } from '@/sim/zones';
import { provinceZoneBlock } from '@/sim/zoneRules';

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** $/yr a province earns from FUEL + INDUSTRIAL deposits (industry feedstock). */
export function industrialOutput(p: Province): number {
  let v = 0;
  for (const { def, size } of sortedDeposits(p)) {
    if (def.category === 'INDUSTRIAL' || def.category === 'FUEL') v += size * def.value * 1e6;
  }
  return v;
}

const ZERO_LEVELS: InfraLevels = {
  infrastructure: 0,
  industry: 0,
  fortification: 0,
  port: 0,
  airfield: 0,
  special: 0,
};

/** The development a province already has at the campaign start. Infrastructure
 *  and industry reflect how urban/developed/resource-rich it is; fortifications
 *  seed strategically valuable provinces; the rest start empty (player-built).
 *  `development` is the owning nation's 0..1 development index. */
/** A province's starting development is a function of its static data and
 *  its nation's development index alone — kept, per province, for the index
 *  it was last asked with (a copy goes out: callers adjust what they get). */
const baseCache = new WeakMap<Province, { dev: number; levels: InfraLevels }>();
export function baseInfra(p: Province, development: number): InfraLevels {
  const hit = baseCache.get(p);
  if (hit && hit.dev === development) return { ...hit.levels };
  const levels = computeBaseInfra(p, development);
  baseCache.set(p, { dev: development, levels });
  return { ...levels };
}

function computeBaseInfra(p: Province, development: number): InfraLevels {
  const pop = p.data.population || 0;

  const infraFromPop = Math.log10(Math.max(1, pop / DEV_BASE.infraPopPer));
  const infrastructure = Math.round(
    clamp(infraFromPop + development * DEV_BASE.infraDevWeight, 0, DEV_BASE.infraMax),
  );

  const industry = Math.round(
    clamp(
      industrialOutput(p) / DEV_BASE.industryOutputPer +
        Math.max(0, Math.log10(Math.max(1, pop / 1_000_000))) * DEV_BASE.industryPopWeight * 0.5,
      0,
      DEV_BASE.industryMax,
    ),
  );

  const fortification = (p.data.value ?? 0) >= 70 ? DEV_BASE.capitalFortTier : 0;

  return { ...ZERO_LEVELS, infrastructure, industry, fortification };
}

/** Current levels = base + player-built deltas, clamped to each slot's max. */
export function mergeLevels(base: InfraLevels, built?: Partial<InfraLevels>): InfraLevels {
  const out = { ...base } as InfraLevels;
  if (built) {
    for (const id of DEV_SLOT_ORDER) {
      const add = built[id] ?? 0;
      out[id] = Math.min(DEV_SLOTS[id].maxTier, out[id] + add);
    }
  }
  return out;
}

/** Aggregate the economic + military effect of a province's slot loadout. */
export function infraEffects(levels: InfraLevels): InfraEffects {
  const eff: InfraEffects = {
    gdpMult: 1,
    tradeMult: 1,
    taxMult: 1,
    defenseMult: 1,
    moveMult: 1,
    navalCapacity: 0,
    airCapacity: 0,
  };
  for (const id of DEV_SLOT_ORDER) {
    const lvl = levels[id];
    if (!lvl) continue;
    const e = DEV_SLOTS[id].effect;
    if (e.gdpPerTier) eff.gdpMult += e.gdpPerTier * lvl;
    if (e.tradePerTier) eff.tradeMult += e.tradePerTier * lvl;
    if (e.taxPerTier) eff.taxMult += e.taxPerTier * lvl;
    if (e.defensePerTier) eff.defenseMult += e.defensePerTier * lvl;
    if (e.movePerTier) eff.moveMult += e.movePerTier * lvl;
    if (e.navalPerTier) eff.navalCapacity += e.navalPerTier * lvl;
    if (e.airPerTier) eff.airCapacity += e.airPerTier * lvl;
  }
  return eff;
}

/** What the steps built on top of `base` add a year in a province that makes `worth` (its output, at the price level its works are paid in): to output, to trade (as output it is levied on) and
 *  to the tax base. No more than the works' own price can bear (LIFT_MOST); `f` is the part of the full lift that is left. */
export function tierLift(p: Province, base: InfraLevels, cur: InfraLevels, worth: number): { gdp: number; trade: number; tax: number; f: number } {
  const a = infraEffects(base), b = infraEffects(cur), gdp = worth * (b.gdpMult - a.gdpMult), trade = worth * (b.tradeMult - a.tradeMult), tax = worth * (b.taxMult - a.taxMult);
  let paid = 0; for (const id of DEV_SLOT_ORDER) for (let t = base[id]; t < cur[id]; t++) paid += buildCost(p, id, t);
  const f = gdp > 0 ? Math.min(1, (paid * LIFT_MOST) / gdp) : 1;
  return { gdp: gdp * f, trade: trade * f, tax: tax * f, f };
}

/** How much a bigger, more populous province costs to develop (×0.5 .. ×3.5). */
export function sizeFactor(p: Province): number {
  return clamp(0.5 + 0.5 * Math.log10(Math.max(1, (p.data.population || 0) / 200_000)), 0.5, 3.5);
}

/** Local price conditions: the owner's price level (labour/land are cheap in
 *  poor economies — baseCost is priced at rich-world rates) times a premium
 *  for strategically valuable provinces (capital land, contested corridors). */
export function localCostFactor(p: Province): number {
  const price = priceLevel(devIndex(perCapitaFor(p.nationId ?? '')));
  const valueFactor = 0.75 + 0.5 * ((p.data.value ?? 0) / 100);
  return price * valueFactor;
}

/** What the ground does to the price of a slot here (config/terrain): a road
 *  over a mountain, a port on a silting coast, a factory on a bog cost more; the
 *  same on a plain, a natural harbour or a river mouth cost less. Digging in is
 *  cheaper where the ground already helps the defender. */
export function groundCost(p: Province, slotId: DevSlotId): number {
  let m = costOf(p.id, TERRAIN_EFFECTS.slotAxis[slotId]);
  if (slotId === 'fortification') m *= 1 - TERRAIN_EFFECTS.fortDefenceDiscount * Math.max(0, groundOf(p.id).scores.defence);
  return m;
}

/** Cost of raising `slotId` from `currentTier` to the next tier in this province. */
export function buildCost(p: Province, slotId: DevSlotId, currentTier: number): number {
  const def = DEV_SLOTS[slotId];
  return def.baseCost * Math.pow(def.costGrowth, currentTier) * sizeFactor(p) * localCostFactor(p) * groundCost(p, slotId);
}

/** GAME-DAYS to raise `slotId` from `currentTier` to the next tier here.
 *  Higher tiers take longer; bigger provinces mean bigger projects. */
export function buildTimeDays(p: Province, slotId: DevSlotId, currentTier: number): number {
  // one build pace for everything (E2): the same BUILD_PACE as a building, whole turns (weeks), two at least
  return Math.max(2, Math.ceil((slotTableDays(p, slotId, currentTier) * BUILD_PACE) / 7)) * 7;
}

/** The table's days for the tier, before the pace the game runs at. */
export function slotTableDays(p: Province, slotId: DevSlotId, currentTier: number): number {
  const def = DEV_SLOTS[slotId];
  const scale = 1 - DEV_TIME.sizeWeight + DEV_TIME.sizeWeight * sizeFactor(p);
  return Math.round(def.buildDays * Math.pow(def.buildDaysGrowth, currentTier) * scale * groundCost(p, slotId));
}

/** Total annual upkeep of a province's built development ($/yr). Priced at
 *  the same local conditions as construction (staff wages track price level). */
export function upkeepCost(p: Province, levels: InfraLevels): number {
  const sf = sizeFactor(p) * localCostFactor(p);
  let total = 0;
  for (const id of DEV_SLOT_ORDER) {
    const def = DEV_SLOTS[id];
    let cumulativeCost = 0;
    for (let t = 0; t < levels[id]; t++) cumulativeCost += def.baseCost * Math.pow(def.costGrowth, t) * sf * groundCost(p, id);
    total += cumulativeCost * def.upkeepFrac;
  }
  return total;
}

/** Does this province reach the sea? Gates ports.
 *
 *  Delegated to sim/geography, which measures it against the sea layer itself.
 *  The terrain guess this replaced — mangrove, wetland, swamp, or a fisheries
 *  deposit — called Italy, Spain, Greece and Norway landlocked. */
export function isCoastal(p: Province): boolean {
  return provinceCoastal(p);
}

/** Why this slot cannot be built here right now, in plain words, or null:
 *  full, no coast, or ground that cannot take it (config/buildings BUILD_RULES, P-040). */
export function buildBlock(p: Province, slotId: DevSlotId, currentTier: number): string | null {
  const def = DEV_SLOTS[slotId];
  if (p.isSea) return 'Open water: nothing is built at sea';
  if (currentTier >= def.maxTier) return 'Already at its highest tier';
  if (def.coastalOnly && !isCoastal(p)) return 'Needs a coast';
  // With zones baked the ground that counts is the zone's: a mountain province can hold an airfield on its plain zone.
  if (hasZones()) return provinceZoneBlock(SLOT_KIND[slotId], zonesOf(p.id));
  return groundReason(SLOT_KIND[slotId], groundOf(p.id).terrain, TERRAIN_NAMES);
}

/** Can this slot be built here right now? */
export function canBuild(p: Province, slotId: DevSlotId, currentTier: number): boolean {
  return buildBlock(p, slotId, currentTier) === null;
}
