import { MIX } from '@/config/unitJobs';
import { groundsOf } from '@/sim/orbat';
import { freeTitle, titlesIn } from '@/config/unitNames';
import { START_FORCE } from '@/config/govern';
import { PLAN } from '@/config/aiPlans';
import { armyShare, plans, shrank } from '@/store/aiPlans';
import { armySize } from '@/sim/unitChannel';
/**
 * Recruiting by model (P-041): what a nation may raise, what it costs, the
 * AI's own recruiting, and the running cost of what the player raised. The
 * player raises through useUnitStore.raise(type, province, code); the AI goes
 * through the same installations, build times, years, technology and hardware
 * generation.
 */
import { atHome } from '@/sim/homeChannel';
import { oreOf } from '@/sim/oreChannel';
import { newcomers, poolShort } from '@/store/manpower';
import type { Province } from '@/types';
import type { InstallationKind } from '@/config/installations';
import type { Installation } from '@/sim/orbat';
import { useWorldStore } from '@/store/worldStore';
import { isCoastal } from '@/sim/infrastructure';
import { FIRST_POWER, KEEP_MOST, MODELS, modelByCode, UNIT_PRICE, WAGE_SPREAD, weightOf, PLAIN, UPKEEP_SHARE, STORAGE_SHARE, type ModelDef } from '@/config/models';
import { UNIT_TYPES, ORBAT, MANPOWER, type UnitType } from '@/config/units';
import type { Bag } from '@/config/stockpiles';
import { INSTALLATIONS, RAISE_TURNS, RAISED_AT } from '@/config/installations';
import { isRetired, upkeepShareOf, turnsOfModel } from '@/config/unitSpecs';
import { TURN_DAYS } from '@/config/stockpiles';
import { recipeOf } from '@/sim/stockpiles';
import { bagShort, spendBag } from '@/store/stockpiles';
import { aiPay } from '@/store/aiTreasury';
import { mayBuild } from '@/store/dealState';
import { TECHS } from '@/config/research';
import { DESIGNS, isKit, LAUNCHERS, MISSILE_IDS, MISSILES, pieces, PLANTS, SALVO, unitOf } from '@/config/armsDictionary';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { giveKit, heldOf, madeOf, plantsOf, readyMade, takeMade, wantMade } from '@/store/plants';
import { aiWorksMonth, growArms } from '@/store/aiArms';
import { MILITARY, genQuality } from '@/config/military';
import { forcesOf } from '@/sim/military';
import { nationCoastal } from '@/sim/geography';
import { devIndex } from '@/config/economy';
import { perCapitaFor } from '@/sim/economy';
import { countsOf } from '@/sim/orbat';
import { dutyOf } from '@/store/buildingWork';
import { drives, domainOfType, domainWeight, powerDomain, freshRecord, isActive, type Unit } from '@/sim/units';
import { isSovereign } from '@/sim/sovereignty';
import { knows, perkOf } from '@/store/research';
import { UNIT_STATE } from '@/config/combatDictionary';
import { capOn, placesFor, zoneOfBase } from '@/store/baseRoom';
import { landZones } from '@/sim/zones';
import { controllerOf, defenceRate, mapEnemies, useUnitStore } from '@/store/unitStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { hard } from '@/store/hardness';
import { recruitRefusal } from '@/sim/stockChannel';
import { leaseBill } from '@/sim/leaseChannel';
import { BASE_CODE } from '@/config/developments';
import { upkeepShare } from '@/sim/developments';

const DAY = 24;

/** Why `nation` cannot raise this model today, or null. */
export function modelWhyNot(nation: string, x: ModelDef): string | null {
  if (isRetired(x.code)) return 'Retired from service';
  // what a plant makes is opened by its research, or by a licence to build it (S7c), whatever our industry's generation (A3)
  if (unitOf(x.code) && mayBuild(nation, x.code)) return null;
  if (x.tech && !knows(nation, x.tech)) return `Needs research: ${TECHS.find((k) => k.id === x.tech)?.name ?? x.tech}`;
  if (!unitOf(x.code) && forcesOf(nation).generation + 0.5 < x.gen && !mayBuild(nation, x.code)) return `Our industry is not up to it (needs generation ${x.gen})`;
  return null;
}

/** Dollars to raise one green unit of this kind: what the thing is, then a little by what people are paid here (SPEC_REALISM 4.3), and more while the arms industry is short of what it needs. Infinity where there is no sea to sail it on. */
export function priceOf(nation: string, type: UnitType, code?: string): number {
  const x = code ? modelByCode.get(code) : undefined, dom = powerDomain(domainOfType(type));
  if (dom === 'naval' && !nationCoastal(nation)) return Infinity;
  return UNIT_PRICE[type] * (x ? x.power * x.cost : 1) * (1 + WAGE_SPREAD[dom] * devIndex(perCapitaFor(nation))) / defenceRate(nation) * perkOf(nation, 'raiseCost') * (type === 'INFANTRY' ? 1 - oreOf(nation, 'cotton') : 1);
}

/** The power one new unit joins with: the average of its own arm, or, where it is the first of its arm, what such a thing is worth in the world. */
export function joinPower(nation: string, u: Pick<Unit, 'type' | 'model'>, army: readonly Unit[] = useUnitStore.getState().units): number {
  const f = forcesOf(nation), dom = powerDomain(domainOfType(u.type)), w = domainWeight(army, nation, dom);
  return weightOf(u) * (w > 0 && f[dom] > 0 ? f[dom] / w : FIRST_POWER[dom] * genQuality(f.generation));
}

/** A year of keeping one: a share of what such a unit is worth in this country's own army, so a rich army costs what rich armies cost. */
export function keepPerYear(nation: string, type: UnitType, code?: string, army: readonly Unit[] = useUnitStore.getState().units): number {
  const f = forcesOf(nation), dom = powerDomain(domainOfType(type)), x = code ? modelByCode.get(code) : undefined, price = priceOf(nation, type, code);
  if (!Number.isFinite(price)) return 0;
  const edge = f.stock / Math.max(1, f.budget * MILITARY.serviceLife * MILITARY.equipShare), first = domainWeight(army, nation, dom) <= 0 || f[dom] <= 0 || edge <= 0;
  const own = first ? price : (joinPower(nation, { type, model: code }, army) * 1e9 * (x ? x.cost / x.power : 1)) / (genQuality(f.generation) * edge);
  return Math.min(own, KEEP_MOST * price) * upkeepShareOf(code, UPKEEP_SHARE);
}

/** What a unit out of a plant still takes when it forms (A5): ninety tanks are not yet a brigade, so its soldiers, trucks and shells cost what an infantry brigade does. Aircraft, ships and missile batteries are bought whole. */
export function crewOf(nation: string, code: string): { money: number; bag: Bag } {
  return unitOf(code) && domainOfType(modelByCode.get(code)!.type) === 'land' ? { money: priceOf(nation, 'INFANTRY', PLAIN.INFANTRY), bag: recipeOf('INFANTRY') } : { money: 0, bag: {} };
}

/** A missile battery is recruited at an air base once we hold a salvo it can fire (owner, 2026-12-29): the launchers are bought with it, for their money and goods. Launchers a factory finished are used first, and cost nothing more. */
export const shotsFor = (nation: string, code: string): number => MISSILE_IDS.reduce((n, id) => n + ((MISSILES[id].as === 'BALLISTIC') === (modelByCode.get(code)!.type === 'BALLISTIC') ? heldOf(nation, id) : 0), 0);
export function batteryBill(nation: string, code: string): { money: number; bag: Bag; why: string | null } | null {
  const d = LAUNCHERS[code], n = d?.size ?? 0;
  if (!d || madeOf(nation, code) >= n) return null;
  return { money: d.cost * n, bag: Object.fromEntries(Object.entries(d.needs).map(([r, v]) => [r, Math.ceil(v! * n)])), why: shotsFor(nation, code) < SALVO ? notMade(nation, code) : null };
}

/** Whole turns to raise a unit of this type: the table in config/installations, slower where the defence industry is idle. */
export const turnsFor = (nation: string, type: UnitType, code?: string): number => Math.max(1, Math.ceil((turnsOfModel(code, RAISE_TURNS[type] ?? 12) * perkOf(nation, 'raiseTurns') * atHome(nation).raise) / defenceRate(nation) - 1e-9));
/** The same in months (a turn is a week), for the screens that still say months. */
export const monthsFor = (nation: string, type: UnitType, code?: string): number => (turnsFor(nation, type, code) * TURN_DAYS) / 30;

/** Why a country without a coast can have no ships. */
export const NO_SEA = 'We have no coast to sail from';

export interface RecruitOption {
  code: string; name: string; type: UnitType; typeLabel: string; domain: string;
  cost: number; months: number; upkeepPerYear: number; speed: number; range: number;
  /** Whole turns to raise, and the stock it costs. */
  turns: number; bag: Bag;
  /** Made in a plant (A3): how many we have, and how many one unit takes. */
  made?: { held: number; size: number };
  ok: boolean; reason?: string;
}

/** Why there is no unit's worth of a design in store, and what to do about it. */
export function notMade(nation: string, code: string): string {
  const d = DESIGNS[code], unit = unitOf(code)!, held = madeOf(nation, code);
  if (code in LAUNCHERS) return `Needs ${SALVO} ${modelByCode.get(code)!.type === 'BALLISTIC' ? 'ballistic' : 'cruise or anti-ship'} missiles to fire, and we hold ${shotsFor(nation, code)}. ${plantsOf(nation).some((s) => s.code === PLANTS.MISSILE.code) ? 'Set a missile factory to make them' : 'Build a missile factory'}, or buy them`;
  const arms = d.kind === 'ARMS', plant = arms ? 'weapons factory' : BUILDING_BY_CODE.get(PLANTS[d.kind].code)!.name.toLowerCase(), an = /^[aeiou]/.test(plant) ? 'an' : 'a', takes = unit.size === 1 ? 'Takes one built in our naval shipyard or bought' : held ? `${held} of the ${unit.size} made` : `Takes ${pieces(unit.size, code)}, made in our plants or bought`;
  return `${takes}. ${plantsOf(nation).some((s) => s.code === PLANTS[d.kind].code) ? `Set ${an} ${plant} to make ${unit.size === 1 ? 'one' : 'them'}` : `${arms ? 'Grow an ammunition factory into a weapons factory' : `Build ${an} ${plant}`}, or buy ${unit.size === 1 ? 'one' : 'them'}`}`;
}

/** Every model, with whether `nation` can raise it today. */
export function recruitOptions(nation: string): RecruitOption[] {
  return MODELS.filter((x) => !isRetired(x.code)).map((x) => {
    const worth = priceOf(nation, x.type, x.code), unit = unitOf(x.code), held = unit ? madeOf(nation, x.code) : 0, battery = batteryBill(nation, x.code), crew = battery ?? crewOf(nation, x.code), cost = unit ? crew.money : worth, out = unit && !battery;
    const reason = (held >= (unit?.size ?? Infinity) ? null : modelWhyNot(nation, x)) ?? (Number.isFinite(worth) ? undefined : NO_SEA) ?? battery?.why ?? (out && held < unit.size ? notMade(nation, x.code) : undefined);
    return { ...(out ? { made: { held, size: unit.size } } : {}), code: x.code, name: x.name, type: x.type, typeLabel: UNIT_TYPES[x.type].label, domain: domainOfType(x.type), cost, months: out ? (unit.turns * TURN_DAYS) / 30 : monthsFor(nation, x.type, x.code), turns: out ? unit.turns : turnsFor(nation, x.type, x.code), bag: unit ? crew.bag : recipeOf(x.type), upkeepPerYear: keepPerYear(nation, x.type, x.code), speed: x.speed, range: x.range, ok: !reason, reason };
  });
}

/** Its officers come from the military academy: they know it all from exercises already. */
function schooled(nation: string, t: number): ReturnType<typeof freshRecord> { const n = Math.round(dutyOf(nation, 'officers')); return n ? { ...freshRecord(t), exercises: n, lastDrill: t } : freshRecord(t); }
/** A unit still forming, ready to add to the store. */
export function formingUnit(nation: string, type: UnitType, code: string | undefined, province: number, turns: number, t: number, units: readonly Unit[]): Unit {
  const number = 1 + Math.max(0, ...units.filter((u) => u.nation === nation && u.type === type).map((u) => u.number)), morale = newcomers(nation), title = code === 'INF-05' ? undefined : freeTitle(nation, type, titlesIn(nation, units)); // (a militia is its town's own, and has no name in the army's list)
  return {
    id: `${nation}:${type}:${number}@${t}`,
    nation, type, model: code, number, ...(title ? { title } : {}), location: province, strength: 0, born: t, ...(domainOfType(type) === 'land' ? { gen: Math.round(forcesOf(nation).generation * 100) / 100 } : {}),
    order: { kind: 'FORMING', until: t + turns * TURN_DAYS * DAY },
    record: schooled(nation, t), awards: [], ...(morale < 1 ? { morale } : {}),
  };
}

/** The best model of a type the nation can field today (most worth; ties to the newest). */
export function bestModel(nation: string, type: UnitType): ModelDef | undefined {
  return MODELS.filter((x) => x.type === type && !modelWhyNot(nation, x)).sort((a, b) => b.power - a.power || b.year - a.year)[0];
}

/** The model it raises next: the special kind it is shortest of (config/unitJobs MIX), or the best plain one. */
export function pickModel(nation: string, type: UnitType, mine: readonly Unit[]): ModelDef | undefined {
  const all = MIX[type], of = mine.filter((u) => u.type === type), n = of.length + 1; if (!all) return bestModel(nation, type);
  const ground = groundsOf(nation), open = all.filter((x) => (!x.where || ground[x.where]) && !modelWhyNot(nation, modelByCode.get(x.code)!));
  const short = open.map((x) => ({ x, by: x.share - of.filter((u) => u.model === x.code).length / n })).filter((q) => q.by * n >= 0.5).sort((a, b) => b.by - a.by)[0];
  if (short) return modelByCode.get(short.x.code);
  return MODELS.filter((x) => x.type === type && !all.some((q) => q.code === x.code) && !modelWhyNot(nation, x)).sort((a, b) => b.power - a.power || b.year - a.year)[0] ?? bestModel(nation, type);
}

/** What a nation keeps beyond its main arms, in the order it buys them, and at least how many units its domain needs before it bothers. */
const EXTRAS: [UnitType, number][] = [
  ['DRONE_STRIKE', 8], ['HELICOPTER', 8], ['COASTAL', 4], ['AMPHIBIOUS', 12],
];

/** The size its forces are to have: those of a country of its kind, as its economy and its plan want them (store/aiPlans). */
export function sizeFor(nation: string): ReturnType<typeof countsOf> {
  const c = countsOf(nation), k = armyShare(nation) / armySize(nation), least = Math.max(1, Math.min(START_FORCE.most, Math.round((useWorldStore.getState().basePopulation.get(nation) ?? 0) / START_FORCE.perPeople)));
  const up = (x: number) => (k > 1 ? Math.ceil(x * k) : Math.round(x * k));
  return { brigades: Math.max(least, up(c.brigades)), aircraft: up(c.aircraft), surface: up(c.surface), subs: up(c.subs), carriers: c.carriers };
}
/** A country at peace whose plan asks for less lets a unit go: the worst of the arm it has most too many of. */
function spare(nation: string, mine: readonly Unit[]): Unit | null {
  const c = sizeFor(nation), of = (d: string, not?: UnitType[]) => mine.filter((u) => domainOfType(u.type) === d && isActive(u) && !u.order && !not?.includes(u.type));
  const over = ([[of('land'), Math.min(ORBAT.cap, c.brigades)], [mine.filter((u) => (['FIGHTER', 'STRIKE'] as UnitType[]).includes(u.type) && isActive(u) && !u.order), Math.min(ORBAT.cap, c.aircraft / ORBAT.squadron)], [mine.filter((u) => u.type === 'FRIGATE' && isActive(u) && !u.order), Math.min(ORBAT.cap, c.surface)]] as [Unit[], number][])
    .filter(([l, want]) => l.length > 1 && l.length > want * PLAN.slack + 0.5).sort((a, b) => b[0].length / Math.max(1, b[1]) - a[0].length / Math.max(1, a[1]))[0];
  return over ? [...over[0]].sort((a, b) => a.strength - b.strength || (a.id < b.id ? -1 : 1))[0] : null;
}

/** What the AI should raise next, most urgent first: replace what is short of its force model, then add an arm it lacks. */
export function wanted(nation: string, units: readonly Unit[]): UnitType[] {
  const mine = units.filter((u) => u.nation === nation);
  const c = sizeFor(nation);
  const n = (types: UnitType[]) => mine.filter((u) => types.includes(u.type)).length;
  const out: UnitType[] = [];
  const brigades = mine.filter((u) => domainOfType(u.type) === 'land').length;
  if (brigades < Math.min(ORBAT.cap, c.brigades)) {
    const mix = Object.entries(ORBAT.landMix) as [UnitType, number][];
    out.push(mix.sort((a, b) => n([a[0]]) / a[1] - n([b[0]]) / b[1])[0][0]);
    // what waits for a plant does not hold up the infantry it is short of (A5)
    if (out[0] !== 'INFANTRY' && n(['INFANTRY']) < ORBAT.landMix.INFANTRY! * c.brigades) out.push('INFANTRY');
  }
  const combat: UnitType[] = ['FIGHTER', 'STRIKE', 'BOMBER'];
  if (n(combat) < Math.min(ORBAT.cap, Math.round(c.aircraft / ORBAT.squadron))) out.push(n(['STRIKE']) * 3 < n(['FIGHTER']) ? 'STRIKE' : 'FIGHTER');
  if (n(['FRIGATE', 'DESTROYER']) < Math.min(ORBAT.cap, c.surface)) out.push('FRIGATE');
  if (n(['SUBMARINE']) < Math.min(ORBAT.cap, c.subs)) out.push('SUBMARINE');
  const size = mine.length;
  for (const [type, need] of EXTRAS) {
    const dom = domainOfType(type);
    if (dom === 'naval' && c.surface === 0) continue;
    const have = n([type]);
    if (size >= need && have < Math.max(1, Math.floor(size / 60))) out.push(type);
  }
  return out;
}

/** Forming at once, at most — what a defence industry can have on the slips. */
const AI_SLIPS = 6;

/** Every base of the kind is full: a new one in another province of theirs (a coast for a naval base), the most peopled first. */
function foundBase(nation: string, kind: InstallationKind, founded: Installation[]): Installation | undefined {
  const has = new Set([...useUnitStore.getState().installations, ...founded].filter((i) => i.kind === kind).map((i) => i.province));
  let best: Province | undefined;
  for (const p of useWorldStore.getState().provinces.values()) {
    if (p.isSea || p.nationId !== nation || has.has(p.id) || controllerOf(p.id) !== nation || (kind === 'NAVAL_YARD' && !isCoastal(p))) continue;
    if (!best || p.data.population > best.data.population) best = p;
  }
  if (!best) return undefined;
  const inst: Installation = { id: `${nation}:${kind}:${best.id}`, nation, province: best.id, kind, level: 1 };
  founded.push(inst);
  return inst;
}

/** The others keep a place free where they recruit: from a full base an idle unit walks to a zone beside it, as ours would. */
function clearBases(me: string | null): void {
  const s = useUnitStore.getState(), to = new Map<string, number>(), at = new Map<number, Unit[]>();
  for (const u of s.units) if (u.nation !== me && drives(u.type)) { const l = at.get(u.location); if (l) l.push(u); else at.set(u.location, [u]); }
  for (const i of s.installations) {
    if (i.nation === me || i.lease || i.kind === 'NAVAL_YARD' || controllerOf(i.province) !== i.nation) continue;
    const zone = zoneOfBase(i), here = (at.get(i.province) ?? []).filter((u) => u.nation === i.nation), on = here.filter((u) => u.zone === zone);
    if (on.length < (i.kind === 'ACADEMY' ? s.capacity(i) : INSTALLATIONS.berths)) continue;
    const free = landZones(i.province).find((z) => z.id !== zone && here.filter((u) => u.zone === z.id).length + [...to.values()].filter((x) => x === z.id).length < capOn(z.id) && !(at.get(i.province) ?? []).some((u) => u.zone === z.id && mapEnemies(u.nation, i.nation))), u = on.find((x) => isActive(x) && !x.order && !x.posture);
    if (free && u) to.set(u.id, free.id);
  }
  if (to.size) useUnitStore.setState((x) => ({ units: x.units.map((u) => (to.has(u.id) ? { ...u, zone: to.get(u.id) } : u)), rev: x.rev + 1 }));
}

/** Monthly: each AI nation with forces on the map orders one unit it is short of. */
export function aiRecruitMonth(t: number, me: string | null): void {
  aiWorksMonth(me);
  clearBases(me);
  const store = useUnitStore.getState();
  const byNation = new Map<string, Unit[]>();
  for (const u of store.units) {
    const list = byNation.get(u.nation);
    if (list) list.push(u);
    else byNation.set(u.nation, [u]);
  }
  const added: Unit[] = [];
  const founded: Installation[] = [];
  const gone = new Set<string>();
  for (const [nation, mine] of byNation) {
    if (nation === me || !isSovereign(nation) || mine.filter((u) => !isActive(u)).length >= AI_SLIPS || recruitRefusal(nation)) continue;
    const atWar = Object.values(useDiplomacyStore.getState().wars).some((w) => w.attacker === nation || w.defender === nation);
    let orders = atWar ? 2 : 1;
    const plan = plans(nation)?.id; if (!atWar && (plan === 'arm' || plan === 'regain')) orders = 2; orders += hard().raises;
    if (!atWar) { const u = spare(nation, mine); if (u) { gone.add(u.id); if (u.upkeep === undefined) shrank(nation, 1 / mine.length); continue; } }
    for (const d of readyMade(nation)) if (isKit(d)) giveKit(d, undefined, nation); // new weapons go to the infantry as they come (A5)
    const list = wanted(nation, mine);
    // in a war nobody waits for tanks to leave the plant: infantry fills the gap (A5)
    if (atWar && list[0] && domainOfType(list[0]) === 'land' && unitOf(PLAIN[list[0]]) && list[1] !== 'INFANTRY') list.splice(1, 0, 'INFANTRY');
    for (const type of list) {
      if (orders === 0) break;
      const ready = MODELS.filter((m) => m.type === type && madeOf(nation, m.code) >= (unitOf(m.code)?.size ?? Infinity)).sort((a, b) => b.power - a.power)[0];
      const x = ready ?? pickModel(nation, type, mine);
      // what a plant makes comes out of what was made: none in store, and a resting plant turns over to it (A3)
      if (x && !ready && unitOf(x.code)) { wantMade(nation, x.code); growArms(nation, x.code); continue; }
      if (!x || !Number.isFinite(priceOf(nation, type, x.code)) || poolShort(nation, type)) continue;
      const domain = domainOfType(type);
      const kind = RAISED_AT[domain], places = domain === 'land' ? landPlaces(nation) : null, full = !!places && places.used + added.filter((a) => a.nation === nation && domainOfType(a.type) === 'land').length >= places.all;
      const inst = store.installations.find((i) => {
        if (i.nation !== nation || i.kind !== kind || controllerOf(i.province) !== nation) return false;
        return !full && store.occupancy(i, placesFor(type)) + added.filter((a) => a.location === i.province && RAISED_AT[domainOfType(a.type)] === kind && placesFor(a.type) === placesFor(type)).length < store.capacity(i);
      }) ?? (kind !== 'ACADEMY' || full ? foundBase(nation, kind, founded) : undefined);
      if (!inst) continue;
      const plain = x.code === PLAIN[type];
      // the AI pays in stock and in money, as the player does (E1): what its depot or its treasury cannot pay for it does not raise
      const cost = priceOf(nation, type, x.code);
      const crew = ready ? crewOf(nation, x.code) : { money: cost, bag: recipeOf(type) };
      if (bagShort(nation, crew.bag) || (crew.money > 0 && !aiPay(nation, crew.money))) continue;
      spendBag(nation, crew.bag, 'Raising units');
      if (ready) takeMade(nation, x.code);
      added.push({ ...formingUnit(nation, type, plain ? undefined : x.code, inst.province, ready ? unitOf(x.code)!.turns : turnsFor(nation, type, x.code), t, mine), upkeep: keepPerYear(nation, type, x.code, mine), ...(drives(type) ? { zone: zoneOfBase(inst) } : {}) });
      orders--;
    }
  }
  if (added.length || gone.size) useUnitStore.setState((s) => ({ units: [...(gone.size ? s.units.filter((u) => !gone.has(u.id)) : s.units), ...added], installations: founded.length ? [...s.installations, ...founded] : s.installations, rev: s.rev + 1 }));
}

/** The people the player's raised units take out of the workforce. */
export function raisedPersonnel(me: string | null): number {
  if (!me) return 0;
  let n = 0;
  for (const u of useUnitStore.getState().units) {
    if (u.nation !== me || !isActive(u) || u.upkeep === undefined) continue;
    const d = domainOfType(u.type);
    n += d === 'land' ? ORBAT.brigadeSlice : MANPOWER[d] ?? 0;
  }
  return n;
}
/** The share of a year's output those people no longer make (they were at work, now they are in uniform). 0..MANPOWER.cap. */
export function manpowerDrag(me: string | null, population: number): number {
  if (!me || population <= 0) return 0;
  return Math.min(MANPOWER.cap, (raisedPersonnel(me) / (population * MANPOWER.workingShare)) * MANPOWER.pull);
}

/** A year's upkeep of the bases built this campaign (the starting ones are already in the defence budget): the share of its price its row gives (config/developments). */
export const baseUpkeepPerYear = (me: string | null): number => (me ? (1 - oreOf(me, 'zinc')) * useUnitStore.getState().installations.reduce((n, i) => n + (i.nation === me && i.paid ? i.paid * upkeepShare(BASE_CODE[i.kind]) : 0), 0) : 0);

/** A year's keep of one finished unit in store; and of all that wait. */
export const storagePerYear = (nation: string, code: string): number => { const x = modelByCode.get(code); return x ? keepPerYear(nation, x.type, code) * STORAGE_SHARE : 0; };
const allStored = (nation: string): number => readyMade(nation).reduce((n, d) => n + (isKit(d) ? 0 : storagePerYear(nation, d) * Math.floor(madeOf(nation, d) / unitOf(d)!.size)), 0);

const rested = (u: Unit): boolean => u.order?.kind === 'FORMING' && !!u.order.rest;
/** What a unit costs a year while it lies in reserve. */
export const reserveUpkeep = (u: Unit): number => (u.upkeep ?? 0) * UNIT_STATE.reserve.upkeep;
/** A year's upkeep of everything the player raised this campaign and that is standing: units, the bases built for them, and the bases leased abroad with their rent (S7b). */
export const raisedUpkeepPerYear = (me: string | null): number => (me ? useUnitStore.getState().units.reduce((n, u) => n + (u.nation !== me ? 0 : isActive(u) ? u.upkeep ?? 0 : rested(u) ? reserveUpkeep(u) : 0), 0) + baseUpkeepPerYear(me) + leaseBill(me) + allStored(me) : 0);

/** Monthly: what was raised this campaign costs money. It is a line in the ledger now (spending.military, so the balance, the bond need and the credit rating all see it); the monthly pass only makes the ledger take the units standing today. Returns what a month costs. */
export function payUpkeepMonth(me: string | null): number {
  if (!me) return 0;
  useEconomyStore.getState().recompute();
  return raisedUpkeepPerYear(me) / 12;
}

/** Army bases are the home of the brigades: how many we have, and how many places. Every other kind counts its places base by base. */
export function landPlaces(nation: string): { used: number; all: number } {
  const s = useUnitStore.getState();
  let used = 0, all = 0;
  for (const u of s.units) if (u.nation === nation && domainOfType(u.type) === 'land') used++;
  for (const i of s.installations) if (i.nation === nation && i.kind === 'ACADEMY' && !i.lease && controllerOf(i.province) === nation) all += i.level * INSTALLATIONS.brigadesPerAcademy;
  return { used, all };
}
export const roomLeft = (nation: string, type: Unit['type']): boolean => { if (domainOfType(type) !== 'land') return true; const p = landPlaces(nation); return p.used < p.all; };
/** A base of the right kind with room, or undefined. */
export function baseFor(nation: string, type: Unit['type']): number | undefined {
  const s = useUnitStore.getState(), kind = RAISED_AT[domainOfType(type)];
  if (!roomLeft(nation, type)) return undefined;
  return s.installations.find((n) => n.nation === nation && n.kind === kind && !n.lease && controllerOf(n.province) === nation && s.occupancy(n, placesFor(type)) < s.capacity(n))?.province;
}
