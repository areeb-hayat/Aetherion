/**
 * CONTRACT between the sim (claude-darth) and the screens. The screens call only these; darth replaces the bodies and may
 * ADD fields. Renaming or removing anything here needs a pin on docs/pinboard/BOARD.md.
 * Reasons are plain words for the player. Money is dollars; a turn is one week.
 *
 * LIVE (brief 3, step 1): every nation has a depot. Each turn (one week of the campaign clock) it takes in what its provinces
 * make (sim/stockpiles) and the open market brings, and gives out what it burns. Saved ('aetherion-stockpiles').
 */
import { cropsLost } from '@/sim/hazards';
import { winterNow } from '@/sim/nuclearChannel';
import { whole, type Bits } from '@/sim/bits';
import { amountGoods, bagGoods } from '@/lib/amount';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { STOCK_IDS, STOCKS, STOCK_RULES, SHORT_BITES, TURN_DAYS, ORDER_MULT, UNIT_INTENSITY, BURN_PER_WEIGHT, type Bag, type StockId , AMMO_RULES } from '@/config/stockpiles';
import { MARCH_KM_PER_DAY, UNIT_TYPES } from '@/config/units';
import { SAIL_KM_PER_DAY } from '@/config/naval';
import { MISSILE_RANGE_KM } from '@/config/air';
import { resetPlants } from '@/store/plants';
import { gridWork, allGrids, townsDark } from '@/sim/powerChannel';
import { GRID } from '@/config/grid';
import { gridNotices, resetGrid } from '@/store/grid';
import { goodsAsked, nextBills, resetWorks, warnMoney, lookAround, worksTurn } from '@/store/works';
import { nextTurnHas } from '@/sim/worksChannel';
import { distanceKm } from '@/sim/movement';
import type { UnitType } from '@/config/units';
import { specOf } from '@/config/unitSpecs';
import { shieldBurn } from '@/store/shields';
import { work } from '@/sim/buildingChannel';
import { isMade, MADE_DEPOT, WORKS, type MadeStock } from '@/config/armsDictionary';
import { ORES } from '@/config/ores';
import { neighbours } from '@/sim/graph';
import { oreOf, stepGain } from '@/sim/oreChannel';
import { worksBurns, worksMakes, computeFlows, keeps, capOf, openingOf, unitBurn, recipeOf, N, STOCK_AT, type Flow, type Inputs } from '@/sim/stockpiles';
import { batteryBill, turnsFor, priceOf } from '@/store/recruit';
import { isActive, domainOfType, type Unit } from '@/sim/units';
import { REAL } from '@/config/realGoods';
import { MARKET_RULES } from '@/config/stockMarket';
import { depot, publishUnmet } from '@/sim/stockChannel';
import { yearsElapsed } from '@/sim/growth';
import { blockadeCuts, knockedOutNow } from '@/sim/damageChannel';
import { useSimStore } from '@/store/simStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { arsenalsAtWork, ensureWorks, workingMakers } from '@/store/arsenals';
import { earnerOf, heldZones } from '@/store/zoneHold';
import { downNow, groundHurt, savedNow } from '@/store/groundHurt';
import { zoneProvince } from '@/config/zones';
import { stoppedBySiege } from '@/sim/siegeChannel';
import { useWorldStore } from '@/store/worldStore';
import { useUnitStore, mapSides, mapEnemies, controllerOf, abroadDue, marchFuel, marchOilDue } from '@/store/unitStore';
import { onShells } from '@/store/shellsHook';
import { needsFuel, type Way } from '@/sim/marchFuel';
import { blockadeShareOf } from '@/store/marketWatch';
import { marketSteps, resetMarket, useMarket, listedNow, lastTrade, dealFlows } from '@/store/stockTrade';
import { useNotificationStore } from '@/store/notificationStore';
import { useEconomyStore } from '@/store/economyStore';
import { useBuildingStore, burnByCode, developmentBurn, siteOutput, sitesCoded } from '@/store/buildings';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { depositOn, depositsOf } from '@/store/deposits';
import { playerActor } from '@/store/diplomacyStore';
import { noteGoods } from '@/store/accountState';
import { pushUnrest } from '@/store/emblemStore';
import { gameDate } from '@/lib/format';

export interface StockRow {
  id: StockId;
  stock: number;
  /** Per turn: what comes in (the nation's deposits plus what the open market and its deals bring). */
  made: number;
  /** Per turn: what its provinces, industry and forces burn. */
  used: number;
  /** Turns until it runs out at today's rate, or null if it is not running out. */
  turnsLeft: number | null;
  short: boolean;
  /** Of `made`: its own output, and what comes in by trade (ours: by the deals we signed). */
  mined: number;
  bought: number;
  /** What its works could make besides, but the store is full and they rest. */
  rested: number;
  /** The share of last turn's need that was met, 0..1 (1 = all of it). */
  fill: number;
  /** The most the depot holds. */
  cap: number;
  /** Of the depot: what arrived by trade (never sold on). Sold last turn, and on the market now. */
  imported: number;
  sold: number;
  listed: number;
}

export interface Price { money: number; bag: Bag; turns: number }

/** What one side hands over: money, resources (barter) or both. */
export interface Offer { money?: number; bag?: Bag }

export interface Deal { /** Turns the seller has waited for our money (0: none). */ waited: number; /** It is signed again by itself as it runs out. */ keep?: boolean; /** Signed on one paper with others: they end together. */ family?: string; id: string; partner: string; give: Offer; get: Offer; turnsLeft: number; since: number; /** turns in the term, and turns run so far */ term: number; served: number; /** what ending it now would cost us in regard (a negative number), and what keeping it has earned */ cancelCost: number; /** dollars they paid ahead that ending it now gives back */ payBack: number; /** the share of the goods that gets through, 0..1 */ arrives: number }

export type Result = { ok: boolean; reason?: string };

type Depot = Partial<Record<StockId, number>>;
interface State {
  /** Each nation's stock; a nation not here yet holds its opening stock. */
  stock: Record<string, Depot>;
  /** The last turn made up: floor(gameHours / one turn). */
  turn: number;
  /** The share of each nation's need that went unmet last turn (absent = all met). */
  unmet: Record<string, Depot>;
  /** The player's notice level for each stock: 0 fine, 1 running out, 2 out. */
  notice: Partial<Record<StockId, number>>;
  /** The stores that were full at the last look. */
  full?: StockId[];
  /** The weight of the forces each country began with. */
  began: Record<string, number>;
  /** Counts changes that flows depend on, for the cache. Not saved. */
  rev: number;
  reset: () => void;
}

const FRESH = { stock: {}, turn: 0, unmet: {}, notice: {}, full: [] as StockId[], began: {} as Record<string, number> };
export const useStockpiles = create<State>()(
  persist(
    (set) => ({ ...FRESH, rev: 0, reset: () => set({ ...FRESH, rev: 0 }) }),
    { name: 'aetherion-stockpiles', version: 1, storage: deferredStorage<Partial<State>>(), partialize: (s) => ({ stock: s.stock, turn: s.turn, unmet: s.unmet, notice: s.notice, full: s.full, began: s.began }),
      onRehydrateStorage: () => (state) => publishUnmet(state?.unmet ?? {}) },
  ),
);
/** Something the flows depend on changed (a unit raised, an order given): the next view recomputes them. */
export const touchStockpiles = () => useStockpiles.setState((s) => ({ rev: s.rev + 1 }));
let warm = false;
export const resetStockpiles = () => {
  useStockpiles.getState().reset();
  resetMarket();
  resetPlants();
  resetWorks();
  resetGrid();
  publishUnmet({});
  cache = null;
  warm = false;
  gridWork.again(); // the opening prices are set by what is used on the first day, the power stations' fuel with it
};

const TURN_HOURS = TURN_DAYS * 24;
export const turnOf = (gameHours: number) => Math.floor(gameHours / TURN_HOURS);

/* ---- what flows today ---------------------------------------------------------------------------------------------- */

/** nation -> the nations at war with it on the map, or that embargo it; and who is at war. */
function hostileNow(): { hostile: Map<string, Set<string>>; atWar: Set<string> } {
  const out = new Map<string, Set<string>>();
  const atWar = new Set<string>();
  const add = (a: string, b: string) => {
    let s = out.get(a);
    if (!s) out.set(a, (s = new Set()));
    s.add(b);
  };
  const d = useDiplomacyStore.getState();
  for (const w of Object.values(d.wars)) {
    const { attackers, defenders } = mapSides(w);
    for (const a of attackers) for (const b of defenders) { add(a, b); add(b, a); }
    for (const n of [...attackers, ...defenders]) atWar.add(n);
  }
  for (const [k, list] of Object.entries(d.sanctions)) {
    if (!list.includes('EMBARGO')) continue;
    const at = k.indexOf('>');
    add(k.slice(at + 1), k.slice(0, at));
  }
  return { hostile: out, atWar };
}

/** What the units each nation raised this campaign burn a turn, by strength (the starting forces are in the baseline). */
function raisedBurn(): Map<string, Float64Array> {
  const out = new Map<string, Float64Array>();
  // standing ammunition (drill, spares, the shelf) is drawn only where something makes it: a nation with no working arsenal has none to draw
  const makers = new Set(arsenalsAtWork(useSimStore.getState().gameHours).map((x) => x.holder));
  for (const u of useUnitStore.getState().units) {
    if (!(u.strength > 0) || !isActive(u)) continue;
    const standing = u.order?.kind === 'MISSION' || u.order?.kind === 'FIRE';
    const striking = u.order?.kind === 'FIRE' || (u.order?.kind === 'MISSION' && u.order.mission === 'STRIKE');
    if (u.raised === undefined && !standing) continue;
    let row = out.get(u.nation);
    if (!row) out.set(u.nation, (row = new Float64Array(N)));
    const b = unitBurn(u.type);
    if (u.raised !== undefined) {
      // what the model burns just for standing (config/unitSpecs): fuel, ammunition, food, materials, spares; a type with no row burns by its type
      const sp = specOf(u)?.upkeep;
      if (sp) { row[STOCK_AT.OIL] += sp.oil * u.strength * (needsFuel(u.type, u.model) ? Math.max(0.4, 1 - oreOf(u.nation, 'rubber')) : 1) * (1 - stepGain(u.nation, 'fuel')); if (makers.has(u.nation)) row[STOCK_AT.AMMO] += sp.ammo * u.strength; row[STOCK_AT.FOOD] += sp.food * u.strength; row[STOCK_AT.METAL] += sp.metal * u.strength; row[STOCK_AT.RARE] += sp.rare * u.strength; }
      else for (let k = 0; k < N; k++) row[k] += b[k] * u.strength;
    }
    // a squadron or battery on a standing order spends only its munitions; the fuel is what it burns standing anyway
    if (standing) {
      const bag = orderBag(u, 1, u.order?.kind === 'MISSION' && u.order.mission === 'STRIKE', striking ? 1 : 0);
      for (const id of STOCK_IDS) row[STOCK_AT[id]] += bag[id] ?? 0;
    }
  }
  // the shield sites burn what their spec rows say, at their health (store/shields)
  for (const [n, b] of shieldBurn()) {
    let row = out.get(n);
    if (!row) out.set(n, (row = new Float64Array(N)));
    row[STOCK_AT.OIL] += b.oil; if (makers.has(n)) row[STOCK_AT.AMMO] += b.ammo; row[STOCK_AT.FOOD] += b.food; row[STOCK_AT.METAL] += b.metal; row[STOCK_AT.RARE] += b.rare;
  }
  return out;
}

/** What rests in the world because it stands cheap (config/stockMarket ebb). */
export function ebbNow(): Inputs['ebb'] {
  const { price, curve } = useMarket.getState(), E = MARKET_RULES.ebb, by = new Float64Array(STOCK_IDS.length); if (!price) return undefined;
  for (const id of E.of) { const k = STOCK_IDS.indexOf(id as StockId); let rests = 0; for (const x of curve ?? []) { const p = x[k]; if (p) rests += (Math.max(0, Math.min(E.most, (E.below - p / REAL[id as StockId].price) * E.rate)) - rests) * E.pace; } by[k] = rests; }
  return { by, me: playerActor() };
}
/** `past`: at the end of a turn, in the season that turn began in, which is what the bar has promised. */
function inputs(past = 0): Inputs {
  const hours = useSimStore.getState().gameHours;
  const blockaded = blockadeCuts();
  const { hostile, atWar } = hostileNow();
  return {
    at: Math.floor(hours / 24) * 24 - past, crops: cropsLost(),
    dark: winterNow(Math.floor(hours / 24) * 24).loss, ebb: ebbNow(),
    years: yearsElapsed(Math.floor(hours / 24) * 24),
    control: useUnitStore.getState().control,
    blockaded,
    knocked: knockedOutNow(),
    hostile,
    shut: blockaded.size ? blockadeShareOf : () => 0,
    raised: raisedBurn(),
    atWar,
    works: finishedWorks(hours),
    taken: takenDeposits(),
    down: downNow(),
    saved: savedNow(hours),
    arsenals: arsenalsAtWork(hours),
    ...withRest(hours),
    fires: new Map([...allGrids()].map(([n, g]) => [n, g.burn])),
    alive: aliveNow(),
  };
}

/** The works, and what they and all other buildings burn. Where the store of a good is full its works rest: they make what is used and no more, and burn no more than that takes. */
function withRest(hours: number): Pick<Inputs, 'makers' | 'built' | 'making'> {
  const makers = workingMakers(hours), built = new Map(developmentBurn()), making = goodsAsked(), full = new Map<string, number>(), stock = useStockpiles.getState().stock, rest = new Map<string, number>();
  for (const m of makers) { const key = `${m.holder}|${m.id}`; full.set(key, (full.get(key) ?? 0) + worksMakes(m.id, m.holder) * m.share); }
  for (const [key, all] of full) {
    const [n, id] = key.split('|') as [string, MadeStock], k = STOCK_AT[id], have = stock[n]?.[id]; if (have === undefined || all <= 0) continue;
    const cap = Math.max(MADE_DEPOT.least, STOCK_RULES.capTurns * all) + work.room(n, id), over = have + all - (making.get(n)?.[k] ?? 0) - (built.get(n)?.[k] ?? 0) - cap;
    if (over > 0) rest.set(key, Math.min(1, over / all));
  }
  if (!rest.size) return { makers, built, making };
  return { making, built, makers: makers.map((m) => {
    const off = rest.get(`${m.holder}|${m.id}`); if (!off) return m;
    const row = Float64Array.from(built.get(m.holder) ?? new Float64Array(N));
    for (const k of Object.keys(WORKS[m.id].burns) as StockId[]) row[STOCK_AT[k]] = Math.max(0, row[STOCK_AT[k]] - worksBurns(m.id, k, m.holder) * m.share * off);
    built.set(m.holder, row);
    return { ...m, rest: off };
  }) };
}

/** The share of the forces each country began with that still stands: what is left of them against the heaviest they were seen. */
const standingNow = (): Map<string, number> => { const now = new Map<string, number>(); for (const u of useUnitStore.getState().units) if (u.raised === undefined) now.set(u.nation, (now.get(u.nation) ?? 0) + UNIT_TYPES[u.type].weight * u.strength); return now; };
function aliveNow(): Map<string, number> { const now = standingNow(); return new Map(Object.entries(useStockpiles.getState().began).map(([n, w]) => [n, w > 0 ? Math.min(1, (now.get(n) ?? 0) / w) : 1])); }
/** Once a turn: whoever's forces stand heavier than ever before begins from there. */
function noteForces(): void { const began = { ...useStockpiles.getState().began }; let more = false; for (const [n, w] of standingNow()) if (w > (began[n] ?? 0) + 1e-6) { began[n] = w; more = true; } if (more) useStockpiles.setState({ began }); }

/** The deposits an enemy brigade stands on inside a province it has not taken, and the part of the deposit under each. */
export function takenDeposits(): { pid: number; res: string; share: number; holder: string }[] {
  const out: { pid: number; res: string; share: number; holder: string }[] = [];
  for (const [zone, holder] of heldZones()) { if (groundHurt(zone)) continue; const pid = zoneProvince(zone), d = depositOn(pid, zone); if (d) out.push({ pid, res: d.res, holder, share: 1 / depositsOf(pid).filter((x) => x.res === d.res).length }); }
  return out;
}

/** Where cattle have maize to eat: the provinces with a working maize farm and those next to them, by whoever it works for (config/ores). */
export function maizeNear(hours: number): ReadonlySet<string> {
  const out = new Set<string>();
  for (const x of sitesCoded(ORES.maize.code)) if (hours >= x.doneAt && siteOutput(x) >= 1 && !stoppedBySiege(x.pid, x.zone)) { const who = earnerOf(x.pid, x.zone); for (const q of [x.pid, ...neighbours(x.pid)]) out.add(`${q}|${who}`); }
  return out;
}
/** Every finished oil field, mine, farm and rig: what it draws, how much of a full turn's work it does today, and whoever it works for. */
function finishedWorks(hours: number): { pid: number; holder: string; needs: readonly string[]; share: number }[] {
  const out: { pid: number; holder: string; needs: readonly string[]; share: number }[] = [], fed = maizeNear(hours);
  for (const [pid, list] of Object.entries(useBuildingStore.getState().sites)) {
    for (const x of list) {
      const def = BUILDING_BY_CODE.get(x.code);
      if ((def?.group !== 'Resources' && !def?.atSea) || !def.needs || hours < x.doneAt || stoppedBySiege(Number(pid), x.zone)) continue;
      const holder = earnerOf(Number(pid), x.zone), at = siteOutput(x);
      if (at <= 0) continue;
      // a works stands on one deposit zone and draws that zone's share of the deposit: several zones, several works, each adds its part
      const on = x.zone === undefined ? undefined : depositOn(Number(pid), x.zone);
      if (on && def.needs.includes(on.res)) out.push({ pid: Number(pid), holder, needs: [on.res], share: (at * (on.res === 'livestock' && fed.has(`${pid}|${holder}`) ? 1 + ORES.maize.each! : 1)) / depositsOf(Number(pid)).filter((d) => d.res === on.res).length });
      else out.push({ pid: Number(pid), holder, needs: def.needs, share: at });
    }
  }
  return out;
}

let cache: { key: string; hurt: unknown; ground: unknown; flows: Map<string, Flow> } | null = null;
/** Every nation's flows for today, kept for the game-day and until a depot or an order changes them (touchStockpiles). */
export function flowsNow(): Map<string, Flow> {
  // (and never what was reckoned before the world was read in: that is a world without mines)
  const key = `${useWorldStore.getState().provinces.size}|${Math.floor(useSimStore.getState().gameHours / 24)}|${useStockpiles.getState().rev}`;
  const { hurt, ground } = useBuildingStore.getState(); // (what was struck this turn gives nothing from this turn)
  if (cache?.key === key && cache.hurt === hurt && cache.ground === ground) return cache.flows;
  cache = { key, hurt, ground, flows: computeFlows(inputs()) };
  return cache.flows;
}

/** What `nation` holds of `id` now (its opening stock if the campaign has not yet made up a turn for it). */
export function stockOf(nation: string, id: StockId): number {
  const held = useStockpiles.getState().stock[nation]?.[id];
  if (held !== undefined) return held;
  const f = flowsNow().get(nation);
  return f ? openingOf(f, STOCK_AT[id], nation) : 0;
}

/* ---- the turn ------------------------------------------------------------------------------------------------------ */

/** Make up every turn that has passed since the last: each depot takes what comes in and gives out what is burnt. Run daily; it acts once a turn. */
export const tickStockpiles = (gameHours: number): void => whole(stockpilesDay(gameHours));
export function* stockpilesDay(gameHours: number): Bits {
  const now = turnOf(gameHours);
  const st = useStockpiles.getState();
  // the tables behind the flows cost about 60 ms to build: build them on the campaign's first day, which has its own budget
  if (!warm) { warm = true; flowsNow(); }
  if (st.turn === 0) ensureWorks();
  if (st.turn >= now) return;
  // a save from before depots existed, or a long stall, makes up at most eight turns
  const from = Math.max(st.turn, now - 8);
  cache = null;
  noteForces();
  gridWork.again(); // what each station makes this turn, by the fuel that was there last turn
  const given = inputs(168);
  yield;
  const flows = computeFlows(given);
  yield;
  let stock: Record<string, Depot> = st.stock, unmet: Record<string, Depot> = {};
  // one market turn at a time: each settles contracts, matches buyers to sellers, burns and caps (store/stockTrade)
  for (let t = from; t < now; t++) {
    ({ stock, unmet } = yield* marketSteps(flows, stock));
    useStockpiles.setState((s) => ({ stock, unmet, turn: t + 1, rev: s.rev + 1 }));
  }
  // (what ran short changes what is made and burnt: the views that follow reckon the flows anew)
  cache = null;
  publishUnmet(unmet);
  yield;
  // the country has eaten and the deals are settled: now what is built and made, as far as money and goods go
  const lack = yield* worksTurn(now - from);
  for (const [n, bag] of lack) { const f = flows.get(n); if (!f) continue; const row = (unmet[n] = { ...unmet[n] }); for (const [id, v] of Object.entries(bag) as [StockId, number][]) { const use = f.base[STOCK_AT[id]] + f.extra[STOCK_AT[id]]; if (use > 0) row[id] = Math.min(1, (row[id] ?? 0) + v / use); } }
  if (lack.size) { useStockpiles.setState((s) => ({ unmet, rev: s.rev + 1 })); publishUnmet(unmet); }
  gridWork.again();
  cache = null;
  yield;
  bite(unmet);
  yield;
  notices();
  gridNotices();
  warnMoney(); lookAround();
}

depot.of = stockOf;

/* ---- what a shortage does (config/stockpiles STOCK_RULES.bite; sim/stockChannel is what the other systems read) -------- */

const note = (severity: 'HIGH' | 'MEDIUM' | 'LOW', headline: string, detail: string, id: string = crypto.randomUUID()) =>
  useNotificationStore.getState().push({ id, gameDate: gameDate(useSimStore.getState().gameHours), category: 'ECONOMIC', kind: 'supplies', severity, headline, detail });

/** Once a turn: hunger brings unrest, and the player's books are rebuilt when its power runs short or comes back. */
function bite(unmet: Record<string, Depot>) {
  const me = playerActor();
  for (const [n, d] of Object.entries(unmet)) {
    if (d.FOOD && d.FOOD > 1 - STOCK_RULES.shortBelow) pushUnrest(n, STOCK_RULES.bite.foodUnrest * d.FOOD);
  }
  // ...and dark towns too
  for (const n of useWorldStore.getState().nations.keys()) { const dark = townsDark(n); if (dark > 1 - GRID.says) pushUnrest(n, GRID.unrest * dark); }
  if (me && useEconomyStore.getState().ledger) useEconomyStore.getState().recompute();
}

/** The player is told before a stock bites, and when it does, and when it is back: "Oil runs out in 3 turns". */
function notices() {
  const me = playerActor();
  if (!me) return;
  const seen = useStockpiles.getState().notice;
  const next = { ...seen };
  for (const r of stockView(me)) {
    const bites = SHORT_BITES[r.id];
    if (!bites) continue;
    const name = STOCKS[r.id].label;
    const level = r.short ? 2 : r.turnsLeft !== null && r.turnsLeft <= STOCK_RULES.warnTurns ? 1 : 0;
    const was = seen[r.id] ?? 0;
    // a warning still on the desk keeps the count of today
    if (level === 1 && was === 1) { const id = `runs:${r.id}`, head = `${name} runs out in ${r.turnsLeft} turn${r.turnsLeft === 1 ? '' : 's'}`; useNotificationStore.setState((s) => (s.toasts.some((t) => t.id === id && t.headline !== head) ? { toasts: s.toasts.map((t) => (t.id === id ? { ...t, headline: head } : t)) } : s)); }
    if (level === was) continue;
    next[r.id] = level;
    if (level === 2) note('HIGH', `${name} has run out`, `${Math.round(r.fill * 100)}% of what we need is coming in. ${bites}`);
    else if (level === 1 && was === 0) note(r.turnsLeft! <= 1 ? 'HIGH' : 'MEDIUM', `${name} runs out in ${r.turnsLeft} turn${r.turnsLeft === 1 ? '' : 's'}`, `${bites} Buy it, make more, or use less.`, `runs:${r.id}`);
    else if (level === 0) note('LOW', `${name} is back`, 'The depot is no longer running down.');
  }
  // full stores: told once, when another one fills
  const full = stockView(me).filter((r) => r.cap > 0 && r.stock >= r.cap * 0.999 && r.made + r.rested > r.used + r.sold).map((r) => r.id), was = useStockpiles.getState().full ?? [], more = full.filter((id) => !was.includes(id));
  if (more.length) {
    const names = more.map((id) => STOCKS[id].label.toLowerCase()), made = more.filter(isMade), all = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
    note('LOW', `${more.length === 1 ? 'Our store is full' : 'Our stores are full'}: ${all}`, `${made.length === more.length ? 'The works rest until some is used.' : made.length ? 'The works rest; what comes out of the ground on top is lost.' : 'What we make on top is lost.'} Sell some, or build a depot.`, `full:${more[0]}`);
  }
  useStockpiles.setState({ notice: next, full });
}

/* ---- views for the screens ----------------------------------------------------------------------------------------- */

/** What lies in our depot when the bills of the coming turn are paid: what is there, what comes in, less what the country itself burns. */
nextTurnHas.goods = (nation) => {
  const f = flowsNow().get(nation), bag: Bag = {}; if (!f) return bag;
  const d = nation === playerActor() ? dealFlows() : null;
  STOCK_IDS.forEach((id, k) => { bag[id] = Math.max(0, stockOf(nation, id) + f.made[k] + (d ? d.in[k] - d.out[k] : 0) - (f.base[k] + f.extra[k] - f.make[k])); });
  return bag;
};

export function stockView(nation: string): StockRow[] {
  const f = flowsNow().get(nation);
  const unmet = useStockpiles.getState().unmet[nation];
  // ours looks ahead: the orders and deals as they stand now, so a change shows at once. Of the others we know what the last turn brought.
  const ours = nation === playerActor(), d = ours ? dealFlows() : null, paid = nation === playerActor() ? nextBills().bag : null; // (of what is built and made, only what can be paid whole is drawn)
  const due = ours ? abroadDue(nation) : { OIL: 0, FOOD: 0 };
  return STOCK_IDS.map((id, k) => {
    const stock = stockOf(nation, id);
    const mined = f?.made[k] ?? 0;
    const used = (f ? f.base[k] + f.extra[k] - (paid ? f.make[k] - (paid[id] ?? 0) : 0) : 0) + (ours && useMarket.getState().turn > 0 && id === 'OIL' ? marchOilDue(nation, (turnOf(useSimStore.getState().gameHours) + 1) * TURN_HOURS) : 0) + (id === 'OIL' ? due.OIL : id === 'FOOD' ? due.FOOD : 0); // the columns on the road, and our troops in enemy land
    // by trade: what the last turn's market and contracts brought, and took
    // before the first market turn: what it expects to buy is the peacetime gap (war's extra burn comes out of the depot)
    const moved = lastTrade(nation, id, f ? f.base[k] - f.home[k] : 0);
    const bought = d ? d.in[k] : moved.in, sold = d ? d.out[k] : moved.out; // (nothing of ours is bought or sold by itself)
    const made = mined + bought;
    const net = made - used - sold;
    const fill = 1 - (unmet?.[id] ?? 0);
    return {
      id, stock, made, used, mined, bought, fill, sold, rested: f?.rested?.[k] ?? 0,
      imported: useMarket.getState().imported[nation]?.[id] ?? 0,
      listed: listedNow(nation, id),
      turnsLeft: net < -1e-3 * Math.max(1, used) && stock > 0 ? Math.ceil(stock / -net) : null,
      short: fill < STOCK_RULES.shortBelow || (stock <= 0 && net < -(1 - STOCK_RULES.shortBelow) * Math.max(1, used)),
      cap: f ? capOf(f, k) * keeps(nation, id) + work.room(nation, id) : 0,
    };
  });
}

export interface UseLine { id: 'people' | 'old' | 'fires' | 'built' | 'make' | 'forces' | 'march' | 'sold'; label: string; amount: number; /** What of ours takes it, by kind of building. */ of?: { code: string; name: string; many: number; amount: number }[] }
/** Where a good of a country goes, a turn: the lines add up to what stockView says it uses. */
export function whoUses(nation: string, id: StockId): UseLine[] {
  const f = flowsNow().get(nation), k = STOCK_AT[id]; if (!f) return [];
  const paid = nation === playerActor() ? nextBills().bag : null, make = paid ? paid[id] ?? 0 : f.make[k], used = stockView(nation)[k].used, sum = f.base[k] + f.extra[k] - f.make[k] + make;
  const of = burnByCode(nation, id), raw = of.reduce((n, x) => n + x.amount, 0), over = raw - f.who.built[k];
  // works that rest burn nothing: what they do not take is left off their line
  if (over > 1e-9) { const makers = of.filter((x) => WORK_CODES.has(x.code)), all = makers.reduce((n, x) => n + x.amount, 0); if (all > 0) for (const x of makers) x.amount = Math.max(0, x.amount - (over * x.amount) / all); }
  const lines: UseLine[] = [
    { id: 'people', label: id === 'FOOD' ? 'Our people eat' : 'Our people, at home and on the road', amount: f.who.people[k] },
    { id: 'old', label: 'Works that always stood', amount: f.who.old[k] }, { id: 'fires', label: 'Power stations', amount: f.who.fires[k] },
    { id: 'built', label: 'What we built', amount: f.who.built[k], of: of.filter((x) => x.amount > 1e-9).sort((a, b) => b.amount - a.amount) },
    { id: 'make', label: 'Building sites and factories', amount: make }, { id: 'forces', label: 'The forces', amount: f.who.forces[k] }, { id: 'march', label: 'Columns on the march and troops in enemy land', amount: used - sum },
  ];
  return lines.filter((l) => l.amount > 1e-6).sort((a, b) => b.amount - a.amount);
}
const WORK_CODES = new Set(Object.values(WORKS).map((w) => w.code));

/** The granaries are running down: only then can less food from abroad end in hunger. While they hold, it means dearer bread and no more. */
export function hungerNear(nation: string): boolean {
  const r = stockView(nation).find((x) => x.id === 'FOOD');
  return !!r && (r.short || (r.turnsLeft !== null && r.turnsLeft < 26));
}

/* ---- orders ---------------------------------------------------------------------------------------------------------- */

const tenth = (v: number) => Math.ceil(v * 10 - 1e-9) / 10;
/** What an order costs: nothing for the going itself (a march, a sailing, a patrol burn what the unit burns standing, config/unitSpecs); firing spends ammunition, and a strike or a missile salvo spends rare materials as well (ORDER_MULT times its standing share). */
function orderBag(u: Unit, turns: number, munitions: boolean, volleys = 0): Bag {
  const bag: Bag = {};
  if (volleys > 0) bag.AMMO = Math.max(1, Math.round(UNIT_TYPES[u.type].weight * u.strength * AMMO_RULES.perWeight)) * volleys;
  // aircraft burn oil for every flight, and a battery's lorries and pumps for every salvo: without it nothing flies and nothing is launched
  const flight = domainOfType(u.type) === 'air' ? AMMO_RULES.flightOil * UNIT_TYPES[u.type].weight * u.strength : munitions && MISSILE_RANGE_KM[u.type] !== undefined ? AMMO_RULES.launchOil * u.strength : 0;
  if (flight > 0) bag.OIL = tenth(flight);
  // a missile's one price is what it cost to make (config/armsDictionary)
  if (munitions && MISSILE_RANGE_KM[u.type] !== undefined) return { OIL: bag.OIL };
  const rare = munitions ? BURN_PER_WEIGHT.RARE * UNIT_TYPES[u.type].weight * (UNIT_INTENSITY[u.type]?.RARE ?? 0) * u.strength * ORDER_MULT * turns : 0;
  if (rare > 0) bag.RARE = tenth(rare);
  return bag;
}

/** The ammunition a brigade fires in a turn of battle. */
export const shellsBag = (u: Unit): Bag => ({ AMMO: Math.max(1, Math.round(UNIT_TYPES[u.type].weight * u.strength * AMMO_RULES.perWeight)) });
onShells((n) => stockOf(n, 'AMMO') > 0);

/** The turns an order from where `u` stands to `target` takes (the straight line over its own speed), or 1 for a standing order. */
function orderTurns(u: Unit, target: number): { turns: number; standing: boolean } {
  const d = domainOfType(u.type);
  const km = distanceKm(u.location, target);
  if (d === 'land') return { turns: Math.max(0.05, km / ((MARCH_KM_PER_DAY[u.type] ?? 100) * TURN_DAYS)), standing: false };
  if (d === 'naval') return { turns: Math.max(0.05, km / ((SAIL_KM_PER_DAY[u.type] ?? 600) * TURN_DAYS)), standing: false };
  return { turns: 1, standing: true };
}

/** Going at the enemy: their ground, or ground their forces stand on. */
const isAttack = (u: Unit, target: number) => mapEnemies(u.nation, controllerOf(target)) || useUnitStore.getState().units.some((x) => x.location === target && x.strength > 0 && mapEnemies(u.nation, x.nation));

/** The oil of a march to `target` and how most of the way is made; kept for the last few places pointed at, since each asks for a way. */
let asked: { rev: unknown; by: Map<string, { oil: number; way: Way } | null> } = { rev: null, by: new Map() };
export function marchWay(u: Unit, target: number): { oil: number; way: Way } | null {
  const s = useUnitStore.getState();
  if (asked.rev !== s.units) asked = { rev: s.units, by: new Map() };
  const key = `${u.id}>${target}`;
  let v = asked.by.get(key);
  if (v === undefined) { const r = u.location === target ? undefined : s.routeTo(u.id, target).route; asked.by.set(key, (v = r ? marchFuel(u, r.path) : null)); }
  return v;
}

/** Resources a march, sailing or mission to `target` will burn. */
export function orderCost(unitId: string, target: number): Bag {
  const u = useUnitStore.getState().units.find((x) => x.id === unitId);
  if (!u) return {};
  const { turns } = orderTurns(u, target), bag = orderBag(u, turns, false, isAttack(u, target) ? 1 : 0);
  const way = domainOfType(u.type) === 'land' ? marchWay(u, target) : null;
  return way && way.oil > 0 ? { ...bag, OIL: way.oil } : bag;
}

/** What one strike on a zone takes: its shells or bombs, and the parts they are made with (a missile's price was paid when it was made). */
export const strikeBag = (u: Unit): Bag => orderBag(u, 1, true, MISSILE_RANGE_KM[u.type] === undefined ? 1 : 0);

/** Give an order: refused, in plain words, if the depot cannot pay for it; a march or sailing is paid now, a standing order is checked now and paid each turn it stands (by the flows). */
export function payOrder(u: Unit, target: number, o: { munitions?: boolean; turns?: number; standing?: boolean; /** Only ask: nothing is paid. */ ask?: boolean } = {}): Result {
  const plan = orderTurns(u, target);
  const bag = orderBag(u, o.turns ?? plan.turns, o.munitions ?? false, o.munitions || isAttack(u, target) ? 1 : 0);
  const lack = bagShort(u.nation, bag);
  if (lack) return { ok: false, reason: `Cannot supply it. ${lack}` };
  if (!o.ask && !(o.standing ?? plan.standing)) spendBag(u.nation, bag, o.munitions ? 'Strikes and attacks' : 'Moving our units');
  return { ok: true };
}

/* ---- spending stock ------------------------------------------------------------------------------------------------ */

/** Plain words for what is missing from `bag`, or null if `nation` holds all of it: "Needs 25K t of materials and 6K barrels of oil; we hold …". */
export function bagShort(nation: string, bag: Bag): string | null {
  const lack = STOCK_IDS.filter((id) => (bag[id] ?? 0) > stockOf(nation, id) + 1e-9);
  if (!lack.length) return null;
  const say = (ids: StockId[], f: (id: StockId) => number) => ids.map((id) => amountGoods(id, f(id))).join(' and ');
  return `Needs ${say(lack, (id) => bag[id]!)}; we hold ${say(lack, (id) => stockOf(nation, id))}`;
}

/** "25K t of materials, 6K barrels of oil": what a bag holds, in plain words. */
export const bagText = (bag: Bag): string => bagGoods(bag);

/** Take `bag` out of `nation`'s depot (what is not there is taken as far as it goes: call bagShort first). */
export const spendBag = (nation: string, bag: Bag, why: string): void => spendBags([[nation, bag]], why);
/** The same for many countries in one go: every write copies the list of all depots. */
export function spendBags(list: readonly (readonly [string, Bag])[], why: string): void {
  const out: Record<string, Depot> = {};
  for (const [nation, bag] of list) out[nation] = depotLess(nation, bag, why);
  useStockpiles.setState((s) => ({ stock: { ...s.stock, ...out } }));
}
function depotLess(nation: string, bag: Bag, why: string): Depot {
  if (nation === playerActor()) noteGoods(Object.fromEntries(Object.entries(bag).map(([k, v]) => [k, -v!])), why);
  const held = useStockpiles.getState().stock[nation];
  const cur: Depot = {};
  // a depot that has never been written keeps its ammunition as the flows give it (ammunition arrives as a nation's factories open; frozen at the first spend it would stay what it was that day)
  for (const id of STOCK_IDS) if (held?.[id] !== undefined || id !== 'AMMO' || bag[id]) cur[id] = stockOf(nation, id);
  for (const id of STOCK_IDS) if (bag[id]) cur[id] = Math.max(0, cur[id]! - bag[id]!);
  return cur;
}

/** Money, resources and turns to raise one unit of this type (and catalogue model). Money is Infinity where the nation has no such arm. */
export const recruitPrice = (nation: string, type: UnitType, model?: string): Price => { const b = model ? batteryBill(nation, model) : null; return { money: b?.money ?? priceOf(nation, type, model), bag: b?.bag ?? recipeOf(type), turns: turnsFor(nation, type, model) }; };

/* ---- the market, contracts and offers (docs/SPEC_MARKET.md) --------------------------------------------------------- */
export { priceCurve, needing, keepDeal, deals, cancelDeal, renewDeal, marketView, listingsFor, posts, post, reprice, withdraw, sellTo, askOf, canPost, buy, sellersOf, buyATurn, tradeReport } from '@/store/stockTrade';
export type { Post, Bid, Seller1, MarketRow, Listing, TradeReport } from '@/store/stockTrade';
