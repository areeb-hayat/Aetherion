/**
 * I1: OBJECTIVES. National ambitions, several at once, offered by regime type.
 * Each has a live progress read from real state, a reward on completion and a
 * cost to drop. AI nations pick theirs by hash and are scored the same way.
 * Persisted: aetherion-objectives v1.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { META } from '@/config/meta';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useTimeline } from '@/store/timeline';
import { basesOf, investmentsOf } from '@/store/overseas';
import { securityView } from '@/store/security';
import { reputationOf, adjust } from '@/store/reputation';
import { pushUnrest } from '@/store/emblemStore';
import { familyOf } from '@/sim/regime';
import { governmentFor, perCapitaFor } from '@/sim/economy';
import { devIndex } from '@/config/economy';
import { liveFoodShock } from '@/sim/trade';
import { ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { unit } from '@/sim/people';
import { spendTreasury } from '@/engine/engineSingleton';
import { getNationStat } from '@/features/menu/nationStats';

const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const gdp = (n: string) => { const s = getNationStat(n); return s ? s.population * s.gdpPerCapita : 0; };
const atWar = (n: string) => Object.keys(useDiplomacyStore.getState().wars).some((k) => k.split('|').includes(n));

interface Def { id: string; label: string; says: string; families: ('ELECTORAL' | 'HYBRID' | 'CLOSED')[]; reward: { treasury?: number; rep?: number; opinion?: number }; years: number;
  /** progress 0..1 given the baseline taken at acceptance. */ progress: (n: string, base: Base) => number }
interface Base { provinces: number; gdp: number; treaties: number; bases: number }
const treatyCount = (n: string) => Object.entries(useDiplomacyStore.getState().treaties).filter(([k, l]) => k.split('|').includes(n) && l.length).length;
export const OBJECTIVES: Def[] = [
  { id: 'grow', label: 'Grow the economy by a quarter', says: 'Raise GDP 25% above where it stands now.', families: ['ELECTORAL', 'HYBRID', 'CLOSED'], reward: { treasury: 2e9, rep: 2 }, years: 8, progress: (n, b) => (gdp(n) / (b.gdp || 1) - 1) / 0.25 },
  { id: 'expand', label: 'Expand the borders', says: 'Hold 5% more districts than today.', families: ['HYBRID', 'CLOSED'], reward: { treasury: 1e9, rep: -2 }, years: 10, progress: (n, b) => (provincesOf(n).length / (b.provinces || 1) - 1) / 0.05 },
  { id: 'alliances', label: 'Build a web of friends', says: 'Sign three more treaties than we have now.', families: ['ELECTORAL', 'HYBRID'], reward: { rep: 5, opinion: 5 }, years: 6, progress: (n, b) => (treatyCount(n) - b.treaties) / 3 },
  { id: 'peace', label: 'Keep the peace', says: 'Go four years without being at war.', families: ['ELECTORAL', 'HYBRID', 'CLOSED'], reward: { rep: 6, treasury: 1e9 }, years: 8, progress: (n) => (atWar(n) ? 0 : Math.min(1, (useSimStore.getState().gameHours - (useObjectives.getState().peace[n] ?? 0)) / (4 * 8766))) },
  { id: 'security', label: 'Crush the terror threat', says: 'Bring the terror threat under 5 out of 100.', families: ['ELECTORAL', 'HYBRID', 'CLOSED'], reward: { treasury: 1e9, rep: 2 }, years: 5, progress: (n) => 1 - Math.min(1, securityView(n).threat / 40) },
  { id: 'food', label: 'Feed the nation', says: 'End any food shortage and keep it ended.', families: ['ELECTORAL', 'HYBRID', 'CLOSED'], reward: { rep: 2, treasury: 5e8 }, years: 4, progress: (n) => (liveFoodShock(n) < 0.01 ? 1 : 1 - Math.min(1, liveFoodShock(n) * 5)) },
  { id: 'reach', label: 'Project power abroad', says: 'Hold two more overseas bases or investments than today.', families: ['HYBRID', 'CLOSED', 'ELECTORAL'], reward: { opinion: 0, rep: 1, treasury: 1.5e9 }, years: 8, progress: (n, b) => (basesOf(n).length + investmentsOf(n).length - b.bases) / 2 },
  { id: 'prestige', label: 'Win the world’s respect', says: 'Reach a reputation of +25 (reliable).', families: ['ELECTORAL', 'HYBRID'], reward: { opinion: 6, treasury: 1e9 }, years: 10, progress: (n) => reputationOf(n).global / 25 },
  { id: 'modern', label: 'Modernise', says: 'Lift development by 0.1 on the index.', families: ['ELECTORAL', 'HYBRID', 'CLOSED'], reward: { treasury: 2e9, rep: 2 }, years: 12, progress: (n) => Math.min(1, devIndex(perCapitaFor(n)) / 0.95) },
];

export interface Active { id: string; nation: string; at: number; deadline: number; base: Base; state: 'active' | 'done' | 'failed' | 'dropped'; ended?: number }
interface State { list: Active[]; peace: Record<string, number>; lastMonth: number; tick: (h: number) => void; reset: () => void }
const baseOf = (n: string): Base => ({ provinces: provincesOf(n).length, gdp: gdp(n), treaties: treatyCount(n), bases: basesOf(n).length + investmentsOf(n).length });
const def = (id: string) => OBJECTIVES.find((o) => o.id === id)!;
const clamp = (x: number) => Math.max(0, Math.min(1, Number.isFinite(x) ? x : 0));

export const useObjectives = create<State>()(
  persist(
    (set, get) => ({
      list: [], peace: {}, lastMonth: 0,
      reset: () => set({ list: [], peace: {}, lastMonth: 0 }),
      tick: (h) => {
        const now = Math.floor(h / 720);
        if (now <= get().lastMonth) return;
        let list = [...get().list];
        const peace = { ...get().peace };
        for (const n of [...new Set([...ACTING_POWERS, ...(playerActor() ? [playerActor()!] : [])])]) { if (atWar(n) || peace[n] === undefined) peace[n] = h; }
        // AI picks two ambitions when it has none
        for (const n of ACTING_POWERS) {
          if (n === playerActor()) continue;
          if (list.filter((x) => x.nation === n && x.state === 'active').length < 2 && unit(n, now, 'obj') < 0.3) {
            const offer = offered(n).filter((o) => !list.some((x) => x.nation === n && x.id === o.id && x.state === 'active'));
            if (offer.length) list.push({ id: offer[Math.floor(unit(n, now, 'pick') * offer.length)].id, nation: n, at: h, deadline: h + 8766 * 8, base: baseOf(n), state: 'active' });
          }
        }
        list = list.map((a) => {
          if (a.state !== 'active') return a;
          const d = def(a.id);
          if (clamp(d.progress(a.nation, a.base)) >= 1) { reward(a, h); return { ...a, state: 'done', ended: h }; }
          if (h > a.deadline) { if (a.nation === playerActor()) adjust(a.nation, null, -1, `Failed an ambition: ${d.label}`, h); return { ...a, state: 'failed', ended: h }; }
          return a;
        });
        set({ list: list.slice(-200), peace, lastMonth: now });
      },
    }),
    { name: 'aetherion-objectives', version: 1, storage: deferredStorage(), partialize: (s) => ({ list: s.list, peace: s.peace, lastMonth: s.lastMonth }) as never },
  ),
);

function reward(a: Active, h: number) {
  const d = def(a.id), me = playerActor();
  if (a.nation === me && d.reward.treasury) spendTreasury(-d.reward.treasury);
  if (d.reward.rep) adjust(a.nation, null, d.reward.rep, `Achieved an ambition: ${d.label}`, h);
  if (d.reward.opinion) for (const w of ['USA', 'CHN', 'RUS', 'GBR', 'FRA', 'DEU']) if (w !== a.nation) useDiplomacyStore.getState().applyDelta(w, a.nation, d.reward.opinion);
  useTimeline.getState().record({ at: h, name: `${nm(a.nation)} achieves: ${d.label}`, category: 'politics', nations: [a.nation], importance: a.nation === me ? 2 : 1, summary: `${nm(a.nation)} has reached its goal: ${d.label}.`, detail: d.says, links: [] });
}
const offered = (n: string) => OBJECTIVES.filter((o) => o.families.includes(familyOf(governmentFor(n))));

export interface ObjectiveView { id: string; label: string; says: string; progress: number; state: Active['state'] | 'offered'; yearsLeft: number; reward: string; dropCost: string }
const rewardWords = (d: Def) => [d.reward.treasury ? `$${(d.reward.treasury / 1e9).toFixed(1)}bn` : '', d.reward.rep ? `${d.reward.rep > 0 ? '+' : ''}${d.reward.rep} reputation` : '', d.reward.opinion ? `+${d.reward.opinion} opinion abroad` : ''].filter(Boolean).join(', ') || 'standing';
export function objectives(nation: string): { active: ObjectiveView[]; offered: ObjectiveView[]; finished: ObjectiveView[] } {
  const h = useSimStore.getState().gameHours;
  const mine = useObjectives.getState().list.filter((x) => x.nation === nation);
  const view = (a: Active): ObjectiveView => { const d = def(a.id); return { id: a.id, label: d.label, says: d.says, progress: clamp(d.progress(nation, a.base)), state: a.state, yearsLeft: Math.max(0, (a.deadline - h) / 8766), reward: rewardWords(d), dropCost: 'Costs 3 reputation and some unrest' }; };
  const active = mine.filter((a) => a.state === 'active').map(view);
  return {
    active, finished: mine.filter((a) => a.state !== 'active').slice(-8).map(view),
    offered: offered(nation).filter((o) => !mine.some((a) => a.id === o.id && a.state === 'active')).slice(0, META.objectives.offerCount).map((o) => ({ id: o.id, label: o.label, says: o.says, progress: 0, state: 'offered' as const, yearsLeft: o.years, reward: rewardWords(o), dropCost: '' })),
  };
}
export function chooseObjective(id: string): { ok: boolean; reason?: string } {
  const me = playerActor(); if (!me) return { ok: false, reason: 'No nation is ours' };
  const d = OBJECTIVES.find((o) => o.id === id);
  if (!d || !d.families.includes(familyOf(governmentFor(me)))) return { ok: false, reason: 'Not on offer to this government' };
  const s = useObjectives.getState();
  if (s.list.some((x) => x.nation === me && x.id === id && x.state === 'active')) return { ok: false, reason: 'Already pursuing it' };
  if (s.list.filter((x) => x.nation === me && x.state === 'active').length >= META.objectives.maxActive) return { ok: false, reason: `At most ${META.objectives.maxActive} ambitions at once` };
  const h = useSimStore.getState().gameHours;
  useObjectives.setState({ list: [...s.list, { id, nation: me, at: h, deadline: h + d.years * 8766, base: baseOf(me), state: 'active' }] });
  return { ok: true };
}
export function dropObjective(id: string): { ok: boolean; reason?: string } {
  const me = playerActor(); const s = useObjectives.getState();
  const a = s.list.find((x) => x.nation === me && x.id === id && x.state === 'active');
  if (!me || !a) return { ok: false, reason: 'Not an ambition of ours' };
  useObjectives.setState({ list: s.list.map((x) => (x === a ? { ...x, state: 'dropped', ended: useSimStore.getState().gameHours } : x)) });
  adjust(me, null, META.objectives.dropCost.rep, `Gave up an ambition: ${def(id).label}`, useSimStore.getState().gameHours);
  pushUnrest(me, META.objectives.dropCost.unrest);
  return { ok: true };
}
