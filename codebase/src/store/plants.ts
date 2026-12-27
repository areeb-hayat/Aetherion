/**
 * Plants (A2, docs/SPEC_ARMS.md 4): a development that makes one design at a time, once a turn. Every line takes the design's money and goods for each one it makes; short of anything, it makes that much less and says so. Turning a
 * plant over to another design takes turns and money, and so does another line. It rests when we hold as many as it was told to keep. The AI's plants run by the same rules. Persisted ('aetherion-plants').
 */
import { whole, type Bits } from '@/sim/bits';
import { atHome } from '@/sim/homeChannel';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { batchOf, CARRIES_KIT, DESIGNS, designWord, isKit, isMissileId, KITS, MISSILE_IDS, MISSILES, pieces, PLANT_BY_CODE, PLANTS, START_MISSILES, INTERCEPTOR, STUDIED_AT, STUDY, unitOf, type MissileId, type PlantKind } from '@/config/armsDictionary';
import { TECH } from '@/config/dealsDictionary';
import { STOCKS, TURN_DAYS, type Bag, type StockId } from '@/config/stockpiles';
import { BUILDING_BY_CODE, INSTALLATION_KIND } from '@/config/buildings';
import { INSTALLATION_LABEL, RAISED_AT, type InstallationKind } from '@/config/installations';
import { modelByCode } from '@/config/models';
import { groundWhyNot } from '@/sim/buildings';
import { isCoastal } from '@/sim/infrastructure';
import { domainOfType, isActive, unitName, type Unit } from '@/sim/units';
import { baseFor, roomLeft, bestModel, crewOf, modelWhyNot } from '@/store/recruit';
import { TECHS } from '@/config/research';
import { forcesOf } from '@/sim/military';
import { N, STOCK_AT } from '@/sim/stockpiles';
import { stoppedBySiege } from '@/sim/siegeChannel';
import { unmetOf } from '@/sim/stockChannel';
import { atomFuel } from '@/sim/nuclearChannel';
import { gameDate, money } from '@/lib/format';
import { spendTreasury } from '@/engine/engineSingleton';
import { aiMoney, aiPay } from '@/store/aiTreasury';
import { sitesCoded, useBuildingStore, type Site } from '@/store/buildings';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { earnerOf, takenShare } from '@/store/zoneHold';
import { NUCLEAR } from '@/config/nuclear';
import { programmeStage } from '@/sim/nuclearChannel';
import { cannotStudy, inFactory, knows, learn, studyTurns, usefulness } from '@/store/research';
import { mayBuild, owedBy, partnersOn } from '@/store/dealState';
import { armyOf } from '@/store/dealItems';
import { CARRIERS } from '@/config/carriers';
import { UNIT_TYPES, type UnitType } from '@/config/units';
import { berthOf, closedSea, portCell } from '@/sim/naval';
import { hullOf } from '@/sim/seaways';
import { playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { addMissiles, openingRounds, roundsOf } from '@/store/warfare';
import { touchStockpiles } from '@/store/stockpiles';
import { provincesOf, useWorldStore } from '@/store/worldStore';

interface Line {
  design: string;
  /** Lines it has. An ammunition factory has none until it grows into a weapons factory. */
  level: number;
  /** gameHours a change of design, or a new line, is ready. */
  toolUntil?: number;
  growUntil?: number;
  /** Rest once we hold this many; absent = the opening stock. */
  keep?: number;
  /** Our missile factories work by order (owner, 2026-12-27: "I can make however many missiles in it"): so many, and how many of them are done. Absent = it goes on without end. */
  order?: { n: number; done: number };
  /** The unfinished part of the next one, 0..1. */
  part: number;
  /** The technology it is working out instead of making anything (config/armsDictionary STUDIED_AT). */
  study?: string;
  /** A missile factory at work on the nuclear warhead (store/atom), as long as there is a programme that needs one. */
  bomb?: boolean;
  /** Whose orders these are, where the factory works for somebody else than it was built for (captured, or its ground changed hands). */
  by?: string;
  /** What it was last short of, so the player is told once. */
  short?: string;
}
interface State {
  lines: Record<string, Line>;
  /** Finished pieces waiting to be recruited, by nation and design (missiles are in store/warfare). */
  made: Record<string, Record<string, number>>;
  /** Turns of work put into each technology, by nation: all its factories add to one sum, and stopping loses nothing. */
  studies: Record<string, Record<string, number>>;
  /** Weapons whose next step the player wants to be told of, with what was told last (store/pathFollow). A save from before it has none. */
  follow?: Record<string, string>;
  reset: () => void;
}
export const usePlants = create<State>()(
  persist((set) => ({ lines: {}, made: {}, studies: {}, reset: () => set({ lines: {}, made: {}, studies: {}, follow: {} }) }), { name: 'aetherion-plants', version: 1, storage: deferredStorage<Partial<State>>(), partialize: (s) => ({ lines: s.lines, made: s.made, studies: s.studies, follow: s.follow }) }),
);
export const resetPlants = () => usePlants.getState().reset();

const now = () => useSimStore.getState().gameHours;
const HOURS = TURN_DAYS * 24;
const kindOf = (s: Site): PlantKind | undefined => PLANT_BY_CODE.get(s.code);
/** What a new plant starts on: the plain one of its kind, or the best its owner may make. */
const first = (kind: PlantKind, nation: string): string =>
  kind === 'MISSILE' ? 'CRUISE' : kind === 'ARMS' ? 'ANTI_TANK' : kind === 'SHIP' ? bestModel(nation, 'FRIGATE')?.code ?? 'NAV-04' : kind === 'VEHICLE' ? bestModel(nation, 'ARMOURED')?.code ?? 'ARM-01' : bestModel(nation, 'FIGHTER')?.code ?? 'ATK-01';
const save = (id: string, next: Partial<Line>) => usePlants.setState((s) => ({ lines: { ...s.lines, [id]: { ...lineOf(id), ...next } } }));
/** An order: what it burns changes today, so the flows are worked out again. */
const put = (id: string, next: Partial<Line>) => { save(id, next); touchStockpiles(); };
/** Every site by its name, laid out again only when something was built or lost (the store hands out a new list then). */
let known: { of: unknown; by: Map<string, Site> } = { of: null, by: new Map() };
/** A factory as whoever holds it runs it: captured, it takes its orders from him and works for him. */
const views = new WeakMap<Site, Site>();
export function asRun(s: Site): Site {
  const who = earnerOf(s.pid, s.zone) || s.nation;
  if (who === s.nation) return s;
  let v = views.get(s);
  if (v?.nation !== who) views.set(s, (v = { ...s, nation: who }));
  return v;
}
/** What of a full turn it does for him: all of it at home, less where the people did not ask for him. */
const willing = (s: Site): number => takenShare(s.pid, s.nation);
const rawById = (id: string): Site | undefined => {
  const { sites } = useBuildingStore.getState();
  if (known.of !== sites) { known = { of: sites, by: new Map() }; for (const l of Object.values(sites)) for (const s of l) if (!known.by.has(s.id)) known.by.set(s.id, s); }
  return known.by.get(id);
};
const siteById = (id: string): Site | undefined => { const s = rawById(id); return s && asRun(s); };

/** What a plant is set to make. */
export function lineOf(id: string): Line {
  const s = usePlants.getState().lines[id], raw = rawById(id), site = raw && asRun(raw);
  if (s && (!site || (s.by ?? raw.nation) === site.nation)) return s;
  const kind = site && kindOf(site), by = site !== raw ? { by: site!.nation } : {};
  // a plant the campaign opened with rests until its owner asks for something; a missile factory he builds himself starts at once
  // ...and so does one that changed hands
  return { ...by, design: kind ? first(kind, site.nation) : '', level: s?.level ?? (kind === 'ARMS' ? 0 : 1), part: 0, ...(s ? { keep: 0 } : {}), ...(site?.seed && kind !== 'MISSILE' && kind !== 'ARMS' ? { keep: 0 } : {}), ...((site?.seed || s) && kind === 'MISSILE' ? { order: { n: 0, done: 0 } } : {}) };
}

/** The finished plants of one nation, or all. An ammunition factory counts once it has begun to grow into a weapons factory. */
export function plantsOf(nation?: string): Site[] {
  const t = now(), out: Site[] = [], { lines } = usePlants.getState();
  for (const kind of Object.values(PLANTS)) for (const raw of sitesCoded(kind.code)) { const s = asRun(raw); if (t >= s.doneAt && (nation === undefined || s.nation === nation) && (s.code !== PLANTS.ARMS.code || lines[s.id])) out.push(s); }
  return out.sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** Ships that fight, the school of every carrier crew. */
const warshipsOf = (nation: string): number => armyOf(nation).units.reduce((n, u) => n + (UNIT_TYPES[u.type].domain === 'naval' && u.type !== 'AUXILIARY' && isActive(u) ? 1 : 0), 0);
/** Why `nation` may not make a design, or null: research for a missile or a kit; for what becomes a unit, whatever keeps the unit's model from it (store/recruit). */
const makeWhyNot = (nation: string, design: string): string | null => {
  const d = DESIGNS[design];
  if (CARRIERS[design] && !mayBuild(nation, design)) {
    const need = CARRIERS[design].navy, have = warshipsOf(nation);
    if (have < need) return `Needs a trained navy: ${need} warships, and we have ${have}`;
  }
  if (unitOf(design)) return modelWhyNot(nation, modelByCode.get(design)!);
  return !d.tech || knows(nation, d.tech) ? null : `Needs research: ${TECHS.find((x) => x.id === d.tech)?.name ?? d.name}`;
};
export const mayMake = (nation: string, design: string): boolean => !!DESIGNS[design] && makeWhyNot(nation, design) === null;
/** Finished pieces of a design in store. */
export const madeOf = (nation: string, design: string): number => usePlants.getState().made[nation]?.[design] ?? 0;
export function addMade(nation: string, design: string, n: number): void {
  if (isMissileId(design) || design === INTERCEPTOR) addMissiles(nation, design === INTERCEPTOR ? 'interceptor' : design as MissileId, n);
  else usePlants.setState((s) => ({ made: { ...s.made, [nation]: { ...s.made[nation], [design]: Math.max(0, madeOf(nation, design) + n) } } }));
}
/** One unit's worth leaves the store. */
export const takeMade = (nation: string, design: string): void => addMade(nation, design, -batchOf(design)!.size);
export const heldOf = (nation: string, design: string): number => (design === INTERCEPTOR ? roundsOf(nation).interceptor : isMissileId(design) ? roundsOf(nation)[design] : madeOf(nation, design));
export const keepOf = (nation: string, l: Line): number => l.keep ?? batchOf(l.design)?.size ?? Math.max(START_MISSILES.keep, openingRounds(nation)[l.design as MissileId] ?? 0);

/** How many it works towards: what it keeps, and what is owed on orders (store/armsOrders). */
const goalOf = (nation: string, l: Line): number => keepOf(nation, l) + owedBy(nation, l.design);

/** Our own missile factories work through an order; everything else, and everybody else, works towards a store. */
const byOrder = (nation: string, l: Line): boolean => nation === playerActor() && DESIGNS[l.design]?.kind === 'MISSILE';
/** How many it still has to make: Infinity when it goes on without end. */
const toMake = (nation: string, l: Line): number => {
  const held = heldOf(nation, l.design);
  return byOrder(nation, l) ? Math.max(l.order ? l.order.n - l.order.done : Infinity, owedBy(nation, l.design) - held) : goalOf(nation, l) - held;
};

/** It works on the nuclear warhead: our programme has come to the missile (stage 3) or makes warheads (4, 5). */
const onBomb = (nation: string, l: Line): boolean => !!l.bomb && programmeStage.of(nation) >= 3;
/** Set a missile factory to the nuclear warhead, or back to its missiles. */
export function setBomb(id: string, on: boolean, nation = playerActor() ?? ''): Result {
  const s = siteById(id);
  if (!s || kindOf(s) !== 'MISSILE' || s.nation !== nation || now() < s.doneAt) return { ok: false, reason: 'Not a working missile factory of ours' };
  if (on && programmeStage.of(nation) < 3) return { ok: false, reason: 'Our nuclear power stations have to work the warhead out first' };
  put(id, { bomb: on || undefined, ...(on ? { study: undefined } : {}) });
  return { ok: true };
}

/** What keeps a factory from any work at all, or null. */
export function stopped(s: Site): string | null {
  if (useBuildingStore.getState().hurt[s.id]) return 'It has been hit and stands still until it is repaired.';
  if (earnerOf(s.pid, s.zone) !== s.nation) return 'The enemy holds it.';
  return stoppedBySiege(s.pid, s.zone) ? 'The siege has stopped it.' : null;
}
/** A whole unit's worth of this stands finished, and no base of the right kind has room for it: it stays at the factory, and the factory can make no more. */
export const noHome = (nation: string, design: string): boolean => { const u = unitOf(design); return !!u && madeOf(nation, design) - owedBy(nation, design) >= u.size && baseFor(nation, modelByCode.get(design)!.type) === undefined; };
const homeWord = (design: string) => INSTALLATION_LABEL[RAISED_AT[domainOfType(modelByCode.get(design)!.type)]].toLowerCase();
const noHomeSays = (design: string) => `What it made waits here: no ${homeWord(design)} of ours has room. It can make no more until they have a home, but it can work on something new.`;

/** Why a plant is not making anything today, or null. */
function idle(s: Site): string | null {
  const l = lineOf(s.id), t = now();
  if (l.level === 0) return 'It makes ammunition only.';
  const halt = stopped(s);
  if (halt) return halt;
  if (l.study) return 'It makes nothing while its engineers work on something new.';
  if (onBomb(s.nation, l)) return 'It makes no missiles while it works on the nuclear warhead.';
  if (l.toolUntil !== undefined && t < l.toolUntil) return `Being set up for the new design: ${turns(l.toolUntil)}.`;
  if (byOrder(s.nation, l)) return toMake(s.nation, l) > 0 ? null : l.order!.n ? `It rests: all ${l.order!.n} are made. Order more.` : 'It rests: nobody has asked it for any.';
  if (heldOf(s.nation, l.design) >= goalOf(s.nation, l)) {
    const b = batchOf(l.design), waits = b && madeOf(s.nation, l.design) >= b.size;
    if (waits && s.nation === playerActor() && noHome(s.nation, l.design)) return noHomeSays(l.design);
    return waits ? (isKit(l.design) ? 'It rests: enough for a brigade waits in store.' : b.size === 1 ? 'It rests: a finished ship waits for its crew.' : `It rests: a ${b.word} waits to be recruited.`) : keepOf(s.nation, l) ? 'It rests: we hold as many as we want.' : 'It rests: nobody has asked it for any.';
  }
  return noHome(s.nation, l.design) ? noHomeSays(l.design) : null;
}
const turns = (until: number) => { const n = Math.max(1, Math.ceil((until - now()) / HOURS)); return `${n} turn${n === 1 ? '' : 's'}`; };

/** Goods the plants at work take a turn, by nation: into the flows, so a shortage is seen, bought for and shared out like any other (store/stockpiles). */
export function plantBurn(): Map<string, Float64Array> {
  const out = new Map<string, Float64Array>();
  for (const s of plantsOf()) {
    const l = lineOf(s.id), d = DESIGNS[l.design], bill = l.study && !stopped(s) ? studyBill(l.study) : null;
    const bomb = onBomb(s.nation, l) && !stopped(s);
    if (!bill && !bomb && idle(s)) continue;
    let row = out.get(s.nation);
    if (!row) out.set(s.nation, (row = new Float64Array(N)));
    if (bomb) { for (const [r, v] of Object.entries(NUCLEAR.warhead.needs)) row[STOCK_AT[r]] += (v * NUCLEAR.arsenalGrowthPerYear * TURN_DAYS) / 360; continue; }
    for (const [r, v] of Object.entries(bill ? bill.bag : d.needs)) row[STOCK_AT[r]] += v! * (bill ? studySpeed(s.nation, l.study!) : d.perTurn * l.level) * willing(s);
  }
  for (const [n, t] of atomFuel.list()) { let row = out.get(n); if (!row) out.set(n, (row = new Float64Array(N))); row[STOCK_AT.URANIUM] += t; }
  return out;
}

/** The good this work is shortest of, and how much of a full turn is left. */
function shortage(nation: string, needs: Bag): { share: number; of?: string } {
  let worst = 0, of: string | undefined;
  for (const r of Object.keys(needs) as StockId[]) { const m = unmetOf(nation, r); if (m > worst + 1e-9) { worst = m; of = STOCKS[r].label.toLowerCase(); } }
  return { share: 1 - worst, of };
}

const tell = (severity: 'INFO' | 'MEDIUM', headline: string, detail: string) =>
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'MILITARY', kind: 'works', severity, headline, detail, quiet: severity === 'INFO' });
const at = (s: Site) => useWorldStore.getState().provinces.get(s.pid)?.name ?? 'one of our provinces';

/** What the plants of `nation` should cost next turn: the same sum tickPlants will pay, with the designs and orders as they stand. */
export function nextPlantMoney(nation: string): number {
  const end = now() + HOURS;
  let sum = 0;
  for (const s of plantsOf(nation)) {
    const l = lineOf(s.id), set = l.toolUntil !== undefined && l.toolUntil <= end; // set up in time to start this week
    if (l.study && !stopped(s)) { sum += willing(s) * studyBill(l.study).money * shortage(nation, studyBill(l.study).bag).share; continue; }
    if (l.level === 0 || l.study || (!set && idle(s)) || (set && (useBuildingStore.getState().hurt[s.id] || earnerOf(s.pid, s.zone) !== s.nation || stoppedBySiege(s.pid, s.zone)))) continue;
    const d = DESIGNS[l.design], full = d.perTurn * l.level * shortage(nation, d.needs).share * atHome(nation).arms * willing(s);
    sum += Math.max(0, Math.min(full, toMake(nation, l) - l.part)) * d.cost;
  }
  return sum;
}

/** One turn's work of every plant (store/stockpiles, once the turn's goods have been shared out). */
export const tickPlants = (count = 1): void => whole(plantsTurn(count));
/** The factories' turn in small bites. */
export function* plantsTurn(count = 1): Bits {
  const me = playerActor(), t = now();
  let seen = 0;
  for (const s of plantsOf()) {
    if (++seen % 40 === 0) yield;
    let l = lineOf(s.id);
    if (!usePlants.getState().lines[s.id]) save(s.id, l); // from here on it is what its owner makes of it, whatever is learnt later
    if (l.growUntil !== undefined && t >= l.growUntil) { l = { ...l, level: l.level + 1, growUntil: undefined }; save(s.id, l); if (s.nation === me) tell('INFO', s.code === PLANTS.ARMS.code && l.level === 1 ? `The ammunition factory in ${at(s)} is a weapons factory now` : `The factory in ${at(s)} has a new line`, l.level === 1 ? `It makes ${DESIGNS[l.design].name.toLowerCase()} beside its ammunition.` : `It works on ${l.level} lines now.`); }
    if (l.toolUntil !== undefined && t >= l.toolUntil) { l = { ...l, toolUntil: undefined }; save(s.id, l); if (s.nation === me) tell('INFO', `The factory in ${at(s)} is ready`, `It starts on the ${DESIGNS[l.design].name.toLowerCase()}.`); }
    if (s.nation !== me && isMissileId(l.design)) aiDesign(s, l);
    if (l.study && s.nation !== me && heldOf(s.nation, l.design) < goalOf(s.nation, l) && !noHome(s.nation, l.design)) { l = { ...l, study: undefined }; save(s.id, l); } // what is wanted now comes first; the work done so far is kept
    if (l.study) { studyTurn(s, l, count); continue; }
    if (onBomb(s.nation, l)) continue;
    if (idle(s)) { if (s.nation !== me) aiStudy(s, l); continue; }
    const d = DESIGNS[l.design], { share, of } = shortage(s.nation, d.needs);
    const full = d.perTurn * l.level * share * count * atHome(s.nation).arms * willing(s), left = toMake(s.nation, l) - l.part;
    const purse = s.nation === me ? useSimStore.getState().treasury : aiMoney(s.nation), cost = d.cost, can = Math.max(0, purse / cost);
    // what it does this turn, a whole piece or part of one, is paid for this turn
    let work = Math.max(0, Math.min(full, left));
    const short = can < work - 1e-9 ? 'money' : share < 0.99 ? of : undefined;
    work = Math.min(work, can);
    if (work > 0) { if (s.nation === me) spendTreasury(work * cost, 'plants'); else if (!aiPay(s.nation, work * cost)) work = 0; }
    const n = Math.floor(l.part + work + 1e-6), part = Math.max(0, l.part + work - n);
    if (n > 0) {
      const size = batchOf(l.design)?.size, had = heldOf(s.nation, l.design) - owedBy(s.nation, l.design); // what is owed is not ours to recruit
      addMade(s.nation, l.design, n);
      if (s.nation === me && size && Math.floor((had + n) / size) > Math.floor(had / size)) tellMade(l.design);
    }
    const order = l.order && byOrder(s.nation, l) ? { ...l.order, done: Math.min(l.order.n, l.order.done + n) } : l.order;
    save(s.id, { part, short, order });
    if (s.nation === me && order && l.order && order.n > 0 && order.done >= order.n && l.order.done < order.n) tell('MEDIUM', `${pieces(order.n, l.design)} made in ${at(s)}`, `The whole order is done, and we hold ${heldOf(s.nation, l.design)} of them now. The factory rests until you order more.`);
    if (s.nation === me && short && short !== l.short) tell('MEDIUM', `The factory in ${at(s)} is short of ${short}`, short === 'money' ? 'The treasury cannot pay for a full turn\'s work.' : `It makes ${Math.round(share * 100)}% of a full turn's work. Buy ${short} or make more.`);
  }
}

/* ---- working something new out in a factory (owner, 2026-12-24) ---------------------------------------------------------- */

const techBy = new Map(TECHS.map((t) => [t.id, t]));
const techKind = (design: string) => DESIGNS[design].tech ?? modelByCode.get(design)?.tech;
/** What one turn of this work takes in one factory: money, and the goods of the prototypes. */
export function studyBill(tech: string): { turns: number; money: number; bag: Bag } {
  const x = techBy.get(tech)!, turns = studyTurns(x), first = Object.keys(DESIGNS).find((d) => techKind(d) === tech), bag: Bag = {};
  if (first) for (const [r, v] of Object.entries(DESIGNS[first].needs)) bag[r as StockId] = (v! * STUDY.prototypes[STUDIED_AT[tech]]) / turns;
  return { turns, money: (x.cost * STUDY.point) / turns, bag };
}
export const workedOn = (nation: string, tech: string): number => usePlants.getState().studies[nation]?.[tech] ?? 0;
const onIt = (nation: string, tech: string): Site[] => plantsOf(nation).filter((s) => lineOf(s.id).study === tech);
export const hasPlant = (nation: string, kind: PlantKind): boolean => plantsOf(nation).some((s) => kindOf(s) === kind && lineOf(s.id).level > 0);
/** The player works at full speed; the others as fast as their defence budget lets them. */
const studySpeed = (nation: string, tech: string, use = 1): number => (nation === playerActor() ? 1 : Math.min(1, ((forcesOf(nation).budget / 52) * STUDY.purse * use) / (studyBill(tech).money)));
inFactory.of = (nation, id) => { const at = onIt(nation, id)[0], x = techBy.get(id); return { done: x ? Math.min(1, workedOn(nation, id) / studyTurns(x)) : 0, at: at ? useWorldStore.getState().provinces.get(at.pid)?.name ?? '' : null }; };

/** One turn of it: paid for, and added to what all the nation's factories (and those of whoever works on it with us) have done. */
function studyTurn(s: Site, l: Line, count: number): void {
  const id = l.study!, me = playerActor(), bill = studyBill(id);
  if (knows(s.nation, id)) { save(s.id, { study: undefined }); return; }
  if (stopped(s)) return;
  const { share, of } = shortage(s.nation, bill.bag), cost = bill.money, can = Math.max(0, (s.nation === me ? useSimStore.getState().treasury : aiMoney(s.nation)) / cost);
  let work = count * share * studySpeed(s.nation, id) * willing(s);
  const short = can < work - 1e-9 ? 'money' : share < 0.99 ? of : undefined;
  work = Math.min(work, can);
  if (work > 0) { if (s.nation === me) spendTreasury(work * cost, 'plants'); else if (!aiPay(s.nation, work * cost)) work = 0; }
  for (const [n, w] of [[s.nation, work], ...partnersOn(s.nation, id).map((p) => [p, work * TECH.joint] as const)] as const)
    usePlants.setState((st) => ({ studies: { ...st.studies, [n]: { ...st.studies[n], [id]: (st.studies[n]?.[id] ?? 0) + w } } }));
  if (short !== l.short) save(s.id, { short });
  if (s.nation === me && short && short !== l.short) tell('MEDIUM', `The engineers in ${at(s)} are short of ${short}`, short === 'money' ? 'The treasury cannot pay for a full turn of their work.' : `They do ${Math.round(share * 100)}% of a full turn's work. Buy ${short} or make more.`);
  if (workedOn(s.nation, id) >= bill.turns - 1e-6) finishStudy(s.nation, id);
}
function finishStudy(nation: string, id: string): void {
  const x = techBy.get(id)!, where = onIt(nation, id);
  learn(nation, id);
  usePlants.setState((st) => { const mine = { ...st.studies[nation] }, lines = { ...st.lines }; delete mine[id]; for (const s of where) lines[s.id] = { ...lineOf(s.id), study: undefined, short: undefined }; return { lines, studies: { ...st.studies, [nation]: mine } }; });
  if (nation === playerActor()) tell('MEDIUM', `We have worked it out: ${x.name.toLowerCase()}`, `${x.says} Every ${BUILDING_BY_CODE.get(PLANTS[STUDIED_AT[id]].code)!.name.toLowerCase()} of ours can use it now.`);
}
export function studyWhyNot(site: Site, tech: string): string | null {
  if (STUDIED_AT[tech] !== kindOf(site)) return 'Another kind of factory works on that';
  if (lineOf(site.id).level === 0) return 'It makes ammunition only: grow it into a weapons factory first';
  return cannotStudy(site.nation, tech);
}
/** Set a factory to work on something new. It makes nothing meanwhile; another of ours can go on making. */
export function setStudy(id: string, tech: string | null, nation = playerActor() ?? ''): Result {
  const s = siteById(id);
  if (!s || !kindOf(s) || s.nation !== nation || now() < s.doneAt) return { ok: false, reason: 'Not a working factory of ours' };
  const why = tech === null ? null : studyWhyNot(s, tech);
  if (why) return { ok: false, reason: why };
  put(id, { study: tech ?? undefined, short: undefined, bomb: undefined });
  return { ok: true };
}
/** The factory that can best be spared for it: one that rests, else the first. */
export function studyInFactory(tech: string, nation = playerActor() ?? ''): Result & { where?: string } {
  const kind = STUDIED_AT[tech], mine = plantsOf(nation).filter((s) => kindOf(s) === kind && !stopped(s) && !lineOf(s.id).study && lineOf(s.id).level > 0);
  const s = mine.find((x) => idle(x)) ?? mine[0], name = kind && BUILDING_BY_CODE.get(PLANTS[kind].code)!.name.toLowerCase();
  if (!s) return { ok: false, reason: hasPlant(nation, kind) ? `Every ${name} of ours is busy with something new or stands still` : kind === 'ARMS' ? 'Grow an ammunition factory into a weapons factory first' : `Build ${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name} first` };
  return { ...setStudy(s.id, tech, nation), where: at(s) };
}
/** A factory of the others that rests works on what is most use to them for its price, if their defence budget carries it. */
function aiStudy(s: Site, l: Line): void {
  const kind = kindOf(s)!;
  if (l.study || l.level === 0 || stopped(s) || (l.toolUntil !== undefined && now() < l.toolUntil)) return;
  const can = TECHS.filter((x) => STUDIED_AT[x.id] === kind && !knows(s.nation, x.id) && studySpeed(s.nation, x.id, 2.5) >= STUDY.slowest && !onIt(s.nation, x.id).length && cannotStudy(s.nation, x.id) === null);
  if (!can.length) return;
  const use = usefulness(s.nation), best = can.filter((x) => studySpeed(s.nation, x.id, use(x)) >= STUDY.slowest).sort((a, b) => a.cost / use(a) - b.cost / use(b) || (a.id < b.id ? -1 : 1))[0];
  if (best) save(s.id, { study: best.id });
}

/** The AI turns a resting plant over to the type it is shortest of. */
function aiDesign(s: Site, l: Line): void {
  if (l.toolUntil !== undefined || heldOf(s.nation, l.design) < goalOf(s.nation, l)) return;
  const full = openingRounds(s.nation), held = roundsOf(s.nation), want = (id: MissileId) => Math.max(full[id], full[MISSILES[id].as === 'CRUISE' ? 'CRUISE' : 'SRBM'] > 0 ? START_MISSILES.keep : 0);
  const next = MISSILE_IDS.filter((id) => id !== l.design && want(id) > 0 && mayMake(s.nation, id) && held[id] < want(id) * 0.8).sort((a, b) => held[a] / want(a) - held[b] / want(b))[0];
  if (next) setDesign(s.id, next, s.nation);
}

/** The AI wants a unit of this design and has none in store: a plant of the right kind that rests on something else turns over to it. `own`: for itself, and not for an order it owes. */
export function wantMade(nation: string, design: string, own = true): void {
  const kind = DESIGNS[design]?.kind, mine = plantsOf(nation).filter((s) => kindOf(s) === kind);
  const on = mine.filter((s) => lineOf(s.id).design === design);
  if (on.length) { if (own && on.every((s) => keepOf(nation, lineOf(s.id)) < (batchOf(design)?.size ?? 0))) put(on[0].id, { keep: undefined }); return; }
  // its ammunition factory grows into a weapons factory when it needs one
  if (own && kind === 'ARMS' && !mine.length) { const f = sitesCoded(PLANTS.ARMS.code).map(asRun).filter((s) => s.nation === nation && now() >= s.doneAt).sort((a, b) => (a.id < b.id ? -1 : 1))[0]; if (f && addLine(f.id, nation).ok) save(f.id, { design }); return; }
  const free = mine.find((s) => { const l = lineOf(s.id); return l.toolUntil === undefined && (heldOf(nation, l.design) >= goalOf(nation, l) || (!owedBy(nation, l.design) && !!unitOf(design) && modelByCode.get(l.design)?.type === modelByCode.get(design)?.type)); });
  if (free) setDesign(free.id, design, nation);
}

/* ---- recruiting what was made: one button ------------------------------------------------------------------------------ */

export const MADE_NOTICE = 'made:';
/** "Eighteen are ready": it stays on the desk until they are recruited (features/notifications/noticeChoices has the button). */
export function tellMade(design: string, from?: string): void {
  const me = playerActor(), unit = batchOf(design);
  if (!me || !unit) return;
  const n = Math.floor((madeOf(me, design) - owedBy(me, design)) / unit.size), what = isKit(design) ? DESIGNS[design].name.toLowerCase() : designWord(unit.size === 1 ? n : 2, design), kit = isKit(design), held = pieces(madeOf(me, design), design);
  if (n > 0) useNotificationStore.getState().push({
    id: `${MADE_NOTICE}${design}`, gameDate: gameDate(now()), category: 'MILITARY', kind: 'made', severity: 'MEDIUM',
    headline: `${what[0].toUpperCase()}${what.slice(1)} ${from ? `from ${from}` : 'built'}: ${kit ? `enough for ${n === 1 ? 'a brigade' : `${n} brigades`}` : `${n === 1 ? `a ${unit.word}` : `${n} ${unit.word}s`} can be recruited`}`,
    detail: kit ? `${held} stand ready.` : `${held} stand${unit.size === 1 && n === 1 ? 's' : ''} ready. Our crews need ${unit.turns} turns with them.`,
  });
}
/** The designs of ours with a unit's worth in store. */
export const readyMade = (nation: string): string[] => Object.keys(usePlants.getState().made[nation] ?? {}).filter((d) => madeOf(nation, d) >= (batchOf(d)?.size ?? Infinity));
/** Whether a unit can take this kit: infantry of any kind, standing, that has neither it nor a better one of its sort. */
export const kitWhyNot = (u: Unit, design: string): string | null =>
  !CARRIES_KIT.includes(u.type) ? 'Only the infantry carries these' : !isActive(u) ? 'It is still forming' : u.kit?.some((k) => k === design || KITS[k]?.over === design) ? 'It has them already' : null;
/** The brigade that gets it when nobody says which: the strongest without it. */
const kitTaker = (nation: string, design: string): Unit | undefined => useUnitStore.getState().units.filter((u) => u.nation === nation && !kitWhyNot(u, design)).sort((a, b) => b.strength - a.strength || (a.id < b.id ? -1 : 1))[0];
/** One brigade's worth goes from the store to a brigade. */
export function giveKit(design: string, id?: string, nation = playerActor() ?? ''): Result {
  const u = id ? useUnitStore.getState().units.find((x) => x.id === id && x.nation === nation) : kitTaker(nation, design), batch = batchOf(design);
  if (!isKit(design) || !batch) return { ok: false, reason: 'Nobody makes that' };
  if (madeOf(nation, design) < batch.size) return { ok: false, reason: `A brigade takes ${pieces(batch.size, design)}: make or buy more` };
  if (!u) return { ok: false, reason: 'Every brigade of ours has them' };
  const why = kitWhyNot(u, design);
  if (why) return { ok: false, reason: why };
  takeMade(nation, design);
  useUnitStore.setState((s) => ({ units: s.units.map((x) => (x.id === u.id ? { ...x, kit: [...(x.kit ?? []).filter((k) => k !== KITS[design].over), design] } : x)), rev: s.rev + 1 }));
  return { ok: true, reason: unitName(u) };
}
/** What a unit could take out of our store today. */
export const kitsFor = (u: Unit): string[] => readyMade(u.nation).filter((d) => isKit(d) && !kitWhyNot(u, d));

/** Where a unit of this design would go: a base of the right kind with room; else where one could be built. */
export function homeFor(design: string): { base?: number; build?: number; kind: InstallationKind } {
  const me = playerActor() ?? '', kind = RAISED_AT[domainOfType(modelByCode.get(design)!.type)], base = baseFor(me, modelByCode.get(design)!.type);
  if (base !== undefined) return { base, kind };
  const w = useWorldStore.getState().provinces, u = useUnitStore.getState(), has = new Set(u.installations.filter((i) => i.kind === kind).map((i) => i.province));
  const build = provincesOf(me).filter((p) => !has.has(p) && u.building[p] === undefined && controllerOf(p) === me && (kind !== 'NAVAL_YARD' || isCoastal(w.get(p)!)) && !groundWhyNot(INSTALLATION_KIND[kind], w.get(p)!))
    .sort((a, b) => w.get(b)!.data.population - w.get(a)!.data.population || a - b)[0];
  return { build, kind };
}
/** Every base of ours that can be the home of a unit of this design today, with its free places: the player chooses. */
export function homesFor(design: string): { pid: number; name: string; free: number; run: () => Result }[] {
  const me = playerActor() ?? '', x = modelByCode.get(design);
  if (!unitOf(design) || !x || !roomLeft(me, x.type)) return [];
  const u = useUnitStore.getState(), kind = RAISED_AT[domainOfType(x.type)];
  return u.installations.filter((i) => i.nation === me && i.kind === kind && !i.lease && controllerOf(i.province) === me).map((i) => ({ i, free: u.capacity(i) - u.occupancy(i) })).filter((r) => r.free > 0).sort((a, b) => b.free - a.free || a.i.province - b.i.province)
    .map(({ i, free }) => ({ pid: i.province, name: useWorldStore.getState().provinces.get(i.province)?.name ?? '', free, run: () => { const r = useUnitStore.getState().raise(x.type, i.province, design); if (r.ok) tellMade(design); return r; } }));
}
/** The one button for what was made: recruit a unit at the first base with room, or build the base it needs. Null when no unit's worth is in store. */
export function madeButton(design: string): { label: string; hint: string; run: () => string } | null {
  if (isKit(design)) {
    const own = playerActor() ?? '', u = madeOf(own, design) >= batchOf(design)!.size ? kitTaker(own, design) : undefined;
    return u ? { label: batchOf(design)!.ask, hint: `${unitName(u)} is the strongest without them`, run: () => { const r = giveKit(design, u.id); if (r.ok) tellMade(design); return r.ok ? `${unitName(u)} has them` : r.reason ?? 'Not possible'; } } : null;
  }
  const me = playerActor() ?? '', unit = unitOf(design), x = modelByCode.get(design);
  if (!unit || !x || madeOf(me, design) < unit.size) return null;
  const at = homeFor(design), name = (p: number) => useWorldStore.getState().provinces.get(p)?.name ?? '', base = INSTALLATION_LABEL[at.kind].toLowerCase(), u = useUnitStore.getState();
  const rising = Object.keys(u.building).map(Number).find((p) => u.makes[p] === at.kind && controllerOf(p) === me);
  const crew = crewOf(me, design).money;
  if (at.base !== undefined) return { label: unit.ask, hint: `At the ${base} in ${name(at.base)}${crew > 0 ? `. Its soldiers and trucks cost ${money(crew)}` : ''}`, run: () => { const r = u.raise(x.type, at.base!, design); if (r.ok) tellMade(design); return r.ok ? 'It is forming' : r.reason ?? 'Not possible'; } };
  if (at.build === undefined) return null;
  return { label: `Build ${/^[aeiou]/.test(base) ? 'an' : 'a'} ${base}`, hint: `${rising === undefined ? 'Every one we have is full' : `One goes up in ${name(rising)} already`}. A new one in ${name(at.build)} costs ${money(u.baseCost(at.build, at.kind))}`, run: () => { const r = u.buildBase(at.build!, at.kind); return r.ok ? `Going up in ${name(at.build!)}` : r.reason ?? 'Not possible'; } };
}

/* ---- orders ---------------------------------------------------------------------------------------------------------- */

type Result = { ok: boolean; reason?: string };
const pay = (nation: string, cost: number): boolean => {
  if (nation !== playerActor()) return aiPay(nation, cost);
  if (useSimStore.getState().treasury < cost) return false;
  spendTreasury(cost, 'plants');
  return true;
};

/** Why a ship cannot be built at a place, or null: it must fit the river it lies on, and in a sea with no way out nothing bigger than a frigate is built. */
export function canBuildShipAt(type: UnitType, pid: number, model?: string): string | null {
  const berth = berthOf(pid, { type, model }), closed = closedSea(pid);
  if (closed && hullOf({ type, model }) !== 'river') return 'This sea has no way out to the ocean: nothing bigger than a frigate is built here';
  return berth === null && portCell(pid) !== null ? 'Too big for this river: build it on the open sea' : null;
}
export function designWhyNot(site: Site, design: string): string | null {
  const d = DESIGNS[design];
  if (!d || d.kind !== kindOf(site)) return 'This plant cannot make that';
  const slips = CARRIERS[design]?.yard ?? 1;
  if (slips > lineOf(site.id).level) return 'Needs a large shipyard: add a line to this one first';
  if (d.kind === 'SHIP') { const why = canBuildShipAt(modelByCode.get(design)!.type, site.pid, design); if (why) return why; }
  return makeWhyNot(site.nation, design);
}
export function setDesign(id: string, design: string, nation = playerActor() ?? ''): Result {
  const s = siteById(id), kind = s && kindOf(s);
  if (!s || !kind || s.nation !== nation || now() < s.doneAt) return { ok: false, reason: 'Not a working factory of ours' };
  const l = lineOf(id), why = designWhyNot(s, design);
  if (l.design === design) { if (l.study) put(id, { study: undefined, short: undefined }); return { ok: true }; }
  if (why) return { ok: false, reason: why };
  const { tool } = PLANTS[kind];
  if (!pay(nation, tool.cost)) return { ok: false, reason: `Setting it up costs ${money(tool.cost)}` };
  put(id, { design, part: 0, keep: undefined, order: l.order ? { n: l.order.n - l.order.done, done: 0 } : undefined, short: undefined, study: undefined, toolUntil: now() + tool.turns * HOURS });
  return { ok: true };
}
export const growCost = (s: Site): number => { const k = kindOf(s); return k ? BUILDING_BY_CODE.get(s.code)!.cost * PLANTS[k].grow.share : 0; };
export function addLine(id: string, nation = playerActor() ?? ''): Result {
  const s = siteById(id), kind = s && kindOf(s);
  if (!s || !kind || s.nation !== nation || now() < s.doneAt) return { ok: false, reason: 'Not a working factory of ours' };
  const l = lineOf(id), p = PLANTS[kind];
  if (l.growUntil !== undefined) return { ok: false, reason: 'A new line is being built already' };
  if (l.level >= p.most) return { ok: false, reason: `A factory has at most ${p.most} lines` };
  if (!pay(nation, growCost(s))) return { ok: false, reason: `A new line costs ${money(growCost(s))}` };
  put(id, { growUntil: now() + p.grow.turns * HOURS });
  return { ok: true };
}
/** Order `n` more missiles of what it makes, on top of what is still to do; null: go on without end; 0: stop. */
export function orderMissiles(id: string, n: number | null): void {
  const l = lineOf(id), left = l.order ? l.order.n - l.order.done : 0;
  put(id, { order: n === null ? undefined : n === 0 ? { n: 0, done: 0 } : left > 0 ? { n: l.order!.n + n, done: l.order!.done } : { n, done: 0 } });
}
export const setKeep = (id: string, keep: number | undefined): void => put(id, { keep });

/** A plant for its card: what it makes, how many a turn, what each takes, and what holds it up. */
export function plantView(id: string) {
  const s = siteById(id), kind = s && kindOf(s);
  if (!s || !kind || now() < s.doneAt) return null;
  const l = lineOf(id), d = DESIGNS[l.design], why = idle(s), { share, of } = shortage(s.nation, l.study ? studyBill(l.study).bag : d.needs), full = d.perTurn * l.level * atHome(s.nation).arms * willing(s);
  const mine = l.study ? studyBill(l.study) : null, bagRows = (b: Bag) => (Object.entries(b) as [StockId, number][]).map(([r, v]) => ({ id: r, label: STOCKS[r].label, perTurn: v }));
  /** Turns until it is set up for a new design: it makes the first ones in the last of them. */
  const setting = l.toolUntil !== undefined && l.toolUntil > now() ? Math.ceil((l.toolUntil - now()) / HOURS - 1e-6) : 0;
  const turnsLeft = (t: string, by: number) => Math.max(1, Math.ceil((studyBill(t).turns - workedOn(s.nation, t)) / Math.max(1, by) - 1e-6));
  return {
    /** The nuclear warhead: null for a factory that cannot have to do with it. */
    bomb: kind === 'MISSILE' && programmeStage.of(s.nation) >= 3 ? { on: onBomb(s.nation, l), made: programmeStage.of(s.nation) >= 4 } : null,
    /** What its engineers work on, and what they could. */
    study: mine && l.study ? { name: techBy.get(l.study)!.name, done: Math.min(1, workedOn(s.nation, l.study) / mine.turns), left: turnsLeft(l.study, onIt(s.nation, l.study).length), others: onIt(s.nation, l.study).length - 1, cost: mine.money, uses: bagRows(mine.bag) } : null,
    studies: TECHS.filter((x) => STUDIED_AT[x.id] === kind && !knows(s.nation, x.id) && x.id !== l.study).map((x) => ({ id: x.id, name: x.name, says: x.says, why: studyWhyNot(s, x.id), left: turnsLeft(x.id, onIt(s.nation, x.id).length + 1), cost: studyBill(x.id).money })),
    homes: homesFor(l.design), waiting: unitOf(l.design) ? Math.floor((madeOf(s.nation, l.design) - owedBy(s.nation, l.design)) / unitOf(l.design)!.size) : 0,
    kind, design: l.design, name: l.level ? d.name : 'Ammunition', level: l.level, most: PLANTS[kind].most, held: heldOf(s.nation, l.design), keep: keepOf(s.nation, l), owed: owedBy(s.nation, l.design), perTurn: why ? 0 : full * share, full,
    cost: d.cost * full, each: d.cost, unit: batchOf(l.design), uses: (Object.entries(d.needs) as [StockId, number][]).map(([r, v]) => ({ id: r, label: STOCKS[r].label, perTurn: v * full })),
    /** A missile factory of ours: its order, how much of the next one is done, and the turns the rest take. */
    order: byOrder(s.nation, l) ? { n: l.order?.n ?? null, done: l.order?.done ?? 0, turns: l.order && (!why || setting > 0) && full * share > 0 ? Math.max(0, setting - 1) + Math.max(1, Math.ceil((toMake(s.nation, l) - l.part) / (full * share) - 1e-6)) : null } : null,
    says: why ?? (l.short === 'money' ? 'The treasury cannot pay for a full turn\'s work.' : share < 0.99 ? `Short of ${of}: it makes ${Math.round(share * 100)}% of a full turn's work.` : 'At work.'),
    growing: l.growUntil !== undefined ? turns(l.growUntil) : null, growCost: growCost(s), tool: PLANTS[kind].tool,
    designs: Object.keys(DESIGNS).filter((x) => DESIGNS[x].kind === kind).map((x) => ({ id: x, name: DESIGNS[x].name, why: designWhyNot(s, x), perTurn: DESIGNS[x].perTurn * l.level, cost: DESIGNS[x].cost, held: heldOf(s.nation, x) })),
  };
}
