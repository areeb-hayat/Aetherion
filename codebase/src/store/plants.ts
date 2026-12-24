/**
 * Plants (A2, docs/SPEC_ARMS.md 4): a development that makes one design at a time, once a turn. Every line takes the design's money and goods for each one it makes; short of anything, it makes that much less and says so. Turning a
 * plant over to another design takes turns and money, and so does another line. It rests when we hold as many as it was told to keep. The AI's plants run by the same rules. Persisted ('aetherion-plants').
 */
import { atHome } from '@/sim/homeChannel';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { batchOf, CARRIES_KIT, DESIGNS, designWord, isKit, isMissileId, KITS, MISSILE_IDS, MISSILES, pieces, PLANT_BY_CODE, PLANTS, START_MISSILES, unitOf, type MissileId, type PlantKind } from '@/config/armsDictionary';
import { STOCKS, TURN_DAYS, type StockId } from '@/config/stockpiles';
import { BUILDING_BY_CODE, INSTALLATION_KIND } from '@/config/buildings';
import { costsFor } from '@/config/difficulty';
import { INSTALLATION_LABEL, RAISED_AT, type InstallationKind } from '@/config/installations';
import { modelByCode } from '@/config/models';
import { groundWhyNot } from '@/sim/buildings';
import { isCoastal } from '@/sim/infrastructure';
import { domainOfType, isActive, unitName, type Unit } from '@/sim/units';
import { baseFor, bestModel, crewOf, modelWhyNot } from '@/store/recruit';
import { TECHS } from '@/config/research';
import { N, STOCK_AT } from '@/sim/stockpiles';
import { stoppedBySiege } from '@/sim/siegeChannel';
import { unmetOf } from '@/sim/stockChannel';
import { gameDate, money } from '@/lib/format';
import { spendTreasury } from '@/engine/engineSingleton';
import { aiMoney, aiPay } from '@/store/aiTreasury';
import { useBuildingStore, type Site } from '@/store/buildings';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { knows } from '@/store/research';
import { owedBy } from '@/store/dealState';
import { playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { addMissiles, openingRounds, roundsOf } from '@/store/warfare';
import { touchStockpiles } from '@/store/stockpiles';
import { provincesOf, useWorldStore } from '@/store/worldStore';

interface Line {
  design: string;
  /** Lines it has. An ammunition factory has none until it grows into an arms plant. */
  level: number;
  /** gameHours a change of design, or a new line, is ready. */
  toolUntil?: number;
  growUntil?: number;
  /** Rest once we hold this many; absent = the opening stock. */
  keep?: number;
  /** The unfinished part of the next one, 0..1. */
  part: number;
  /** What it was last short of, so the player is told once. */
  short?: string;
}
interface State {
  lines: Record<string, Line>;
  /** Finished pieces waiting to be recruited, by nation and design (missiles are in store/warfare). */
  made: Record<string, Record<string, number>>;
  reset: () => void;
}
export const usePlants = create<State>()(
  persist((set) => ({ lines: {}, made: {}, reset: () => set({ lines: {}, made: {} }) }), { name: 'aetherion-plants', version: 1, storage: deferredStorage<Partial<State>>(), partialize: (s) => ({ lines: s.lines, made: s.made }) }),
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
const siteById = (id: string): Site | undefined => {
  const { sites } = useBuildingStore.getState();
  if (known.of !== sites) { known = { of: sites, by: new Map() }; for (const l of Object.values(sites)) for (const s of l) if (!known.by.has(s.id)) known.by.set(s.id, s); }
  return known.by.get(id);
};

/** What a plant is set to make. */
export function lineOf(id: string): Line {
  const s = usePlants.getState().lines[id];
  if (s) return s;
  const site = siteById(id), kind = site && kindOf(site);
  // a plant the campaign opened with rests until its owner asks for something; missiles open with their stock full
  return { design: kind ? first(kind, site.nation) : '', level: kind === 'ARMS' ? 0 : 1, part: 0, ...(site?.seed && kind !== 'MISSILE' && kind !== 'ARMS' ? { keep: 0 } : {}) };
}

/** The finished plants of one nation, or all. An ammunition factory counts once it has begun to grow into an arms plant. */
export function plantsOf(nation?: string): Site[] {
  const t = now(), out: Site[] = [], { lines } = usePlants.getState();
  for (const list of Object.values(useBuildingStore.getState().sites)) for (const s of list) if (kindOf(s) && t >= s.doneAt && (nation === undefined || s.nation === nation) && (s.code !== PLANTS.ARMS.code || lines[s.id])) out.push(s);
  return out.sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** Why `nation` may not make a design, or null: research for a missile or a kit; for what becomes a unit, whatever keeps the unit's model from it (store/recruit). */
const makeWhyNot = (nation: string, design: string): string | null => {
  const d = DESIGNS[design];
  if (unitOf(design)) return modelWhyNot(nation, modelByCode.get(design)!);
  return !d.tech || knows(nation, d.tech) ? null : `Needs research: ${TECHS.find((x) => x.id === d.tech)?.name ?? d.name}`;
};
export const mayMake = (nation: string, design: string): boolean => !!DESIGNS[design] && makeWhyNot(nation, design) === null;
/** Finished pieces of a design in store. */
export const madeOf = (nation: string, design: string): number => usePlants.getState().made[nation]?.[design] ?? 0;
export function addMade(nation: string, design: string, n: number): void {
  if (isMissileId(design)) addMissiles(nation, design, n);
  else usePlants.setState((s) => ({ made: { ...s.made, [nation]: { ...s.made[nation], [design]: Math.max(0, madeOf(nation, design) + n) } } }));
}
/** One unit's worth leaves the store. */
export const takeMade = (nation: string, design: string): void => addMade(nation, design, -batchOf(design)!.size);
export const heldOf = (nation: string, design: string): number => (isMissileId(design) ? roundsOf(nation)[design] : madeOf(nation, design));
export const keepOf = (nation: string, l: Line): number => l.keep ?? batchOf(l.design)?.size ?? Math.max(START_MISSILES.keep, openingRounds(nation)[l.design as MissileId] ?? 0);

/** How many it works towards: what it keeps, and what is owed on orders (store/armsOrders). */
const goalOf = (nation: string, l: Line): number => keepOf(nation, l) + owedBy(nation, l.design);

/** Why a plant is not making anything today, or null. */
function idle(s: Site): string | null {
  const l = lineOf(s.id), t = now();
  if (l.level === 0) return 'It makes ammunition only.';
  if (useBuildingStore.getState().hurt[s.id]) return 'It has been hit and stands still until it is repaired.';
  if (controllerOf(s.pid) !== s.nation) return 'The enemy holds it.';
  if (stoppedBySiege(s.pid, s.zone)) return 'The siege has stopped it.';
  if (l.toolUntil !== undefined && t < l.toolUntil) return `Being set up for the new design: ${turns(l.toolUntil)}.`;
  if (heldOf(s.nation, l.design) >= goalOf(s.nation, l)) {
    const b = batchOf(l.design), waits = b && madeOf(s.nation, l.design) >= b.size;
    return waits ? (isKit(l.design) ? 'It rests: enough for a brigade waits in store.' : b.size === 1 ? 'It rests: a finished ship waits for its crew.' : `It rests: a ${b.word} waits to be recruited.`) : keepOf(s.nation, l) ? 'It rests: we hold as many as we want.' : 'It rests: nobody has asked it for any.';
  }
  return null;
}
const turns = (until: number) => { const n = Math.max(1, Math.ceil((until - now()) / HOURS)); return `${n} turn${n === 1 ? '' : 's'}`; };

/** Goods the plants at work take a turn, by nation: into the flows, so a shortage is seen, bought for and shared out like any other (store/stockpiles). */
export function plantBurn(): Map<string, Float64Array> {
  const out = new Map<string, Float64Array>();
  for (const s of plantsOf()) {
    if (idle(s)) continue;
    const l = lineOf(s.id), d = DESIGNS[l.design];
    let row = out.get(s.nation);
    if (!row) out.set(s.nation, (row = new Float64Array(N)));
    for (const [r, v] of Object.entries(d.needs)) row[STOCK_AT[r]] += v! * d.perTurn * l.level;
  }
  return out;
}

/** The good a design is shortest of, and how much of a full turn is left. */
function shortage(nation: string, design: string): { share: number; of?: string } {
  let worst = 0, of: string | undefined;
  for (const r of Object.keys(DESIGNS[design].needs) as StockId[]) { const m = unmetOf(nation, r); if (m > worst + 1e-9) { worst = m; of = STOCKS[r].label.toLowerCase(); } }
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
    if (l.level === 0 || (!set && idle(s)) || (set && (useBuildingStore.getState().hurt[s.id] || controllerOf(s.pid) !== s.nation || stoppedBySiege(s.pid, s.zone)))) continue;
    const d = DESIGNS[l.design], full = d.perTurn * l.level * shortage(nation, l.design).share * atHome(nation).arms;
    sum += Math.max(0, Math.min(full, goalOf(nation, l) - heldOf(nation, l.design) - l.part)) * d.cost * costsFor(nation);
  }
  return sum;
}

/** One turn's work of every plant (store/stockpiles, once the turn's goods have been shared out). */
export function tickPlants(count = 1): void {
  const me = playerActor(), t = now();
  for (const s of plantsOf()) {
    let l = lineOf(s.id);
    if (!usePlants.getState().lines[s.id]) save(s.id, l); // from here on it is what its owner makes of it, whatever is learnt later
    if (l.growUntil !== undefined && t >= l.growUntil) { l = { ...l, level: l.level + 1, growUntil: undefined }; save(s.id, l); if (s.nation === me) tell('INFO', s.code === PLANTS.ARMS.code && l.level === 1 ? `The ammunition factory in ${at(s)} is an arms plant now` : `The plant in ${at(s)} has a new line`, l.level === 1 ? `It makes ${DESIGNS[l.design].name.toLowerCase()} beside its ammunition.` : `It works on ${l.level} lines now.`); }
    if (l.toolUntil !== undefined && t >= l.toolUntil) { l = { ...l, toolUntil: undefined }; save(s.id, l); if (s.nation === me) tell('INFO', `The plant in ${at(s)} is ready`, `It starts on the ${DESIGNS[l.design].name.toLowerCase()}.`); }
    if (s.nation !== me && isMissileId(l.design)) aiDesign(s, l);
    if (idle(s)) continue;
    const d = DESIGNS[l.design], { share, of } = shortage(s.nation, l.design);
    const full = d.perTurn * l.level * share * count * atHome(s.nation).arms, left = goalOf(s.nation, l) - heldOf(s.nation, l.design) - l.part;
    const purse = s.nation === me ? useSimStore.getState().treasury : aiMoney(s.nation), cost = d.cost * costsFor(s.nation), can = Math.max(0, purse / cost);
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
    save(s.id, { part, short });
    if (s.nation === me && short && short !== l.short) tell('MEDIUM', `The plant in ${at(s)} is short of ${short}`, short === 'money' ? 'The treasury cannot pay for a full turn\'s work.' : `It makes ${Math.round(share * 100)}% of a full turn's work. Buy ${short} or make more.`);
  }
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
  // its ammunition factory grows into an arms plant when it needs one
  if (own && kind === 'ARMS' && !mine.length) { const f = Object.values(useBuildingStore.getState().sites).flat().filter((s) => s.nation === nation && s.code === PLANTS.ARMS.code && now() >= s.doneAt).sort((a, b) => (a.id < b.id ? -1 : 1))[0]; if (f && addLine(f.id, nation).ok) save(f.id, { design }); return; }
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

export function designWhyNot(site: Site, design: string): string | null {
  const d = DESIGNS[design];
  if (!d || d.kind !== kindOf(site)) return 'This plant cannot make that';
  return makeWhyNot(site.nation, design);
}
export function setDesign(id: string, design: string, nation = playerActor() ?? ''): Result {
  const s = siteById(id), kind = s && kindOf(s);
  if (!s || !kind || s.nation !== nation || now() < s.doneAt) return { ok: false, reason: 'Not a working plant of ours' };
  const l = lineOf(id), why = designWhyNot(s, design);
  if (l.design === design) return { ok: true };
  if (why) return { ok: false, reason: why };
  const { tool } = PLANTS[kind];
  if (!pay(nation, tool.cost)) return { ok: false, reason: `Setting it up costs ${money(tool.cost)}` };
  put(id, { design, part: 0, keep: undefined, short: undefined, toolUntil: now() + tool.turns * HOURS });
  return { ok: true };
}
export const growCost = (s: Site): number => { const k = kindOf(s); return k ? BUILDING_BY_CODE.get(s.code)!.cost * PLANTS[k].grow.share : 0; };
export function addLine(id: string, nation = playerActor() ?? ''): Result {
  const s = siteById(id), kind = s && kindOf(s);
  if (!s || !kind || s.nation !== nation || now() < s.doneAt) return { ok: false, reason: 'Not a working plant of ours' };
  const l = lineOf(id), p = PLANTS[kind];
  if (l.growUntil !== undefined) return { ok: false, reason: 'A new line is being built already' };
  if (l.level >= p.most) return { ok: false, reason: `A plant has at most ${p.most} lines` };
  if (!pay(nation, growCost(s))) return { ok: false, reason: `A new line costs ${money(growCost(s))}` };
  put(id, { growUntil: now() + p.grow.turns * HOURS });
  return { ok: true };
}
export const setKeep = (id: string, keep: number | undefined): void => put(id, { keep });

/** A plant for its card: what it makes, how many a turn, what each takes, and what holds it up. */
export function plantView(id: string) {
  const s = siteById(id), kind = s && kindOf(s);
  if (!s || !kind || now() < s.doneAt) return null;
  const l = lineOf(id), d = DESIGNS[l.design], why = idle(s), { share, of } = shortage(s.nation, l.design), full = d.perTurn * l.level * atHome(s.nation).arms;
  return {
    kind, design: l.design, name: l.level ? d.name : 'Ammunition', level: l.level, most: PLANTS[kind].most, held: heldOf(s.nation, l.design), keep: keepOf(s.nation, l), owed: owedBy(s.nation, l.design), perTurn: why ? 0 : full * share, full,
    cost: d.cost * costsFor(s.nation) * full, unit: batchOf(l.design), uses: (Object.entries(d.needs) as [StockId, number][]).map(([r, v]) => ({ id: r, label: STOCKS[r].label, perTurn: v * full })),
    says: why ?? (l.short === 'money' ? 'The treasury cannot pay for a full turn\'s work.' : share < 0.99 ? `Short of ${of}: it makes ${Math.round(share * 100)}% of a full turn's work.` : 'At work.'),
    growing: l.growUntil !== undefined ? turns(l.growUntil) : null, growCost: growCost(s), tool: PLANTS[kind].tool,
    designs: Object.keys(DESIGNS).filter((x) => DESIGNS[x].kind === kind).map((x) => ({ id: x, name: DESIGNS[x].name, why: designWhyNot(s, x) })),
  };
}
