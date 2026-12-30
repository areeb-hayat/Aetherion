/**
 * Plants (A2, docs/SPEC_ARMS.md 4; docs/SPEC_CLEAR_PLAY.md 8): a development that makes one design at a time, a whole unit or a salvo of it, or works one out. The bar of what it left half done is kept. Every line takes the design's money and goods for each one it makes; what it cannot pay in full it does not do: it pauses and says so (store/works). Turning a
 * plant over to another design takes turns and money, and so does another line. It rests when we hold as many as it was told to keep. The AI's plants run by the same rules. Persisted ('aetherion-plants').
 */
import { work as does } from '@/sim/buildingChannel';
import { lentDesk } from '@/store/lentDesk';
import { whole } from '@/sim/bits';
import { poweredShare, powerSays } from '@/sim/powerChannel';
import { atHome } from '@/sim/homeChannel';
import { oreOf } from '@/sim/oreChannel';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { signOfDesign } from '@/config/signs';
import { batchOf, CARRIES_KIT, loadOf, DESIGNS, designWord, isKit, isMissileId, KITS, MISSILE_IDS, MISSILES, pieces, PLANT_BY_CODE, PLANTS, START_MISSILES, INTERCEPTOR, STUDIED_AT, STUDY, unitOf, type MissileId, type PlantKind } from '@/config/armsDictionary';
import { TECH } from '@/config/dealsDictionary';
import { STOCKS, TURN_DAYS, type Bag, type StockId } from '@/config/stockpiles';
import { BUILDING_BY_CODE, INSTALLATION_KIND } from '@/config/buildings';
import { INSTALLATION_LABEL, RAISED_AT, type InstallationKind } from '@/config/installations';
import { modelByCode } from '@/config/models';
import { groundWhyNot } from '@/sim/buildings';
import { isCoastal } from '@/sim/infrastructure';
import { domainOfType, isActive, unitName, type Unit } from '@/sim/units';
import { baseFor, bestModel, modelWhyNot } from '@/store/recruit';
import { TECHS } from '@/config/research';
import { forcesOf } from '@/sim/military';
import { N, STOCK_AT } from '@/sim/stockpiles';
import { stoppedBySiege } from '@/sim/siegeChannel';
import { factoryBills, jobKinds, type Due } from '@/sim/worksChannel';
import { atomFuel } from '@/sim/nuclearChannel';
import { gameDate, money } from '@/lib/format';
import { forget, forgetWait, pausedSays, startWork, waitsOn, worksTurn } from '@/store/works';
import { sitesCoded, useBuildingStore, type Site } from '@/store/buildings';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { earnerOf, takenShare } from '@/store/zoneHold';
import { NUCLEAR } from '@/config/nuclear';
import { programmeStage } from '@/sim/nuclearChannel';
import { cannotStudy, computingOf, inFactory, knows, learn, noPlace, studyPace, studyTurns, usefulness } from '@/store/research';
import { PROJECTS as DEMANDS } from '@/config/research';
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

export interface Line {
  design: string;
  /** Lines it has. An ammunition factory has none until it grows into a weapons factory. */
  level: number;
  /** gameHours a change of design, or a new line, is ready. */
  toolUntil?: number;
  growUntil?: number;
  /** Rest once we hold this many; absent = the opening stock. */
  keep?: number;
  /** Our factories work by order (owner, 2026-12-27: "I can make however many missiles in it"): so many pieces, and how many of them are done. Absent = it goes on without end. */
  order?: { n: number; done: number };
  /** Pieces done of the unit, or the salvo, it is making. */
  part: number;
  /** The same of the designs it was taken off: they wait for it to come back. */
  bars?: Record<string, number>;
  /** Turns of setting up that belong to the bar of what it is making. */
  fit?: number;
  /** Once it has worked out what it is at, it builds one. */
  then?: boolean;
  /** The technology it is working out instead of making anything (config/armsDictionary STUDIED_AT). */
  study?: string;
  /** A missile factory at work on the nuclear warhead (store/atom), as long as there is a programme that needs one. */
  bomb?: boolean;
  /** Whose orders these are, where the factory works for somebody else than it was built for (captured, or its ground changed hands). */
  by?: string;
  /** gameHours of the order it works on: the oldest is paid first (store/works). */
  from?: number;
  /** It works for somebody else for now (store/armsOrders): the order, and who it is for. `own`: its own work, which goes on where it stopped when the order is done. */
  job?: { order: string; buyer: string };
  own?: Pick<Line, 'design' | 'order' | 'study' | 'then' | 'bomb' | 'fit' | 'keep'>;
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
const put = (id: string, next: Partial<Line>) => { save(id, next); forgetWait(lineId(id)); touchStockpiles(); };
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
const willing = (s: Site): number => takenShare(s.pid, s.nation) * poweredShare(s.nation, s.code) * (1 + does.duty(s.nation, 'works', s.pid));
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
  // ours rests until we ask it for something, the first one too; one of the others' that the campaign opened with waits for its orders
  return { ...by, design: kind ? first(kind, site.nation) : '', level: s?.level ?? (kind === 'ARMS' ? 0 : 1), part: 0, ...(s ? { keep: 0 } : {}), ...(site?.seed && kind !== 'MISSILE' && kind !== 'ARMS' ? { keep: 0 } : {}), ...(site?.nation === playerActor() ? { order: { n: 0, done: 0 } } : {}) };
}

/** The finished plants of one nation, or all. An ammunition factory counts once it has begun to grow into a weapons factory. */
export function plantsOf(nation?: string): Site[] {
  const t = now(), out: Site[] = [], { lines } = usePlants.getState();
  for (const kind of Object.values(PLANTS)) for (const raw of sitesCoded(kind.code)) { const s = asRun(raw); if (t >= s.doneAt && (nation === undefined || s.nation === nation) && (s.code !== PLANTS.ARMS.code || lines[s.id])) out.push(s); }
  return out.sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** Ships that fight, the school of every carrier crew. */
const warshipsOf = (nation: string): number => armyOf(nation).units.reduce((n, u) => n + (UNIT_TYPES[u.type].domain === 'naval' && isActive(u) ? 1 : 0), 0);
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

/** Our own factories work through an order; everybody else's work towards a store. */
const byOrder = (nation: string): boolean => nation === playerActor();
/** How many it still has to make, in whole units or salvos: Infinity when it goes on without end. */
const toMake = (nation: string, l: Line): number => {
  const held = heldOf(nation, l.design), load = loadOf(l.design), n = byOrder(nation) ? Math.max(l.order ? l.order.n - l.order.done : Infinity, owedBy(nation, l.design) - held) : goalOf(nation, l) - held;
  return n <= 0 ? 0 : Math.ceil(n / load - 1e-9) * load;
};

/** It works on the nuclear warhead: our programme has come to the missile (stage 3) or makes warheads (4, 5). */
const onBomb = (nation: string, l: Line): boolean => !!l.bomb && programmeStage.of(nation) >= 3;
/** Set a missile factory to the nuclear warhead, or back to its missiles. */
export function setBomb(id: string, on: boolean, nation = playerActor() ?? ''): Result {
  const s = siteById(id), lent = lentWhy(id); if (lent) return { ok: false, reason: lent };
  if (!s || kindOf(s) !== 'MISSILE' || s.nation !== nation || now() < s.doneAt) return { ok: false, reason: 'Not a working missile factory of ours' };
  if (on && programmeStage.of(nation) < 3) return { ok: false, reason: 'Our nuclear power stations have to work the warhead out first' };
  put(id, { bomb: on || undefined, from: now(), ...(on ? { study: undefined } : {}) });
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

/** Why a plant has nothing to do today, or null. */
function rests(s: Site): string | null {
  const l = lineOf(s.id), t = now();
  if (l.level === 0) return 'It makes ammunition only.';
  const halt = stopped(s);
  if (halt) return halt;
  if (l.study) return 'It makes nothing while its engineers work on something new.';
  if (onBomb(s.nation, l)) return 'It makes no missiles while it works on the nuclear warhead.';
  if (l.toolUntil !== undefined && t < l.toolUntil) return `Being set up for the new design: ${turns(l.toolUntil)}.`;
  if (byOrder(s.nation)) return toMake(s.nation, l) > 0 ? null : l.order!.n ? 'It rests: what we ordered is made.' : 'It rests: it has no order.';
  if (heldOf(s.nation, l.design) >= goalOf(s.nation, l)) {
    const b = batchOf(l.design), waits = b && madeOf(s.nation, l.design) >= b.size;
    if (waits && s.nation === playerActor() && noHome(s.nation, l.design)) return noHomeSays(l.design);
    return waits ? (isKit(l.design) ? 'It rests: enough for a brigade waits in store.' : b.size === 1 ? 'It rests: a finished ship waits for its crew.' : `It rests: a ${b.word} waits to be recruited.`) : keepOf(s.nation, l) ? 'It rests: we hold as many as we want.' : 'It rests: nobody has asked it for any.';
  }
  return noHome(s.nation, l.design) ? noHomeSays(l.design) : null;
}
/** Why a plant is not making anything today, or null: it rests, or it has paused. */
const idle = (s: Site): string | null => rests(s) ?? pausedFor(s);
/** What it waits for, as one word: the screens have a button for each. */
export type Rest = 'order' | 'home' | 'hurt' | 'held' | 'siege' | 'setting' | 'study' | 'bomb' | 'paused' | 'grow';
function restWord(s: Site): Rest | null {
  const l = lineOf(s.id), t = now();
  if (useBuildingStore.getState().hurt[s.id]) return 'hurt';
  if (earnerOf(s.pid, s.zone) !== s.nation) return 'held';
  if (stoppedBySiege(s.pid, s.zone)) return 'siege';
  if (l.level === 0) return 'grow';
  if (pausedFor(s)) return 'paused';
  if (l.study) return 'study';
  if (onBomb(s.nation, l)) return 'bomb';
  if (l.toolUntil !== undefined && t < l.toolUntil) return 'setting';
  if (!byOrder(s.nation) && noHome(s.nation, l.design)) return 'home';
  return toMake(s.nation, l) > 0 ? null : 'order';
}
const pausedFor = (s: Site): string | null => (s.nation === playerActor() ? pausedSays(lineId(s.id)) : null);
const turns = (until: number) => { const n = Math.max(1, Math.ceil((until - now()) / HOURS)); return `${n} turn${n === 1 ? '' : 's'}`; };

/** Uranium the nuclear power stations burn for the programme a turn, by nation: into the flows (store/stockpiles). What the factories take is on their bills. */
export function atomBurn(): Map<string, Float64Array> {
  const out = new Map<string, Float64Array>();
  for (const [n, t] of atomFuel.list()) { let row = out.get(n); if (!row) out.set(n, (row = new Float64Array(N))); row[STOCK_AT.URANIUM] += t; }
  return out;
}

/** What a country's own ores do in its factories (config/ores): nickel for tanks and guns, cobalt for aircraft, rare earths in missiles, titanium in aircraft and submarines. */
const sooner = (n: string, kind: PlantKind): number => 1 + (kind === 'VEHICLE' ? oreOf(n, 'nickel') : kind === 'AIRCRAFT' ? oreOf(n, 'cobalt') : 0);
const lessGoods = (n: string, kind: PlantKind): number => (kind === 'MISSILE' ? 1 - oreOf(n, 'rare_earths') : 1);
export const costOf = (n: string, design: string): number => { const d = DESIGNS[design]; return d.cost * (d.kind === 'AIRCRAFT' || (d.kind === 'SHIP' && modelByCode.get(design)?.type === 'SUBMARINE') ? 1 - oreOf(n, 'titanium') : 1); };

const times = (bag: Bag, by: number): Bag => Object.fromEntries(Object.entries(bag).map(([r, v]) => [r, v! * by]));
const lineId = (id: string) => `line:${id}`;
/** What a factory does in `turns` turns, and the money and goods it asks for that: a whole piece or part of one is paid for in the turn it is worked on. Null while it rests. `ready`: it will have been set up by then. */
interface Work { study?: string; bomb?: true; work: number; money: number; bag: Bag }
function workOf(s: Site, l: Line, turns: number, ready = false): Work | null {
  if (stopped(s)) return null;
  if (l.study) {
    if (knows(s.nation, l.study) || !thinks(s.nation, l.study)) return null;
    const bill = studyBill(l.study, s.nation), work = Math.max(0, Math.min(turns * bill.pace * studySpeed(s.nation, l.study) * willing(s) * (1 + does.duty(s.nation, 'study', s.pid)), bill.turns - workedOn(s.nation, l.study)));
    return work > 1e-9 ? { study: l.study, work, money: (work / bill.pace) * bill.money, bag: times(bill.bag, work / bill.pace) } : null;
  }
  if (onBomb(s.nation, l)) return { bomb: true, work: turns, money: 0, bag: times(NUCLEAR.warhead.needs, (turns * NUCLEAR.arsenalGrowthPerYear * TURN_DAYS) / 360) };
  if (l.level === 0 || (!ready && rests(s))) return null;
  const d = DESIGNS[l.design], work = Math.max(0, Math.min(d.perTurn * l.level * turns * atHome(s.nation).arms * willing(s) * sooner(s.nation, d.kind), toMake(s.nation, l) - l.part));
  return work > 1e-9 ? { work, money: work * costOf(s.nation, l.design), bag: times(d.needs, work * lessGoods(s.nation, d.kind)) } : null;
}
const dueOf = (s: Site, l: Line, w: Work, paid: () => void): Due => ({ id: lineId(s.id), nation: s.nation, since: l.from ?? 0, money: w.money, bag: w.bag, cause: 'plants', paid });
/** The bills the factories should bring at the end of the coming turn, with the designs and orders as they stand; '' for everybody's. */
factoryBills.next = (nation) => {
  const end = now() + HOURS;
  return plantsOf(nation || undefined).flatMap((s) => { const l = lineOf(s.id), w = workOf(s, l, 1, l.toolUntil !== undefined && l.toolUntil > now() && l.toolUntil <= end); return w ? [dueOf(s, l, w, () => {})] : []; });
};
factoryBills.name = (id) => { const s = siteById(id.slice(5)), l = s && lineOf(s.id); return !s || !l ? 'A factory' : l.study ? `${techBy.get(l.study)!.name} in ${at(s)}` : onBomb(s.nation, l) ? `The warhead in ${at(s)}` : `${DESIGNS[l.design].name} in ${at(s)}`; };
factoryBills.pid = (id) => siteById(id.slice(5))?.pid;
/** Goods the factories at work ask a turn, by nation, and what the player's or another's cost: the same bills the till will be shown. */
export function plantBurn(): Map<string, Float64Array> {
  const out = new Map<string, Float64Array>();
  for (const d of factoryBills.next('')) if (!waitsOn(d.id)) { let row = out.get(d.nation); if (!row) out.set(d.nation, (row = new Float64Array(N))); for (const [r, v] of Object.entries(d.bag)) row[STOCK_AT[r]] += v!; }
  return out;
}
export const nextPlantMoney = (nation: string): number => factoryBills.next(nation).reduce((n, d) => n + (waitsOn(d.id) ? 0 : d.money), 0);

const tell = (severity: 'INFO' | 'MEDIUM', headline: string, detail: string) =>
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'MILITARY', kind: 'works', severity, headline, detail, quiet: severity === 'INFO' });
const at = (s: Site) => useWorldStore.getState().provinces.get(s.pid)?.name ?? 'one of our provinces';

/** The factories' turn, in small bites: what has been set up or grown is ready, and each brings its bill for the work of the turn (store/works pays them). */
factoryBills.now = function* (count) {
  const me = playerActor(), t = now(), out: Due[] = [];
  let seen = 0;
  for (const s of plantsOf()) {
    if (++seen % 40 === 0) yield;
    let l = lineOf(s.id);
    if (!usePlants.getState().lines[s.id]) save(s.id, l); // from here on it is what its owner makes of it, whatever is learnt later
    if (l.growUntil !== undefined && t >= l.growUntil) { l = { ...l, level: l.level + 1, growUntil: undefined }; save(s.id, l); if (s.nation === me) tell('INFO', s.code === PLANTS.ARMS.code && l.level === 1 ? `The ammunition factory in ${at(s)} is a weapons factory now` : `The factory in ${at(s)} has a new line`, l.level === 1 ? `It makes ${DESIGNS[l.design].name.toLowerCase()} beside its ammunition.` : `It works on ${l.level} lines now.`); }
    if (l.toolUntil !== undefined && t >= l.toolUntil) { l = { ...l, toolUntil: undefined }; save(s.id, l); if (s.nation === me) tell('INFO', `The factory in ${at(s)} is ready`, `It starts on the ${DESIGNS[l.design].name.toLowerCase()}.`); }
    if (s.nation !== me && isMissileId(l.design)) aiDesign(s, l);
    if (l.study && s.nation !== me && heldOf(s.nation, l.design) < goalOf(s.nation, l) && !noHome(s.nation, l.design)) { l = { ...l, study: undefined }; save(s.id, l); } // what is wanted now comes first; the work done so far is kept
    if (l.study && knows(s.nation, l.study)) { save(s.id, { study: undefined }); continue; }
    if (s.nation === me && waitsOn(lineId(s.id))) continue; // it stands still until we say so
    const w = workOf(s, l, count);
    if (!w) { if (s.nation !== me && !l.study && !onBomb(s.nation, l) && rests(s)) aiStudy(s, l); continue; }
    out.push(dueOf(s, l, w, () => (w.study ? studied(s, w.study, w.work) : w.bomb ? undefined : made(s, w.work))));
  }
  return out;
};
/** One turn's work of every plant, with everything else that is built. */
export const tickPlants = (count = 1): void => void whole(worksTurn(count));
/** `work` pieces, or parts of one, have been made and paid for: they leave the factory by the unit, or the salvo. */
function made(s: Site, work: number): void {
  const me = playerActor(), l = lineOf(s.id), load = loadOf(l.design), n = Math.floor((l.part + work + 1e-6) / load) * load, part = Math.max(0, l.part + work - n);
  if (n > 0) {
    const size = batchOf(l.design)?.size, had = heldOf(s.nation, l.design) - owedBy(s.nation, l.design); // what is owed is not ours to recruit
    if (l.job) lentDesk.made(l.job.order, n); else addMade(s.nation, l.design, n);
    if (!l.job && s.nation === me && size && Math.floor((had + n) / size) > Math.floor(had / size)) tellMade(l.design);
  }
  const order = l.order && byOrder(s.nation) ? { ...l.order, done: Math.min(l.order.n, l.order.done + n) } : l.order;
  save(s.id, { part, order, ...(n > 0 ? { fit: undefined } : {}) });
  if (l.job) { if (order && order.done >= order.n) takeBack(s.id); return; }
  if (s.nation === me && !batchOf(l.design) && order && l.order && order.n > 0 && order.done >= order.n && l.order.done < order.n) tell('MEDIUM', `${pieces(order.n, l.design)} made in ${at(s)}`, `The whole order is done, and we hold ${heldOf(s.nation, l.design)} of them now. The factory rests until you order more.`);
}

/* ---- working something new out in a factory (owner, 2026-12-24) ---------------------------------------------------------- */

const techBy = new Map(TECHS.map((t) => [t.id, t]));
const techKind = (design: string) => DESIGNS[design].tech ?? modelByCode.get(design)?.tech;
/** The first thing a study opens. */
export const opensOf = (tech: string): string | undefined => Object.keys(DESIGNS).find((d) => techKind(d) === tech);
/** What one turn of this work takes a country in one factory: money (a share of what it takes in), and the goods of the prototypes. `turns`: of work in all, `pace`: how much of one it does in a turn. */
export function studyBill(tech: string, nation = playerActor() ?? ''): { turns: number; pace: number; money: number; bag: Bag } {
  const x = techBy.get(tech)!, turns = studyTurns(x), { pace, money: cost } = studyPace(nation, x), first = opensOf(tech), bag: Bag = {};
  if (first) for (const [r, v] of Object.entries(DESIGNS[first].needs)) bag[r as StockId] = (v! * STUDY.prototypes[STUDIED_AT[tech]] * pace) / turns;
  return { turns, pace, money: cost, bag };
}
/** Turns this work still takes with so many factories at it. */
export const studyLeft = (tech: string, nation = playerActor() ?? '', by = 1): number => { const b = studyBill(tech, nation); return Math.max(1, Math.ceil((b.turns - workedOn(nation, tech)) / (b.pace * Math.max(1, by)) - 1e-6)); };
/** The kind of factory a works is. */
export const kindOfPlant = (s: Site): PlantKind | undefined => kindOf(s);
/** Part of a study comes from elsewhere: what spies brought, what a captured machine showed. */
export function addStudy(nation: string, id: string, share: number, most: number): void {
  const x = techBy.get(id); if (!x) return; const all = studyTurns(x), had = workedOn(nation, id);
  usePlants.setState((st) => ({ studies: { ...st.studies, [nation]: { ...st.studies[nation], [id]: Math.max(had, Math.min(all * most, had + all * share)) } } }));
}
/** A study that needs Computing waits while the data centres cannot carry it. */
const thinks = (nation: string, id: string): boolean => { if (!DEMANDS[id]?.thinks) return true; const c = computingOf(nation); return c.used <= c.made; };
export const workedOn = (nation: string, tech: string): number => usePlants.getState().studies[nation]?.[tech] ?? 0;
const onIt = (nation: string, tech: string): Site[] => plantsOf(nation).filter((s) => lineOf(s.id).study === tech);
export const hasPlant = (nation: string, kind: PlantKind): boolean => plantsOf(nation).some((s) => kindOf(s) === kind && lineOf(s.id).level > 0);
/** The player works at full speed; the others as fast as their defence budget lets them. */
const studySpeed = (nation: string, tech: string, use = 1): number => (nation === playerActor() ? 1 : Math.min(1, ((forcesOf(nation).budget / 52) * STUDY.purse * use) / studyBill(tech, nation).money));
inFactory.of = (nation, id) => { const at = onIt(nation, id)[0], x = techBy.get(id); return { done: x ? Math.min(1, workedOn(nation, id) / studyTurns(x)) : 0, at: at ? useWorldStore.getState().provinces.get(at.pid)?.name ?? '' : null }; };

/** `work` turns of it are done and paid for: added to what all the nation's factories (and those of whoever works on it with us) have done. */
function studied(s: Site, id: string, work: number): void {
  if (knows(s.nation, id)) return;
  for (const [n, w] of [[s.nation, work], ...partnersOn(s.nation, id).map((p) => [p, work * TECH.joint] as const)] as const)
    usePlants.setState((st) => ({ studies: { ...st.studies, [n]: { ...st.studies[n], [id]: (st.studies[n]?.[id] ?? 0) + w } } }));
  if (workedOn(s.nation, id) >= studyBill(id, s.nation).turns - 1e-6) finishStudy(s.nation, id);
}
function finishStudy(nation: string, id: string): void {
  const x = techBy.get(id)!, where = onIt(nation, id), build = where.filter((s) => lineOf(s.id).then), first = opensOf(id);
  learn(nation, id);
  usePlants.setState((st) => { const mine = { ...st.studies[nation] }, lines = { ...st.lines }; delete mine[id]; for (const s of where) lines[s.id] = { ...lineOf(s.id), study: undefined, then: undefined }; return { lines, studies: { ...st.studies, [nation]: mine } }; });
  // whoever was told to build one goes straight on to it
  if (first && nation === playerActor()) for (const s of build) startMaking(s.id, first);
  if (nation === playerActor()) tell('MEDIUM', `We have worked it out: ${x.name.toLowerCase()}`, `${x.says} Every ${BUILDING_BY_CODE.get(PLANTS[STUDIED_AT[id]].code)!.name.toLowerCase()} of ours can use it now.`);
}
export function studyWhyNot(site: Site, tech: string): string | null {
  if (STUDIED_AT[tech] !== kindOf(site)) return 'Another kind of factory works on that';
  if (lineOf(site.id).level === 0) return 'It makes ammunition only: grow it into a weapons factory first';
  return cannotStudy(site.nation, tech);
}
/** Set a factory to work on something new. It makes nothing meanwhile; another of ours can go on making. */
export function setStudy(id: string, tech: string | null, nation = playerActor() ?? '', /** ...and build one of it afterwards. */ then?: boolean): Result {
  const s = siteById(id), lent = lentWhy(id); if (lent) return { ok: false, reason: lent };
  if (!s || !kindOf(s) || s.nation !== nation || now() < s.doneAt) return { ok: false, reason: 'Not a working factory of ours' };
  const why = tech === null ? null : studyWhyNot(s, tech) ?? (onIt(nation, tech).length || lineOf(id).study ? null : noPlace(nation));
  if (why) return { ok: false, reason: why };
  put(id, { study: tech ?? undefined, bomb: undefined, from: now(), then: tech && then ? true : undefined });
  return { ok: true };
}
/** The factory that can best be spared for it: one that rests, else the first. */
export function studyInFactory(tech: string, nation = playerActor() ?? ''): Result & { where?: string } {
  const kind = STUDIED_AT[tech], mine = plantsOf(nation).filter((s) => kindOf(s) === kind && !stopped(s) && !lineOf(s.id).study && !lineOf(s.id).job && lineOf(s.id).level > 0);
  const s = mine.find((x) => idle(x)) ?? mine[0], name = kind && BUILDING_BY_CODE.get(PLANTS[kind].code)!.name.toLowerCase();
  if (!s) return { ok: false, reason: hasPlant(nation, kind) ? `Every ${name} of ours is busy with something new or stands still` : kind === 'ARMS' ? 'Grow an ammunition factory into a weapons factory first' : `Build ${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name} first` };
  return { ...setStudy(s.id, tech, nation), where: at(s) };
}
/** A factory of the others that rests works on what is most use to them for its price, if their defence budget carries it. */
function aiStudy(s: Site, l: Line): void {
  const kind = kindOf(s)!;
  if (l.study || l.level === 0 || stopped(s) || (l.toolUntil !== undefined && now() < l.toolUntil)) return;
  const can = TECHS.filter((x) => STUDIED_AT[x.id] === kind && !knows(s.nation, x.id) && studySpeed(s.nation, x.id, 2.5) >= STUDY.slowest && !onIt(s.nation, x.id).length && cannotStudy(s.nation, x.id) === null);
  if (!can.length || noPlace(s.nation)) return;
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
    sign: signOfDesign(design),
    detail: kit ? `${held} stand ready.` : `${held} stand${unit.size === 1 && n === 1 ? 's' : ''} ready. Choose where ${n === 1 ? 'it shall' : 'they shall'} stand: next turn ${n === 1 ? 'it is' : 'they are'} there. Until then ${n === 1 ? 'it costs' : 'they cost'} only the storage.`,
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
export function homeFor(design: string, of?: InstallationKind): { base?: number; build?: number; kind: InstallationKind } {
  const me = playerActor() ?? '', kind = of ?? RAISED_AT[domainOfType(modelByCode.get(design)!.type)], base = baseFor(me, modelByCode.get(design)!.type);
  if (base !== undefined) return { base, kind };
  const w = useWorldStore.getState().provinces, u = useUnitStore.getState(), has = new Set(u.installations.filter((i) => i.kind === kind).map((i) => i.province));
  const build = provincesOf(me).filter((p) => !has.has(p) && u.building[p] === undefined && controllerOf(p) === me && (kind !== 'NAVAL_YARD' || isCoastal(w.get(p)!)) && !groundWhyNot(INSTALLATION_KIND[kind], w.get(p)!))
    .sort((a, b) => w.get(b)!.data.population - w.get(a)!.data.population || a - b)[0];
  return { build, kind };
}
/* ---- orders ---------------------------------------------------------------------------------------------------------- */

type Result = { ok: boolean; reason?: string };
/** Setting one up for a new design, and building another line, are works like any other: paid a turn at a time. */
const shiftLine = (at: 'toolUntil' | 'growUntil') => (ids: ReadonlySet<string>, h: number) => usePlants.setState((s) => { const lines = { ...s.lines }; for (const id of ids) { const l = lines[id.slice(5)]; if (l?.[at] !== undefined) lines[id.slice(5)] = { ...l, [at]: l[at]! + h }; } return { lines }; });
const pidOfLine = (id: string) => siteById(id.slice(5))?.pid, inWhere = (id: string) => { const s = siteById(id.slice(5)); return s ? at(s) : 'one of our provinces'; };
jobKinds.tool = { until: (id) => usePlants.getState().lines[id.slice(5)]?.toolUntil ?? null, shift: shiftLine('toolUntil'), name: (id) => `Setting up the factory in ${inWhere(id)}`, pid: pidOfLine };
jobKinds.grow = { until: (id) => usePlants.getState().lines[id.slice(5)]?.growUntil ?? null, shift: shiftLine('growUntil'), name: (id) => `A new line for the factory in ${inWhere(id)}`, pid: pidOfLine };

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
  const l = lineOf(id), why = designWhyNot(s, design), lent = lentWhy(id);
  if (lent) return { ok: false, reason: lent };
  if (l.design === design) { if (l.study || l.bomb) put(id, { study: undefined, then: undefined, bomb: undefined }); return { ok: true }; }
  if (why) return { ok: false, reason: why };
  const { tool } = PLANTS[kind];
  const went = startWork({ id: `tool:${id}`, kind: 'tool', nation, cost: tool.cost, days: tool.turns * TURN_DAYS, cause: 'plants' });
  if (!went.ok) return { ok: false, reason: `Setting it up costs ${money(tool.cost)}. ${went.reason}` };
  const bars = { ...l.bars, [l.design]: l.part }, part = bars[design] ?? 0; delete bars[design]; if (!l.part) delete bars[l.design];
  put(id, { from: now(), design, part, bars, fit: tool.turns, keep: undefined, order: nation === playerActor() ? { n: 0, done: 0 } : undefined, study: undefined, then: undefined, toolUntil: now() + tool.turns * HOURS });
  return { ok: true };
}
export const growCost = (s: Site): number => { const k = kindOf(s); return k ? BUILDING_BY_CODE.get(s.code)!.cost * PLANTS[k].grow.share : 0; };
export function addLine(id: string, nation = playerActor() ?? ''): Result {
  const s = siteById(id), kind = s && kindOf(s);
  if (!s || !kind || s.nation !== nation || now() < s.doneAt) return { ok: false, reason: 'Not a working factory of ours' };
  const l = lineOf(id), p = PLANTS[kind];
  if (l.growUntil !== undefined) return { ok: false, reason: 'A new line is being built already' };
  if (l.level >= p.most) return { ok: false, reason: `A factory has at most ${p.most} lines` };
  const went = startWork({ id: `grow:${id}`, kind: 'grow', nation, cost: growCost(s), days: p.grow.turns * TURN_DAYS, cause: 'plants' });
  if (!went.ok) return { ok: false, reason: `A new line costs ${money(growCost(s))}. ${went.reason}` };
  put(id, { growUntil: now() + p.grow.turns * HOURS });
  return { ok: true };
}
/** Order `n` more pieces of what it makes, by whole units or salvos, on top of what is still to do; null: go on without end; 0: stop. */
export function orderMade(id: string, n: number | null): void {
  if (lineOf(id).job) return;
  const l = lineOf(id), left = l.order ? l.order.n - l.order.done : 0, load = loadOf(l.design), whole = n === null ? 0 : Math.ceil(n / load - 1e-9) * load;
  put(id, { from: left > 0 ? l.from : now(), order: n === null ? undefined : n === 0 ? { n: 0, done: 0 } : left > 0 ? { n: l.order!.n + whole, done: l.order!.done } : { n: whole, done: 0 } });
}
/** One order from start to end: set it to a design and ask for so many units, or salvos, of it. */
export function startMaking(id: string, design: string, loads: number | null = 1): Result {
  const l = lineOf(id), same = l.design === design, r = setDesign(id, design);
  if (!r.ok) return r;
  if (loads === null) orderMade(id, null);
  else if (!same || !l.order || l.order.n <= l.order.done) { orderMade(id, 0); orderMade(id, loads * loadOf(design)); }
  return { ok: true };
}
/** So many more after the one in hand: the count can be taken back down to that one. */
export function setMore(id: string, more: number | null): void {
  if (lineOf(id).job) return;
  const l = lineOf(id), load = loadOf(l.design), at = l.order ? l.order.done : 0;
  put(id, { order: more === null ? undefined : { n: at + load * (1 + Math.max(0, Math.round(more))), done: at } });
}
/* ---- lent to an order from abroad (docs/SPEC_CLEAR_PLAY.md 8b) ---- */

/** Why a factory takes no other order now, or null. */
const lentWhy = (id: string): string | null => { const j = lineOf(id).job; return j ? `It works on an order for ${useWorldStore.getState().nations.get(j.buyer)?.name ?? j.buyer} until that is filled` : null; };
/** Turns this factory would need for so many pieces, setting up counted in; its own work stands still that long. */
export function jobTurns(id: string, design: string, n: number): number {
  const s = siteById(id), kind = s && kindOf(s); if (!s || !kind) return Infinity;
  const load = loadOf(design), whole = Math.ceil(n / load - 1e-9) * load, l = lineOf(id), setup = l.design === design ? 0 : PLANTS[kind].tool.turns - 1;
  return setup + Math.max(1, Math.ceil(whole / rateOf(id, design) - 1e-6));
}
/** Why this factory cannot take an order for a design now, or null. */
export function jobWhyNot(id: string, design: string): string | null {
  const s = siteById(id); if (!s || now() < s.doneAt) return 'Not a working factory of ours';
  const l = lineOf(id); if (l.job) return lentWhy(id);
  if (l.level === 0) return 'It makes ammunition only';
  const halt = stopped(s); if (halt) return halt.replace(/\.$/, '');
  return l.toolUntil !== undefined && now() < l.toolUntil ? `It is being set up: free in ${turns(l.toolUntil)}` : designWhyNot(s, design);
}
/** Give it to an order: what it was doing is put aside, bar and all. */
export function lendTo(id: string, order: string, buyer: string, design: string, n: number): Result {
  const why = jobWhyNot(id, design); if (why) return { ok: false, reason: why };
  const s = siteById(id)!, l = lineOf(id), same = l.design === design, { tool } = PLANTS[kindOf(s)!];
  if (!same) { const went = startWork({ id: `tool:${id}`, kind: 'tool', nation: s.nation, cost: tool.cost, days: tool.turns * TURN_DAYS, cause: 'plants' }); if (!went.ok) return { ok: false, reason: `Setting it up costs ${money(tool.cost)}. ${went.reason}` }; }
  put(id, {
    job: { order, buyer }, own: { design: l.design, order: l.order, study: l.study, then: l.then, bomb: l.bomb, fit: l.fit, keep: l.keep }, bars: { ...l.bars, [l.design]: l.part },
    design, part: 0, order: { n, done: 0 }, study: undefined, then: undefined, bomb: undefined, fit: same ? undefined : tool.turns, toolUntil: same ? undefined : now() + tool.turns * HOURS, from: now(),
  });
  return { ok: true };
}
/** The order is done, or over: its own work goes on where it stopped. */
export function takeBack(id: string): void {
  const l = lineOf(id); if (!l.job || !l.own) return;
  const bars = { ...l.bars }, part = bars[l.own.design] ?? 0; delete bars[l.own.design];
  if (l.toolUntil !== undefined) forget([`tool:${id}`]);
  put(id, { job: undefined, own: undefined, ...l.own, part, bars, toolUntil: undefined, from: now() });
}
/** Pieces that should leave this factory next turn. */
export function comesNext(id: string): number {
  const s = siteById(id); if (!s) return 0; const l = lineOf(id), end = now() + HOURS, w = waitsOn(lineId(id)) ? null : workOf(s, l, 1, l.toolUntil !== undefined && l.toolUntil > now() && l.toolUntil <= end), load = loadOf(l.design);
  return w && !w.study && !w.bomb ? Math.floor((l.part + w.work + 1e-6) / load) * load : 0;
}
/** After what it is working out: build one of it, or rest. */
export const setThen = (id: string, on: boolean): void => put(id, { then: on || undefined });
/** Pieces a turn this factory would make of a design. */
export function rateOf(id: string, design: string): number { const s = siteById(id)!, d = DESIGNS[design]; return d.perTurn * Math.max(1, lineOf(id).level) * atHome(s.nation).arms * Math.max(1e-6, willing(s)) * sooner(s.nation, d.kind); }


/** Turns done and to do of the unit in hand, with the setting up that belongs to it (it makes the first pieces in the last turn of that). */
function barOf(l: Line, load: number, rate: number, setting: number): { done: number; all: number; left: number; share: number } {
  const all = Math.max(0, (l.fit ?? 0) - 1) + Math.max(1, Math.ceil(load / rate - 1e-6)), left = Math.max(1, Math.max(0, setting - (setting > 0 ? 1 : 0)) + Math.max(1, Math.ceil((load - l.part) / rate - 1e-6)));
  return { all, left: Math.min(all, left), done: Math.max(0, all - left), share: Math.min(1, Math.max(0, all - left) / all) };
}
/** A plant for its card: what it makes, how many a turn, what each takes, and what holds it up. */
export function plantView(id: string) {
  const s = siteById(id), kind = s && kindOf(s);
  if (!s || !kind || now() < s.doneAt) return null;
  const l = lineOf(id), d = DESIGNS[l.design], why = idle(s), full = d.perTurn * l.level * atHome(s.nation).arms * willing(s) * sooner(s.nation, d.kind);
  const mine = l.study ? studyBill(l.study, s.nation) : null, bagRows = (b: Bag) => (Object.entries(b) as [StockId, number][]).map(([r, v]) => ({ id: r, label: STOCKS[r].label, perTurn: v }));
  /** Turns until it is set up for a new design: it makes the first ones in the last of them. */
  const setting = l.toolUntil !== undefined && l.toolUntil > now() ? Math.ceil((l.toolUntil - now()) / HOURS - 1e-6) : 0;
  const turnsLeft = (t: string, by: number) => studyLeft(t, s.nation, by), load = loadOf(l.design), rate = d.perTurn * l.level * atHome(s.nation).arms * Math.max(1e-6, willing(s)) * sooner(s.nation, d.kind);
  return {
    /** The nuclear warhead: null for a factory that cannot have to do with it. */
    bomb: kind === 'MISSILE' && programmeStage.of(s.nation) >= 3 ? { on: onBomb(s.nation, l), made: programmeStage.of(s.nation) >= 4 } : null,
    /** What its engineers work on, and what they could. */
    study: mine && l.study ? { name: techBy.get(l.study)!.name, done: Math.min(1, workedOn(s.nation, l.study) / mine.turns), left: turnsLeft(l.study, onIt(s.nation, l.study).length), others: onIt(s.nation, l.study).length - 1, cost: mine.money, uses: bagRows(mine.bag) } : null,
    studies: TECHS.filter((x) => STUDIED_AT[x.id] === kind && !knows(s.nation, x.id) && x.id !== l.study).map((x) => ({ id: x.id, name: x.name, says: x.says, why: studyWhyNot(s, x.id), left: turnsLeft(x.id, onIt(s.nation, x.id).length + 1), cost: studyBill(x.id, s.nation).money })),
    waiting: unitOf(l.design) ? Math.floor((madeOf(s.nation, l.design) - owedBy(s.nation, l.design)) / unitOf(l.design)!.size) : 0,
    kind, design: l.design, name: l.level ? d.name : 'Ammunition', level: l.level, most: PLANTS[kind].most, held: heldOf(s.nation, l.design), keep: keepOf(s.nation, l), owed: owedBy(s.nation, l.design), perTurn: why ? 0 : full, full, /** Paused, and for want of what. */ paused: pausedFor(s),
    cost: costOf(s.nation, l.design) * full, each: costOf(s.nation, l.design), unit: batchOf(l.design), uses: (Object.entries(d.needs) as [StockId, number][]).map(([r, v]) => ({ id: r, label: STOCKS[r].label, perTurn: v * full * lessGoods(s.nation, d.kind) })),
    /** A factory of ours: its order, how much of the next one is done, and the turns the rest take. */
    order: byOrder(s.nation) ? { n: l.order?.n ?? null, done: l.order?.done ?? 0, turns: l.order && (!why || setting > 0) && full > 0 ? Math.max(0, setting - 1) + Math.max(1, Math.ceil((toMake(s.nation, l) - l.part) / full - 1e-6)) : null } : null,
    /** The one long bar: turns done of turns in all, for the unit or the study in hand. Null when there is none. */
    bar: l.study && mine ? { done: Math.max(0, Math.round(mine.turns / mine.pace) - turnsLeft(l.study, onIt(s.nation, l.study).length)), all: Math.round(mine.turns / mine.pace), left: turnsLeft(l.study, onIt(s.nation, l.study).length), share: Math.min(1, workedOn(s.nation, l.study) / mine.turns) }
      : l.level && toMake(s.nation, l) > 0 && rate > 0 ? barOf(l, load, rate, setting) : null,
    rest: restWord(s), bars: l.bars ?? {}, /** Lent to an order from abroad, and what it does otherwise. */ job: l.job ? { ...l.job, own: l.own! } : null, then: !!l.then, studyId: l.study ?? null, zone: s.zone, pid: s.pid,
    says: why ?? (powerSays(s.nation, s.code)?.replace(/$/, '.') ?? 'At work.'),
    growing: l.growUntil !== undefined ? turns(l.growUntil) : null, growCost: growCost(s), tool: PLANTS[kind].tool,
    designs: Object.keys(DESIGNS).filter((x) => DESIGNS[x].kind === kind).map((x) => ({ id: x, name: DESIGNS[x].name, why: designWhyNot(s, x), perTurn: DESIGNS[x].perTurn * l.level * sooner(s.nation, kind), cost: costOf(s.nation, x), held: heldOf(s.nation, x) })),
  };
}
