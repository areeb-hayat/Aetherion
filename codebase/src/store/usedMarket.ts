/**
 * THE SECOND-HAND MARKET (docs/SPEC_REALISM.md 6; numbers in config/usedMarket). Every country puts its old ships and aircraft on one list, and every country that lacks one looks at it, the poorest
 * first: a used frigate is their way to a first navy. Nobody sells to an enemy, or to an enemy of a sworn friend. What nobody wants is scrapped. We sell and buy by the same rules.
 */
import { unitOf } from '@/config/armsDictionary';
import { USED } from '@/config/usedMarket';
import { modelByCode, PLAIN } from '@/config/models';
import { ORBAT, UNIT_TYPES, type UnitType } from '@/config/units';
import { ORDER } from '@/config/dealsDictionary';
import { spendTreasury } from '@/engine/engineSingleton';
import { gameDate, money } from '@/lib/format';
import { whole, type Bits } from '@/sim/bits';
import { wearOf } from '@/sim/competence';
import { forcesOf } from '@/sim/military';
import { isRival } from '@/sim/diplomacy';
import { nationCoastal } from '@/sim/geography';
import { perCapitaFor } from '@/sim/economy';
import { unit as chance } from '@/sim/people';
import { isSovereign } from '@/sim/sovereignty';
import { capitalProvinceOf } from '@/sim/territory';
import { domainOfType, isActive, unitName, type Unit } from '@/sim/units';
import { retire, scrapOf } from '@/store/aging';
import { aiIncome, aiMoney, aiPay, aiReceive } from '@/store/aiTreasury';
import { foesOf, sworn } from '@/store/dealCase';
import { armyOf, baseFor, handOver, newPrice, wornShare } from '@/store/dealItems';
import { dealsNow, keptFor, setDeals } from '@/store/dealState';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { peopleHome } from '@/store/manpower';
import { useNotificationStore } from '@/store/notificationStore';
import { keepPerYear, sizeFor } from '@/store/recruit';
import { useSimStore } from '@/store/simStore';
import { onStatecraftTurn } from '@/store/statecraft';
import { armsBanned } from '@/store/tradeState';
import { mapEnemies, useUnitStore } from '@/store/unitStore';
import { useUsed, type Lot } from '@/store/usedState';
import { useWorldStore } from '@/store/worldStore';

const TURN = 168, S = () => useUsed.getState(), now = () => useSimStore.getState().gameHours, nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n;
type Result = { ok: boolean; reason?: string };
const code = (u: Unit): string => u.model ?? PLAIN[u.type] ?? '';
export const whatIs = (u: Unit): string => modelByCode.get(code(u))?.name ?? UNIT_TYPES[u.type].label;
const say = (severity: 'INFO' | 'MEDIUM' | 'HIGH', headline: string, detail: string) => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'MILITARY', kind: 'forces', severity, headline, detail });
/** Only what sails or flies. */
export const canBeSold = (type: UnitType): boolean => { const d = domainOfType(type); return d === 'naval' || d === 'air'; };

/* ---- prices ------------------------------------------------------------------------------------------------------------------------ */

const fallen = (since: number): number => Math.max(USED.least, 1 - USED.falls * Math.max(0, Math.floor((now() - since) / TURN)));
/** What is asked for one of `seller`'s: its price new, less its years and its wounds. */
const worthUsed = (seller: string, u: Unit): number => { const p = newPrice(seller, u.type, code(u)) * ORDER.usedPrice * wornShare(u, seller); return Number.isFinite(p) ? p : 0; };
const round = (v: number): number => { const s = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, v))) - 1); return Math.round(v / s) * s; };
export const askedFor = (l: Lot): number => round(l.price * fallen(l.since));
/** What we ask for one of ours, listed or not yet. */
export const ourPrice = (u: Unit): number => round(worthUsed(u.nation, u) * fallen(S().since[u.id] ?? now()));

/* ---- who sells to whom --------------------------------------------------------------------------------------------------------------- */

/** Why `seller` would not let `buyer` have it, or null. */
export function wontSell(seller: string, buyer: string): string | null {
  const D = useDiplomacyStore.getState();
  if (mapEnemies(seller, buyer)) return 'We are at war';
  if (isRival(seller, buyer) || isRival(buyer, seller)) return 'They count us as a rival';
  if (armsBanned(seller, buyer)) return 'They sell us no arms';
  if (D.opinionOf(seller, buyer) < USED.regard) return 'They do not trust us enough';
  const friend = foesOf(buyer).find((f) => sworn(seller, f)); return friend ? `They will not arm us against ${nm(friend)}` : null;
}
/** How many of its kind it has, and how many it wants. */
function short(n: string, type: UnitType, army: readonly Unit[]): 'none' | 'few' | null {
  const naval = domainOfType(type) === 'naval'; if (naval && !nationCoastal(n)) return null;
  const c = sizeFor(n), kin: UnitType[] = type === 'FRIGATE' || type === 'DESTROYER' ? ['FRIGATE', 'DESTROYER'] : type === 'FIGHTER' || type === 'STRIKE' ? ['FIGHTER', 'STRIKE'] : [type];
  const has = army.filter((u) => kin.includes(u.type)).length, any = army.some((u) => domainOfType(u.type) === (naval ? 'naval' : 'air'));
  const want = kin[0] === 'FRIGATE' ? Math.max(1, Math.min(ORBAT.cap, c.surface)) : kin[0] === 'FIGHTER' ? Math.max(1, Math.min(ORBAT.cap, Math.round(c.aircraft / ORBAT.squadron))) : type === 'SUBMARINE' ? c.subs : type === 'CARRIER' ? 0 : any ? 1 : 0;
  return has >= want ? null : any ? 'few' : 'none';
}

/* ---- handing over --------------------------------------------------------------------------------------------------------------------- */

const onMap = (n: string): boolean => useUnitStore.getState().units.some((u) => u.nation === n);
/** As it goes to somebody else: its years, its wounds and its name before stay with it. */
const passed = (u: Unit, from: string, to: string): Unit => ({
  id: `${u.id}>${to}`, nation: to, type: u.type, model: u.model, number: u.number, location: capitalProvinceOf(to) ?? u.location, strength: Math.max(0.5, u.strength), born: u.born, wear: u.wear, refits: u.refits, record: u.record, awards: [],
  upkeep: keepPerYear(to, u.type, u.model), once: { nation: from, name: unitName(u), at: now() },
});
function takeFrom(seller: string, u: Unit): void {
  if (useUnitStore.getState().units.some((x) => x.id === u.id)) handOver(new Set([u.id]), seller, null, 0);
  else useUsed.setState((s) => ((s.books[seller] ?? []).some((x) => x.id === u.id) ? { books: { ...s.books, [seller]: s.books[seller].filter((x) => x.id !== u.id) } } : { gone: { ...s.gone, [seller]: [...(s.gone[seller] ?? []), u.id] } }));
}
/** It joins `to`: on the map where its army stands there, else in the books until it does. */
function giveTo(to: string, u: Unit, at?: number): void {
  if (!onMap(to)) { useUsed.setState((s) => ({ books: { ...s.books, [to]: [...(s.books[to] ?? []), u] } })); return; }
  const place = at ?? baseFor(to, u.type) ?? capitalProvinceOf(to) ?? u.location;
  useUnitStore.setState((s) => ({ units: [...s.units, { ...u, number: 1 + Math.max(0, ...s.units.filter((x) => x.nation === to && x.type === u.type).map((x) => x.number)), location: place, ...(domainOfType(u.type) === 'naval' ? { home: place } : {}), order: { kind: 'FORMING', until: now(), back: u.strength } }], rev: s.rev + 1 }));
}
const drop = (id: string) => useUsed.setState((s) => ({ lots: s.lots.filter((l) => l.id !== id) }));

/* ---- we buy, we sell ------------------------------------------------------------------------------------------------------------------- */

/** Why we cannot have it, or null. */
export function buyWhyNot(l: Lot): string | null {
  const me = playerActor(); if (!me) return 'Nobody asks us';
  if (domainOfType(l.unit.type) === 'naval' && !nationCoastal(me)) return 'We have no coast';
  return wontSell(l.seller, me) ?? (baseFor(me, l.unit.type) === undefined ? `We have no ${domainOfType(l.unit.type) === 'naval' ? 'naval base' : 'air base'} with room for it` : useSimStore.getState().treasury < askedFor(l) ? 'The treasury cannot pay that' : null);
}
export function buyUsed(id: string): Result {
  const l = S().lots.find((x) => x.id === id), me = playerActor(); if (!l || !me) return { ok: false, reason: 'It is sold already' };
  const why = buyWhyNot(l); if (why) return { ok: false, reason: why };
  const p = askedFor(l); spendTreasury(p, 'arms'); aiReceive(l.seller, p); takeFrom(l.seller, l.unit); drop(id);
  useUsed.setState((s) => ({ coming: [...s.coming, { unit: passed(l.unit, l.seller, me), from: l.seller, due: now() + USED.way * TURN }] }));
  return { ok: true };
}
/** Why one of ours cannot go on the list, or null. */
export function listWhyNot(u: Unit): string | null {
  if (!canBeSold(u.type)) return 'Only ships and aircraft are sold';
  if (dealsNow().bound.includes(u.id) || (unitOf(code(u)) && keptFor(code(u)))) return 'We promised its maker not to pass it on';
  return !isActive(u) || u.order || u.carrier ? 'It must stand idle' : u.strength <= 0.4 ? 'It is too badly hurt: mend it first' : null;
}
/** Put one of ours on the list, or take it off. */
export function listUnit(id: string, on: boolean): Result {
  const u = useUnitStore.getState().units.find((x) => x.id === id); if (!u || u.nation !== playerActor()) return { ok: false, reason: 'Not a unit of ours' };
  const why = on ? listWhyNot(u) : null; if (why) return { ok: false, reason: why };
  const rest = dealsNow().listed.filter((x) => x !== id); setDeals({ listed: on ? [...rest, id] : rest });
  useUsed.setState((s) => { const since = { ...s.since }; delete since[id]; if (on) since[id] = now(); return { since }; });
  return { ok: true };
}
/** Ours that could be sold today. */
const ourLots = (): Lot[] => { const me = playerActor(), listed = dealsNow().listed; return !me || !listed.length ? [] : useUnitStore.getState().units.filter((u) => u.nation === me && listed.includes(u.id) && !listWhyNot(u)).map((u) => ({ id: u.id, seller: me, unit: u, price: worthUsed(me, u), since: S().since[u.id] ?? now() })); };

/* ---- the turn ---------------------------------------------------------------------------------------------------------------------------- */

const first = (n: string, u: Unit): string => { const d = domainOfType(u.type), army = armyOf(n).units; return army.some((x) => domainOfType(x.type) === d && x.id !== u.id) ? '' : d === 'naval' ? 'It is their first ship.' : 'It is their first squadron.'; };
function sell(l: Lot, buyer: string): void {
  const p = askedFor(l), me = playerActor(); if (!aiPay(buyer, p)) return;
  const u = passed(l.unit, l.seller, buyer), firstOne = first(buyer, u);
  takeFrom(l.seller, l.unit); if (l.seller === me) { spendTreasury(-p, 'arms'); peopleHome(me, l.unit); listOff(l.id); say('MEDIUM', `${nm(buyer)} buys ${unitName(l.unit)}`, `${money(p)} for it. ${firstOne}`.trim()); } else { aiReceive(l.seller, p); drop(l.id); }
  giveTo(buyer, u);
}
const listOff = (id: string) => { setDeals({ listed: dealsNow().listed.filter((x) => x !== id) }); useUsed.setState((s) => { const since = { ...s.since }; delete since[id]; return { since }; }); };

/** Where it stands now, if its army stands on the map: gone, busy or well. */
const still = (l: Lot): boolean => { const n = l.seller; if (!isSovereign(n) || foesOf(n).length) return false; const u = armyOf(n).units.find((x) => x.id === l.unit.id); return !!u && isActive(u) && !u.order && !u.carrier && u.strength > 0.4; };
export function* usedSteps(h: number): Bits {
  const me = playerActor(), wk = Math.floor(h / TURN + 1e-6); if (!me || S().week === wk) return;
  useUsed.setState({ week: wk });
  // what we bought comes in
  for (const c of S().coming) if (c.due <= h) {
    const at = baseFor(me, c.unit.type);
    if (at === undefined) { if (!c.told) { say('HIGH', `${unitName(c.unit)} has nowhere to go`, 'Every base of the right kind is full. It waits until one has room.'); useUsed.setState((s) => ({ coming: s.coming.map((x) => (x === c ? { ...x, told: true } : x)) })); } continue; }
    useUsed.setState((s) => ({ coming: s.coming.filter((x) => x.unit.id !== c.unit.id) })); giveTo(me, c.unit, at);
    say('INFO', `${whatIs(c.unit)} from ${nm(c.from)} is here`, `It joins us at ${useWorldStore.getState().provinces.get(at)?.name}.`);
  }
  const mine = new Set(useUnitStore.getState().units.filter((u) => u.nation === me).map((u) => u.id)); for (const id of dealsNow().listed) if (!mine.has(id)) listOff(id);
  // off the list: gone, busy, at war, or wanted by nobody for half a year
  for (const l of S().lots) {
    if (!still(l)) { drop(l.id); continue; }
    if (h - l.since < USED.stays * TURN) continue;
    drop(l.id); if (useUnitStore.getState().units.some((u) => u.id === l.unit.id)) retire(l.unit.id); else { aiReceive(l.seller, scrapOf(l.unit)); takeFrom(l.seller, l.unit); }
  }
  yield;
  const free = [...useWorldStore.getState().nations.keys()].filter((n) => n !== me && isSovereign(n)).sort();
  // new on the list
  for (let k = 0, put = 0; k < 8 && put < USED.new && S().lots.length < USED.most; k++) {
    const n = free[Math.floor(chance('used', wk, k) * free.length)]; if (foesOf(n).length || S().lots.filter((l) => l.seller === n).length > 2) continue;
    const army = armyOf(n).units, old = army.filter((u) => canBeSold(u.type) && u.type !== 'CARRIER' && isActive(u) && !u.order && !u.carrier && u.strength > 0.6 && wearOf(u, h) >= USED.worn && !S().lots.some((l) => l.unit.id === u.id) && army.filter((x) => x.type === u.type).length > 1);
    yield; if (!old.length) continue;
    const u = old.sort((a, b) => wearOf(b, h) - wearOf(a, h) || (a.id < b.id ? -1 : 1))[Math.floor(chance('used', wk, k, 'which') * Math.min(4, old.length))], price = worthUsed(n, u); if (!(price > 0)) continue;
    useUsed.setState((s) => ({ lots: [...s.lots, { id: `${wk}.${k}`, seller: n, unit: u, price, since: h }] })); put++;
  }
  // the others look, the poorest first
  const lookers = free.filter((n) => chance('looks', n, wk) * USED.looks < 1).map((n) => ({ n, rich: perCapitaFor(n) })).sort((a, b) => a.rich - b.rich || (a.n < b.n ? -1 : 1));
  let sales = 0;
  for (const { n } of lookers) {
    if (sales >= USED.sales) break;
    const purse = aiMoney(n) * USED.purse, can = [...ourLots(), ...S().lots].filter((l) => l.seller !== n && askedFor(l) <= purse); if (!can.length) continue;
    const keep = aiIncome(n).revenue * USED.keep, army = armyOf(n).units, gen = forcesOf(n).generation, asked = new Map<string, string | null>(), ok = (s: string) => { if (!asked.has(s)) asked.set(s, wontSell(s, n) ?? wontSell(n, s)); return asked.get(s) === null; };
    const need = can.map((l) => ({ l, s: short(n, l.unit.type, army) })).filter((x) => x.s && ok(x.l.seller) && (modelByCode.get(code(x.l.unit))?.gen ?? 0) >= gen - USED.behind && keepPerYear(n, x.l.unit.type, x.l.unit.model) <= keep);
    const pick = need.sort((a, b) => Number(b.s === 'none') - Number(a.s === 'none') || chance('picks', n, wk, a.l.id) - chance('picks', n, wk, b.l.id))[0];
    if (pick) { sell(pick.l, n); sales++; } yield;
  }
}
export const usedTurn = (h: number): void => whole(usedSteps(h));
onStatecraftTurn(usedSteps);
