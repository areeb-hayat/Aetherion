/** What the top bar says (docs/SPEC_SHIP.md 5): six values of the country and its eleven stocks, each with what a turn changes. It reads and changes nothing. */
import { faithName, peopleName } from '@/sim/peoples';
import { folkOf } from '@/store/peoples';
import { useAsks } from '@/store/peoplesTurn';
import { enrichers, fuelOf, loadedCount, warheadPlants, warheadsOf } from '@/store/warheads';
import { amountNumber, amountOf } from '@/lib/amount';
import { computingOf } from '@/store/research';
import { POPS } from '@/config/pops';
import { STOCKS, type StockId } from '@/config/stockpiles';
import type { TopicId } from '@/config/hud';
import type { PaintedName } from '@/ui/icons/Painted';
import { compact, money, signedMoney } from '@/lib/format';
import { forTurns } from '@/lib/turnText';
import { yearsElapsed } from '@/sim/growth';
import { forcesOf } from '@/sim/military';
import { populationNow } from '@/sim/nationLedger';
import { gridOf } from '@/sim/powerChannel';
import { gridNext, gwText, pairText } from '@/store/grid';
import { legitimacyOf } from '@/sim/regime';
import { useAccount } from '@/store/accountState';
import { playerActor } from '@/store/diplomacyStore';
import { nationMilitancy, usePoliticsStore } from '@/store/politicsStore';
import { influenceOf } from '@/store/influence';
import { influenceNext } from '@/store/influenceIncome';
import { prestigeOf } from '@/store/prestige';
import { useRegimeStore } from '@/store/regimeStore';
import { useSimStore } from '@/store/simStore';
import { stockView, type StockRow } from '@/store/stockpiles';
import { nextTurnMoney } from '@/store/nextTurn';
import { useWorldStore } from '@/store/worldStore';

export type ValueId = 'money' | 'people' | 'unrest' | 'support' | 'prestige' | 'influence' | 'soldiers';
export const VALUES: Record<ValueId, { label: string; icon: PaintedName; topic: TopicId; why: string; good: 1 | -1 }> = {
  money: { label: 'Money', icon: 'money', topic: 'nation.budget', good: 1, why: 'What the treasury holds, and what next turn should add or take.' },
  people: { label: 'People', icon: 'people', topic: 'nation.living', good: 1, why: 'Everyone who lives in the country, and the change last turn.' },
  unrest: { label: 'Unrest', icon: 'protest', topic: 'nation.policy', good: -1, why: 'How angry the people are, out of 100. Past 40 they protest, past 60 they strike.' },
  support: { label: 'Support at home', icon: 'support', topic: 'nation.government', good: 1, why: 'How many stand behind the government, out of 100. Low support loses elections and invites plots.' },
  prestige: { label: 'Standing', icon: 'prestige', topic: 'people.standing', good: 1, why: 'Our name in the world, out of 100. Deeds move it: wars, treaties kept or broken, votes, growth. Above 60 it grows more slowly.' },
  influence: { label: 'Influence', icon: 'influence', topic: 'world.countries', good: 1, why: 'What acts towards other countries are paid with. It comes in every turn; at most 100 can be held.' },
  soldiers: { label: 'Soldiers', icon: 'soldiers', topic: 'army.people', good: 1, why: 'People in uniform, and the change last turn.' },
};
export const VALUE_IDS = Object.keys(VALUES) as ValueId[];

/** The values as bare numbers, to compare one week with the next. */
export function valuesNow(): Record<ValueId, number> | null {
  const me = playerActor(); if (!me) return null;
  const h = useSimStore.getState().gameHours;
  return {
    money: useSimStore.getState().treasury, people: populationNow(me), unrest: nationMilitancy(me, h), support: legitimacyOf(useRegimeStore.getState().factsFor(me, h)),
    prestige: prestigeOf(), influence: influenceOf(me), soldiers: forcesOf(me, yearsElapsed(h)).personnel,
  };
}

/** Four steps of unrest, told apart by shape as well as colour; null is calm. */
export type Mood = 'grumbling' | 'protest' | 'riot' | 'revolt';
export const moodOf = (unrest: number): Mood | null => (unrest >= POPS.ladder.insurgency ? 'revolt' : unrest >= POPS.ladder.strike ? 'riot' : unrest >= POPS.ladder.protest ? 'protest' : unrest >= POPS.ladder.protest / 2 ? 'grumbling' : null);

export interface BarValue { id: ValueId; icon: PaintedName; text: string; change: string; /** Better, worse or neither. */ tone: 1 | 0 | -1; bad: boolean }
const signed = (n: number, f: (v: number) => string) => `${n < 0 ? '−' : '+'}${f(Math.abs(n))}`;

export function barValues(): BarValue[] {
  const now = valuesNow(); if (!now) return [];
  const week = useAccount.getState().week, next = nextTurnMoney(), revolts = Object.keys(usePoliticsStore.getState().breakaways).some((p) => useWorldStore.getState().provinces.get(Number(p))?.nationId === playerActor());
  return VALUE_IDS.map((id) => {
    const v = now[id], d = id === 'money' ? next.total : id === 'influence' ? influenceNext(playerActor() ?? '') : week?.[id] ?? 0, big = id === 'people' || id === 'soldiers';
    const still = id === 'money' ? Math.abs(d) < 1 : big ? Math.abs(d) < 50 : Math.abs(d) < 0.5;
    return {
      id, icon: id === 'unrest' ? (revolts ? 'revolt' : moodOf(v) ?? 'calm') : VALUES[id].icon,
      text: id === 'money' ? money(v) : big ? compact(v) : String(id === 'influence' ? Math.floor(v + 1e-9) : Math.round(v)),
      change: still ? '0' : id === 'money' ? signedMoney(d) : signed(d, big ? compact : (x) => String(Math.round(x))),
      tone: still ? 0 : Math.sign(d) * VALUES[id].good > 0 ? 1 : -1,
      bad: id === 'money' ? v <= 0 || (d < 0 && v < -d * 8) : id === 'unrest' ? v >= POPS.ladder.protest : id === 'support' ? v < 35 : false,
    };
  });
}

/** What the ground gives, and what our works make of it: two things, shown apart. */
export const STOCK_GROUPS: readonly { id: 'natural' | 'made'; label: string; says: string; list: readonly StockId[] }[] = [
  { id: 'natural', label: 'Natural', says: 'Natural resources: they come out of the ground', list: ['OIL', 'POWER', 'FOOD', 'METAL', 'RARE', 'URANIUM'] },
  { id: 'made', label: 'Made', says: 'Goods: our works make them out of natural resources', list: ['AMMO', 'BLAST', 'STEEL', 'ALLOY', 'CHIPS'] },
];
export const isNatural = (id: StockId): boolean => STOCK_GROUPS[0].list.includes(id);
export const netOf = (r: StockRow): number => r.made - r.used - r.sold;
/** No room left for what a turn brings. */
export const isFull = (r: StockRow): boolean => r.cap > 0 && r.stock >= r.cap * 0.999;
export interface BarStock { id: StockId; text: string; change: string; tone: 1 | 0 | -1; /** Under four turns left, or already short. */ bad: boolean; /** How much of the last four turns is left, for the ring. */ left: number; /** We live on what others send. */ abroad: boolean; lines: { label: string; text: string; tone: 1 | 0 | -1 }[]; says: string }
export function barStocks(me: string): BarStock[][] {
  const rows = new Map(stockView(me).map((r) => [r.id, r]));
  return STOCK_GROUPS.map((g) => g.list.map((id) => {
    const r = rows.get(id)!, net = netOf(r), still = Math.abs(net) < 0.005 * Math.max(r.used, 1), bad = r.short || (r.turnsLeft !== null && r.turnsLeft < 4);
    // a store that is full takes no more: what is made on top of it is lost, and the bar must not promise it
    const full = net > 0 && !still && isFull(r);
    return {
      id, abroad: r.bought > 0 && r.mined < 0.98 * r.used, lines: [['We make', r.mined, 1], ['From abroad', r.bought, 1], ['Used', -r.used, -1], ['Sold abroad', -r.sold, -1]].filter(([, n], i) => i !== 3 || n).map(([label, n, tone]) => ({ label: label as string, text: Math.abs(n as number) < 1e-9 ? '0' : signed(n as number, (v) => amountNumber(id, v)), tone: (n ? tone : 0) as 1 | 0 | -1 })),
      text: amountNumber(id, r.stock), change: still ? '0' : full ? 'full' : signed(net, (v) => amountNumber(id, v)), tone: still || full ? 0 : net > 0 ? 1 : -1, bad, left: r.short ? 0 : Math.min(1, (r.turnsLeft ?? 4) / 4),
      says: `${STOCKS[id].label}: ${amountOf(id, r.stock)}. ${r.short ? `Short: only ${Math.round(r.fill * 100)}% of the need is met.` : r.turnsLeft !== null ? `Lasts ${forTurns(r.turnsLeft)}.` : full ? 'The store is full: what we make on top of it is lost. Sell some, or build a depot.' : net > 0 && !still ? 'The store grows.' : 'It holds.'} Click to see where it comes from.`,
    };
  }));
}

/** Warheads beside the armies: all of them, and how many are loaded; and before the first, how far we are. */
export interface AtomFact { n: number; loaded: number; says: string }
export function atomFact(me = playerActor() ?? ''): AtomFact | null {
  const n = warheadsOf(me), loaded = loadedCount(me), fuel = fuelOf(me), on = enrichers(me, true).length + warheadPlants(me, true).length > 0; if (!n && !fuel && !on) return null;
  return { n, loaded, says: n ? `${n} nuclear ${n === 1 ? 'warhead' : 'warheads'}, ${loaded} of them loaded. Only a loaded one can be used.` : `No warhead yet. We hold ${Math.round(fuel)} kg of weapon fuel.` };
}
export interface FaithFact { text: string; says: string; bad: boolean; /** Regions that want to leave. */ loud: number }
/** The greatest faith of the country, and whether a people wants out. */
export function faithFact(me = playerActor() ?? ''): FaithFact | null {
  const f = folkOf(me); if (!f) return null; const [id, share] = f.faiths[0], asks = Object.values(useAsks.getState().asks).filter((a) => a.nation === me);
  return { text: `${Math.round(share * 100)}%`, bad: asks.length > 0, loud: asks.length, says: `${Math.round(share * 100)} in 100 are of one faith: ${faithName(id)}. ${asks.length ? `${asks.map((a) => peopleName(a.c)).join(', ')}: a region of theirs wants to leave.` : 'No region wants to leave.'}` };
}
/** Computing, beside Power, once a country has any or wants any. */
export function computingFact(me = playerActor() ?? ''): GridFact | null {
  const c = computingOf(me); if (!c.made && !c.used) return null;
  const over = c.made - c.used, bad = over < 0;
  return { text: `${c.used} of ${c.made}`, change: over < 0 ? `${-over} short` : `${over} spare`, tone: bad ? -1 : 0, bad, says: `${c.made ? `Our data centres make ${c.made} a turn.` : 'We have no data centre that works.'} ${c.by.map((x) => `${x.says}: ${x.n}`).join('. ')}${c.by.length ? '. ' : ''}Large projects, satellites and attacks on networks need it; it cannot be stored.` };
}
/** Power, beside the stocks: "18.3 of 19.1", and what is left over or missing next turn. */
export interface GridFact { text: string; change: string; tone: 1 | 0 | -1; bad: boolean; says: string }
export function gridFact(me = playerActor() ?? ''): GridFact {
  const g = gridOf(me), next = gridNext(me), [a, b] = pairText(g.asked, g.can), [c, d] = pairText(next.asked, next.can), over = next.can - next.asked, bad = over < -1e-6 || g.can < g.asked - 1e-6;
  return { text: `${a} of ${b}`, change: `${gwText(Math.abs(over))} ${over < -1e-6 ? 'short' : 'spare'}`, tone: bad ? -1 : 0, bad, says: `We need ${a} gigawatts and can make ${b}. It cannot be stored. Next turn we need ${c} and make ${d}.` };
}
