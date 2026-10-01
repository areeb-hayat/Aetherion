/**
 * The war model's control channel (WAR_MODEL slice 3). unitStore publishes who
 * holds which occupied province and what each map-fought war's front is;
 * diplomacyStore reads it to move the front and to settle the peace. No
 * imports, for the reason the other channels have none: unitStore imports
 * diplomacyStore, so the reverse must go through here.
 */

/** pairKey -> the front (-100..+100 toward the attacker's aims) as the map
 *  stands, for wars fought with units. */
let fronts: ReadonlyMap<string, number> = new Map();
/** "occupier>owner" -> provinces of `owner` held by `occupier`. */
let occupied: ReadonlyMap<string, readonly number[]> = new Map();

export function publishControl(f: ReadonlyMap<string, number>, o: ReadonlyMap<string, readonly number[]>) {
  fronts = f;
  occupied = o;
}

export const mapFront = (pairKey: string): number | undefined => fronts.get(pairKey);
export const occupiedBy = (occupier: string, owner: string): readonly number[] => occupied.get(`${occupier}>${owner}`) ?? [];
