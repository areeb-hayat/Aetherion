/** Numbers, not sentences (SPEC 3.6): what a province popover and a top-bar chip panel show. Pure reads over existing stores. */
import { useWorldStore } from '@/store/worldStore';
import { useUnitStore, controllerOf, mapEnemies } from '@/store/unitStore';
import { useEconomyStore } from '@/store/economyStore';
import { useSimStore } from '@/store/simStore';
import { useRegimeStore } from '@/store/regimeStore';
import { playerActor } from '@/store/diplomacyStore';
import { growthWhy } from '@/store/growthWhy';
import { balanceOf } from '@/store/holdingBack';
import { populationNow } from '@/sim/nationLedger';
import { forcesOf } from '@/sim/military';
import { yearsElapsed } from '@/sim/growth';
import { legitimacyOf } from '@/sim/regime';
import { compact, money } from '@/lib/format';

export interface Fact { label: string; value: string; share?: number; why?: string }
export const PROVINCE_TABS = ['People', 'Economy', 'Military', 'Politics'] as const;
export type ProvinceTab = (typeof PROVINCE_TABS)[number];

export function provinceFacts(pid: number, tab: ProvinceTab): Fact[] {
  const p = useWorldStore.getState().provinces.get(pid);
  if (!p) return [];
  const me = playerActor() ?? '';
  const nationPop = Math.max(1, populationNow(p.nationId) || 1);
  const units = useUnitStore.getState().units.filter((u) => u.location === pid && u.strength > 0);
  const ours = units.filter((u) => u.nation === me), theirs = units.filter((u) => mapEnemies(u.nation, me));
  switch (tab) {
    case 'People': return [
      { label: 'People', value: compact(p.data.population), share: Math.min(1, p.data.population / nationPop) },
      { label: 'Value', value: String(Math.round(p.data.value)), share: p.data.value / 100 },
      { label: 'Growth', value: p.nationId === me ? growthWhy(p.nationId).split(':')[0].replace('Growth ', '') : '-', why: p.nationId ? growthWhy(p.nationId) : undefined },
    ];
    case 'Economy': return [
      { label: 'Output', value: money(p.data.economy.gdp) + '/yr' },
      { label: 'Deposits', value: String(Object.keys(p.data.resources).length), share: Math.min(1, Object.keys(p.data.resources).length / 8) },
      { label: 'Resource $', value: money(p.data.economy.resourceOutput) },
    ];
    case 'Military': return [
      { label: 'Ours here', value: String(ours.length), share: ours.length / 4 },
      { label: 'Foes here', value: String(theirs.length), share: theirs.length / 4 },
      { label: 'Held by', value: controllerOf(pid) || '-' },
    ];
    case 'Politics': return [
      { label: 'Owner', value: p.nationId || 'None' },
      { label: 'Holder', value: controllerOf(pid) || 'None' },
      { label: 'Contested', value: controllerOf(pid) !== p.nationId ? 'Yes' : 'No' },
    ];
  }
}

export const CHIPS = ['Treasury', 'People', 'Troops', 'Stability'] as const;
export type Chip = (typeof CHIPS)[number];

/** One focused panel per top-bar chip: bars and numbers, a "Why?" where the game knows the cause. */
export function chipFacts(chip: Chip): Fact[] {
  const me = playerActor() ?? '';
  const eco = useEconomyStore.getState(), l = eco.ledger;
  const h = useSimStore.getState().gameHours;
  switch (chip) {
    case 'Treasury': return l ? [
      { label: 'Treasury', value: money(useSimStore.getState().treasury) },
      { label: 'Income', value: money(l.revenue.total) + '/yr', share: l.revenue.total / Math.max(l.revenue.total, l.spending.total) },
      { label: 'Spending', value: money(l.spending.total) + '/yr', share: l.spending.total / Math.max(l.revenue.total, l.spending.total) },
      { label: 'Debt', value: money(l.debt), share: Math.min(1, l.debtToGdp), why: balanceOf(me).holding.map((f) => f.says).join(' ') || undefined },
    ] : [];
    case 'People': return [
      { label: 'People', value: compact(populationNow(me)) },
      { label: 'Growth', value: growthWhy(me).split(':')[0].replace('Growth ', ''), why: growthWhy(me) },
    ];
    case 'Troops': { const f = forcesOf(me, yearsElapsed(h)); return [
      { label: 'Personnel', value: compact(f.personnel) },
      { label: 'Units', value: String(useUnitStore.getState().units.filter((u) => u.nation === me && u.strength > 0).length) },
    ]; }
    case 'Stability': { const v = Math.round(legitimacyOf(useRegimeStore.getState().factsFor(me, h))); const b = balanceOf(me); return [
      { label: 'Stability', value: String(v), share: v / 100, why: b.holding.map((x) => x.says).join(' ') || undefined },
      ...b.holding.slice(0, 3).map((x) => ({ label: x.label, value: `${Math.round(x.size * 100)}%`, share: Math.min(1, x.size), why: x.says })),
    ]; }
  }
}
