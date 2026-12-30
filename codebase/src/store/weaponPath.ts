/** The way to every weapon, step by step (owner, 2026-12-27; docs/SPEC_WORKFLOWS.md 1): what is done, what to do now, what is under way and how long, what comes later. Each step reads the rule that would refuse the order,
 *  so a step never promises what the game then refuses. The nuclear weapon has its own steps (store/nuclearPath). The card: features/hud/PathCard. */
import { BUILDING_BY_CODE } from '@/config/buildings';
import { CARRIERS } from '@/config/carriers';
import { batchOf, DESIGNS, INTERCEPTOR, isKit, isMissileId, loadOf, MISSILES, PLANTS, SALVO, STUDIED_AT, designWord, unitOf, type PlantKind } from '@/config/armsDictionary';
import { INSTALLATION_LABEL, RAISED_AT } from '@/config/installations';
import { codeOf, MODELS, modelByCode } from '@/config/models';
import { purposeOf } from '@/config/purpose';
import { TECHS, type Tech } from '@/config/research';
import { STOCKS, TURN_DAYS, type Bag, type StockId } from '@/config/stockpiles';
import { UNIT_TYPES, type UnitType } from '@/config/units';
import { isRetired } from '@/config/unitSpecs';
import { amountOf } from '@/lib/amount';
import { money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { nationCoastal } from '@/sim/geography';
import { isCoastal } from '@/sim/infrastructure';
import { zonesOf } from '@/sim/zones';
import { forcesOf } from '@/sim/military';
import { recipeOf } from '@/sim/stockpiles';
import { domainOfType, isActive } from '@/sim/units';
import { stockToBuild } from '@/sim/developments';
import { build, priceHere, sitesCoded, startBlock, useBuildingStore, type Site } from '@/store/buildings';
import { TURN_H } from '@/store/dealCase';
import { dealsNow, mayBuild } from '@/store/dealState';
import { playerActor } from '@/store/diplomacyStore';
import { addLine, asRun, canBuildShipAt, designWhyNot, heldOf, homeFor, lineOf, plantsOf, plantView, startMaking, stopped, studyBill, studyInFactory, studyLeft, workedOn } from '@/store/plants';
import { poolShort } from '@/store/manpower';
import { baseFor, batteryBill, crewOf, modelWhyNot, priceOf, roomLeft, turnsFor } from '@/store/recruit';
import { askPlace, madeButton, noPlace } from '@/store/placing';
import { askedOf, usesOf, mayRaise, goingOn, knows, labMoney, labTurns, placesOf, startResearch, studyTurns } from '@/store/research';
import { useSimStore } from '@/store/simStore';
import { stockOf } from '@/store/stockpiles';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { loadable, siloUnits } from '@/store/silos';
import { goOn, missing, waitingList, waitsOn } from '@/store/works';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { buildingDays } from '@/sim/buildings';

/** done: nothing left to do. now: it waits for our word. going: under way. later: another step comes first. never: it cannot be done by us (buy it). */
export type StepState = 'done' | 'now' | 'going' | 'later' | 'never';
export interface Act { label: string; /** What it costs or brings, on hover. */ hint?: string; /** Does it; what came of it in words, or nothing when the map asks on. */ run: () => string | void }
export interface PathStep {
  id: string; title: string; state: StepState; says: string;
  /** Turns and dollars this step still takes. */ turns: number; cost: number;
  /** 0 to 1, while it is under way. */ bar?: number;
  /** Ours to choose: the way is done without it. */ free?: boolean;
  act?: Act;
  /** A technology others could teach us: the card asks who. */ tech?: string;
  /** Goods we are short of, to buy. */ lacks?: StockId[];
  /** Countries that would sell if they were closer to us. */ friends?: string[];
}
export interface WeaponPath {
  id: string; name: string; says: string; steps: PathStep[];
  /** How many we have now, and how many come. */ have: number; coming: number;
  /** Turns and dollars from here to one unit, all steps. */ turns: number; cost: number;
  /** The whole way in one line, and how it stands. */ line: string; stands: 'ready' | 'going' | 'steps' | 'buy';
  /** The step that waits for our word. */ next?: PathStep;
}

const now = () => useSimStore.getState().gameHours;
const me = () => playerActor() ?? '';
const nameOf = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
const an = (s: string) => `${/^[aeiou]/i.test(s) ? 'an' : 'a'} ${s}`;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const turnsTo = (h: number) => Math.max(1, Math.ceil((h - now()) / TURN_H));
const techBy = new Map(TECHS.map((t) => [t.id, t]));
export const kindName = (k: PlantKind): string => (k === 'ARMS' ? 'weapons factory' : BUILDING_BY_CODE.get(PLANTS[k].code)!.name.toLowerCase());

/* ---- where one could be built ------------------------------------------------------------------------------------------ */

let spots: { key: string; by: Map<string, { pid: number; cost: number; turns: number } | null>; why: Map<string, string> } = { key: '', by: new Map(), why: new Map() };
const fresh = () => { const key = `${me()}|${Math.floor(now() / 24)}|${useUnitStore.getState().rev}|${Math.round(useSimStore.getState().treasury / 1e8)}`; if (spots.key !== key || sitesAt !== useBuildingStore.getState().sites) { spots = { key, by: new Map(), why: new Map() }; sitesAt = useBuildingStore.getState().sites; } return spots; };
let sitesAt: unknown = null;
/** What only one province has against it: a reason that holds everywhere is the one to tell. */
const GROUND = /no zone here can take it|already built on|cannot be built|naval base of ours here|No such deposit|^At most|enemy holds|Not land|No free zone|Every deposit|nuclear weapon fell/;
/** The cheapest province of ours where this can be started today. */
export function spotFor(code: string): { pid: number; cost: number; turns: number } | null {
  const s = fresh(), hit = s.by.get(code);
  if (hit !== undefined) return hit;
  const def = BUILDING_BY_CODE.get(code)!, W = useWorldStore.getState().provinces;
  let best: { pid: number; cost: number; turns: number } | null = null, why = '';
  for (const pid of provincesOf(me())) {
    const no = startBlock(code, pid);
    if (no) { if (!why || (GROUND.test(why) && !GROUND.test(no))) why = no; continue; }
    const cost = priceHere(code, pid);
    if (!best || cost < best.cost) best = { pid, cost, turns: Math.ceil(buildingDays(def, W.get(pid)!) / TURN_DAYS) };
  }
  s.by.set(code, best); s.why.set(code, why);
  return best;
}
/** Why it can be started nowhere. */
export const noSpot = (code: string): string => { spotFor(code); return spots.why.get(code) || 'No province of ours has room for it'; };
const afford = (cost: number): string => (useSimStore.getState().treasury < cost ? ` It costs ${money(cost)}, more than we have.` : '');
/** A work under way, or what it stands still for, with the button that takes it up again. `job`: its name at the till (store/works). */
function underWay(job: string, step: PathStep): PathStep {
  const w = waitsOn(job), x = w && waitingList().find((y) => y.id === job);
  if (!x) return step;
  const says = `${step.says} It stands still: ${missing(x.why)}.`;
  if (!x.ok) return { ...step, state: 'now', says: `${says} ${x.why === 'money' ? '' : 'Buy some, or make it.'}`.trim(), lacks: x.why === 'money' ? undefined : [x.why as StockId] };
  return { ...step, state: 'now', says: `${says} There is enough again.`, act: { label: 'Go on building', hint: x.money > 0 ? `${money(x.money)} this turn` : undefined, run: () => { const r = goOn(job); return r.ok ? 'It goes on.' : r.reason ?? 'Not possible'; } } };
}
/** The step of building one of a kind: standing, going up, or where to start it. */
export function buildStep(id: string, code: string, title: string, stands: Site | undefined, says: string): PathStep {
  if (stands) return { id, title, state: 'done', says, turns: 0, cost: 0 };
  const name = BUILDING_BY_CODE.get(code)!.name.toLowerCase(), rising = sitesCoded(code).filter((s) => s.nation === me() && s.doneAt > now()).sort((a, b) => a.doneAt - b.doneAt)[0];
  if (rising) return underWay(rising.id, { id, title, state: 'going', says: `One goes up in ${nameOf(rising.pid)}.`, turns: turnsTo(rising.doneAt), cost: 0 });
  const need = BUILDING_BY_CODE.get(code)!.tech, know = need && !mayRaise(me(), code, need) ? knowStep(need, false) : null;
  if (know && know.state !== 'done') return { ...know, id, title, turns: know.turns + Math.ceil((BUILDING_BY_CODE.get(code)!.days * 0.4) / 7), says: `Before we can build ${an(name)} we have to know how. ${know.says}` };
  const at = spotFor(code);
  const bag = Object.entries(stockToBuild(code)) as [StockId, number][], short = at ? [] : bag.filter(([r, v]) => stockOf(me(), r) < v).map(([r]) => r);
  // no ground of ours will ever do: it has to be bought (a shipyard asks for a second base first, see factoryStep)
  if (!at && code !== PLANTS.SHIP.code && /cannot be built|needs a zone/i.test(noSpot(code))) return { id, title, state: 'never', says: `No ground of ours can take one: ${noSpot(code).replace(/^./, (c) => c.toLowerCase())}.`, turns: 0, cost: 0 };
  if (!at) return { id, title, state: 'now', lacks: short.length ? short : undefined, says: `We have none, and cannot start one today: ${noSpot(code).replace(/^./, (c) => c.toLowerCase())}.`, turns: Math.ceil((BUILDING_BY_CODE.get(code)!.days * 0.4) / TURN_DAYS), cost: BUILDING_BY_CODE.get(code)!.cost };
  return { id, title, state: 'now', says: `We have none. One in ${nameOf(at.pid)} costs ${money(at.cost)} and takes ${turnsText(at.turns)}.${afford(at.cost)}`, turns: at.turns, cost: at.cost,
    act: { label: `Build ${an(name)}`, hint: `In ${nameOf(at.pid)}, for ${money(at.cost)}`, run: () => { const r = build(code, at.pid); return r.ok ? `Going up in ${nameOf(at.pid)}.` : r.reason ?? 'Not possible'; } } };
}

/* ---- know-how ---------------------------------------------------------------------------------------------------------- */

/** Everything still to be found out before this is known, first things first. */
export function chainOf(tech: string, nation = me(), seen = new Set<string>()): Tech[] {
  const t = techBy.get(tech);
  if (!t || seen.has(tech) || knows(nation, tech)) return [];
  seen.add(tech);
  return [...t.needs.flatMap((n) => chainOf(n, nation, seen)), t];
}
const labLeft = (t: Tech): number => Math.max(1, Math.ceil(labTurns(me(), t) * (1 - (goingOn(me(), t.id)?.points ?? 0) / t.cost)));
/** Turns and money one of them still takes: in one factory, or in the laboratories. */
const effort = (t: Tech): { turns: number; cost: number } => {
  if (!STUDIED_AT[t.id]) return { turns: labLeft(t), cost: labLeft(t) * labMoney(me(), t) };
  const left = studyLeft(t.id);
  return { turns: left, cost: left * studyBill(t.id).money };
};
/** Turns until all of a chain is known: what does not wait for something else goes on side by side, as far as our laboratories reach; a factory works out one thing at a time. */
function turnsOf(chain: Tech[]): number {
  const end = new Map<string, number>(), busy: Record<string, number> = {}; let work = 0;
  for (const t of chain) { const kind = STUDIED_AT[t.id], e = effort(t).turns, from = Math.max(0, ...t.needs.map((n) => end.get(n) ?? 0), kind ? busy[kind] ?? 0 : 0); end.set(t.id, from + e); if (kind) busy[kind] = from + e; else work += e; }
  return Math.max(Math.ceil(work / placesOf(me()).all), ...end.values());
}
/** Everything of a chain the laboratories could begin today, but for what it asks us to have. */
const nextOf = (chain: Tech[]): Tech[] => chain.filter((t) => !STUDIED_AT[t.id] && !goingOn(me(), t.id) && t.needs.every((n) => knows(me(), n)));
/** What one of them still asks for: a university, students. */
const missingFor = (t: Tech) => askedOf(me(), t.id).find((q) => !q.ok);
export function knowStep(tech: string | undefined, right: boolean): PathStep {
  const id = 'know', title = 'Know how to make it';
  if (!tech) return { id, title, state: 'done', says: 'Every factory of the kind can make it.', turns: 0, cost: 0 };
  if (right) return { id, title, state: 'done', says: 'We hold the right to build it.', turns: 0, cost: 0 };
  const chain = chainOf(tech);
  if (!chain.length) return { id, title, state: 'done', says: `We know it: ${techBy.get(tech)?.name.toLowerCase() ?? ''}.`, turns: 0, cost: 0 };
  const first = chain[0], rest = chain.length - 1, sum = { turns: turnsOf(chain), cost: chain.reduce((n, t) => n + effort(t).cost, 0) };
  const then = rest ? ` ${rest === 1 ? 'One more thing' : `${rest} more things`} to find out after it: ${chain.slice(1).map((t) => t.name.toLowerCase()).join(', ')}.` : '';
  const base = { id, title, ...sum, tech: first.id }, lesson = dealsNow().learning.find((l) => l.nation === me() && chain.some((t) => t.id === l.what));
  if (lesson) { const t = turnsTo(lesson.ready); return { ...base, tech: undefined, state: 'going', says: `We are being taught: ${techBy.get(lesson.what)!.name.toLowerCase()}, ${turnsText(t)} more.${then}`, turns: Math.max(t, sum.turns - effort(techBy.get(lesson.what)!).turns + t) }; }
  const kind = STUDIED_AT[first.id];
  if (!kind) {
    const on = goingOn(me(), first.id), e = effort(first).turns, p = placesOf(me()), room = Math.max(on ? 0 : 1, p.all - p.used), all = nextOf(chain), can = all.filter((t) => !missingFor(t)).slice(0, room), stuck = can.length ? undefined : all.find((t) => missingFor(t)), wants = stuck && missingFor(stuck);
    if (stuck && wants) {
      const b = wants.code ? buildStep(id, wants.code, title, undefined, '') : null, short = `${cap(stuck.name.toLowerCase())} asks for ${wants.says.charAt(0).toLowerCase()}${wants.says.slice(1)}${wants.have > 0 ? `, and we have ${Math.floor(wants.have)}` : ''}.`;
      if (!on || b?.act) return { ...base, state: b ? b.state : 'now', lacks: b?.lacks, act: b?.act, says: `${short} ${b?.says ?? 'Schools and universities bring them.'}`, turns: sum.turns + (b?.turns ?? 0), cost: sum.cost + (b?.cost ?? 0) };
    }
    // one of several stands still while another goes on: that is what holds everything up later, so it is said now
    const halt = chain.map((t) => ({ t, w: goingOn(me(), t.id)?.waits })).find((x) => x.w && x.t !== first);
    if (halt && on && !on.waits && !can.length) { const short = (Object.entries(usesOf(halt.t.id)) as [StockId, number][]).filter(([r, v]) => stockOf(me(), r) < v).map(([r]) => r); return { ...base, state: 'now', lacks: short.length ? short : undefined, says: `Our laboratories work on ${first.name.toLowerCase()}, ${turnsText(e)} more. But our work on ${halt.t.name.toLowerCase()} stands still: it waits for ${halt.w}. ${short.length ? 'Buy some, or make it.' : ''}`.trim(), bar: on.points / first.cost }; }
    const dry = on?.waits ? (Object.entries(usesOf(first.id)) as [StockId, number][]).filter(([r, v]) => stockOf(me(), r) < v).map(([r]) => r) : [];
    if (on?.waits && !can.length) return { ...base, state: 'now', lacks: dry.length ? dry : undefined, says: `Our work on ${first.name.toLowerCase()} stands still: it waits for ${on.waits}. ${dry.length ? 'Buy some, or make it.' : ''}`.trim(), bar: on.points / first.cost };
    if (on && !can.length) return { ...base, state: 'going', says: `Our laboratories work on ${first.name.toLowerCase()}, ${turnsText(e)} more.${then}`, bar: on.points / first.cost };
    return { ...base, state: 'now', says: `Our laboratories can ${on ? 'take on more at once' : 'find it out'}: ${can.map((t) => t.name.toLowerCase()).join(', ') || first.name.toLowerCase()}, ${turnsText(effort(can[0] ?? first).turns)}.${on ? '' : then}`, act: { label: 'Set our laboratories to it', hint: `${money(can.reduce((n, t) => n + labMoney(me(), t), 0))} a turn, and prestige`, run: () => { const all = (can.length ? can : [first]).map((t) => startResearch(t.id)), good = all.filter((r) => r.ok).length; return good ? `Our laboratories are on ${good === 1 ? 'it' : `${good} of them`}.` : all[0].reason ?? 'Not possible'; } } };
  }
  const at = plantsOf(me()).find((s) => lineOf(s.id).study === first.id), e = effort(first);
  if (at) return underWay(`line:${at.id}`, { ...base, state: 'going', says: `The factory in ${nameOf(at.pid)} works on ${first.name.toLowerCase()}, ${turnsText(e.turns)} more.${then}`, bar: workedOn(me(), first.id) / studyTurns(first) });
  const plants = plantsOf(me()).filter((s) => PLANTS[kind].code === s.code && lineOf(s.id).level > 0);
  if (!plants.length) return { ...base, state: 'later', says: `${cap(an(kindName(kind)))} of ours has to work it out: ${first.name.toLowerCase()}, ${turnsText(e.turns)}. Or a country that knows it teaches us.${then}` };
  return { ...base, state: 'now', says: `One of our factories can work it out: ${first.name.toLowerCase()}, ${turnsText(e.turns)}, ${money(e.cost)} in all. It makes nothing meanwhile.${then}`,
    act: { label: 'Set a factory to it', hint: `${money(studyBill(first.id).money)} a turn`, run: () => { const r = studyInFactory(first.id); return r.ok ? `The factory in ${r.where} is on it.` : r.reason ?? 'Not possible'; } } };
}

/* ---- goods -------------------------------------------------------------------------------------------------------------- */

function goodsStep(bag: Bag, title: string, enough: boolean): PathStep {
  const rows = (Object.entries(bag) as [StockId, number][]).filter(([, v]) => v > 0), say = (l: [StockId, number][]) => l.map(([r, v]) => `${amountOf(r, v)} of ${STOCKS[r].label.toLowerCase()}`).join(', ');
  const lack = enough ? [] : rows.filter(([r, v]) => stockOf(me(), r) < v);
  if (!lack.length) return { id: 'goods', title, state: 'done', says: enough ? 'It is all in them already.' : rows.length ? `It takes ${say(rows)}. We have it.` : 'It takes money alone.', turns: 0, cost: 0 };
  return { id: 'goods', title, state: 'now', says: `Short of ${lack.map(([r, v]) => `${STOCKS[r].label.toLowerCase()}: ${amountOf(r, Math.max(0, Math.floor(stockOf(me(), r))))} of ${amountOf(r, v)}`).join(', ')}. Buy it, or build the works that make it. The factory can start with what there is.`, turns: 0, cost: 0, lacks: lack.map(([r]) => r) };
}

/* ---- the way -------------------------------------------------------------------------------------------------------------- */

const has = (id: string): { have: number; coming: number } => {
  if (isMissileId(id) || id === INTERCEPTOR) return { have: heldOf(me(), id), coming: 0 };
  if (isKit(id)) return { have: useUnitStore.getState().units.filter((u) => u.nation === me() && u.kit?.includes(id)).length, coming: 0 };
  let have = 0, coming = 0;
  for (const u of useUnitStore.getState().units) if (u.nation === me() && u.strength > 0 && codeOf(u) === id) { if (isActive(u)) have++; else coming++; }
  return { have, coming };
};
const formingOf = (id: string): number => { const t = useUnitStore.getState().units.flatMap((u) => (u.nation === me() && codeOf(u) === id && u.order?.kind === 'FORMING' && !u.order.rest ? [u.order.until] : [])); return t.length ? turnsTo(Math.min(...t)) : 0; };

/** Room for it: at a base of its kind, or, for soldiers, in the army. */
function baseStep(type: UnitType, code: string): PathStep {
  const kind = RAISED_AT[domainOfType(type)], label = INSTALLATION_LABEL[kind].toLowerCase(), title = `Have room for it at ${an(label)}`, u = useUnitStore.getState(), at = unitOf(code) ? homeFor(code) : { base: baseFor(me(), type), build: undefined as number | undefined };
  if (at.base !== undefined && roomLeft(me(), type)) return { id: 'base', title, state: 'done', says: `The one in ${nameOf(at.base)} has room.`, turns: 0, cost: 0 };
  if (kind === 'NAVAL_YARD' && !nationCoastal(me())) return { id: 'base', title, state: 'never', says: 'We have no coast: a ship of ours would have nowhere to live.', turns: 0, cost: 0 };
  const rising = Object.keys(u.building).map(Number).find((p) => (u.makes[p] ?? 'ACADEMY') === kind && controllerOf(p) === me());
  if (rising !== undefined) return underWay(`base:${rising}`, { id: 'base', title, state: 'going', says: `One goes up in ${nameOf(rising)}.`, turns: turnsTo(u.building[rising]), cost: 0 });
  const W = useWorldStore.getState().provinces, taken = new Set(u.installations.filter((i) => i.kind === kind).map((i) => i.province));
  const spot = at.build ?? provincesOf(me()).filter((p) => !taken.has(p) && u.building[p] === undefined && controllerOf(p) === me() && (kind !== 'NAVAL_YARD' || isCoastal(W.get(p)!))).sort((a, b) => W.get(b)!.data.population - W.get(a)!.data.population || a - b)[0];
  if (spot === undefined) return { id: 'base', title, state: 'now', says: 'Every one we have is full, and there is no province left for another. Move or disband a unit.', turns: 0, cost: 0 };
  const cost = u.baseCost(spot, kind);
  return { id: 'base', title, state: 'now', says: `${taken.size ? 'Every one we have is full' : 'We have none'}. A new one in ${nameOf(spot)} costs ${money(cost)}.${afford(cost)}`, turns: 12, cost,
    act: { label: `Build ${an(label)}`, hint: `In ${nameOf(spot)}, for ${money(cost)}`, run: () => { const r = useUnitStore.getState().buildBase(spot, kind); return r.ok ? `Going up in ${nameOf(spot)}.` : r.reason ?? 'Not possible'; } } };
}

/** The factory: the right kind, large enough, and for a ship by water that floats it. */
function factoryStep(id: string, kind: PlantKind): PathStep {
  const name = kindName(kind), title = `Have ${an(name)}`, all = plantsOf(me()).filter((s) => s.code === PLANTS[kind].code), slips = CARRIERS[id]?.yard ?? 1;
  const type = kind === 'SHIP' ? modelByCode.get(id)!.type : undefined, fits = all.filter((s) => lineOf(s.id).level > 0 && (!type || !canBuildShipAt(type, s.pid, id)));
  const big = fits.find((s) => lineOf(s.id).level >= slips);
  if (big) return { id: 'factory', title, state: 'done', says: fits.length === 1 ? `Ours stands in ${nameOf(big.pid)}.` : `We have ${fits.length}.`, turns: 0, cost: 0 };
  if (kind === 'SHIP' && !nationCoastal(me())) return { id: 'factory', title, state: 'never', says: 'We have no coast to build it on.', turns: 0, cost: 0 };
  // one that only has to grow: a larger yard, or an ammunition factory that becomes a weapons factory
  const grow = fits.sort((a, b) => lineOf(b.id).level - lineOf(a.id).level)[0] ?? (kind === 'ARMS' ? all[0] ?? sitesCoded(PLANTS.ARMS.code).map(asRun).find((s) => s.nation === me() && s.doneAt <= now()) : undefined);
  if (grow) {
    const l = lineOf(grow.id), p = PLANTS[kind], cost = BUILDING_BY_CODE.get(grow.code)!.cost * p.grow.share, what = kind === 'ARMS' && l.level === 0 ? `The ammunition factory in ${nameOf(grow.pid)} can grow into one` : `The one in ${nameOf(grow.pid)} is too small: it has ${l.level} of the ${slips} slips it takes`;
    if (l.growUntil !== undefined) return underWay(`grow:${grow.id}`, { id: 'factory', title, state: 'going', says: `The one in ${nameOf(grow.pid)} is growing.`, turns: turnsTo(l.growUntil) + (slips - l.level - 1 > 0 ? (slips - l.level - 1) * p.grow.turns : 0), cost: 0 });
    const steps = Math.max(1, slips - l.level);
    return { id: 'factory', title, state: 'now', says: `${what}: ${money(cost)}, ${turnsText(p.grow.turns)}.${afford(cost)}`, turns: steps * p.grow.turns, cost: steps * cost, act: { label: kind === 'ARMS' && l.level === 0 ? 'Grow it' : 'Add a slip', hint: money(cost), run: () => { const r = addLine(grow.id); return r.ok ? `The factory in ${nameOf(grow.pid)} is growing.` : r.reason ?? 'Not possible'; } } };
  }
  const s = buildStep('factory', PLANTS[kind].code, title, undefined, '');
  if (kind === 'SHIP' && s.state === 'now' && !s.act && !useUnitStore.getState().installations.some((i) => i.nation === me() && i.kind === 'NAVAL_YARD' && !i.lease)) { const b = baseStep('FRIGATE', 'NAV-04'); return { ...s, says: 'A shipyard grows out of a naval base of ours. Build that first.', act: b.act, turns: s.turns + b.turns, cost: s.cost + b.cost, ...(b.state === 'going' ? { state: 'going' as const, says: `A shipyard grows out of a naval base: ${b.says.replace(/^./, (c) => c.toLowerCase())}` } : {}) }; }
  // our bases have no shore left beside them: another base, where there is more
  if (kind === 'SHIP' && s.state === 'now' && !s.act && !s.lacks) {
    const u = useUnitStore.getState(), has = new Set(u.installations.filter((i) => i.kind === 'NAVAL_YARD').map((i) => i.province)), rising = Object.keys(u.building).map(Number).find((p) => u.makes[p] === 'NAVAL_YARD' && controllerOf(p) === me()), W = useWorldStore.getState().provinces;
    if (rising !== undefined) return underWay(`base:${rising}`, { ...s, state: 'going', says: `A naval base with room for a shipyard goes up in ${nameOf(rising)}.`, turns: s.turns + turnsTo(u.building[rising]) });
    const at = provincesOf(me()).filter((p) => !has.has(p) && u.building[p] === undefined && controllerOf(p) === me() && isCoastal(W.get(p)!) && zonesOf(p).filter((z) => z.g.includes('coast')).length > 1).sort((a, b) => W.get(b)!.data.population - W.get(a)!.data.population || a - b)[0];
    if (at === undefined) return { ...s, state: 'never', says: 'There is no room on our coast for a shipyard: buy our ships.' };
    const cost = u.baseCost(at, 'NAVAL_YARD');
    return { ...s, says: `A shipyard grows out of a naval base, and none of ours has room beside it. A new base in ${nameOf(at)} has: ${money(cost)}.${afford(cost)}`, turns: s.turns + 12, cost: s.cost + cost, act: { label: 'Build a naval base', hint: `In ${nameOf(at)}, for ${money(cost)}`, run: () => { const r = useUnitStore.getState().buildBase(at, 'NAVAL_YARD'); return r.ok ? `Going up in ${nameOf(at)}.` : r.reason ?? 'Not possible'; } } };
  }
  return s;
}

/** Making them: which factory, how many of how many, how long. */
function makeStep(id: string, need: number): PathStep {
  const d = DESIGNS[id], word = need === 1 ? an(designWord(1, id)) : `${need} ${designWord(need, id)}`, title = `Make ${word}`, held = heldOf(me(), id), count = isMissileId(id) || id === INTERCEPTOR, left = count ? need : Math.max(0, need - held);
  // set up for it, and at work on one
  const on = plantsOf(me()).filter((s) => { const l = lineOf(s.id); return l.design === id && l.level > 0 && !l.study && !stopped(s) && !!plantView(s.id)?.bar; });
  if (!count && held >= need) return { id: 'make', title, state: 'done', says: need === 1 ? 'One stands finished.' : `${held} stand finished.`, turns: 0, cost: 0 };
  const abroad = dealsNow().arms.find((o) => o.buyer === me() && o.design === id);
  const v = on.map((s) => plantView(s.id)!).sort((a, b) => a.bar!.left - b.bar!.left)[0];
  if (v) return { id: 'make', title, state: 'going', says: v.rest === 'setting' ? `The factory in ${nameOf(v.pid)} is being set up for it.${count ? ` We hold ${held}.` : ''}` : v.perTurn <= 0 ? v.says : `${v.bar!.done} of ${v.bar!.all} turns done in ${nameOf(v.pid)}.${count ? ` We hold ${held}.` : ''}`, turns: v.bar!.left, cost: Math.max(0, left - lineOf(on.find((s) => s.pid === v.pid)!.id).part) * d.cost, bar: v.bar!.share };
  if (abroad) return { id: 'make', title, state: 'going', says: `${abroad.left} of ${abroad.total} still to come from ${useWorldStore.getState().nations.get(abroad.seller)?.name ?? 'abroad'}.`, turns: turnsTo(abroad.due), cost: abroad.left * abroad.price };
  const tool = PLANTS[d.kind].tool, turns = Math.ceil(left / d.perTurn), able = plantsOf(me()).filter((s) => !stopped(s) && designWhyNot(s, id) === null && lineOf(s.id).level > 0);
  const same = able.find((s) => lineOf(s.id).design === id && !lineOf(s.id).study), rests = (s: Site) => { const v = plantView(s.id); return !!v && !v.study && v.perTurn <= 0; }, best = same ?? able.find(rests) ?? able.find((s) => !lineOf(s.id).study) ?? able[0];
  const setup = same ? { turns: 0, cost: 0 } : { turns: tool.turns, cost: tool.cost };
  const cost = left * d.cost + setup.cost, all = setup.turns + turns, base = { id: 'make', title, turns: all, cost };
  if (!best) return { ...base, state: 'later', says: `One factory makes ${d.perTurn >= 1 ? `${d.perTurn} a turn` : `one in ${Math.round(1 / d.perTurn)} turns`}: ${turnsText(all)}, ${money(cost)}.` };
  const busy = lineOf(best.id).study ? ' It leaves what it works out for now.' : !rests(best) && !same ? ` It stops making ${designWord(2, lineOf(best.id).design)}.` : '';
  return { ...base, state: 'now', says: `${count ? `We hold ${held}. ` : ''}The factory in ${nameOf(best.pid)} can: ${turnsText(all)}, ${money(cost)} in all.${busy}`,
    act: { label: count ? `Make ${need}` : 'Build it', hint: setup.cost ? `${money(setup.cost)} to set it up now, the rest as they are made` : 'Paid as they are made', run: () => { const r = startMaking(best.id, id, Math.ceil(need / loadOf(id))); return r.ok ? `The factory in ${nameOf(best.pid)} is on it.` : r.reason ?? 'Not possible'; } } };
}

/** The last step: people take it over, and it stands on the map. */
function recruitStep(id: string, ready: boolean): PathStep {
  if (isKit(id)) { const b = madeButton(id); return { id: 'recruit', title: 'Give them to a brigade', state: b ? 'now' : 'later', says: b ? `${b.hint}.` : ready ? 'No brigade of ours can carry them now.' : 'A brigade carries them from then on.', turns: 0, cost: 0, act: b ? { label: b.label, hint: b.hint, run: b.run } : undefined }; }
  const x = modelByCode.get(id)!, unit = unitOf(id), title = 'Place it on the map', forming = formingOf(id);
  const battery = batteryBill(me(), id), crew = battery ?? (unit ? crewOf(me(), id) : { money: priceOf(me(), x.type, id), bag: {} }), turns = battery || !unit ? turnsFor(me(), x.type, id) : unit.turns, people = poolShort(me(), x.type);
  if (!ready) return forming ? { id: 'recruit', title, state: 'going', says: `One is forming.`, turns: forming, cost: 0 } : { id: 'recruit', title, state: 'later', says: `It forms in ${turnsText(turns)}${crew.money ? ` and costs ${money(crew.money)}` : ''}.`, turns, cost: crew.money };
  if (people) return { id: 'recruit', title, state: 'now', says: `${people}.`, turns, cost: crew.money };
  const b = unit ? madeButton(id) : null, go = b ? { label: b.label, hint: b.hint, run: b.run } : (unit && !battery) || noPlace(id) ? undefined : { label: 'Choose where', hint: crew.money ? `It costs ${money(crew.money)}` : 'It costs nothing more', run: () => { const r = askPlace(id); return r.ok ? undefined : r.reason ?? 'Not possible'; } };
  return { id: 'recruit', title, state: 'now', says: `Everything is ready: it forms in ${turnsText(turns)}${crew.money ? `, for ${money(crew.money)}` : ''}.${afford(crew.money)}${forming ? ' One more is forming already.' : ''}`, turns, cost: crew.money, act: go };
}

/** What fires a missile: a battery on the ground, a silo, a warship. */
function launcherStep(id: string): PathStep {
  const title = id === INTERCEPTOR ? 'Have air defence to fire them' : 'Have something to fire them', us = useUnitStore.getState().units.filter((u) => u.nation === me() && u.strength > 0);
  if (id === INTERCEPTOR) { const sites = ['MIL-04', 'MIL-07', 'MIL-08'].flatMap((c) => sitesCoded(c)).filter((s) => s.nation === me() && s.doneAt <= now()); return buildStep('launcher', 'MIL-04', title, sites[0], `${sites.length} of our sites ${sites.length === 1 ? 'shoots' : 'shoot'} with them.`); }
  const n = us.filter((u) => loadable(u).includes(id as keyof typeof MISSILES)).length, silos = siloUnits(me()).length;
  if (n || silos) return { id: 'launcher', title, state: 'done', says: [n ? `${n} of our units can` : '', silos ? `${silos} of our silos can` : ''].filter(Boolean).join(', ') + '.', turns: 0, cost: 0 };
  return { id: 'launcher', title, state: 'now', says: `We have none. ${MISSILES[id as keyof typeof MISSILES].as === 'BALLISTIC' ? 'A ballistic missile launcher or a silo fires it.' : 'A missile launcher, a warship or a silo fires it.'}`, turns: 0, cost: 0 };
}
/** The unit that would fire it, for the button that shows its own way. */
export const launcherOf = (id: string): string | null => (id === 'NUKE' ? 'ADA-04' : !isMissileId(id) ? null : MISSILES[id].as === 'BALLISTIC' ? 'ADA-04' : MISSILES[id].land ? 'FIR-03' : 'ADA-05');

/** An ordinary army has it without a factory: rifle brigades, air defence, satellites. */
function plainPath(id: string): PathStep[] {
  const x = modelByCode.get(id)!, why = modelWhyNot(me(), x), dom = domainOfType(x.type), gen = !why || /^Needs research|^Opens/.test(why) ? null : why;
  const know = gen ? { ...knowStep(undefined, false), state: 'never' as const, says: `${gen}. A country that makes it can sell it to us, or the right to build it.` } : knowStep(x.tech, mayBuild(me(), id));
  const base = dom === 'naval' && !nationCoastal(me()) ? { id: 'base', title: 'Have a naval base', state: 'never' as const, says: 'We have no coast to sail from.', turns: 0, cost: 0 } : baseStep(x.type, id);
  const goods = goodsStep(recipeOf(x.type), 'Have the goods', false), ready = know.state === 'done' && base.state === 'done' && goods.state === 'done';
  return [know, base, goods, recruitStep(id, ready)];
}

/** A missile battery: missiles for it to fire, then the launchers are bought with it. */
function batteryPath(id: string): PathStep[] {
  const x = modelByCode.get(id)!, bill = batteryBill(me(), id)!, plain = x.type === 'BALLISTIC' ? 'SRBM' : id === 'ADA-05' ? 'ANTI_SHIP' : 'CRUISE';
  const missiles: PathStep[] = bill.why ? [factoryStep(plain, 'MISSILE'), makeStep(plain, SALVO)] : [], know = knowStep(x.tech, mayBuild(me(), id)), base = baseStep(x.type, id), goods = goodsStep(bill.bag, 'Have the goods for its launchers', false);
  return [...missiles, know, base, goods, recruitStep(id, !bill.why && [know, base, goods].every((s) => s.state === 'done'))];
}

/** Everything the player can work towards, by kind, plainest first. */
export type PathGroup = 'AIR' | 'SEA' | 'MISSILES' | 'LAND' | 'KIT' | 'NUKE';
export const PATH_GROUPS: Record<PathGroup, string> = { AIR: 'Aircraft', SEA: 'Ships and submarines', MISSILES: 'Missiles', LAND: 'Brigades, tanks and guns', KIT: 'What our soldiers carry', NUKE: 'Nuclear weapons' };
const groupOfUnit = (t: UnitType): PathGroup => (UNIT_TYPES[t].domain === 'naval' ? 'SEA' : UNIT_TYPES[t].domain === 'air' || UNIT_TYPES[t].domain === 'drone' ? 'AIR' : 'LAND');
export const PATH_IDS: Record<PathGroup, string[]> = { AIR: [], SEA: [], MISSILES: [...Object.keys(MISSILES), INTERCEPTOR], LAND: [], KIT: Object.keys(DESIGNS).filter(isKit), NUKE: ['NUKE'] };
for (const x of MODELS) if (!isRetired(x.code)) PATH_IDS[groupOfUnit(x.type)].push(x.code);
/** The kind the list opens on: what the player looked at last, or came from. */
export const pathPage: { group: PathGroup } = { group: 'AIR' };
export const pathName = (id: string): string => (id === 'NUKE' ? 'Nuclear weapon' : DESIGNS[id]?.name ?? modelByCode.get(id)?.name ?? id);

/** The nuclear steps stand in their own file, and put themselves here (store/nuclearPath). */
export const nuclear: { steps: () => PathStep[]; have: () => number } = { steps: () => [], have: () => 0 };

export function pathOf(id: string): WeaponPath {
  const d = DESIGNS[id], count = isMissileId(id) || id === INTERCEPTOR;
  let steps: PathStep[];
  if (id === 'NUKE') steps = nuclear.steps();
  else if (!d) steps = plainPath(id);
  else if (batteryBill(me(), id)) steps = batteryPath(id);
  else {
    const need = batchOf(id)?.size ?? 20, tech = d.tech ?? modelByCode.get(id)?.tech, enough = !count && heldOf(me(), id) >= need;
    const abroad = dealsNow().arms.some((o) => o.buyer === me() && o.design === id), skip = enough || (abroad && !count);
    const done = (s: PathStep, says: string): PathStep => ({ id: s.id, title: s.title, state: 'done', says, turns: 0, cost: 0 });
    const say = enough ? 'Not needed: they are made.' : 'Not needed: we buy them.';
    const factory = factoryStep(id, d.kind); let know = knowStep(tech, mayBuild(me(), id));
    // what a factory of its kind has to work out begins when that factory stands
    if (tech && know.state !== 'done' && factory.state !== 'done') { const own = chainOf(tech).filter((t) => STUDIED_AT[t.id]).reduce((n, t) => n + effort(t).turns, 0); if (own) know = { ...know, turns: Math.max(know.turns, factory.turns + own) }; }
    // a carrier wants a navy that has sailed before
    if (know.state === 'done' && CARRIERS[id] && !skip) { const why = plantsOf(me()).filter((s) => s.code === PLANTS.SHIP.code).map((s) => designWhyNot(s, id)).find((w) => w && /trained navy/.test(w)); if (why) know = { ...know, state: 'now', says: `${why}. Build smaller ships first.` }; }
    const make = makeStep(id, need), goods = goodsStep(Object.fromEntries((Object.entries(d.needs) as [StockId, number][]).map(([r, v]) => [r, v * Math.max(1, need - (count ? 0 : heldOf(me(), id)))])), 'Have the goods that go into it', enough || abroad);
    if (make.state === 'later' && factory.state === 'done' && know.state === 'done') { make.state = 'now'; make.says = `Every factory of ours that could stands still or is taken. ${make.says}`; }
    steps = [skip ? done(factory, say) : factory, skip ? done(know, say) : know, goods, make];
    if (count) steps.push(launcherStep(id));
    else if (isKit(id)) steps.push(recruitStep(id, enough));
    else { const x = modelByCode.get(id)!, base = baseStep(x.type, id); steps.push(base, recruitStep(id, enough && base.state === 'done')); }
  }
  // goods and room are steps only while they are missing: factory, research, make, place
  steps = steps.filter((s) => s.state !== 'done' || (s.id !== 'goods' && s.id !== 'base'));
  // what we can never make leaves only what buying it takes: nobody should lay in steel for it
  if (id !== 'NUKE' && steps.some((s) => s.state === 'never')) steps = steps.some((s) => s.id === 'base' && s.state === 'never') ? steps.filter((s) => s.id === 'base') : steps.filter((s) => s.state === 'never' || (['base', 'recruit', 'launcher'].includes(s.id)));
  const { have, coming } = id === 'NUKE' ? { have: nuclear.have(), coming: 0 } : has(id), open = steps.filter((s) => s.state !== 'done' && !s.free), never = [...steps].reverse().find((s) => s.state === 'never');
  // goods and a base can be had while the factory works: the longest of the side ways counts, the rest follow one another
  const side = (s: PathStep) => s.id === 'base' || s.id === 'goods' || (id === 'NUKE' && s.id === 'factory'), turns = Math.max(steps.filter((s) => !side(s) && s.id !== 'recruit').reduce((n, s) => n + s.turns, 0) - (steps.find((s) => s.id === 'factory')?.tech ? Math.min(steps.find((s) => s.id === 'factory')!.turns, steps.find((s) => s.id === 'know')?.turns ?? 0) : 0), ...steps.filter(side).map((s) => s.turns), 0) + (steps.find((s) => s.id === 'recruit')?.turns ?? 0), cost = steps.reduce((n, s) => n + s.cost, 0);
  const next = open.find((s) => s.state === 'now' && (s.act || s.id === 'uranium') && s.id !== 'goods') ?? open.find((s) => s.state === 'now'), last = steps[steps.length - 1], going = open.find((s) => s.state === 'going');
  const recruit = last?.id === 'recruit' && last.state === 'now' && !!last.act;
  const stands: WeaponPath['stands'] = never ? 'buy' : recruit || (count && open.length <= 1 && open[0]?.id === 'make' && open[0].state === 'now') ? 'ready' : !next && going ? 'going' : going && next?.id === 'goods' ? 'going' : 'steps';
  const line = never ? never.says : stands === 'ready' ? (count ? 'Ready to make' : isKit(id) ? 'Ready to hand out' : 'Ready to recruit') : stands === 'going' ? `On its way, ${turnsText(Math.max(1, turns))}` : open.length ? `${open.length} step${open.length === 1 ? '' : 's'} left, about ${turnsText(Math.max(1, turns))}` : 'All done';
  return { id, name: pathName(id), says: id === 'NUKE' ? 'Keeps others from attacking us, or destroys a city. The whole world answers.' : purposeOf(id), steps, have, coming, turns, cost, line, stands, next };
}
/** The generation our industry stands at, for the words of a card. */
export const ourGeneration = (): number => forcesOf(me()).generation;
