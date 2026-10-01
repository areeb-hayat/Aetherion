/**
 * The arms market's runtime channel (GDD Ch.09). armsStore writes what each
 * nation's imported hardware is worth, by domain; the military model reads it.
 * Its own module with no imports, for the reason nuclearChannel is: the store
 * reads `sim/military`, and the military model reading the store back would
 * be a cycle.
 */
export interface Imported {
  land: number;
  air: number;
  naval: number;
}

let imported: ReadonlyMap<string, Imported> = new Map();

export function publishArms(m: ReadonlyMap<string, Imported>) {
  imported = m;
}

/** What `id`'s imported hardware adds, by domain (zero for most of the world). */
export const importedPower = (id: string): Imported | undefined => imported.get(id);

/** What share of each buyer's seeded imported force no longer fights, by
 *  domain (sim/arms `lostShare`) — only the buyers whose suppliers have
 *  turned on them. A software kill or a blinded air arm is not the same loss
 *  in every domain. */
let lost: ReadonlyMap<string, Imported> = new Map();

export function publishSupply(m: ReadonlyMap<string, Imported>) {
  lost = m;
}

export const supplyLost = (id: string): Imported | undefined => lost.get(id);
