/**
 * Recruiting by model (P-041): what a nation may raise, what it costs, the
 * AI's own recruiting, and the running cost of what the player raised. The
 * player raises through useUnitStore.raise(type, province, code); the AI goes
 * through the same installations, build times, years, technology and hardware
 * generation.
 */
import { atHome } from '@/sim/homeChannel';
import { newcomers, poolShort } from '@/store/manpower';
import type { Province } from '@/types';
import type { InstallationKind } from '@/config/installations';
import type { Installation } from '@/sim/orbat';
import { useWorldStore } from '@/store/worldStore';
import { isCoastal } from '@/sim/infrastructure';
import { MODELS, modelByCode, weightOf, PLAIN, UPKEEP_SHARE, supportRole, type ModelDef } from '@/config/models';
import { UNIT_TYPES, ORBAT, MANPOWER, type UnitType } from '@/config/units';
import type { Bag } from '@/config/stockpiles';
import { INSTALLATIONS, RAISE_TURNS, RAISED_AT } from '@/config/installations';
import { isRetired, upkeepShareOf, turnsOfModel } from '@/config/unitSpecs';
import { TURN_DAYS } from '@/config/stockpiles';
import { recipeOf } from '@/sim/stockpiles';
import { bagShort, spendBag } from '@/store/stockpiles';
import { aiPay } from '@/store/aiTreasury';
import { mayBuild } from '@/store/dealState';
import { costsFor } from '@/config/difficulty';
import { TECHS } from '@/config/research';
import { DESIGNS, isKit, pieces, PLANTS, unitOf } from '@/config/armsDictionary';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { giveKit, madeOf, plantsOf, readyMade, takeMade, wantMade } from '@/store/plants';
import { aiWorksMonth, growArms } from '@/store/aiArms';
import { MILITARY, genQuality } from '@/config/military';
import { forcesOf } from '@/sim/military';
import { countsOf } from '@/sim/orbat';
import { domainOfType, domainWeight, powerDomain, freshRecord, isActive, type Unit } from '@/sim/units';
import { isSovereign } from '@/sim/sovereignty';
import { knows, perkOf } from '@/store/research';
import { controllerOf, defenceRate, useUnitStore } from '@/store/unitStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useEconomyStore } from '@/store/economyStore';
import { recruitRefusal } from '@/sim/stockChannel';
import { leaseBill } from '@/sim/leaseChannel';
import { BASE_CODE } from '@/config/developments';
import { techNotYet } from '@/store/age';
import { upkeepShare } from '@/sim/developments';

const DAY = 24;

/** Why `nation` cannot raise this model today, or null. */
export function modelWhyNot(nation: string, x: ModelDef, t = useSimStore.getState().gameHours): string | null {
  if (isRetired(x.code)) return 'Retired from service';
  { const wait = techNotYet(x.year, t); if (wait) return wait; }
  // what a plant makes is opened by its research, or by a licence to build it (S7c), whatever our industry's generation (A3)
  if (unitOf(x.code) && mayBuild(nation, x.code)) return null;
  if (x.tech && !knows(nation, x.tech)) return `Needs research: ${TECHS.find((k) => k.id === x.tech)?.name ?? x.tech}`;
  if (!unitOf(x.code) && forcesOf(nation).generation + 0.5 < x.gen && !mayBuild(nation, x.code)) return `Our industry is not up to it (needs generation ${x.gen})`;
  return null;
}

/** Dollars to raise one green unit of this kind: the power it adds, at what that power costs at home. */
export function priceOf(nation: string, type: UnitType, code?: string, army: readonly Unit[] = useUnitStore.getState().units): number {
  const x = code ? modelByCode.get(code) : undefined;
  const f = forcesOf(nation);
  const dom = powerDomain(domainOfType(type));
  const w = domainWeight(army, nation, dom);
  if (w <= 0) return Infinity;
  const power = (f[dom] * weightOf({ type, model: code })) / w;
  const costEdge = f.stock / Math.max(1, f.budget * MILITARY.serviceLife * MILITARY.equipShare);
  const premium = x ? x.cost / x.power : 1;
  return ((power * 1e9) / (genQuality(f.generation) * costEdge) / defenceRate(nation)) * premium * perkOf(nation, 'raiseCost') * costsFor(nation);
}

/** What a unit out of a plant still takes when it forms (A5): ninety tanks are not yet a brigade, so its soldiers, trucks and shells cost what an infantry brigade does. Aircraft, ships and missile batteries are bought whole. */
export function crewOf(nation: string, code: string, army?: readonly Unit[]): { money: number; bag: Bag } {
  return unitOf(code) && domainOfType(modelByCode.get(code)!.type) === 'land' ? { money: priceOf(nation, 'INFANTRY', PLAIN.INFANTRY, army), bag: recipeOf('INFANTRY') } : { money: 0, bag: {} };
}

/** Whole turns to raise a unit of this type: the table in config/installations, slower where the defence industry is idle. */
export const turnsFor = (nation: string, type: UnitType, code?: string): number => Math.max(1, Math.ceil((turnsOfModel(code, RAISE_TURNS[type] ?? 12) * perkOf(nation, 'raiseTurns') * atHome(nation).raise) / defenceRate(nation) - 1e-9));
/** The same in months (a turn is a week), for the screens that still say months. */
export const monthsFor = (nation: string, type: UnitType, code?: string): number => (turnsFor(nation, type, code) * TURN_DAYS) / 30;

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
  const arms = d.kind === 'ARMS', plant = arms ? 'weapons factory' : BUILDING_BY_CODE.get(PLANTS[d.kind].code)!.name.toLowerCase(), an = /^[aeiou]/.test(plant) ? 'an' : 'a', takes = unit.size === 1 ? 'Takes one built in our naval shipyard or bought' : held ? `${held} of the ${unit.size} made` : `Takes ${pieces(unit.size, code)}, made in our plants or bought`;
  return `${takes}. ${plantsOf(nation).some((s) => s.code === PLANTS[d.kind].code) ? `Set ${an} ${plant} to make ${unit.size === 1 ? 'one' : 'them'}` : `${arms ? 'Grow an ammunition factory into a weapons factory' : `Build ${an} ${plant}`}, or buy ${unit.size === 1 ? 'one' : 'them'}`}`;
}

/** Every model, with whether `nation` can raise it today. */
export function recruitOptions(nation: string): RecruitOption[] {
  return MODELS.filter((x) => !isRetired(x.code)).map((x) => {
    const worth = priceOf(nation, x.type, x.code), unit = unitOf(x.code), held = unit ? madeOf(nation, x.code) : 0, crew = crewOf(nation, x.code), cost = unit ? crew.money : worth;
    const reason = (held >= (unit?.size ?? Infinity) ? null : modelWhyNot(nation, x)) ?? (Number.isFinite(worth) ? undefined : `We have no ${domainOfType(x.type)} arm to add to`) ?? (unit && held < unit.size ? notMade(nation, x.code) : undefined);
    return { ...(unit ? { made: { held, size: unit.size } } : {}), code: x.code, name: x.name, type: x.type, typeLabel: UNIT_TYPES[x.type].label, domain: domainOfType(x.type), cost, months: unit ? (unit.turns * TURN_DAYS) / 30 : monthsFor(nation, x.type, x.code), turns: unit?.turns ?? turnsFor(nation, x.type, x.code), bag: unit ? crew.bag : recipeOf(x.type), upkeepPerYear: worth * upkeepShareOf(x.code, UPKEEP_SHARE), speed: x.speed, range: x.range, ok: !reason, reason };
  });
}

/** A unit still forming, ready to add to the store. */
export function formingUnit(nation: string, type: UnitType, code: string | undefined, province: number, turns: number, t: number, units: readonly Unit[]): Unit {
  const number = 1 + Math.max(0, ...units.filter((u) => u.nation === nation && u.type === type).map((u) => u.number)), morale = newcomers(nation);
  return {
    id: `${nation}:${type}:${number}@${t}`,
    nation, type, model: code, number, location: province, strength: 0, born: t,
    order: { kind: 'FORMING', until: t + turns * TURN_DAYS * DAY },
    record: freshRecord(t), awards: [], ...(morale < 1 ? { morale } : {}),
  };
}

/** The best model of a type the nation can field today (most worth; ties to the newest). */
export function bestModel(nation: string, type: UnitType, t?: number): ModelDef | undefined {
  return MODELS.filter((x) => x.type === type && !modelWhyNot(nation, x, t)).sort((a, b) => b.power - a.power || b.year - a.year)[0];
}

/** What a nation keeps beyond its main arms, in the order it buys them, and at least how many units its domain needs before it bothers. */
const EXTRAS: [UnitType, number][] = [
  ['SUPPORT', 8], ['DRONE_STRIKE', 8], ['HELICOPTER', 8], ['TRANSPORT', 8], ['DRONE_ISR', 8], ['COASTAL', 4],
  ['AMPHIBIOUS', 12], ['AUXILIARY', 12], ['RECON_SAT', 30], ['COMSAT', 40], ['ASAT', 60],
];

/** What the AI should raise next, most urgent first: replace what is short of its force model, then add an arm it lacks. */
export function wanted(nation: string, units: readonly Unit[]): UnitType[] {
  const mine = units.filter((u) => u.nation === nation);
  const c = countsOf(nation);
  const n = (types: UnitType[]) => mine.filter((u) => types.includes(u.type)).length;
  const out: UnitType[] = [];
  const brigades = mine.filter((u) => domainOfType(u.type) === 'land' && u.type !== 'SUPPORT').length;
  if (brigades < Math.min(ORBAT.cap, c.brigades)) {
    const mix = Object.entries(ORBAT.landMix) as [UnitType, number][];
    out.push(mix.sort((a, b) => n([a[0]]) / a[1] - n([b[0]]) / b[1])[0][0]);
    // what waits for a plant does not hold up the infantry it is short of (A5)
    if (out[0] !== 'INFANTRY' && n(['INFANTRY']) < ORBAT.landMix.INFANTRY! * c.brigades) out.push('INFANTRY');
  }
  const combat: UnitType[] = ['FIGHTER', 'STRIKE', 'BOMBER', 'AEW'];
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

/** Monthly: each AI nation with forces on the map orders one unit it is short of. */
export function aiRecruitMonth(t: number, me: string | null): void {
  aiWorksMonth(me);
  const store = useUnitStore.getState();
  const byNation = new Map<string, Unit[]>();
  for (const u of store.units) {
    const list = byNation.get(u.nation);
    if (list) list.push(u);
    else byNation.set(u.nation, [u]);
  }
  const added: Unit[] = [];
  const founded: Installation[] = [];
  const forming = new Map<string, number>();
  for (const u of store.units) if (!isActive(u)) forming.set(`${u.nation}|${u.location}`, (forming.get(`${u.nation}|${u.location}`) ?? 0) + 1);
  for (const [nation, mine] of byNation) {
    if (nation === me || !isSovereign(nation) || mine.filter((u) => !isActive(u)).length >= AI_SLIPS || recruitRefusal(nation)) continue;
    const atWar = Object.values(useDiplomacyStore.getState().wars).some((w) => w.attacker === nation || w.defender === nation);
    let orders = atWar ? 2 : 1;
    for (const d of readyMade(nation)) if (isKit(d)) giveKit(d, undefined, nation); // new weapons go to the infantry as they come (A5)
    const list = wanted(nation, mine);
    // in a war nobody waits for tanks to leave the plant: infantry fills the gap (A5)
    if (atWar && list[0] && domainOfType(list[0]) === 'land' && unitOf(PLAIN[list[0]]) && list[1] !== 'INFANTRY') list.splice(1, 0, 'INFANTRY');
    for (const type of list) {
      if (orders === 0) break;
      const ready = MODELS.filter((m) => m.type === type && madeOf(nation, m.code) >= (unitOf(m.code)?.size ?? Infinity)).sort((a, b) => b.power - a.power)[0];
      const x = ready ?? bestModel(nation, type, t);
      // what a plant makes comes out of what was made: none in store, and a resting plant turns over to it (A3)
      if (x && !ready && unitOf(x.code)) { wantMade(nation, x.code); growArms(nation, x.code); continue; }
      if (!x || !Number.isFinite(priceOf(nation, type, x.code)) || poolShort(nation, type)) continue;
      const domain = domainOfType(type);
      const kind = RAISED_AT[domain], places = domain === 'land' ? landPlaces(nation) : null, full = !!places && places.used + added.filter((a) => a.nation === nation && domainOfType(a.type) === 'land').length >= places.all;
      const inst = store.installations.find((i) => {
        if (i.nation !== nation || i.kind !== kind || controllerOf(i.province) !== nation) return false;
        if (kind === 'ACADEMY') return !full && (forming.get(`${nation}|${i.province}`) ?? 0) < store.capacity(i);
        if (domain !== 'air' && domain !== 'naval') return true;
        return store.occupancy(i) + added.filter((a) => a.location === i.province && domainOfType(a.type) === domain).length < store.capacity(i);
      }) ?? (kind !== 'ACADEMY' || full ? foundBase(nation, kind, founded) : undefined);
      if (!inst) continue;
      const plain = x.code === PLAIN[type];
      // the AI pays in stock and in money, as the player does (E1): what its depot or its treasury cannot pay for it does not raise
      const cost = priceOf(nation, type, x.code);
      const crew = ready ? crewOf(nation, x.code) : { money: cost, bag: recipeOf(type) };
      if (bagShort(nation, crew.bag) || (crew.money > 0 && !aiPay(nation, crew.money))) continue;
      spendBag(nation, crew.bag);
      if (ready) takeMade(nation, x.code);
      added.push({ ...formingUnit(nation, type, plain ? undefined : x.code, inst.province, ready ? unitOf(x.code)!.turns : turnsFor(nation, type, x.code), t, mine), upkeep: cost * upkeepShareOf(x.code, UPKEEP_SHARE) });
      forming.set(`${nation}|${inst.province}`, (forming.get(`${nation}|${inst.province}`) ?? 0) + 1);
      orders--;
    }
  }
  if (added.length) useUnitStore.setState((s) => ({ units: [...s.units, ...added], installations: founded.length ? [...s.installations, ...founded] : s.installations, rev: s.rev + 1 }));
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
export const baseUpkeepPerYear = (me: string | null): number => (me ? useUnitStore.getState().installations.reduce((n, i) => n + (i.nation === me && i.paid ? i.paid * upkeepShare(BASE_CODE[i.kind]) : 0), 0) : 0);

/** A year's upkeep of everything the player raised this campaign and that is standing: units, the bases built for them, and the bases leased abroad with their rent (S7b). */
export const raisedUpkeepPerYear = (me: string | null): number => (me ? useUnitStore.getState().units.reduce((n, u) => n + (u.nation === me && isActive(u) ? u.upkeep ?? 0 : 0), 0) + baseUpkeepPerYear(me) + leaseBill(me) : 0);

/** Monthly: what was raised this campaign costs money. It is a line in the ledger now (spending.military, so the balance, the bond need and the credit rating all see it); the monthly pass only makes the ledger take the units standing today. Returns what a month costs. */
export function payUpkeepMonth(me: string | null): number {
  if (!me) return 0;
  useEconomyStore.getState().recompute();
  return raisedUpkeepPerYear(me) / 12;
}

/** Brigades that help the ones beside them: where `nation`'s stand, by role. */
export function supportAt(units: readonly Unit[], nation: string, role: ReturnType<typeof supportRole>): Set<number> {
  const out = new Set<number>();
  for (const u of units) if (u.nation === nation && u.strength > 0 && isActive(u) && (u.type === 'SUPPORT' || u.type === 'TRANSPORT') && supportRole(u) === role) out.add(u.location);
  return out;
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
  return s.installations.find((n) => n.nation === nation && n.kind === kind && controllerOf(n.province) === nation && s.occupancy(n) < s.capacity(n))?.province;
}
