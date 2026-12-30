/** How our people, or what we make, lie over the land (docs/SPEC_DOMINATION.md 14B.1): every province, and close by every zone, in one of five steps, pale where there is little and strong where there is most.
 *  The header's number is their sum. It reads and changes nothing. */
import { outputByZone, peopleByZone } from '@/store/census';
import { playerActor } from '@/store/diplomacyStore';
import { create } from 'zustand';
import { growthOfProvince, peopleOf } from '@/store/provinceLife';
import { outputOfProvince } from '@/store/townLife';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import type { ValueId } from '@/store/barFacts';
import type { LightName } from '@/config/tokens';

export type ShadeId = 'people' | 'money' | 'growth';
/** Whether the people's map shows how many there are, or how they grow. */
export const usePeopleMap = create<{ growth: boolean }>(() => ({ growth: false }));
export const shadeFor = (id: ValueId | string, growth: boolean): ShadeId | null => (id === 'people' ? (growth ? 'growth' : 'people') : id === 'money' ? 'money' : null);
export const SHADE_COLOR: Record<ShadeId, Record<LightName, readonly string[]>> = {
  people: { day: ['#d9dfdc', '#b4c9d3', '#86a9c1', '#5282a8', '#2b5580'], night: ['#333c48', '#3f5670', '#4f7599', '#6b9bc6', '#a5cdf0'] },
  money: { day: ['#e6dcc0', '#dcc68c', '#cfa850', '#b0801f', '#7a5208'], night: ['#3f3a2e', '#5f5232', '#8a7232', '#bd9634', '#f0c552'] },
  growth: { day: ['#a3402c', '#d9a48f', '#e6e0cf', '#a9c39a', '#4d8050'], night: ['#c25a42', '#7d4a40', '#3f4148', '#4b6a50', '#79b37b'] },
};
/** Growth of its people a year, in percent, at which each colour begins: red loses people. */
const GROWTH_CUTS = [-0.5, 0, 0.75, 1.5];
export interface Shade { id: ShadeId; /** Where each step begins, but the first. */ cuts: number[]; zoneCuts: number[]; provinces: Map<number, number>; zones: Map<number, number>; amounts: Map<number, number> }
const stepOf = (n: number, cuts: readonly number[]) => { let i = 0; while (i < cuts.length && n >= cuts[i]) i++; return i; };
/** A round number near this one: 1, 2, 3, 5 or 7 and noughts. */
const round = (n: number) => { if (!(n > 0)) return 0; const p = 10 ** Math.floor(Math.log10(n)), k = n / p; return (k < 1.5 ? 1 : k < 2.5 ? 2 : k < 4 ? 3 : k < 6 ? 5 : k < 8.5 ? 7 : 10) * p; };
function cutsOf(l: number[]): number[] {
  const s = l.filter((n) => n > 0).sort((a, b) => a - b), out: number[] = [];
  for (const q of [0.25, 0.55, 0.8, 0.94]) { let c = round(s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? 0); const had = out[out.length - 1] ?? 0; for (let k = 1.4; c > 0 && c <= had; k += 0.3) c = round(had * k); if (c > 0) out.push(c); }
  return out;
}
/** What a province or a zone counts for: people, or money a turn. */
export const shadeAmount = (id: ShadeId, pid: number): number => (id === 'growth' ? growthOfProvince(pid).people : id === 'people' ? peopleOf(pid) : outputOfProvince(pid) / 52);
export function shadeOf(id: ShadeId, me = playerActor() ?? ''): Shade {
  const w = useWorldStore.getState().provinces, ours = provincesOf(me).filter((p) => !w.get(p)?.isSea), by = ours.map((p) => [p, shadeAmount(id, p)] as const), amounts = new Map<number, number>();
  if (id === 'growth') { const grows = new Map(by); for (const p of ours) for (const z of peopleByZone(p).keys()) amounts.set(z, grows.get(p)!); return { id, cuts: GROWTH_CUTS, zoneCuts: GROWTH_CUTS, provinces: new Map(by.map(([p, n]) => [p, stepOf(n, GROWTH_CUTS)])), zones: new Map([...amounts].map(([z, n]) => [z, stepOf(n, GROWTH_CUTS)])), amounts }; }
  for (const p of ours) for (const [z, n] of id === 'people' ? peopleByZone(p) : outputByZone(p)) amounts.set(z, id === 'people' ? n : n / 52);
  const cuts = cutsOf(by.map((x) => x[1])), zoneCuts = cutsOf([...amounts.values()]);
  return { id, cuts, zoneCuts, provinces: new Map(by.map(([p, n]) => [p, stepOf(n, cuts)])), zones: new Map([...amounts].map(([z, n]) => [z, stepOf(n, zoneCuts)])), amounts };
}
