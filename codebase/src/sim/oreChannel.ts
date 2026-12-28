/** What a country's mines and farms are good for beyond their goods (config/ores): published by the building store whenever a works opens, is hit or changes hands, and asked for where it takes hold. It imports nothing but the table. */
import { ORES } from '@/config/ores';
let had: ReadonlyMap<string, Readonly<Record<string, number>>> = new Map();
/** Working works of each kind, by nation (a half mended one counts half). */
export const publishOres = (works: ReadonlyMap<string, Readonly<Record<string, number>>>): void => { had = works; };
export const oreWorks = (nation: string, res: string): number => had.get(nation)?.[res] ?? 0;
/** The share a country gets of what only this resource does: 0 with no works, never over the most its row allows. */
export const oreOf = (nation: string, res: keyof typeof ORES & string): number => { const n = had.get(nation)?.[res]; const o = n ? ORES[res] : undefined; return o ? Math.min(o.most ?? 0, (o.each ?? 0) * n!) : 0; };
