/**
 * What occupation takes off a nation's output (P-050): landWar publishes, the
 * ledger reads. The share lost is the occupied provinces' output, with each
 * province's urban centre counted for more (the city is where the money is).
 */
let lost: ReadonlyMap<string, number> = new Map();
let gained: ReadonlyMap<string, number> = new Map();
export const publishOccupation = (m: ReadonlyMap<string, number>, g: ReadonlyMap<string, number> = new Map()) => { lost = m; gained = g; };
/** Share of `nation`'s output occupation has taken, 0..0.9. */
export const occupiedShare = (nation: string): number => lost.get(nation) ?? 0;
/** Multiplier on a ledger's output. */
export const occupationMult = (nation: string): number => 1 - occupiedShare(nation) + (gained.get(nation) ?? 0);
