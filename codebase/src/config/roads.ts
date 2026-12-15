/**
 * ============================================================================
 *  AETHERION — ROADS AND HIGHWAYS  (WAR_MODEL slice 12b; single source of truth)
 * ============================================================================
 *  The infrastructure slot raises a DISTRICT's roads. This is the other half: a
 *  LINK between two neighbouring districts you hold — the road that actually
 *  joins them. A link speeds every march along it, makes a supply line over it
 *  cheaper, and lifts both districts' economies; it is also something an enemy
 *  can cut with a strike and take with a conquest.
 *
 *  Costs are per kilometre of the link (centroid to centroid), scaled by what
 *  the ground makes road-building (config/terrain `roadworks`). Figures are
 *  order-of-magnitude real: a paved road ~ $1M/km, a motorway ~ $8M/km (US DOT
 *  and World Bank road cost databases), crews laying 2–3 km and ~1 km a day.
 */
export type LinkTier = 1 | 2;

export interface LinkDef {
  label: string;
  /** Added to the march speed over the link (0.35 = 35% faster). */
  speed: number;
  /** Taken off the cost of a supply line over it (0.25 = a quarter cheaper). */
  supply: number;
  /** Added to the output / trade of each end, as a share of the district's GDP. */
  gdp: number;
  trade: number;
  /** $ per km, before ground. */
  costPerKm: number;
  /** Km laid a day. */
  kmPerDay: number;
  /** Yearly upkeep, as a share of what it cost. */
  upkeep: number;
}

export const LINKS: Record<LinkTier, LinkDef> = {
  1: { label: 'Road', speed: 0.35, supply: 0.25, gdp: 0.012, trade: 0.02, costPerKm: 1.0e6, kmPerDay: 2.5, upkeep: 0.03 },
  2: { label: 'Highway', speed: 0.9, supply: 0.45, gdp: 0.03, trade: 0.05, costPerKm: 8.0e6, kmPerDay: 1.0, upkeep: 0.04 },
};
export const LINK_TIERS: LinkTier[] = [1, 2];

export const LINK_RULES = {
  /** The effect phases in over this many days after the last section opens
   *  (traffic takes time to find a new road). */
  rampDays: 60,
  /** A highway upgrades an existing road: the road's cost is credited. */
  upgradeCredit: 0.6,
  /** Longest link that can be laid (km): neighbours are close; this guards a
   *  data oddity (islands joined by an ETL edge). */
  maxKm: 900,
  /** Hit points of a link against a strike: a bridge or a cutting. A strike on
   *  the district's rail cuts every link of the district while it is down. */
  cutBy: 'RAIL' as const,
};
