/**
 * What clubs have done to the world, published for the modules that cannot
 * import the store (diplomacy.ts, trade.ts). No imports.
 */
let pacts: ReadonlyMap<string, ReadonlySet<string>> = new Map();
let areas: readonly (readonly [ReadonlySet<string>, number])[] = [];

export function publishOrgs(
  p: ReadonlyMap<string, ReadonlySet<string>>,
  a: readonly (readonly [ReadonlySet<string>, number])[],
) {
  pacts = p;
  areas = a;
}
/** Everyone a founded club binds to defend `id`. */
/** The whole list, a new one whenever it changes: what is worked out from it is kept by it. */
export const orgPacts = (): unknown => pacts;
export const orgPactMates = (id: string): ReadonlySet<string> | undefined => pacts.get(id);
/** Gravity multiplier between two countries from shared free-trade areas. */
export function orgTradePull(a: string, b: string): number {
  let m = 1;
  for (const [set, k] of areas) if (set.has(a) && set.has(b)) m = Math.max(m, k);
  return m;
}
