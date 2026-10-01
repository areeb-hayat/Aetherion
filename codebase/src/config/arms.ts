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
 *  ponytail: slice 1. The player buys; AI states do not yet trade hardware with
 *  each other (their budgets already include what they import). No
 *  negotiation or counter-offers (9.2 step 3), no munitions resupply, no
 *  satellites, and of 9.3's five EULA levers only the parts embargo — software
 *  deactivation, ammunition cutoff, intelligence withdrawal and personnel
 *  recall are later slices.
 */
import type { StanceId } from '@/config/diplomacy';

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
