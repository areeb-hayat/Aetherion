/** Disasters as they are saved, and what they publish to the rules (sim/hazards). Apart from the engine (store/disasters), because the campaign's reset reads it before that is loaded. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DISASTERS, type DisasterKind } from '@/config/disasters';
import { deferredStorage } from '@/lib/deferredStorage';
import { publishHazards } from '@/sim/hazards';

export type AnswerId = 'leave' | 'army' | 'food' | 'ask' | 'rebuild' | 'send';
export interface Disaster {
  id: string; kind: DisasterKind; /** 0 serious, 1 terrible. */ big: 0 | 1; nation: string;
  /** Where it is, and the provinces beside it that it reaches; the zones that are hit. */ pid: number; reach: number[]; zones: number[];
  /** A storm comes from here over the sea. */ sea?: [number, number];
  from: number; until: number; struck?: true; over?: true;
  /** People in the zones that are hit, who died, who may still die, who lost their homes; the shares of output that are gone; what was damaged. */
  people: number; dead: number; rest: number; homeless: number; out: number; hit: string[];
  /** What was done about it, and when. */ done: Partial<Record<AnswerId, number>>; /** Who helped. */ helped?: string[];
}
interface Kept { week: number; list: Disaster[]; /** Brigades that help the people, and until when. */ held: Record<string, { until: number; pid: number }>; /** The hour the last one struck, by country. */ last: Record<string, number> }
const fresh = (): Kept => ({ week: -1, list: [], held: {}, last: {} });
export const useDisasters = create<Kept>()(persist(fresh, { name: 'aetherion-disasters', version: 1, storage: deferredStorage<Kept>() }));
export const resetDisasters = (): void => useDisasters.setState(fresh(), true);
export const landsOf = (d: Disaster): number[] => [d.pid, ...d.reach];
useDisasters.subscribe((s) => {
  const march = new Map<number, number>(), crops = new Map<number, number>(), sky = new Set<number>(), on = s.list.filter((d) => d.struck && !d.over);
  for (const d of on) { const x = DISASTERS[d.kind]; landsOf(d).forEach((p, i) => { const part = i ? 0.5 : 1; march.set(p, Math.max(march.get(p) ?? 1, 1 + (x.march - 1) * part)); crops.set(p, Math.min(0.95, Math.max(crops.get(p) ?? 0, x.crops[d.big] * (d.kind === 'drought' ? 1 : part)))); if (d.kind === 'storm' || d.kind === 'blizzard') sky.add(p); }); }
  publishHazards({ march, crops, sky, held: new Map(Object.entries(s.held)) });
});
/** What goes on there, or is coming, now. */
export const disasterAt = (pid: number): Disaster | undefined => useDisasters.getState().list.find((d) => !d.over && landsOf(d).includes(pid));
export const disasterById = (id: string): Disaster | undefined => useDisasters.getState().list.find((d) => d.id === id);
