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
