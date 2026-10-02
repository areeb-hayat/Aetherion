/**
 * ============================================================================
 *  AETHERION — COMMODITY MARKET RULESET
 * ============================================================================
 *  The world's deposits were priced by a constant: `value` in
 *  resourceCatalog.json, $M per richness point per year, the same in 2026 as in
 *  2076. A petrostate's fortune never turned, and an importer never felt a
 *  shock. These are the knobs that make the price of a thing move.
 *
 *  Grounding: GDD Ch.14 (Macroeconomic Engine). This is the PRICE half of that
 *  chapter — the six-tier industrial registry (ore becomes steel becomes
 *  hulls) is a later slice; nothing here presumes its absence.
 */

/** Real demand growth per year by resource category: the world consumes more
 *  every year, while the ground holds what it holds. */
export const MARKET = {
  demandGrowth: {
    FUEL: 0.012,
    INDUSTRIAL: 0.018,
    AGRICULTURE: 0.008,
    STRATEGIC: 0.026, // lithium, cobalt, rare earths — the scramble
  } as Record<string, number>,

  /** Supply answers demand, but slowly and never fully: a new field or mine is
   *  a decade of work. This is the share of demand growth that new supply
   *  meets, so the remainder is real price appreciation. */
  supplyResponse: 0.7,

  /** Cycle amplitude by category — fuel swings hardest, food least. Periods
   *  differ per commodity so the whole market never turns at once. */
  cycleAmplitude: {
    FUEL: 0.3,
    INDUSTRIAL: 0.2,
    AGRICULTURE: 0.12,
    STRATEGIC: 0.26,
  } as Record<string, number>,
  cyclePeriod: { min: 3.5, max: 9 }, // years

  /** A market, not a lottery: prices stay within this band of their opening. */
  bounds: { lo: 0.45, hi: 3.2 },

  /** What a nation consumes each year as a share of its GDP, at opening
   *  prices. Everyone burns fuel; not everyone sells it. */
  consumption: {
    FUEL: 0.055,
    INDUSTRIAL: 0.035,
    AGRICULTURE: 0.03,
    STRATEGIC: 0.006,
  } as Record<string, number>,

  /** Commodity intensity FALLS with development — a service economy burns less
   *  per dollar of output than a smelting one. Multiplier at dev 1 is
   *  (1 - intensityDevSlope). */
  intensityDevSlope: 0.45,

  /** How hard a swing in the terms of trade lands on output, and the cap on
   *  it. A windfall is not infinite and a shock is not fatal: Saudi Arabia in a
   *  boom is not twice as rich, and Japan in an oil crisis does not halve. */
  termsSensitivity: 1.0,
  exposureCap: 0.25,
} as const;

/* ---- GDD 14.2: the supply-shock cascade ------------------------------------
 * Who actually produces the world's commodities. The deposit index the map
 * carries tracks province AREA, not extraction (the ceiling noted in
 * sim/market), so a war in the Gulf would barely register against Siberia's
 * acreage. For the commodities a war can choke, the market weighs supply by
 * the real producers instead — data about the world, like config/units
 * INVENTORY. Shares of world output, approximate: USGS Mineral Commodity
 * Summaries 2024, the EIA's international energy statistics 2023, FAO
 * production statistics 2022. Whatever is not listed is the rest of the world,
 * spread by deposit points. */
export const PRODUCERS: Record<string, Record<string, number>> = {
  oil: { USA: 0.2, SAU: 0.11, RUS: 0.11, CAN: 0.06, IRQ: 0.045, CHN: 0.043, ARE: 0.04, IRN: 0.04, BRA: 0.035, KWT: 0.03, MEX: 0.02, NOR: 0.02, KAZ: 0.02, QAT: 0.018, NGA: 0.015, DZA: 0.014, LBY: 0.013, AGO: 0.012, OMN: 0.01, COL: 0.008, VEN: 0.008, GBR: 0.007, AZE: 0.007 },
  gas: { USA: 0.25, RUS: 0.15, IRN: 0.06, CHN: 0.06, CAN: 0.045, QAT: 0.044, AUS: 0.038, NOR: 0.03, SAU: 0.03, DZA: 0.025, TKM: 0.02, MYS: 0.018, IDN: 0.015, EGY: 0.014, ARE: 0.014, UZB: 0.012 },
  coal: { CHN: 0.51, IND: 0.105, IDN: 0.08, USA: 0.05, AUS: 0.05, RUS: 0.05, ZAF: 0.025, KAZ: 0.012, DEU: 0.01, POL: 0.01, COL: 0.006 },
  uranium: { KAZ: 0.43, CAN: 0.15, NAM: 0.11, AUS: 0.09, UZB: 0.07, RUS: 0.05, NER: 0.03 },
  wheat: { CHN: 0.17, IND: 0.14, RUS: 0.11, USA: 0.06, FRA: 0.045, CAN: 0.04, PAK: 0.035, AUS: 0.035, UKR: 0.03, DEU: 0.025, TUR: 0.025, ARG: 0.02, KAZ: 0.02 },
  rice: { CHN: 0.27, IND: 0.26, BGD: 0.075, IDN: 0.07, VNM: 0.055, THA: 0.04, MMR: 0.03, PHL: 0.025, PAK: 0.015, JPN: 0.014, BRA: 0.014 },
  maize: { USA: 0.32, CHN: 0.24, BRA: 0.1, ARG: 0.04, IND: 0.03, UKR: 0.025, MEX: 0.02, ZAF: 0.014 },
  coffee: { BRA: 0.37, VNM: 0.17, COL: 0.07, IDN: 0.07, ETH: 0.05, HND: 0.035, PER: 0.03, UGA: 0.03, IND: 0.03 },
  cocoa: { CIV: 0.4, GHA: 0.15, IDN: 0.12, ECU: 0.07, CMR: 0.06, NGA: 0.06, BRA: 0.04 },
  sugar: { BRA: 0.4, IND: 0.23, CHN: 0.055, THA: 0.05, PAK: 0.04, MEX: 0.028 },
  cotton: { IND: 0.23, CHN: 0.23, USA: 0.13, BRA: 0.11, PAK: 0.05, AUS: 0.04, UZB: 0.03, TUR: 0.03 },
  tea: { CHN: 0.48, IND: 0.21, KEN: 0.09, LKA: 0.04, TUR: 0.04, VNM: 0.03, IDN: 0.02 },
  rubber: { THA: 0.33, IDN: 0.22, CIV: 0.09, VNM: 0.08, IND: 0.06, CHN: 0.06, MYS: 0.03 },
  iron: { AUS: 0.37, BRA: 0.17, CHN: 0.13, IND: 0.11, RUS: 0.04, IRN: 0.03, ZAF: 0.025, CAN: 0.023, KAZ: 0.02, UKR: 0.018, SWE: 0.014 },
  copper: { CHL: 0.23, PER: 0.11, COD: 0.11, CHN: 0.08, USA: 0.05, RUS: 0.04, IDN: 0.04, AUS: 0.035, ZMB: 0.035, MEX: 0.034, KAZ: 0.03, CAN: 0.022 },
  bauxite: { AUS: 0.25, GIN: 0.25, CHN: 0.23, BRA: 0.08, IND: 0.06, IDN: 0.05, JAM: 0.015, RUS: 0.015 },
  nickel: { IDN: 0.5, PHL: 0.11, RUS: 0.06, NCL: 0.06, CAN: 0.05, AUS: 0.04, CHN: 0.03 },
  zinc: { CHN: 0.33, PER: 0.11, AUS: 0.1, IND: 0.07, USA: 0.06, MEX: 0.05, BOL: 0.04 },
  tin: { CHN: 0.3, IDN: 0.22, MMR: 0.12, PER: 0.08, COD: 0.06, BRA: 0.06, BOL: 0.06 },
  phosphate: { CHN: 0.4, MAR: 0.15, USA: 0.09, RUS: 0.05, JOR: 0.04, SAU: 0.04 },
  gold: { CHN: 0.1, RUS: 0.1, AUS: 0.1, CAN: 0.06, USA: 0.05, GHA: 0.04, PER: 0.04, MEX: 0.04, KAZ: 0.04, UZB: 0.035, ZAF: 0.03 },
  gems: { BWA: 0.3, RUS: 0.25, CAN: 0.12, AGO: 0.09, ZAF: 0.07, NAM: 0.06, COD: 0.03 },
  rare_earths: { CHN: 0.68, USA: 0.12, MMR: 0.11, AUS: 0.05, THA: 0.02 },
  lithium: { AUS: 0.47, CHL: 0.24, CHN: 0.18, ARG: 0.05, BRA: 0.02, ZWE: 0.02 },
  cobalt: { COD: 0.74, IDN: 0.07, RUS: 0.04, AUS: 0.02, PHL: 0.02, CUB: 0.02 },
  titanium: { CHN: 0.34, MOZ: 0.13, ZAF: 0.1, AUS: 0.07, CAN: 0.06, NOR: 0.04, SEN: 0.04, UKR: 0.04 },
};

/** How hard the price answers a loss of supply: the short-run price change is
 *  the share of world supply lost over (supply elasticity + |demand
 *  elasticity|). Fuel: Caldara, Cavallo & Iacoviello (2019) put both near 0.08
 *  and Baumeister & Hamilton (2019) demand nearer 0.35 — 0.2 is between them,
 *  so losing 5% of the world's oil lifts it ~25%. Food: Roberts & Schlenker
 *  (2013), supply ~0.1 and demand ~0.07–0.1. Metals: short-run mine supply
 *  ~0.1–0.2 and demand ~0.2 (Fally & Sayre 2018's survey). */
export const SHOCK = {
  elasticity: { FUEL: 0.2, AGRICULTURE: 0.2, INDUSTRIAL: 0.35, STRATEGIC: 0.35 } as Record<string, number>,
  /** A war-time price never runs past this multiple of what it would have
   *  been — 1979 and 1990 both peaked near 2.5x. The market band still holds
   *  over the whole. */
  maxMult: 2.5,
  /** A move this large is news on the world desk. */
  newsAt: 0.1,
};
