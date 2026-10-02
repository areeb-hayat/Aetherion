/**
 * ============================================================================
 *  AETHERION — THE INDUSTRIAL REGISTRY  (GDD 14.1)
 * ============================================================================
 *  The six tiers, as the chapter draws them:
 *
 *    1 extractive        the deposits on the map (config/resources)
 *    2 primary           steel, refined fuel, aluminium
 *    3 heavy infra       power, rail, ports — the development slots; here they
 *                        are what a strike or an occupation switches OFF
 *    4 fabrication       chips, aerospace components and precision optics
 *    5 consumer goods    vehicles, electronics, pharmaceuticals
 *    6 defence industry  tanks, aircraft, missiles, warships
 *
 *  Each processed good is made from specific inputs, and a factory short of
 *  any one of them makes less (sim/industry). Data about the world, like
 *  config/market PRODUCERS: who makes each good, as shares of world output,
 *  approximate — worldsteel 2024 (steel), Energy Institute Statistical Review
 *  2024 (refining capacity), International Aluminium Institute 2023, SIA/BCG
 *  2024 (wafer fabrication capacity), UNIDO 2023 manufacturing value added
 *  (consumer goods), aerospace revenue by country (aerospace), SIPRI Top 100
 *  2023 (defence industry). Unnamed nations share the rest by the size of
 *  their manufacturing.
 */

export type Good = 'STEEL' | 'FUEL' | 'ALUMINIUM' | 'CHIPS' | 'AEROSPACE' | 'CONSUMER' | 'DEFENCE';

export interface GoodDef {
  label: string;
  tier: 2 | 4 | 5 | 6;
  /** The inputs it cannot be made without, raw (resource ids) or processed
   *  (goods). A factory makes as much as its scarcest one allows — so only
   *  what is truly critical is listed: fuel runs an army, it does not build
   *  one, and a power grid is tier 3 (knocked out, the factory stops). The
   *  weight is how much of the input's use this good accounts for — what
   *  self-sufficiency is measured against. */
  inputs: Record<string, number>;
  /** World output, $T a year — what a shortfall is weighed by. */
  worldValue: number;
}

export const GOODS: Record<Good, GoodDef> = {
  STEEL: { label: 'Steel', tier: 2, inputs: { iron: 0.6, coal: 0.4 }, worldValue: 1.5 },
  FUEL: { label: 'Refined fuel', tier: 2, inputs: { oil: 1 }, worldValue: 2.5 },
  ALUMINIUM: { label: 'Aluminium', tier: 2, inputs: { bauxite: 1 }, worldValue: 0.25 },
  CHIPS: { label: 'Semiconductors', tier: 4, inputs: { rare_earths: 1 }, worldValue: 0.6 },
  AEROSPACE: { label: 'Aerospace & optics', tier: 4, inputs: { titanium: 0.3, ALUMINIUM: 0.3, CHIPS: 0.2, rare_earths: 0.2 }, worldValue: 0.8 },
  CONSUMER: { label: 'Consumer goods', tier: 5, inputs: { STEEL: 0.35, CHIPS: 0.3, rubber: 0.15, ALUMINIUM: 0.2 }, worldValue: 10 },
  DEFENCE: { label: 'Defence industry', tier: 6, inputs: { STEEL: 0.4, CHIPS: 0.3, AEROSPACE: 0.3 }, worldValue: 0.6 },
};

/** Inputs before outputs: the order the cascade is computed in. */
export const GOOD_ORDER: Good[] = ['STEEL', 'FUEL', 'ALUMINIUM', 'CHIPS', 'AEROSPACE', 'CONSUMER', 'DEFENCE'];

export const MAKERS: Record<Good, Record<string, number>> = {
  STEEL: { CHN: 0.54, IND: 0.074, JPN: 0.046, USA: 0.043, RUS: 0.04, KOR: 0.035, DEU: 0.019, TUR: 0.018, BRA: 0.017, IRN: 0.016, ITA: 0.011, TWN: 0.011, VNM: 0.01, MEX: 0.009, UKR: 0.004 },
  FUEL: { USA: 0.18, CHN: 0.18, RUS: 0.065, IND: 0.055, KOR: 0.035, JPN: 0.033, SAU: 0.033, IRN: 0.025, BRA: 0.022, DEU: 0.02, CAN: 0.018, ARE: 0.013, MEX: 0.016, ITA: 0.016, SGP: 0.013, KWT: 0.013, ESP: 0.015, GBR: 0.012, NLD: 0.012, FRA: 0.011 },
  ALUMINIUM: { CHN: 0.59, IND: 0.06, RUS: 0.055, CAN: 0.043, ARE: 0.038, BHR: 0.022, AUS: 0.022, NOR: 0.019, SAU: 0.013, MYS: 0.012, USA: 0.011, ISL: 0.011, QAT: 0.009, ZAF: 0.009 },
  CHIPS: { CHN: 0.23, TWN: 0.22, KOR: 0.19, JPN: 0.13, USA: 0.1, NLD: 0.02, DEU: 0.03, SGP: 0.03, MYS: 0.01, ISR: 0.01, IRL: 0.01 },
  // Civil revenue understates the closed military aerospace of China and
  // Russia; their shares carry it (SIPRI's aerospace arms sales).
  AEROSPACE: { USA: 0.42, CHN: 0.12, FRA: 0.085, DEU: 0.065, GBR: 0.065, RUS: 0.04, CAN: 0.025, JPN: 0.025, ITA: 0.025, ESP: 0.018, ISR: 0.012, IND: 0.012, BRA: 0.01, KOR: 0.01, TUR: 0.006 },
  CONSUMER: { CHN: 0.29, USA: 0.16, JPN: 0.065, DEU: 0.05, IND: 0.033, KOR: 0.03, ITA: 0.021, FRA: 0.019, RUS: 0.019, GBR: 0.018, MEX: 0.016, TWN: 0.016, IDN: 0.014, BRA: 0.014, ESP: 0.013, CAN: 0.013, TUR: 0.013, CHE: 0.01, THA: 0.009, IRL: 0.009, POL: 0.008, VNM: 0.007, MYS: 0.006 },
  DEFENCE: { USA: 0.51, CHN: 0.18, GBR: 0.07, FRA: 0.044, RUS: 0.035, ITA: 0.025, ISR: 0.02, DEU: 0.018, JPN: 0.016, KOR: 0.012, IND: 0.012, TUR: 0.01, SWE: 0.006, ESP: 0.005, UKR: 0.003, POL: 0.003 },
};

/** Manufacturing as a share of GDP — what an idle factory costs the
 *  economy. World Bank WDI 2022 (TWN: its statistics office). */
export const MANUFACTURING_SHARE: Record<string, number> = {
  CHN: 0.28, TWN: 0.33, KOR: 0.26, IRL: 0.32, THA: 0.26, VNM: 0.24, MYS: 0.23, TUR: 0.22, JPN: 0.2, MEX: 0.2,
  DEU: 0.18, IDN: 0.18, CHE: 0.18, POL: 0.17, ITA: 0.15, SAU: 0.15, IND: 0.13, RUS: 0.13, SWE: 0.13, ESP: 0.11,
  NLD: 0.11, USA: 0.1, BRA: 0.1, FRA: 0.09, CAN: 0.09, GBR: 0.08, AUS: 0.06,
};
export const MANUFACTURING_FALLBACK = 0.12;

export const INDUSTRY = {
  /** A defence industry short of inputs builds slower and dearer: a unit's
   *  time and price are divided by its output, down to this floor (a quarter:
   *  wartime Germany's 1944 output fell by about that much and still built). */
  defenceFloor: 0.25,
  /** The player is told when one of its industries runs below this. */
  alertBelow: 0.8,
  /** And the world desk when the world's output of a good falls by this. */
  newsAt: 0.1,
  /** From this tier up, an embargo binds: chips, aerospace parts, finished
   *  goods and arms are made by a few and controlled at export (the
   *  Wassenaar lists, the 2022 chip controls). Below it the goods are
   *  fungible — oil a seller will not sell one buyer it sells another, and
   *  the embargoed buyer buys the displaced cargo — so an embargo there is a
   *  price and a detour, which trade (sim/trade) already charges. */
  embargoFromTier: 4,
  /** GDD 14.2: "Full self-sufficiency avoids import shocks but incurs 20–35%
   *  efficiency loss versus internationally specialized competitors." The
   *  middle of the range, on the manufacturing share of output. */
  autarkyPenalty: 0.275,
};
