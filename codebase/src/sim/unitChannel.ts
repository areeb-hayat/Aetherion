/**
 * The war model's runtime channel (WAR_MODEL.md): what each nation's newly
 * RAISED units add to its forces, by domain. unitStore writes it; the military
 * model reads it — its own module with no imports, for the reason
 * armsChannel has none.
 */
export interface Raised {
  land: number;
  air: number;
  naval: number;
}

let raised: ReadonlyMap<string, Raised> = new Map();

export function publishRaised(m: ReadonlyMap<string, Raised>) {
  raised = m;
}

export const raisedPower = (id: string): Raised | undefined => raised.get(id);

/** How large each country's armed forces stand against the first day's: its plan and its economy have moved them (store/aiPlans). 1 where nothing was said. */
let sizes: Readonly<Record<string, number>> = {};
export function publishSizes(m: Readonly<Record<string, number>>) {
  sizes = m;
}
export const armySize = (id: string): number => sizes[id] ?? 1;
