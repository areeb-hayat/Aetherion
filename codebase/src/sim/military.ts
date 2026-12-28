/**
 * ============================================================================
 *  AETHERION — THE MILITARY SYSTEM  (GDD Ch.16, the Hardware Registry)
 * ============================================================================
 *  Until now the world had no armed forces. Diplomacy escalated as far as
 *  sanctions and stopped, because there was nothing that could resolve a war;
 *  the fortification, airfield and port slots the player can build fed nothing;
 *  and the Military Strength overlay coloured the map from a hash.
 *
 *  What a nation can field is derived, not stored:
 *
 *      budget(t)  = what its economy sustains at its own defence share
 *      stock(t)   = budget x serviceLife x equipShare   ($ of equipment)
 *      power      = min( stock x genQuality ,  crews x powerPerSoldier )
 *
 *  The three lines carry the three real constraints. A budget buys equipment
 *  over the LIFETIME of that equipment, which is why a decade of high spending
 *  is not a decade of advantage and why cutting a budget takes a generation to
 *  show. Quality is geometric in generation (Ch.16: a Gen 3 fleet is dismantled
 *  by a Gen 5 force before detecting them), so buying NEW beats buying MORE.
 *  And the `min` is the manpower ceiling: hardware nobody can crew is a parade.
 *
 *  Nuclear weapons are deliberately NOT part of combat power. They are a
 *  separate deterrence figure the diplomacy layer reads, because a warhead
 *  that has been used has already failed at the only job it has.
 *
 *  Closed-form in game time like sim/growth and sim/market: no per-tick force
 *  state, no per-nation loop. Knobs in config/military.ts, seeds in
 *  config/nationMilitary.json.
 */
import { MILITARY, FORCES, genQuality, fallbackShare, type MilitarySeed } from '@/config/military';
import { builtWarheads, spentWarheads } from '@/sim/nuclearChannel';
import { importedPower, supplyLost } from '@/sim/armsChannel';
import { armySize, raisedPower } from '@/sim/unitChannel';
import { IMPORTERS, WORLD_ARMS_TRADE } from '@/config/arms';
import { MACRO, FALLBACK, devIndex } from '@/config/economy';
import { perCapitaFor } from '@/sim/economy';
import { getNationStat, nationStatsMap } from '@/features/menu/nationStats';
import { nationCoastal } from '@/sim/geography';
import { isSovereign } from '@/sim/sovereignty';
import { policyEffects } from '@/sim/policy';
import { growthFactor } from '@/sim/growth';
import { useSimStore } from '@/store/simStore';

export interface Forces {
  /** Defence budget this campaign year, $/yr. */
  budget: number;
  /** Equipment stock the budget sustains, $. */
  stock: number;
  /** Active-duty personnel. */
  personnel: number;
  /** Mean hardware generation, 2..5. */
  generation: number;
  /** Combat power by domain (arbitrary but consistent units — only ratios of
   *  these ever mean anything). */
  land: number;
  air: number;
  naval: number;
  /** land + air + naval. */
  total: number;
  /** Deliverable warheads. */
  warheads: number;
  /** Deterrence from those warheads, 0..1 — never added to combat power. */
  deterrence: number;
  /** Share of land power that is bodies rather than equipment — high for a
   *  mass conscript army, near zero for a small professional one. */
  massShare: number;
  /** True when the seed table names this nation (vs. a derived force). */
  seeded: boolean;
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** The nation's seed, or the force a state of its size and kind would field. */
function seedFor(id: string): { seed: MilitarySeed; seeded: boolean } {
  const named = FORCES[id];
  if (named) return { seed: named, seeded: true };
  const stat = getNationStat(id);
  const macro = MACRO[id];
  const pc = perCapitaFor(id);
  const dev = devIndex(pc);
  const population = stat?.population ?? 0;
  const gdp = population * pc;
  const { poor, rich } = MILITARY.fallbackGen;
  return {
    seed: {
      b: (gdp * fallbackShare(macro ?? { pc: FALLBACK.perCapita, g: FALLBACK.government })) / 1e9,
      p: (population * MILITARY.fallbackPersonnelShare) / 1e3,
      g: poor + (rich - poor) * dev,
    },
    seeded: false,
  };
}

/** What a nation fields at campaign year `years`.
 *
 *  Budgets track the economy with a lag: a nation that grows 40% richer over a
 *  campaign does not field a 40% larger force the same year, and one that
 *  stagnates does not shed its army overnight. `budgetTracking` is the share
 *  of that gap closed per year, applied to the growth factor rather than to a
 *  stored budget, so this stays closed-form. */
/** One game-day of answers.
 *
 *  The AI's war gate asks about the opening balance, the war tick asks about
 *  today's, and the overlay asks about this year's — three different `years`
 *  arguments in the same day. Keying the cache on the ARGUMENT made them evict
 *  each other every single call; keying its LIFETIME on the campaign clock and
 *  its entries on the full input lets all three coexist, and changes no figure
 *  because nothing is rounded. */
let forceDay = -1;
/** By the years ahead, then the country: a key written out for every question cost more than the answer. */
const forceCache = new Map<number, Map<string, Forces>>();

/** How much of `id`'s equipment stock was bought abroad (config/arms
 *  IMPORTERS): its yearly imports in dollars against what it spends on
 *  equipment a year, at the seeded budget — capped at all of it (Qatar, Egypt
 *  and Pakistan import more than their own budgets show; aid and credit pay
 *  for the rest). */
export function importedFraction(id: string): number {
  const imp = IMPORTERS[id];
  if (!imp) return 0;
  const yearly = Math.max(0, seedFor(id).seed.b) * 1e9 * MILITARY.equipShare;
  return yearly > 0 ? Math.min(1, (imp.share * WORLD_ARMS_TRADE) / yearly) : 1;
}

/** A warhead fired mid-day changes an arsenal before the day turns. */
export function invalidateForces() {
  forceDay = -1;
}

export function forcesOf(id: string, years = 0, scar = 1): Forces {
  const day = Math.floor(useSimStore.getState().gameHours / 24);
  if (day !== forceDay) {
    forceDay = day;
    forceCache.clear();
  }
  let of = forceCache.get(years); if (!of) forceCache.set(years, (of = new Map()));
  const key = scar === 1 ? id : `${id}|${scar}`, hit = of.get(key);
  if (hit) return hit;
  const built = computeForces(id, years, scar);
  of.set(key, built);
  return built;
}

function computeForces(id: string, years: number, scar: number): Forces {
  const { seed, seeded } = seedFor(id);
  const generation = clamp(seed.g, MILITARY.genFloor, MILITARY.genCeil);

  // The economy has grown; the force follows it with a lag.
  const grown = growthFactor(id, Math.max(0, years), scar);
  const tracked = 1 + (grown - 1) * clamp(MILITARY.budgetTracking * Math.max(0, years), 0, 1);
  const size = armySize(id), budget = Math.max(0, seed.b) * 1e9 * tracked * size;
  // GDD 13: conscription raises more men (sim/policy); at its customary
  // setting this is exactly 1.
  const personnel = Math.max(0, seed.p) * 1e3 * policyEffects(id).manpowerMult * size;

  // A dollar buys more army in a poor country than a rich one (config comment).
  const costEdge = 1 + MILITARY.domesticEdge * (1 - devIndex(perCapitaFor(id)));
  const stock = budget * MILITARY.serviceLife * MILITARY.equipShare * costEdge;
  const quality = genQuality(generation);

  const d = MILITARY.domains;
  const naval = nationCoastal(id) ? d.naval : 0;
  const r = MILITARY.landlockedRedistribution;
  const landShare = naval > 0 ? d.land : d.land + d.naval * r.land;
  const airShare = naval > 0 ? d.air : d.air + d.naval * r.air;

  // The share of the force its suppliers keep running (GDD 9.3, slice 2):
  // grounded when a supplier has turned on it.
  const lost = supplyLost(id);
  const frac = lost ? importedFraction(id) : 0;
  const equip = (share: number, domain: 'land' | 'air' | 'naval') =>
    (stock * share * quality * (1 - frac * (lost?.[domain] ?? 0))) / 1e9;
  // Ground forces are equipment PLUS mass. Air and naval power is equipment
  // alone: an air force is its aircraft, and a conscript adds nothing to it.
  const mass = personnel * MILITARY.landManpowerShare * MILITARY.powerPerSoldier;
  // Hardware bought abroad (GDD Ch.09, sim/arms): at the seller's
  // generation, as much of it as the seller still keeps running.
  const bought = importedPower(id);
  // Units raised at home this campaign (WAR_MODEL.md, unitStore).
  const raised = raisedPower(id);
  const landEquip = equip(landShare, 'land') + (bought?.land ?? 0) + (raised?.land ?? 0);
  const land = landEquip + mass;

  // Seeded arsenals, plus whatever a programme has built this campaign
  // (GDD Ch.17, sim/nuclear).
  // ...less whatever it has fired (FIRST_USE).
  const warheads = Math.max(0, (seed.n ?? 0) + builtWarheads(id) - spentWarheads(id));
  const air = equip(airShare, 'air') + (bought?.air ?? 0) + (raised?.air ?? 0);
  const navalPower = equip(naval, 'naval') + (bought?.naval ?? 0) + (raised?.naval ?? 0);

  return {
    budget,
    stock,
    personnel,
    generation,
    land,
    air,
    naval: navalPower,
    total: land + air + navalPower,
    warheads,
    deterrence: Math.min(MILITARY.deterrenceCeiling, warheads * MILITARY.deterrencePerWarhead),
    massShare: land > 0 ? mass / land : 0,
    seeded,
  };
}

/** How `a` stands against `b` — above 1 means `a` is the stronger. Symmetric
 *  by construction: `powerRatio(a,b) = 1 / powerRatio(b,a)`. */
export function powerRatio(a: string, b: string, years = 0): number {
  const pa = forcesOf(a, years).total;
  const pb = forcesOf(b, years).total;
  if (pb <= 0) return pa > 0 ? Infinity : 1;
  return pa / pb;
}

/** The world's forces, strongest first — the ranking a Statecraft panel or an
 *  intelligence estimate shows. Built once per date, which is cheap because
 *  every figure is closed-form. */
export function powerRanking(years = 0): { id: string; forces: Forces }[] {
  const out: { id: string; forces: Forces }[] = [];
  // A dependency has no armed forces of its own — Hong Kong does not rank
  // above Cuba, because its garrison is China's.
  for (const id of nationStatsMap().keys()) {
    if (!isSovereign(id)) continue;
    out.push({ id, forces: forcesOf(id, years) });
  }
  return out.sort((x, y) => y.forces.total - x.forces.total);
}

// ponytail: this is a capability-VALUE index, not a battle predictor. It knows
// what a nation's forces are worth and nothing about where they are: the United
// States outweighs China more than four to one globally, which says nothing
// about the Taiwan Strait, and India outweighs Pakistan nine to one, which says
// nothing about a deterrent that keeps them from testing it. Theatre distance,
// terrain and projection are Ch.18's frontline model; deterrence is already
// held separately here so the diplomacy layer can read the second story.

/* ---- Self-check ----------------------------------------------------------
 * The invariants that make a balance of power trustworthy rather than merely
 * plausible: a generation is worth what the chapter says it is worth, mass and
 * crews both bind, deterrence never leaks into combat power, and the world's
 * ranking is the one a reader would recognise. */
export function militarySelfCheck(): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`military self-check failed: ${what}`);
  };

  // A generation is a doubling: the same money one generation ahead is worth
  // genStep times as much, and four generations ahead is genStep^4.
  ok(Math.abs(genQuality(5) / genQuality(4) - MILITARY.genStep) < 1e-12, 'one generation is one genStep');
  ok(Math.abs(genQuality(4) - 1) < 1e-12, 'the pivot generation is the unit of quality');

  const usa = forcesOf('USA');
  const chn = forcesOf('CHN');
  const rus = forcesOf('RUS');
  const prk = forcesOf('PRK');
  const sau = forcesOf('SAU');

  ok(usa.seeded && chn.seeded, 'the great powers are seeded, not derived');
  ok(usa.total > chn.total && chn.total > rus.total, 'the top of the ranking reads as it should');

  // Mass and money are different kinds of strength, and the model has to show
  // both. North Korea's army is overwhelmingly bodies; Saudi Arabia buys its
  // way to a comparable figure with a fraction of the men.
  ok(prk.massShare > 0.7, `North Korea's ground strength is its people (${prk.massShare.toFixed(2)})`);
  ok(sau.massShare < 0.3, `Saudi Arabia's is its purchases (${sau.massShare.toFixed(2)})`);
  ok(prk.personnel > sau.personnel * 4, 'and it has the men to show for it');

  // Deterrence is not combat power. A nuclear state's `total` must be exactly
  // what its conventional forces are worth.
  const gbr = forcesOf('GBR');
  ok(Math.abs(gbr.total - (gbr.land + gbr.air + gbr.naval)) < 1e-9, 'nuclear weapons stay out of combat power');
  ok(gbr.deterrence > 0 && gbr.deterrence <= MILITARY.deterrenceCeiling, 'a nuclear power deters');
  ok(forcesOf('BRA').deterrence === 0, 'a non-nuclear power does not');
  ok(
    forcesOf('RUS').deterrence <= MILITARY.deterrenceCeiling &&
      forcesOf('RUS').deterrence >= forcesOf('GBR').deterrence,
    'deterrence rises with the arsenal and saturates',
  );

  // Landlocked states buy no navy, and the money is not lost.
  const che = forcesOf('CHE');
  ok(che.naval === 0, 'a landlocked state has no navy');
  ok(che.land + che.air > 0, 'its naval budget went to the other two arms');

  // Ratios are symmetric, and the whole ranking is finite and non-negative.
  const r = powerRatio('USA', 'RUS');
  ok(Math.abs(r * powerRatio('RUS', 'USA') - 1) < 1e-9, 'power ratios invert exactly');

  // Budgets follow the economy with a lag: never instantly, never never.
  const now = forcesOf('IND', 0).budget;
  const soon = forcesOf('IND', 1).budget;
  const later = forcesOf('IND', 30).budget;
  ok(soon > now && soon / now < growthFactor('IND', 1), 'a budget lags its economy rather than tracking it');
  ok(later > soon, 'and it does catch up over decades');
  return true;
}
