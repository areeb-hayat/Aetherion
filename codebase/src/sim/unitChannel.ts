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
