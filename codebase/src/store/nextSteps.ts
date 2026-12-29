/**
 * WHAT TO DO NEXT IN A PROVINCE (docs/SPEC_REALISM.md 18.1): each of our provinces names its best next step, why, what it costs and what it brings. It only says so. Nothing is ever begun
 * without the player's yes, and every yes is one of the same orders the player could have given by hand.
 */
import { create } from 'zustand';
import { BUILDINGS, BUILDING_BY_CODE, shownKind } from '@/config/buildings';
import { devIndex, TRADE } from '@/config/economy';
import { DEV_SLOTS } from '@/config/infrastructure';
import { levelOf } from '@/config/levels';
import { SLOT_CODE } from '@/config/developments';
import { OCCUPY } from '@/config/govern';
import { LINKS } from '@/config/roads';
import { STOCKS, type StockId } from '@/config/stockpiles';
import { amountGoods } from '@/lib/amount';
import { compact, money } from '@/lib/format';
import { perCapitaFor, provinceGdp } from '@/sim/economy';
import { gridNext } from '@/store/grid';
import { outputScale, stockToBuild } from '@/sim/developments';
import { neighbours } from '@/sim/graph';
import { baseInfra, buildBlock, buildCost, buildTimeDays, isCoastal, mergeLevels, tierLift, upkeepCost } from '@/sim/infrastructure';
import { growthMultiplier } from '@/sim/nationLedger';
import { roadWorth } from '@/sim/roads';
import { unmetOf } from '@/sim/stockChannel';
import { build, buildingUpkeepOf, developmentsAt, previewAt, priceHere, provinceDev, repair, revenueOf, startBlock, useBuildingStore } from '@/store/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { earningsOf } from '@/store/earnings';
import { useEconomyStore } from '@/store/economyStore';
import { guardCost, setGuard, useOccupation } from '@/store/occupation';
import { usePoliticsStore } from '@/store/politicsStore';
import { peopleOf } from '@/store/provinceLife';
import { useRoadStore } from '@/store/roadStore';
import { useSimStore } from '@/store/simStore';
import { askOf } from '@/store/stockTrade';
import { bagShort } from '@/store/stockpiles';
import { incomeOf } from '@/store/townLife';
import { order } from '@/store/undo';
import { priceEach } from '@/store/works';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';

export interface Step {
  id: string; pid: number; text: string; /** A building: it is shown in its own window before it is begun. */ ask?: string; why: string; cost: number; /** Days of work. */ days: number;
  /** Dollars a year it leaves us once it runs in full, upkeep paid; 0 where it is not about money. */
  gain: number;
  /** What it brings besides, in words. */
  also: string;
  /** How good it is beside the others: what it gives back a year for each dollar, or more than that where something is burning. */
  worth: number;
  /** Picture: a building's code, or the kind of work. */
  shot: string;
  go: () => { ok: boolean; reason?: string };
}
/** A name in the middle of a sentence. */
const lower = (s: string): string => (/^[A-Z]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
/** "a school", "an oil field", "rice paddies". */
const one = (s: string): string => (/[^s]s$/.test(s) ? lower(s) : `${/^[aeio]/i.test(s) ? 'an' : 'a'} ${lower(s)}`);
const YEAR = 52, W = () => useWorldStore.getState().provinces;
const list = (parts: (string | false | undefined)[]): string => parts.filter(Boolean).join(', ');

/** The best next steps in a province of ours, the best first, no two of a kind. Money we do not have is no bar here (the button says so); ground, knowledge and materials are. */
export function stepsFor(pid: number, most = 3): Step[] {
  const me = playerActor() ?? '', p = W().get(pid), out: Step[] = [], ledger = useEconomyStore.getState().ledger;
  if (!p || p.isSea || !me || !ledger || ledger.gdp <= 0 || controllerOf(pid) !== me || !(p.data.population > 0)) return out;
  const own = p.nationId === me, d = provinceDev(pid), unrest = usePoliticsStore.getState().unrestOf(p), idle = d.unemployed > Math.max(2000, peopleOf(pid) * 0.01);
  const land = useOccupation.getState().land[pid];

  /** A small thing that pays well is still a small thing: a market is not the first business of a great country. */
  const size = (cost: number): number => Math.max(1e-6, cost / Math.max(1, ledger.revenue.total)) ** 0.25;

  // what is broken, and people about to rise, come before anything new
  for (const x of developmentsAt(pid)) if (x.state === 'pillaged' && x.repairDays !== undefined && !x.gone) {
    out.push({ id: `fix:${x.id}`, pid, text: `Repair the ${lower(shownKind(x.kind))}`, why: 'It stands broken and gives next to nothing', cost: x.repairCost ?? 0, days: x.repairDays, gain: 0, also: 'all it gave before', worth: 3, shot: x.code ?? '', go: () => order(`Repair ${lower(shownKind(x.kind))} (${p.name})`, () => repair(x.id)) });
    break;
  }
  if (land && land.by === me && land.guard < 2 && land.anger > 45) {
    const to = (land.guard + 1) as 1 | 2, g = OCCUPY.guards[to];
    out.push({ id: `guard:${pid}`, pid, text: `${g.label} on its streets`, why: `Its people are angry (${Math.round(land.anger)} of 100) and may rise`, cost: 0, days: 0, gain: -(guardCost(pid, to) - guardCost(pid, land.guard)), also: `${g.calm} points of calm`, worth: 2.5 + land.anger / 100, shot: 'GOV-03', go: () => order(`${g.label} in ${p.name}`, () => setGuard(pid, to)) });
  }
  if (!own) return out.slice(0, most); // land we took is calmed first; its people build nothing for us

  // buildings: what pays, what the country is short of, what its people lack
  const next = gridNext(me), dark = next.asked > 0 ? Math.max(0, 1 - next.can / next.asked) : 0, sites = useBuildingStore.getState().sites[pid] ?? [];
  const tries: { code: string; worth: number; gain: number; cost: number; also: string; why: string }[] = [];
  for (const def of BUILDINGS) {
    if (def.atSea || levelOf(def.code) > 1) continue;
    if (def.group === 'Military' || def.group === 'Settlement' || def.group === 'State' && def.code !== 'GOV-03') continue;
    if (def.group === 'Resources' && !def.needs?.some((r) => p.data.resources?.[r])) continue;
    if (sites.some((s) => s.code === def.code && s.doneAt > useSimStore.getState().gameHours)) continue;
    const cost = priceHere(def.code, pid), { revenue } = revenueOf(def.code, pid, me), keep = buildingUpkeepOf(def.code, pid), pv = previewAt(def.code, pid, 1);
    let goods = 0, short: StockId | null = null; const says: string[] = [];
    if (def.group === 'Resources' || def.group === 'Industry') for (const s of earningsOf(def.code, pid).stock) { if (!(s.perTurn > 0)) continue; const lack = unmetOf(me, s.id) > 0.02; if (lack) short = s.id; goods += s.perTurn * YEAR * askOf(s.id, 0) * (lack ? 1 : 0.35); says.push(`${amountGoods(s.id, s.perTurn)} a turn`); }
    if (def.group === 'Industry' && !short) goods = 0; // a works for its own sake waits until its goods are missed
    let worth = (revenue + goods - keep) / Math.max(1, cost), why = '', urgent = false;
    if (def.eff.power && def.eff.power > 0) { if (dark <= 0) continue; worth = 1 + dark; urgent = true; why = `${Math.max(1, Math.round(dark * 100))}% of the Power we need is missing`; says.push('more Power'); }
    else if (def.code === 'GOV-03') { if (unrest < 45) continue; worth = 0.3 + (unrest - 45) / 60; urgent = true; why = `Unrest is at ${Math.round(unrest)} of 100`; }
    else if (short) why = `We run short of ${STOCKS[short].label.toLowerCase()}, and it can be had here`;
    else if (goods > revenue) why = 'What lies in its ground is not being used';
    else if (idle && pv.jobs > 500) why = `${compact(d.unemployed)} people here look for work`;
    else if (pv.growth > 0.02) why = `Nothing yet of its kind serves these ${compact(peopleOf(pid))} people`;
    else why = 'It earns more than it costs to keep';
    if (worth < 0.06) continue;
    if (!urgent) worth *= size(cost);
    tries.push({ code: def.code, worth, gain: revenue - keep, cost, why, also: list([...says, pv.jobs >= 100 && `${compact(pv.jobs)} jobs`, pv.growth >= 0.05 && `${pv.growth.toFixed(1)} points of growth`, pv.unrest <= -0.5 && `${Math.abs(pv.unrest).toFixed(0)} less unrest`]) });
  }
  tries.sort((a, b) => b.worth - a.worth); let got = 0;
  for (const t of tries) {
    if (got >= 2) break; if (startBlock(t.code, pid)) continue; got++;
    const def = BUILDING_BY_CODE.get(t.code)!;
    out.push({ id: `build:${t.code}:${pid}`, pid, text: `Build ${one(def.name)}`, why: t.why, cost: t.cost, days: def.days, gain: t.gain, also: t.also, worth: t.worth, shot: t.code, ask: t.code, go: () => order(`Build ${lower(def.name)} (${p.name})`, () => build(t.code, pid)) });
  }

  // its roads, factories and port, a step up
  const eco = useEconomyStore.getState(), dev = devIndex(perCapitaFor(me)), lv = mergeLevels(baseInfra(p, dev), eco.built[pid]), g0 = provinceGdp(me, p.data.population, p.data.economy.resourceOutput, growthMultiplier(me, eco.growth.scar)), sc = outputScale(perCapitaFor(me));
  const tax = ledger.revenue.tax / ledger.gdp;
  for (const slot of ['industry', 'infrastructure', 'port'] as const) {
    if (eco.projects.some((x) => x.provinceId === pid && x.slotId === slot) || buildBlock(p, slot, lv[slot]) || (slot === 'port' && !isCoastal(p)) || bagShort(me, priceEach(0, stockToBuild(SLOT_CODE[slot], lv[slot] + 1), buildTimeDays(p, slot, lv[slot])).bag)) continue;
    const cost = buildCost(p, slot, lv[slot]), next = { ...lv, [slot]: lv[slot] + 1 }, keep = upkeepCost(p, next) - upkeepCost(p, lv), up = tierLift(p, lv, next, g0 * sc), gain = up.gdp * tax + up.trade * TRADE.baseShare - keep, worth = gain / cost;
    if (worth < 0.03) continue;
    out.push({
      id: `slot:${slot}:${pid}`, pid, text: { industry: 'More factories', infrastructure: 'Better roads and rail', port: 'A bigger port' }[slot], cost, days: buildTimeDays(p, slot, lv[slot]), gain, worth: worth * size(cost), shot: { industry: 'IND-01', infrastructure: 'TRN-06', port: 'PORT' }[slot],
      why: { industry: idle ? `${compact(d.unemployed)} people here look for work` : 'Its people can make more than they do', infrastructure: 'Goods and workers move slowly here', port: 'It lies on the sea and ships little' }[slot],
      also: list([slot !== 'port' && `${money(up.gdp)} more made a year`, 'faster growth']), go: () => order(`${DEV_SLOTS[slot].name} (${p.name})`, () => useEconomyStore.getState().develop(pid, slot)),
    });
  }

  // a road to a neighbour: the richest that has none
  const roads = useRoadStore.getState(); let best: Step | null = null;
  for (const q of neighbours(pid)) {
    const o = W().get(q); if (!o || o.isSea || o.nationId !== me || controllerOf(q) !== me) continue;
    const r = roads.quote(pid, q, 1); if (!r.ok || !r.cost) continue;
    const g1 = provinceGdp(me, o.data.population, o.data.economy.resourceOutput, growthMultiplier(me, eco.growth.scar)), gain = (roadWorth(g0, 1, r.cost) + roadWorth(g1, 1, r.cost)) * (LINKS[1].gdp * tax + LINKS[1].trade * TRADE.baseShare) - r.cost * LINKS[1].upkeep, worth = gain / r.cost;
    if (worth < 0.05 || (best && best.worth >= worth * size(r.cost))) continue;
    const richer = incomeOf(q) > incomeOf(pid) * 1.05;
    best = { id: `road:${pid}:${q}`, pid, text: `A road to ${o.name}`, why: richer ? 'The people there are richer, and buy what is made here' : 'No road of ours joins the two', cost: r.cost, days: r.days ?? 0, gain, worth: worth * size(r.cost), also: 'growth at both ends, and quicker marches and supplies', shot: 'TRN-03', go: () => order(`Road from ${p.name} to ${o.name}`, () => useRoadStore.getState().lay(pid, q, 1)) };
  }
  if (best) out.push(best);
  return out.sort((a, b) => b.worth - a.worth).slice(0, most);
}

/* ---- the whole country, best first ------------------------------------------------------------------------------------------------------------------- */

interface All { key: string; steps: Step[]; seen: number; of: number }
/** The best step of every province of ours, found a few provinces at a time while the list is open. */
export const useAllSteps = create<All>(() => ({ key: '', steps: [], seen: 0, of: 0 }));
let todo: number[] = [], found: Step[] = [];
/** The best of a province's steps; a road the other end has already asked for is not asked for twice. */
const bestOf = (pid: number): Step | undefined => stepsFor(pid, 2).find((s) => !s.id.startsWith('road:') || !found.some((f) => f.id === `road:${s.id.split(':')[2]}:${pid}`));
const take = (pid: number) => { const s = bestOf(pid); if (s) found.push(s); };
const keyNow = (): string => `${playerActor()}@${Math.floor(useSimStore.getState().gameHours / 168)}:${useWorldStore.getState().sovereigntyRev}`;
/** Look at more provinces, for so many milliseconds. True when all have been looked at. */
export function lookFurther(ms: number): boolean {
  const key = keyNow(), me = playerActor(); if (!me) return true;
  if (useAllSteps.getState().key !== key) {
    const control = useUnitStore.getState().control;
    todo = [...provincesOf(me).filter((p) => !W().get(p)?.isSea && controllerOf(p) === me), ...Object.entries(control).filter(([p, n]) => n === me && W().get(Number(p))?.nationId !== me).map(([p]) => Number(p))].sort((a, b) => (W().get(a)!.data.population ?? 0) - (W().get(b)!.data.population ?? 0));
    found = []; useAllSteps.setState({ key, steps: [], seen: 0, of: todo.length });
  }
  if (!todo.length) return true;
  const t = performance.now(); let n = 0;
  while (todo.length && (n === 0 || performance.now() - t < ms)) { take(todo.pop()!); n++; }
  useAllSteps.setState((s) => ({ seen: s.seen + n, steps: [...found].sort((a, b) => b.worth - a.worth) }));
  return !todo.length;
}
/** The ones that fit in a sum, the best first; a dear one that no longer fits is passed over. */
export function within(steps: readonly Step[], sum: number, most = 40): Step[] {
  const out: Step[] = []; let left = sum;
  for (const s of steps) { if (out.length >= most) break; if (s.cost <= left) { out.push(s); left -= s.cost; } }
  return out;
}
/** Say yes to these. Each is asked again as it is given, for the one before may have used up the steel. */
export function sayYes(steps: readonly Step[]): { done: number; spent: number; no: { step: Step; reason: string }[] } {
  let done = 0, spent = 0; const no: { step: Step; reason: string }[] = [];
  for (const s of steps) { const r = s.go(); if (r.ok) { done++; spent += s.cost; } else no.push({ step: s, reason: r.reason ?? 'Not possible' }); }
  const gone = new Set(steps.map((s) => s.pid)); found = found.filter((s) => !gone.has(s.pid)); for (const pid of gone) take(pid);
  useAllSteps.setState({ steps: [...found].sort((a, b) => b.worth - a.worth) });
  return { done, spent, no };
}
