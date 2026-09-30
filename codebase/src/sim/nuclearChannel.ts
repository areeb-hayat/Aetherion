/**
 * The nuclear runtime channel (GDD Ch.17). nuclearStore writes it; the military
 * model reads the arsenal and the ledger reads "credit collapse". Its own
 * module, with no imports, because `sim/military` sits under `sim/nuclear` in
 * the import graph and reading it back through there would be a cycle.
 */
let arsenal: ReadonlyMap<string, number> = new Map();
let isolated: ReadonlySet<string> = new Set();

export function publishNuclear(a: ReadonlyMap<string, number>, iso: ReadonlySet<string>) {
  arsenal = a;
  isolated = iso;
}
/** Warheads a programme has built this campaign, on top of the seeded arsenal. */
export const builtWarheads = (id: string) => Math.floor(arsenal.get(id) ?? 0);
/** Tested and embargoed: GDD 17's "credit collapse". */
export const nuclearIsolated = (id: string) => isolated.has(id);
