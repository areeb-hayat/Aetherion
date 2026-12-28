/**
 * Where a thing comes from and where more could come from (docs/SPEC_SHIP.md 5): behind a click on the top bar. The map shows the
 * places in rings, the card beside it the sums. It reads and changes nothing.
 */
import { BUILDING_BY_CODE, BUILDING_BY_NAME } from '@/config/buildings';
import { WORKS } from '@/config/armsDictionary';
import { AMMO_RULES, STOCK_IDS, type StockId } from '@/config/stockpiles';
import { groundOf, groundYield, stockFed, worksMakes, worksYield } from '@/sim/stockpiles';
import { domainOfType, isActive } from '@/sim/units';
import { arsenalsAtWork, workingMakers, FACTORY } from '@/store/arsenals';
import type { ValueId } from '@/store/barFacts';
import { buildOptions, sitesCoded, useBuildingStore } from '@/store/buildings';
import { earnerOf, takenShare } from '@/store/zoneHold';
import { depositsOf, worksFor } from '@/store/deposits';
import { playerActor } from '@/store/diplomacyStore';
import { earningsOf, rigGives, SEA_WORKS } from '@/store/earnings';
import { groundHurt, savedNow } from '@/store/groundHurt';
import { crewSize } from '@/store/manpower';
import { usePoliticsStore } from '@/store/politicsStore';
import { useSimStore } from '@/store/simStore';
import { deals, flowsNow, takenDeposits, tradeReport } from '@/store/stockpiles';
import { nextBuys } from '@/store/stockTrade';
import { ways } from '@/store/tradeLanes';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { provinceGdp } from '@/sim/economy';
import { growthFactor, yearsElapsed } from '@/sim/growth';
import { capitalProvinceOf } from '@/sim/territory';

export interface Source { pid: number; /** What it gives a turn (or holds). */ amount: number; works: boolean }
export interface Chance { id: StockId; pid: number; code: string; name: string; gain: number; cost: number; turns: number }
export interface Supply { from: string; amount: number; /** A lasting deal, or bought on the market. */ deal: boolean; by: 'land' | 'sea'; through: readonly string[]; trouble: string | null }

const land = (me: string) => [...new Set([...provincesOf(me), ...Object.entries(useUnitStore.getState().control).filter(([, n]) => n === me).map(([p]) => Number(p))])].filter((p) => controllerOf(p) === me && !useWorldStore.getState().provinces.get(p)?.isSea);

/** Why nothing more of it can be started today: no ground for it, or something that stands in the way of the best ground there is. */
export function noChanceWhy(id: StockId, me = playerActor() ?? '', brief = false): string {
  const best = groundFor(id, me)[0], why = best && buildOptions(best.pid).find((o) => o.code === best.code)?.reason;
  if (brief) return best ? (why ?? 'Not today').replace(/;.*/, '') : 'No ground of ours: buy it';
  return best ? `There is ground for it. ${why ? why.replace(/^Needs (.*?);.*/, 'Building there needs $1 first') : 'It cannot be built on today'}.` : 'No ground of ours can give more. Buy it, or take land that has it.';
}

/** Our places that give this stock, the biggest first. They add up to what the bar says we make. */
export function sourcesOf(id: StockId, me = playerActor() ?? ''): Source[] {
  const w = useWorldStore.getState().provinces, h = useSimStore.getState().gameHours, sites = useBuildingStore.getState().sites, by = new Map<number, Source>();
  const add = (pid: number, amount: number, works: boolean) => { if (amount <= 0) return; const s = by.get(pid); if (s) { s.amount += amount; s.works ||= works; } else by.set(pid, { pid, amount, works }); };
  for (const pid of land(me)) {
    const flat = depositsOf(pid).filter((d) => stockFed(d.res) === id && groundHurt(d.zone)).reduce((n, d) => n + groundYield(pid, d.res) / depositsOf(pid).filter((x) => x.res === d.res).length, 0);
    add(pid, groundOf(pid, STOCK_IDS.indexOf(id)) - flat, false);
    const p = w.get(pid); if (!p?.data.resources) continue;
    for (const [res, pts] of Object.entries(p.data.resources)) {
      if (!(pts > 0) || stockFed(res) !== id) continue;
      const zones = depositsOf(pid).filter((d) => d.res === res).length || 1, works = (sites[pid] ?? []).filter((s) => s.doneAt <= h && BUILDING_BY_CODE.get(s.code)?.group === 'Resources' && BUILDING_BY_CODE.get(s.code)?.needs?.includes(res)).length;
      add(pid, (worksYield(pid, res) * works) / zones, works > 0);
    }
  }
  // what our brigades stand on inside a province that is not ours yet, and the rigs we have at sea
  for (const x of takenDeposits()) if (x.holder === me && stockFed(x.res) === id) add(x.pid, groundYield(x.pid, x.res) * x.share * takenShare(x.pid, me), false);
  for (const code of SEA_WORKS) for (const x of sitesCoded(code)) if (x.doneAt <= h && earnerOf(x.pid) === me) add(x.pid, rigGives(x.pid, id, code) * takenShare(x.pid, me), true);
  for (const x of savedNow(h)) if (x.holder === me && STOCK_IDS[x.k] === id) add(x.pid, x.amount, true);
  if (id === 'AMMO') for (const x of arsenalsAtWork(h)) if (x.holder === me) add(x.pid, AMMO_RULES.perFactory, true);
  if (id in WORKS) for (const m of workingMakers(h)) if (m.id === id && m.holder === me) add(m.pid, worksMakes(m.id, m.holder) * m.share, true);
  const list = [...by.values()], sum = list.reduce((n, s) => n + s.amount, 0), made = flowsNow().get(me)?.made[STOCK_IDS.indexOf(id)] ?? 0;
  if (sum > 0 && made > 0) for (const s of list) s.amount *= made / sum; // new mines, blockades and damage, spread over the places
  return list.sort((a, b) => b.amount - a.amount || a.pid - b.pid);
}

/** Ground of ours that could give more of it, the best first, whether or not it can be built on today. */
function groundFor(id: StockId, me: string): { pid: number; code: string; gain: number }[] {
  const w = useWorldStore.getState().provinces, sites = useBuildingStore.getState().sites, ours = land(me).filter((p) => w.get(p)?.nationId === me), cand: { pid: number; code: string; gain: number }[] = [];
  const maker = id === 'AMMO' ? FACTORY : id in WORKS ? WORKS[id as keyof typeof WORKS].code : null;
  if (maker) for (const pid of [...ours].sort((a, b) => (w.get(b)?.data.population ?? 0) - (w.get(a)?.data.population ?? 0)).slice(0, 24)) cand.push({ pid, code: maker, gain: earningsOf(maker, pid, undefined, me).stock[0]?.perTurn ?? 0 });
  else for (const pid of ours) {
    const taken = new Set((sites[pid] ?? []).map((s) => s.zone));
    for (const d of depositsOf(pid)) {
      if (taken.has(d.zone) || stockFed(d.res) !== id) continue;
      const code = BUILDING_BY_NAME.get(worksFor(d.res) ?? '')?.code; if (!code) continue;
      cand.push({ pid, code, gain: worksYield(pid, d.res) / depositsOf(pid).filter((x) => x.res === d.res).length }); break;
    }
  }
  return cand.filter((c) => c.gain > 0).sort((a, b) => b.gain - a.gain || a.pid - b.pid);
}
/** Ground where we could make more of it now: at most `most`, the best first. */
export function chancesFor(id: StockId, most = 6, me = playerActor() ?? ''): Chance[] {
  const out: Chance[] = [];
  for (const c of groundFor(id, me).slice(0, 40)) {
    if (out.length >= most) break;
    const o = buildOptions(c.pid).find((x) => x.code === c.code);
    if (o?.ok) out.push({ ...c, id, name: o.name, cost: o.cost, turns: Math.max(1, Math.ceil(o.days / 7)) });
  }
  return out;
}

/** What we get from abroad each turn, from whom and by which way. */
export function suppliesOf(id: StockId, me = playerActor() ?? ''): Supply[] {
  const by = new Map<string, { amount: number; deal: boolean }>(), w = ways(), add = (from: string, amount: number, deal: boolean) => { if (amount < 0.5) return; const s = by.get(from); by.set(from, { amount: (s?.amount ?? 0) + amount, deal: deal || !!s?.deal }); };
  // the sellers of last turn, for what we go on buying
  const from = tradeReport().bought.filter((b) => b.res === id && !b.byHand), all = from.reduce((n, b) => n + b.units, 0), next = nextBuys()[STOCK_IDS.indexOf(id)];
  for (const b of from) add(b.from, (b.units / all) * next, false);
  for (const d of deals()) if (d.get.bag?.[id] && !by.has(d.partner)) add(d.partner, d.get.bag[id]!, true);
  return [...by].map(([from, x]) => { const y = w.way(me, from); return { from, ...x, by: y.mode === 'sea' ? 'sea' as const : 'land' as const, through: y.through, trouble: y.legal < 0.95 ? y.why[0] ?? 'Part of it is stopped on the way' : null }; }).sort((a, b) => b.amount - a.amount);
}

/** The same for a value of the country: the places that weigh most in it. */
export function placesOf(id: ValueId, me = playerActor() ?? '', most = 24): { pid: number; amount: number }[] {
  const w = useWorldStore.getState().provinces, ours = provincesOf(me).filter((p) => !w.get(p)?.isSea), top = (f: (p: number) => number, least = 0) => ours.map((pid) => ({ pid, amount: f(pid) })).filter((x) => x.amount > least).sort((a, b) => b.amount - a.amount || a.pid - b.pid).slice(0, most);
  if (id === 'money') { const k = growthFactor(me, yearsElapsed(useSimStore.getState().gameHours)) / 52; return top((p) => { const d = w.get(p)!; return provinceGdp(d.nationId, d.data.population, d.data.economy.resourceOutput) * k; }); }
  if (id === 'people') return top((p) => w.get(p)?.data.population ?? 0);
  if (id === 'unrest' || id === 'support') { const st = usePoliticsStore.getState(); return top((p) => st.unrestOf(w.get(p)!), 25); }
  if (id === 'soldiers') {
    const at = new Map<number, number>();
    for (const u of useUnitStore.getState().units) if (u.nation === me && u.strength > 0 && isActive(u) && domainOfType(u.type) === 'land') at.set(u.location, (at.get(u.location) ?? 0) + crewSize(u.type) * u.strength);
    return [...at].map(([pid, amount]) => ({ pid, amount })).sort((a, b) => b.amount - a.amount || a.pid - b.pid).slice(0, most);
  }
  const cap = capitalProvinceOf(me); return cap === null || cap === undefined ? [] : [{ pid: cap, amount: 1 }];
}
