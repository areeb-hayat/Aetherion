/**
 * ============================================================================
 *  AETHERION — THE GLOBAL ARMS MARKET  (GDD Ch.09)
 * ============================================================================
 *  "Nations without domestic defense industries — and even those with them —
 *  buy and sell military hardware on a dynamic global arms market. Every
 *  purchase carries geopolitical strings, logistical timelines, and long-term
 *  dependency implications."
 *
 *  A contract is money for EQUIPMENT STOCK in one domain at the SELLER's
 *  generation — the same stock the Hardware Registry builds a force from
 *  (sim/military), so a purchase is worth exactly what the same money spent at
 *  home would be, at the seller's quality rather than the buyer's and without
 *  the domestic price edge ("imported hardware costs the same everywhere").
 *  That is the whole case for buying abroad: a Gen 3 state buying Gen 5
 *  aircraft gets four times the fighting value per dollar it could build.
 *
 *  And the strings: the seller keeps the spare parts (GDD 9.3). Turn on the
 *  buyer — sanction it, sever, fight it, or simply come to hate it — and what
 *  it sold stops being maintained.
 *
 *  Slice 2: the world's existing supply web (IMPORTERS). Every seeded force
 *  already contains what its state imported — the budget paid for it — so the
 *  web adds no power. It says WHOSE parts keep that share of the force running:
 *  India's Su-30s are Russian, and a Russia that turns on India grounds them.
 *  An AI buyer that is cut takes its custom to another seller; the seller has
 *  spent its lever and lost a market.
 *
 *  Slice 3: all five of 9.3's levers (EULA below), pulled by the player as a
 *  seller or by any seller at war with its customer.
 *
 *  ponytail: no negotiation or counter-offers (9.2 step 3), no munitions as a
 *  separate purchase, no satellites.
 */
import type { StanceId } from '@/config/diplomacy';
import { MILITARY } from '@/config/military';

export type ArmsCategory = 'SMALL_ARMS' | 'ARMOUR' | 'TANKS' | 'AIR_DEFENCE' | 'AIRCRAFT' | 'WARSHIPS';
export type Domain = 'land' | 'air' | 'naval';

export interface CategoryDef {
  label: string;
  examples: string;
  domain: Domain;
  /** GDD 9.1's delivery range, months. Where in it an order lands depends on
   *  its size against the seller's own yearly procurement (sim/arms). */
  months: [number, number];
  /** GDD 9.1's "seller conditions" as the warmest band of opinion the seller
   *  must hold of the buyer — "few restrictions" to "highest threshold". The
   *  bands already exist (config/diplomacy); this only says which. */
  minStance: StanceId;
  /** GDD 9.3: "cutting spare parts supply degrades hardware readiness by 5–15%
   *  per month". The low end for kit a field workshop can keep running, the
   *  high end for the "complex systems (aircraft, submarines)" that "rapidly
   *  degrade without specialist support". */
  partsDecayPerMonth: number;
}

export const CATEGORIES: Record<ArmsCategory, CategoryDef> = {
  SMALL_ARMS: { label: 'Small arms & light equipment', examples: 'Rifles, mortars, RPGs, body armour', domain: 'land', months: [0.5, 2], minStance: 'NEUTRAL', partsDecayPerMonth: 0.05 },
  ARMOUR: { label: 'Armoured vehicles', examples: 'APCs, IFVs, light tanks', domain: 'land', months: [3, 6], minStance: 'NEUTRAL', partsDecayPerMonth: 0.05 },
  TANKS: { label: 'Main battle tanks', examples: 'T-72, M1A2, Challenger 2, Leopard 2', domain: 'land', months: [6, 18], minStance: 'CORDIAL', partsDecayPerMonth: 0.1 },
  AIR_DEFENCE: { label: 'Air defence systems', examples: 'Patriot, S-300, HQ-9, NASAMS', domain: 'air', months: [6, 24], minStance: 'CORDIAL', partsDecayPerMonth: 0.1 },
  AIRCRAFT: { label: 'Combat aircraft', examples: 'F-16, Su-30, JF-17, Rafale', domain: 'air', months: [12, 36], minStance: 'FRIENDLY', partsDecayPerMonth: 0.15 },
  WARSHIPS: { label: 'Warships', examples: 'Frigates, corvettes, submarines', domain: 'naval', months: [24, 60], minStance: 'FRIENDLY', partsDecayPerMonth: 0.15 },
};

export const CATEGORY_ORDER: ArmsCategory[] = ['SMALL_ARMS', 'ARMOUR', 'TANKS', 'AIR_DEFENCE', 'AIRCRAFT', 'WARSHIPS'];

/** Who sells. SIPRI's ten largest exporters of major arms, 2019–23 ("Trends in
 *  International Arms Transfers, 2023"), by share of the world total. A list
 *  of the world as it is, not a rule: everyone else builds for itself or
 *  buys. The share is shown, not used — capacity comes from each seller's own
 *  procurement budget (sim/arms). */
export const EXPORTERS: Record<string, number> = {
  USA: 0.42,
  FRA: 0.11,
  RUS: 0.11,
  CHN: 0.058,
  DEU: 0.056,
  ITA: 0.043,
  GBR: 0.037,
  ESP: 0.027,
  ISR: 0.024,
  KOR: 0.02,
};

/** The orders the procurement desk offers, $. A tranche, not a free field —
 *  the market deals in packages. */
export const ORDER_SIZES = [1e9, 5e9, 20e9];

/* -- the supply web (slice 2) ----------------------------------------------- */

/** SIPRI's estimate of the financial value of the world arms trade, $/yr —
 *  "at least $138 billion in 2022" (SIPRI Yearbook 2024). What turns an
 *  importer's share of world imports into dollars. */
export const WORLD_ARMS_TRADE = 138e9;

export interface ImporterSeed {
  /** Share of world arms imports, 2019–23. */
  share: number;
  /** Its main suppliers' shares of ITS imports. They need not sum to 1 — the
   *  rest is spread across minor suppliers and is bound to no one. */
  from: Record<string, number>;
}

/** Who arms whom. SIPRI, "Trends in International Arms Transfers, 2023"
 *  (fact sheet, March 2024), largest importers and their main suppliers,
 *  2019–23 — approximate, and by SIPRI's volume measure (TIV) rather than
 *  dollars, which is why it is converted through WORLD_ARMS_TRADE rather than
 *  read as money. Data about the world, not a rule: whatever is absent here
 *  builds for itself or imports too little to be bound. */
export const IMPORTERS: Record<string, ImporterSeed> = {
  IND: { share: 0.098, from: { RUS: 0.36, FRA: 0.33, USA: 0.13 } },
  SAU: { share: 0.084, from: { USA: 0.75, FRA: 0.064, ESP: 0.049 } },
  QAT: { share: 0.076, from: { USA: 0.44, FRA: 0.25, ITA: 0.14 } },
  UKR: { share: 0.049, from: { USA: 0.39, DEU: 0.14, POL: 0.13 } },
  PAK: { share: 0.043, from: { CHN: 0.82, SWE: 0.051, RUS: 0.036 } },
  JPN: { share: 0.041, from: { USA: 0.97, GBR: 0.026 } },
  EGY: { share: 0.04, from: { ITA: 0.3, FRA: 0.27, RUS: 0.13 } },
  AUS: { share: 0.037, from: { USA: 0.79, ESP: 0.13 } },
  KOR: { share: 0.031, from: { USA: 0.72, DEU: 0.21, FRA: 0.044 } },
  CHN: { share: 0.029, from: { RUS: 0.77, FRA: 0.13, UKR: 0.085 } },
  ARE: { share: 0.024, from: { USA: 0.63, FRA: 0.13 } },
  KWT: { share: 0.024, from: { USA: 0.63, ITA: 0.27 } },
  GBR: { share: 0.022, from: { USA: 0.81 } },
  NLD: { share: 0.022, from: { USA: 0.97 } },
  NOR: { share: 0.021, from: { USA: 0.74, KOR: 0.09 } },
  ISR: { share: 0.021, from: { USA: 0.69, DEU: 0.3 } },
  POL: { share: 0.02, from: { USA: 0.45, KOR: 0.42 } },
  DZA: { share: 0.018, from: { RUS: 0.48, CHN: 0.19, DEU: 0.18 } },
  TUR: { share: 0.01, from: { ESP: 0.47, ITA: 0.26, RUS: 0.1 } },
  GRC: { share: 0.01, from: { FRA: 0.6, USA: 0.2 } },
  TWN: { share: 0.01, from: { USA: 0.99 } },
  BGD: { share: 0.01, from: { CHN: 0.72, RUS: 0.11 } },
  PHL: { share: 0.008, from: { KOR: 0.38, ISR: 0.25, USA: 0.15 } },
  VNM: { share: 0.005, from: { RUS: 0.7 } },
  MMR: { share: 0.005, from: { RUS: 0.38, CHN: 0.25 } },
  IRN: { share: 0.001, from: { RUS: 0.6, CHN: 0.4 } },
};

/** How a bound share of a force behaves. A seeded supply relationship carries
 *  every kind of major platform, so it is held to the middle of 9.1's table:
 *  a new supplier must clear the main-battle-tank bar (SIPRI's "major arms"
 *  are platforms, not rifles), and it wears out at the middle of 9.3's 5–15%. */
export const SUPPLY_CATEGORY: ArmsCategory = 'TANKS';

/* -- the EULA levers (slice 3, GDD 9.3) ------------------------------------- */

export type Lever = 'PARTS' | 'SOFTWARE' | 'AMMO' | 'INTEL' | 'PERSONNEL';
export const LEVER_ORDER: Lever[] = ['PARTS', 'SOFTWARE', 'AMMO', 'INTEL', 'PERSONNEL'];

export const LEVER_LABEL: Record<Lever, string> = {
  PARTS: 'Parts embargo',
  SOFTWARE: 'Software deactivation',
  AMMO: 'Ammunition cutoff',
  INTEL: 'Intelligence withdrawal',
  PERSONNEL: 'Personnel recall',
};

/** What each lever does, in the military model's own terms. Every figure is
 *  the GDD's, or the middle of a range it gives. */
export const EULA = {
  /** SOFTWARE: "fire-control computers, targeting systems, IFF transponders
   *  can be remotely locked ... Affects all Gen 4+ hardware." Locked hardware
   *  is worth nothing, at once, for as long as it stays locked. */
  softwareMinGen: 4,
  /** AMMO: munitions resupply arrives "4–12 weeks (per batch)" (9.1), so a
   *  force holds about one batch: it fights on what it has for the middle of
   *  that, then "units revert to basic capability". */
  ammoStockMonths: 2,
  /** ...and basic capability is a generation down: what separates a
   *  generation is what it fires (BVR missiles, guided munitions, Ch.16's
   *  table), so without them the hardware is worth one genStep less. */
  ammoFactor: 1 / MILITARY.genStep,
  /** INTEL: "precision strike accuracy drops 40–70%" — the middle, on the
   *  arm that strikes with precision: air power. */
  intelLoss: 0.55,
  /** PERSONNEL: "complex systems (aircraft, submarines) rapidly degrade
   *  without specialist support" — air and naval hardware wears out at its
   *  category's 9.3 rate even while the parts still come. */
  personnelDomains: ['air', 'naval'] as Domain[],
  /** What pulling a lever costs with the buyer: config/diplomacy `sanctions`'
   *  opinionThem — each is a sanction aimed at the army. */
  opinion: -15,
};
