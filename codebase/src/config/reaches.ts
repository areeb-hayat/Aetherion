/** NAVIGABLE RIVER REACHES (P-013 part 2, queue F): every tunable. */
export const REACH = {
  /** A land army entering a bank province from the opposite bank of a reach, without a bridge (road tier < bridgedTier), moves at this share of speed ... */
  crossSpeed: 0.55,
  /** ... and its defender fights at this multiple. (Whichever of the border's own river rule and this is harsher applies.) */
  crossDefence: 1.3,
  bridgedTier: 2,
  /** A bank province of a reach is harder to take: resistance added per reach (capped at maxReaches). */
  holdResistance: 0.45, maxReaches: 2,
  /** A GREAT river (importance >= this) makes a bank city a natural river port above `naturalPop` people. */
  greatAt: 0.8, naturalPop: 400_000,
  /** River ports we build: tier 1..3 cost ($), capacity (barge loads a month, trade units), build the upkeep per year share of the cost. */
  portCost: [0, 60_000_000, 180_000_000, 400_000_000] as const,
  portCapacity: [0, 1, 3, 6] as const,
  naturalTier: 1,
  /** Barge speed (km/day) between two bank provinces with ports on the same river system, replacing the march pace. Armies move by river; goods too. */
  bargeKmPerDay: 140,
  /** Trade: a nation's hinterland measure counts a river port like a navigable river, scaled by tier/3. */
  portHinterland: 0.5,
  /** Longest river journey searched, hops of linked reaches. */
  maxHops: 40,
  /** A river's water as a province: width (km) from a lesser river to a great one. MODELLING CHOICE. */
  widthKm: [1, 4] as const,
  waterColor: '#6f93ad',
};

/** Ships small enough to work a river: the rest stay at sea. MODELLING CHOICE. */
export const RIVER_SHIPS: readonly string[] = ['FRIGATE', 'AUXILIARY'];
