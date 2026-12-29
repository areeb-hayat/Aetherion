/**
 * Old units (A6, docs/SPEC_ARMS.md 10.5 and 11): what is worn out is retired, refurbished, or re-equipped with a newer design out of the plants, by our decision or by theirs.
 * Age and wear themselves are in sim/competence (wearOf, conditionOf); the numbers are in config/combatDictionary UNIT_STATE. A unit being worked on is out of action, like one that is forming.
 */
import { DESIGNS, MISSILE_IDS, PLANTS, unitOf } from '@/config/armsDictionary';
import { UNIT_STATE } from '@/config/combatDictionary';
import { modelByCode, MODELS, PLAIN, type ModelDef } from '@/config/models';
import { isRetired } from '@/config/unitSpecs';
import type { Bag } from '@/config/stockpiles';
import { UNIT_TYPES } from '@/config/units';
import { spendTreasury } from '@/engine/engineSingleton';
import { gameDate, money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { conditionOf, lifeOf, wearOf, YEAR_HOURS } from '@/sim/competence';
import { unit as seeded } from '@/sim/people';
import { isSovereign } from '@/sim/sovereignty';
import { unmetOf } from '@/sim/stockChannel';
import { isActive, unitName, type Unit } from '@/sim/units';
import { aiPay, aiReceive } from '@/store/aiTreasury';
import { canBeSold, listUnit } from '@/store/usedMarket';
import { disband, newPrice } from '@/store/dealItems';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { peopleHome } from '@/store/manpower';
import { useNotificationStore } from '@/store/notificationStore';
import { madeOf, plantsOf, takeMade, wantMade } from '@/store/plants';
import { batteryBill, keepPerYear, modelWhyNot } from '@/store/recruit';
import { bagShort, spendBag } from '@/store/stockpiles';
import { useSimStore } from '@/store/simStore';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { addMissiles, roundsOf } from '@/store/warfare';

const S = UNIT_STATE, TURN_H = 168;
type Result = { ok: boolean; reason?: string };
const now = () => useSimStore.getState().gameHours;
const units = () => useUnitStore.getState().units;
const codeFor = (u: Unit): string => u.model ?? PLAIN[u.type] ?? '';
const plural = (n: number, type: Unit['type']) => { const l = UNIT_TYPES[type].label; return n === 1 ? l : /y$/.test(l) ? `${l.slice(0, -1)}ies` : `${l}s`; };

const atWarWith = (a: string, b: string) => Object.values(useDiplomacyStore.getState().wars).some((w) => (w.attacker === a && w.defender === b) || (w.attacker === b && w.defender === a));
/** Why a unit cannot go into the workshops now, or null. */
export function busy(u: Unit): string | null {
  if (!isActive(u)) return 'It is not ready for service yet';
  if (u.order) return 'It is under orders';
  if (u.carrier) return 'It is aboard a carrier';
  if (controllerOf(u.location) !== u.nation) return 'It has to be at home';
  return units().some((x) => x.location === u.location && x.nation !== u.nation && x.strength > 0 && atWarWith(u.nation, x.nation)) ? 'The enemy is there' : null;
}
const pay = (nation: string, cost: number): boolean => {
  if (nation !== playerActor()) return aiPay(nation, cost);
  if (useSimStore.getState().treasury < cost) return false;
  spendTreasury(cost, 'units');
  return true;
};
/** Into the workshops: it comes back whole, as what it was changed to. */
const send = (id: string, turns: number, next: Partial<Unit>) => useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === id ? { ...u, wear: undefined, askAfter: undefined, ...next, strength: 0, order: { kind: 'FORMING', until: now() + turns * TURN_H, since: now(), refit: true } } : u)), rev: s.rev + 1 }));

/* ---- what can be done ------------------------------------------------------------------------------------------------- */

/** The newest and best of its kind that would be a step up, or the same again brand new: what is in store first. */
export function successor(u: Unit): ModelDef | undefined {
  const mine = modelByCode.get(codeFor(u))?.power ?? 0;
  const can = MODELS.filter((m) => m.type === u.type && !isRetired(m.code) && unitOf(m.code) && m.power >= mine && (madeOf(u.nation, m.code) >= unitOf(m.code)!.size || !modelWhyNot(u.nation, m)));
  const ready = (m: ModelDef) => Number(madeOf(u.nation, m.code) >= unitOf(m.code)!.size);
  return can.sort((a, b) => ready(b) - ready(a) || b.power - a.power || (a.code < b.code ? -1 : 1))[0];
}
export const refitCost = (u: Unit): number => newPrice(u.nation, u.type, codeFor(u)) * S.refit.cost;
export function refitWhyNot(u: Unit): string | null {
  return busy(u) ?? ((u.refits ?? 0) >= S.refit.most ? 'It has been through the workshops too often' : !Number.isFinite(refitCost(u)) ? 'Nobody makes parts for it any more' : wearOf(u, now()) < S.refit.from ? 'It is too new to need it' : null);
}
/** Overhauled: younger in body, less so each time. */
export function refit(id: string): Result {
  const u = units().find((x) => x.id === id), why = u ? refitWhyNot(u) : 'It is gone';
  if (!u || why) return { ok: false, reason: why! };
  const cost = refitCost(u);
  if (!pay(u.nation, cost)) return { ok: false, reason: `Needs ${money(cost)}: the treasury is short` };
  const done = u.refits ?? 0, share = S.refit.back + S.refit.more * done;
  send(id, S.refit.turns, { refits: done + 1, born: now() - share * lifeOf(u) * YEAR_HOURS });
  settleWorn(u.nation);
  return { ok: true };
}
/** Learning the new weapons, and for a missile battery its launchers too. */
const upgradeCost = (nation: string, type: Unit['type'], code: string): number => newPrice(nation, type, code) * S.upgradeCost + (batteryBill(nation, code)?.money ?? 0);
export function upgradeWhyNot(u: Unit): string | null {
  const x = successor(u), size = x && unitOf(x.code)!.size, b = x && batteryBill(u.nation, x.code);
  if (b) return busy(u) ?? b.why ?? bagShort(u.nation, b.bag);
  return busy(u) ?? (!x ? 'We can make nothing newer of its kind' : madeOf(u.nation, x.code) < size! ? `Needs ${size === 1 ? 'one' : size}, made or bought (${x.name.toLowerCase()}): we have ${madeOf(u.nation, x.code)}` : null);
}
/** The soldiers stay, the weapons are new: it takes what a plant made, and the time to learn them. */
export function upgrade(id: string): Result {
  const u = units().find((x) => x.id === id), why = u ? upgradeWhyNot(u) : 'It is gone';
  if (!u || why) return { ok: false, reason: why! };
  const x = successor(u)!, b = batteryBill(u.nation, x.code), cost = upgradeCost(u.nation, u.type, x.code);
  if (!pay(u.nation, cost)) return { ok: false, reason: `Needs ${money(cost)}: the treasury is short` };
  if (b) spendBag(u.nation, b.bag, 'Raising units'); else takeMade(u.nation, x.code);
  send(id, unitOf(x.code)!.turns, { model: x.code === PLAIN[u.type] ? undefined : x.code, born: now(), refits: undefined, ...(u.upkeep === undefined ? {} : { upkeep: keepPerYear(u.nation, u.type, x.code) }) });
  settleWorn(u.nation);
  return { ok: true };
}
/** What the scrap metal brings. */
export const scrapOf = (u: Unit): number => { const p = newPrice(u.nation, u.type, codeFor(u)) * S.scrap * u.strength; return Number.isFinite(p) ? p : 0; };
/** The steel and aluminium that come back out of it. */
export function scrapGoods(u: Unit): Bag {
  const d = DESIGNS[codeFor(u)], n = (unitOf(codeFor(u))?.size ?? 0) * u.strength * S.metal, out: Bag = {}; if (d) for (const id of ['STEEL', 'ALLOY'] as const) if (d.needs[id]) out[id] = d.needs[id]! * n;
  return out;
}
export function retire(id: string): Result {
  const u = units().find((x) => x.id === id), why = u ? busy(u) : 'It is gone';
  if (!u || why) return { ok: false, reason: why! };
  const scrap = scrapOf(u), metal = scrapGoods(u);
  if (Object.keys(metal).length) spendBag(u.nation, Object.fromEntries(Object.entries(metal).map(([k, v]) => [k, -v!])), 'Out of scrapped units');
  if (scrap > 0) { if (u.nation === playerActor()) spendTreasury(-scrap, 'units'); else aiReceive(u.nation, scrap); }
  if (u.nation === playerActor()) peopleHome(u.nation, u);
  disband(new Set([id]), u.nation);
  settleWorn(u.nation);
  return { ok: true };
}

/* ---- our decision ----------------------------------------------------------------------------------------------------- */

export const WORN_NOTICE = 'worn:';
/** Ours that are worn out and wait for a word, by kind; the most worn first. */
export function wornOut(nation: string | null): Map<Unit['type'], Unit[]> {
  const out = new Map<Unit['type'], Unit[]>(), t = now();
  if (nation) for (const u of units()) if (u.nation === nation && isActive(u) && wearOf(u, t) >= S.worn && (u.askAfter ?? 0) <= t) out.set(u.type, [...(out.get(u.type) ?? []), u]);
  for (const l of out.values()) l.sort((a, b) => wearOf(b, t) - wearOf(a, t) || (a.id < b.id ? -1 : 1));
  return out;
}
export function tellWorn(type: Unit['type'], list: readonly Unit[]): void {
  const n = list.length, fights = Math.round(conditionOf(list[0], now()) * 100);
  useNotificationStore.getState().push({
    id: `${WORN_NOTICE}${type}`, gameDate: gameDate(now()), category: 'MILITARY', kind: 'answer', severity: 'MEDIUM', folds: true,
    headline: n === 1 ? `${unitName(list[0])} is worn out` : `${n} of ours are worn out: ${plural(n, type).toLowerCase()}`,
    detail: `${n === 1 ? 'It fights' : 'The oldest fights'} at ${fights}% of what it could. What shall we do?`,
  });
}
/** Answered, or gone: the card goes, or says how many are left. */
function settleWorn(nation: string): void {
  if (nation !== playerActor()) return;
  const left = wornOut(nation), up = useNotificationStore.getState().toasts.flatMap((t) => t.items.map((x) => x.id)).filter((id) => id.startsWith(WORN_NOTICE));
  for (const id of up) { const type = id.slice(WORN_NOTICE.length) as Unit['type'], l = left.get(type); if (l) tellWorn(type, l); else useNotificationStore.getState().dismiss(id); }
}
/** No more questions about these for a while. */
function wait(ids: ReadonlySet<string>, turns = S.askAgain): void {
  useUnitStore.setState((s) => ({ units: s.units.map((u) => (ids.has(u.id) ? { ...u, askAfter: now() + turns * TURN_H } : u)), rev: s.rev + 1 }));
  settleWorn(playerActor() ?? '');
}
/** The answers on the card: each is given for every worn unit of the kind it can be done for. */
export function wornChoices(type: Unit['type']): { id: string; label: string; kind?: 'secondary' | 'danger'; hint: string; run: () => string }[] {
  const list = wornOut(playerActor()).get(type) ?? [], out: ReturnType<typeof wornChoices> = [];
  if (!list.length) return out;
  const all = (doIt: (id: string) => Result, said: string) => () => {
    let n = 0, why = '';
    for (const u of list) { const r = doIt(u.id); if (r.ok) n++; else why ||= r.reason ?? ''; }
    const left = wornOut(playerActor()).get(type);
    if (left) tellWorn(type, left); // the rest still wait for a word
    return n === list.length ? said : n ? `${said}: ${n} of ${list.length}. ${why}` : why;
  };
  const next = successor(list[0]), up = list.filter((u) => !upgradeWhyNot(u)), fix = list.filter((u) => !refitWhyNot(u)), each = Number.isFinite(refitCost(list[0])) ? refitCost(list[0]) : 0;
  if (next) out.push({ id: 'upgrade', label: up.length ? `New: ${next.name.toLowerCase()}` : `Make new: ${next.name.toLowerCase()}`, hint: up.length ? `${batteryBill(list[0].nation, next.code) ? 'With new launchers:' : 'Out of what we made, and'} ${money(upgradeCost(list[0].nation, type, next.code))} each` : upgradeWhyNot(list[0])!, run: up.length ? all(upgrade, list.length === 1 ? 'It gets new weapons' : 'They get new weapons') : () => askFor(next.code, new Set(list.map((u) => u.id))) });
  if (fix.length) out.push({ id: 'refit', label: `Refurbish, ${money(each)}${fix.length > 1 ? ' each' : ''}`, kind: 'secondary', hint: `${turnsText(S.refit.turns)} out of action`, run: all(refit, 'Off to the workshops') });
  out.push({ id: 'keep', label: list.length === 1 ? 'Keep it as it is' : 'Keep them as they are', kind: 'secondary', hint: `We ask again in ${turnsText(S.askAgain)}`, run: () => { wait(new Set(list.map((u) => u.id))); return list.length === 1 ? 'It serves on' : 'They serve on'; } });
  if (canBeSold(type)) out.push({ id: 'sell', label: 'Offer for sale', kind: 'secondary', hint: 'At what it is worth, to anyone but an enemy. A buyer writes to us', run: all((id) => { const r = listUnit(id, true); if (r.ok) wait(new Set([id])); return r; }, 'On the list') });
  out.push({ id: 'retire', label: 'Disband', kind: 'danger', hint: `${list.length === 1 ? 'It leaves' : 'They leave'} the army for good. The scrap brings ${money(scrapOf(list[0]))}${list.length > 1 ? ' each' : ''}`, run: all(retire, 'Disbanded with honour') });
  return out;
}
/** A plant of ours turns over to what the worn units need, if one rests. */
function askFor(code: string, ids: ReadonlySet<string>): string {
  const me = playerActor() ?? '', kind = DESIGNS[code].kind;
  if (!plantsOf(me).some((s) => s.code === PLANTS[kind].code)) return 'We have no plant for it: build one, or buy them abroad';
  wantMade(me, code);
  wait(ids, S.askMade);
  return `A factory will make them if one is free. We ask again in ${turnsText(S.askMade)}`;
}

/* ---- the month -------------------------------------------------------------------------------------------------------- */

const atWar = (nation: string) => Object.values(useDiplomacyStore.getState().wars).some((w) => w.attacker === nation || w.defender === nation);

/** Once a month: damage tells, the others see to their old units, ours are put to us; once a year the oldest missiles are scrapped. */
export function agingMonth(t: number, me: string | null): void {
  // a damaged unit wears faster (SPEC_ARMS 10.5), and so does one nobody has the parts for (war spec 24.5)
  const lack = new Map<string, number>(), lacks = (n: string) => { let v = lack.get(n); if (v === undefined) lack.set(n, (v = Math.max(unmetOf(n, 'METAL'), unmetOf(n, 'RARE')) * S.neglect)); return v; };
  const extra = (u: Unit) => (isActive(u) && u.strength > 0 ? (u.strength < S.hurtBelow ? (1 - u.strength) * S.hurt : 0) + lacks(u.nation) : 0);
  if (units().some((u) => extra(u) > 0)) useUnitStore.setState((s) => ({ units: s.units.map((u) => { const e = extra(u); return e > 0 ? { ...u, wear: (u.wear ?? 0) + e / (12 * lifeOf(u)) } : u; }) }));
  const old = new Map<string, Unit[]>();
  for (const u of units()) if (isActive(u) && u.strength > 0 && wearOf(u, t) >= S.worn) old.set(u.nation, [...(old.get(u.nation) ?? []), u]);
  for (const [nation, list] of [...old].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    list.sort((a, b) => wearOf(b, t) - wearOf(a, t) || (a.id < b.id ? -1 : 1));
    // nothing lasts for ever, whatever we said
    const gone = list.filter((u) => wearOf(u, t) >= S.spent && !busy(u));
    if (nation === me) {
      for (const u of gone) { retire(u.id); useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(t), category: 'MILITARY', kind: 'forces', severity: 'MEDIUM', headline: `${unitName(u)} is no more`, detail: 'Its weapons were past repair. We retired it with honour.' }); }
      continue;
    }
    if (!isSovereign(nation) || atWar(nation)) continue; // in a war they fight with what they have
    let left = S.aiPerMonth;
    for (const u of list) {
      if (left === 0) break;
      if (busy(u)) continue;
      const x = successor(u), mine = plantsOf(nation);
      if (!upgradeWhyNot(u)) { if (upgrade(u.id).ok) { left--; continue; } }
      else if (x && mine.some((s) => s.code === PLANTS[DESIGNS[x.code].kind].code)) wantMade(nation, x.code);
      if (wearOf(u, t) < S.aiWaits) continue; // new ones may still come
      if (refit(u.id).ok || (wearOf(u, t) >= S.spent && retire(u.id).ok)) left--;
    }
  }
  for (const [type, l] of wornOut(me)) tellWorn(type, l);
  const month = Math.floor(t / (30 * 24));
  if (month > 0 && month % 12 === 0) scrapMissiles(t, month / 12, me);
}

/** A missile does not keep: of every type, one in so many years' worth of the stock is scrapped a year. */
function scrapMissiles(t: number, year: number, me: string | null): void {
  let ours = 0;
  const seen = new Set(units().map((u) => u.nation));
  for (const nation of [...seen].sort()) {
    const r = roundsOf(nation);
    for (const id of MISSILE_IDS) {
      const n = Math.floor(r[id] / S.missileYears + seeded('shelf', nation, id, year));
      if (n <= 0 || r[id] <= 0) continue;
      addMissiles(nation, id, -Math.min(n, r[id]));
      if (nation === me) ours += Math.min(n, r[id]);
    }
  }
  if (ours > 0) useNotificationStore.getState().push({ id: `shelf:${year}`, gameDate: gameDate(t), category: 'MILITARY', kind: 'forces', severity: 'MEDIUM', headline: `${ours} of our missiles were too old and are scrapped`, detail: `A missile keeps about ${S.missileYears} years. Our plants can make new ones.` });
}

/** For the unit's card. */
export function ageView(u: Unit) {
  const t = now(), w = wearOf(u, t), next = successor(u);
  return {
    years: Math.max(0, Math.round((t - (u.born ?? t)) / YEAR_HOURS)), life: lifeOf(u), wear: w, fights: conditionOf(u, t),
    says: w >= S.worn ? 'Worn out' : w >= S.sound ? 'Showing its age' : 'In good order',
    next: next && { code: next.code, name: next.name }, refitCost: refitCost(u), refitWhy: refitWhyNot(u), upgradeWhy: upgradeWhyNot(u), retireWhy: busy(u),
  };
}
