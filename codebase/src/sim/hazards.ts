/** What disasters do to the rest of the game, as plain numbers anybody may ask for (store/disasters publishes them). A leaf: it knows nothing of the stores. */
let march: ReadonlyMap<number, number> = new Map(), crops: ReadonlyMap<number, number> = new Map(), sky: ReadonlySet<number> = new Set(), held: ReadonlyMap<string, { until: number; pid: number }> = new Map();
export function publishHazards(x: { march: ReadonlyMap<number, number>; crops: ReadonlyMap<number, number>; sky: ReadonlySet<number>; held: ReadonlyMap<string, { until: number; pid: number }> }): void { ({ march, crops, sky, held } = x); }
/** How many times longer it takes to get into a province: water on the roads, snow to the windows. */
export const marchThrough = (pid: number): number => march.get(pid) ?? 1;
/** The fields that give nothing now, by province. */
export const cropsLost = (): ReadonlyMap<number, number> => crops;
/** A storm stands over it: nothing flies well. */
export const foulSky = (pid: number): boolean => sky.has(pid);
/** A brigade that helps the people somewhere, and until when. */
export const helpingAt = (unit: string, h: number): { until: number; pid: number } | undefined => { const x = held.get(unit); return x && x.until > h ? x : undefined; };
