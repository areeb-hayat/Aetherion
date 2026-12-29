/** What a country's mines and farms are good for beyond their goods (config/ores): published by the building store whenever a works opens, is hit or changes hands, and asked for where it takes hold. It imports nothing but the table. */
import { GROWS, ORES, stepOf, type Grows } from '@/config/ores';
let had: ReadonlyMap<string, Readonly<Record<string, number>>> = new Map();
/** Working works of each kind, by nation (a half mended one counts half). */
export const publishOres = (works: ReadonlyMap<string, Readonly<Record<string, number>>>): void => { had = works; };
/** The list itself: a new one each time it is published (for whoever keeps an answer drawn from it). */
export const oresNow = (): unknown => had;
export const oreWorks = (nation: string, res: string): number => had.get(nation)?.[res] ?? 0;
export const oresOf = (nation: string): Readonly<Record<string, number>> => had.get(nation) ?? {};
/** The share a country gets of what only this resource does: so much for each works up to the most its row allows, and more on top with each step. */
export const oreOf = (nation: string, res: keyof typeof ORES & string): number => {
  const n = had.get(nation)?.[res], o = n ? ORES[res] : undefined; if (!o) return 0;
  const g = GROWS[res], step = stepOf(n!); return Math.min(o.most ?? 0, (o.each ?? 0) * n!) + (step && g?.does === 'own' ? (o.most ?? 0) * g.gain[step - 1] : 0);
};
/** All that a country's steps bring of one kind (config/ores GROWS); `res`: of one resource only. */
export function stepGain(nation: string, does: Grows, res?: string): number {
  const mine = had.get(nation); if (!mine) return 0; let sum = 0;
  for (const r in mine) { const g = GROWS[r]; if (!g || g.does !== does || (res && r !== res)) continue; const s = stepOf(mine[r]); if (s) sum += g.gain[s - 1]; }
  return sum;
}
