/**
 * THE ARMS MARKET (docs/SPEC_REALISM.md 6, docs/SPEC_CLEAR_PLAY.md 8b; numbers in config/usedMarket). Every country puts what it has too much of on one list: old ships, aircraft and brigades, and crates of missiles.
 * Every country that lacks one looks at it, the poorest first: a used frigate is their way to a first navy. Nobody sells to an enemy, or to an enemy of a sworn friend. What nobody wants is scrapped.
 * We sell and buy by the same rules; but a buyer of ours comes with a letter, and we say yes, no, or talk. What we put up stays ours, and may fight, until it is sold.
 */
import { batchOf, DESIGNS, INTERCEPTOR, isKit, isMissileId, MISSILE_IDS, pieces, PLANTS, unitOf, type MissileId } from '@/config/armsDictionary';
import { freeTitle, titlesIn } from '@/config/unitNames';
import { USED } from '@/config/usedMarket';
import { modelByCode, PLAIN } from '@/config/models';
import { ORBAT, UNIT_TYPES, type UnitType } from '@/config/units';
import { ORDER } from '@/config/dealsDictionary';
import type { Deal } from '@/sim/deals';
import { genTier } from '@/sim/deals';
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
import { worthOf } from '@/store/armsOrders';
import { addMade, heldOf, mayMake, plantsOf, tellMade } from '@/store/plants';
import { armyOf, baseFor, handOver, newPrice, wornShare } from '@/store/dealItems';
import { dealsNow, keptFor, setDeals } from '@/store/dealState';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { peopleHome } from '@/store/manpower';
import { useNotificationStore } from '@/store/notificationStore';
import { keepPerYear, sizeFor, wanted } from '@/store/recruit';
import { useSimStore } from '@/store/simStore';
import { onStatecraftTurn, resting, setRest } from '@/store/statecraft';
import { armsBanned } from '@/store/tradeState';
import { mapEnemies, useUnitStore } from '@/store/unitStore';
import { lotDesk } from '@/store/lotDesk';
import { openingRounds, roundsOf } from '@/store/warfare';
import { useUsed, type Look, type Lot } from '@/store/usedState';
import { useWorldStore } from '@/store/worldStore';

const MISSILE_PLANT = PLANTS.MISSILE.code;
const TURN = 168, S = () => useUsed.getState(), now = () => useSimStore.getState().gameHours, nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n;
type Result = { ok: boolean; reason?: string };
const code = (u: Unit): string => u.model ?? PLAIN[u.type] ?? '';
export const whatIs = (u: Unit): string => modelByCode.get(code(u))?.name ?? UNIT_TYPES[u.type].label;
const say = (severity: 'INFO' | 'MEDIUM' | 'HIGH', headline: string, detail: string) => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'MILITARY', kind: 'forces', severity, headline, detail });
/** What sails, flies, rolls or fires: a brigade on foot has nothing to sell, and what circles the earth stays there. */
export const canBeSold = (type: UnitType): boolean => type !== 'INFANTRY' && !!PLAIN[type];
/** What lies on offer, in words. */
export const lotIs = (l: Pick<Lot, 'unit' | 'goods'>): string => (l.unit ? whatIs(l.unit) : l.goods ? goodsSay(l.goods.design, l.goods.count) : '');
const goodsSay = (design: string, n: number): string => { const u = unitOf(design), name = DESIGNS[design].name; return isKit(design) || !u ? pieces(n, design) : u.size === 1 ? name : `A new ${u.word} of ${pieces(n, design)}`; };
export type LotKind = 'land' | 'air' | 'sea' | 'missiles';
export const kindOf = (l: Pick<Lot, 'unit' | 'goods'>): LotKind => { const t = l.unit?.type ?? modelByCode.get(l.goods?.design ?? '')?.type; if (!l.unit && l.goods && (isMissileId(l.goods.design) || l.goods.design === INTERCEPTOR)) return 'missiles'; const d = t ? domainOfType(t) : 'land'; return d === 'naval' ? 'sea' : d === 'land' ? 'land' : d === 'missile' ? 'missiles' : 'air'; };

/* ---- prices ------------------------------------------------------------------------------------------------------------------------ */

const fallen = (since: number): number => Math.max(USED.least, 1 - USED.falls * Math.max(0, Math.floor((now() - since) / TURN)));
/** What is asked for one of `seller`'s: its price new, less its years and its wounds. */
const worthUsed = (seller: string, u: Unit): number => { const p = newPrice(seller, u.type, code(u)) * ORDER.usedPrice * wornShare(u, seller); return Number.isFinite(p) ? p : 0; };
const round = (v: number): number => { const s = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, v))) - 1); return Math.round(v / s) * s; };
/** Ours costs what we said; theirs comes down while nobody wants it. */
export const askedFor = (l: Lot): number => (l.seller === playerActor() ? l.price : round(l.price * fallen(l.since)));
/** What finished pieces fetch: what goes into them, and the maker's margin. */
const goodsWorth = (design: string, n: number): number => worthOf(design) * n * (1 + ORDER.margin[genTier(modelByCode.get(design)?.gen ?? 3)]);
/** The price proposed for one of ours. */
export const fairAsk = (what: { unit?: Unit; goods?: { design: string; count: number } }): number => round(what.unit ? worthUsed(what.unit.nation, what.unit) : what.goods ? goodsWorth(what.goods.design, what.goods.count) : 0);
/** What we ask for one of ours, listed or not yet. */
export const ourPrice = (u: Unit): number => S().asks[u.id] ?? fairAsk({ unit: u });

/* ---- who sells to whom --------------------------------------------------------------------------------------------------------------- */

/** Why `seller` would not let `buyer` have it, or null. */
export function wontSell(seller: string, buyer: string): string | null {
  const D = useDiplomacyStore.getState(), me = playerActor();
  if (mapEnemies(seller, buyer)) return 'We are at war';
  if (seller === me) return isRival(buyer, seller) ? 'They count us as a rival' : armsBanned(seller, buyer) ? 'We sell them no arms' : null; // the rest is ours to say, when they ask
  if (isRival(seller, buyer) || isRival(buyer, seller)) return 'They count us as a rival';
  if (armsBanned(seller, buyer)) return 'They sell us no arms';
  if (D.opinionOf(seller, buyer) < USED.regard) return 'They do not trust us enough';
  const friend = foesOf(buyer).find((f) => sworn(seller, f)); return friend ? `They will not arm us against ${nm(friend)}` : null;
}
/** Fewer brigades than a country of its size keeps. */
const landShort = (n: string, army: readonly Unit[]): boolean => army.filter((u) => domainOfType(u.type) === 'land').length < Math.min(ORBAT.cap, sizeFor(n).brigades);
/** Crates it would take: missiles it holds too few of and cannot make, or a unit it is short of. */
function shortGoods(n: string, design: string, army: readonly Unit[]): 'none' | 'few' | null {
  if (design === INTERCEPTOR || isMissileId(design)) {
    const full = openingRounds(n), id = design === INTERCEPTOR ? 'interceptor' as const : design as MissileId, held = design === INTERCEPTOR ? roundsOf(n).interceptor : roundsOf(n)[design as MissileId];
    return full[id] >= USED.crate && held < full[id] * 0.7 ? (held < 1 ? 'none' : 'few') : null;
  }
  if (isKit(design)) return heldOf(n, design) < 1 && army.some((u) => u.type === 'INFANTRY') ? 'few' : null;
  const x = modelByCode.get(design); return x ? short(n, x.type, army) : null;
}
const shortOf = (n: string, l: Lot, army: readonly Unit[]) => (l.unit ? short(n, l.unit.type, army) : l.goods ? shortGoods(n, l.goods.design, army) : null);
/** How many of its kind it has, and how many it wants. */
function short(n: string, type: UnitType, army: readonly Unit[]): 'none' | 'few' | null {
  const dom = domainOfType(type); if (dom === 'land' || dom === 'missile') return wanted(n, army).includes(type) || (dom === 'land' && landShort(n, army)) ? (army.some((u) => u.type === type) ? 'few' : 'none') : null;
  const naval = domainOfType(type) === 'naval'; if (naval && !nationCoastal(n)) return null;
  const c = sizeFor(n), kin: UnitType[] = type === 'FRIGATE' || type === 'DESTROYER' ? ['FRIGATE', 'DESTROYER'] : type === 'FIGHTER' || type === 'STRIKE' ? ['FIGHTER', 'STRIKE'] : [type];
  const has = army.filter((u) => kin.includes(u.type)).length, any = army.some((u) => domainOfType(u.type) === (naval ? 'naval' : 'air'));
  const want = kin[0] === 'FRIGATE' ? Math.max(1, Math.min(ORBAT.cap, c.surface)) : kin[0] === 'FIGHTER' ? Math.max(1, Math.min(ORBAT.cap, Math.round(c.aircraft / ORBAT.squadron))) : type === 'SUBMARINE' ? c.subs : type === 'CARRIER' ? 0 : any ? 1 : 0;
  return has >= want ? null : any ? 'few' : 'none';
}

/** The countries that lack this kind and would take it from us, those with the most money first. */
export function wantedBy(u: Unit): string[] {
  const W = useWorldStore.getState().nations;
  return [...W.values()].filter((n) => n.id !== u.nation && isSovereign(n.id) && !wontSell(u.nation, n.id) && short(n.id, u.type, armyOf(n.id).units) && aiMoney(n.id) * USED.purse >= ourPrice(u)).sort((a, b) => aiMoney(b.id) - aiMoney(a.id)).map((n) => n.id);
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
  useUnitStore.setState((s) => ({ units: [...s.units, { ...u, title: freeTitle(to, u.type, titlesIn(to, s.units)), number: 1 + Math.max(0, ...s.units.filter((x) => x.nation === to && x.type === u.type).map((x) => x.number)), location: place, ...(domainOfType(u.type) === 'naval' ? { home: place } : {}), order: { kind: 'FORMING', until: now(), back: u.strength } }], rev: s.rev + 1 }));
}
/** Finished pieces go into a store, or stand up as a unit where the army is only in the books. */
function goodsTo(to: string, g: { design: string; count: number }): void {
  if (to === playerActor()) { addMade(to, g.design, g.count); if (batchOf(g.design)) tellMade(g.design, 'the market'); return; }
  addMade(to, g.design, g.count);
}
const drop = (id: string) => useUsed.setState((s) => ({ lots: s.lots.filter((l) => l.id !== id) }));

/* ---- we buy, we sell ------------------------------------------------------------------------------------------------------------------- */

/** Why we cannot have it, or null. */
export function buyWhyNot(l: Lot): string | null {
  const me = playerActor(), type = l.unit?.type ?? (batchOf(l.goods?.design ?? '') && !isKit(l.goods!.design) ? modelByCode.get(l.goods!.design)?.type : undefined); if (!me) return 'Nobody asks us';
  if (type && domainOfType(type) === 'naval' && !nationCoastal(me)) return 'We have no coast';
  return wontSell(l.seller, me) ?? (l.unit && baseFor(me, l.unit.type) === undefined ? `We have no ${{ naval: 'naval base', air: 'air base', drone: 'air base' }[domainOfType(l.unit.type) as string] ?? 'army base'} with room for it` : null);
}
/** ...or cannot pay for it. */
export const payWhyNot = (l: Lot): string | null => (useSimStore.getState().treasury < askedFor(l) ? 'The treasury cannot pay that' : null);
/** It is ours: on its way to us. The money has changed hands. */
function send(l: Lot, me: string): void {
  if (l.unit) takeFrom(l.seller, l.unit); else if (l.goods) addMade(l.seller, l.goods.design, -Math.min(l.goods.count, heldOf(l.seller, l.goods.design)));
  drop(l.id);
  useUsed.setState((s) => ({ coming: [...s.coming, { id: l.id, ...(l.unit ? { unit: passed(l.unit, l.seller, me) } : { goods: l.goods }), from: l.seller, due: now() + USED.way * TURN }] }));
}
export function buyUsed(id: string): Result {
  const l = S().lots.find((x) => x.id === id), me = playerActor(); if (!l || !me) return { ok: false, reason: 'It is sold already' };
  const why = buyWhyNot(l) ?? payWhyNot(l); if (why) return { ok: false, reason: why };
  const p = askedFor(l); spendTreasury(p, 'arms'); aiReceive(l.seller, p); send(l, me);
  return { ok: true };
}
/** Why one of ours cannot go on the list, or null. */
export function listWhyNot(u: Unit): string | null {
  if (u.type === 'INFANTRY') return 'Soldiers on foot are not for sale';
  if (!canBeSold(u.type) || u.customName === 'Missile silo') return 'Nobody buys that';
  if (dealsNow().bound.includes(u.id) || (unitOf(code(u)) && keptFor(code(u)))) return 'We promised its maker not to pass it on';
  return !isActive(u) || u.order || u.carrier ? 'It must stand idle' : u.strength <= 0.4 ? 'It is too badly hurt: mend it first' : null;
}
/** Put one of ours on the list, at this price or the one proposed, or take it off. */
export function listUnit(id: string, on: boolean, price?: number): Result {
  const u = useUnitStore.getState().units.find((x) => x.id === id); if (!u || u.nation !== playerActor()) return { ok: false, reason: 'Not a unit of ours' };
  const why = on ? listWhyNot(u) : null; if (why) return { ok: false, reason: why };
  if (!on) { listOff(id); return { ok: true }; }
  if (!dealsNow().listed.includes(id)) setDeals({ listed: [...dealsNow().listed, id] });
  useUsed.setState((s) => ({ since: { ...s.since, [id]: s.since[id] ?? now() }, asks: { ...s.asks, [id]: price ?? s.asks[id] ?? fairAsk({ unit: u }) }, looks: { ...s.looks, [id]: [] } }));
  return { ok: true };
}
/** Put finished pieces out of our stores on the list: they leave the store until they are sold or taken back. */
export function listGoods(design: string, count: number, price?: number): Result {
  const me = playerActor(), kept = keptFor(design); if (!me) return { ok: false };
  if (kept) return { ok: false, reason: `We promised ${nm(kept)} not to pass these on` };
  if (heldOf(me, design) < count || count < 1) return { ok: false, reason: 'We do not have that many' };
  addMade(me, design, -count); if (batchOf(design)) tellMade(design);
  useUsed.setState((s) => ({ ours: [...s.ours, { id: `${me}.${design}.${Math.round(now())}.${s.ours.length}.${s.week}`, seller: me, goods: { design, count }, price: price ?? fairAsk({ goods: { design, count } }), since: now() }] }));
  return { ok: true };
}
/** Take one of ours off the list: finished pieces go back into the store. */
export function takeOff(id: string): Result {
  const g = S().ours.find((x) => x.id === id); if (!g) return listUnit(id, false);
  addMade(g.seller, g.goods!.design, g.goods!.count); listOff(id); if (batchOf(g.goods!.design)) tellMade(g.goods!.design);
  return { ok: true };
}
/** Another price for one of ours: whoever found it too dear looks again. */
export function setPrice(id: string, price: number): void {
  useUsed.setState((s) => (s.ours.some((x) => x.id === id) ? { ours: s.ours.map((x) => (x.id === id ? { ...x, price } : x)), looks: { ...s.looks, [id]: [] } } : { asks: { ...s.asks, [id]: price }, looks: { ...s.looks, [id]: [] } }));
}
/** Ours on the list, sold today or not: with why nobody can have it now, when it is busy. */
export function ourLots(): (Lot & { busy: string | null; looks: Look[] })[] {
  const me = playerActor(), listed = dealsNow().listed, s = S(); if (!me) return [];
  const units = listed.length ? useUnitStore.getState().units.filter((u) => u.nation === me && listed.includes(u.id)) : [];
  return [...units.map((u) => ({ id: u.id, seller: me, unit: u, price: ourPrice(u), since: s.since[u.id] ?? now(), busy: listWhyNot(u), looks: s.looks[u.id] ?? [] })), ...s.ours.map((l) => ({ ...l, busy: null, looks: s.looks[l.id] ?? [] }))];
}
export const lotById = (id: string): Lot | undefined => S().lots.find((x) => x.id === id) ?? ourLots().find((x) => x.id === id);
/** What a country would give for one of ours. */
function finds(buyer: string, l: Lot, need: 'none' | 'few'): number {
  const F = USED.finds, base = l.unit ? newPrice(l.seller, l.unit.type, code(l.unit)) * ORDER.usedPrice * wornShare(l.unit, buyer) : goodsWorth(l.goods!.design, l.goods!.count);
  return (Number.isFinite(base) ? base : 0) * (F.least + F.spread * chance('finds', buyer, l.id) + (need === 'none' ? F.first : 0) + (foesOf(buyer).length ? ORDER.warBuyer : 0));
}
/** Whom a sale to this country would anger: who is at war with it, and its rivals. */
export const angers = (buyer: string): string[] => { const me = playerActor(); return [...useWorldStore.getState().nations.keys()].filter((n) => n !== me && n !== buyer && isSovereign(n) && (foesOf(buyer).includes(n) || (isRival(n, buyer) && isRival(buyer, n)))).sort((a, b) => Number(foesOf(buyer).includes(b)) - Number(foesOf(buyer).includes(a)) || (a < b ? -1 : 1)); };
export const angerSays = (buyer: string): string => { const l = angers(buyer); return l.length ? `${l.slice(0, 3).map(nm).join(', ')}${l.length > 3 ? ` and ${l.length - 3} more` : ''} will think less of us` : 'Nobody minds'; };
function annoy(buyer: string): void { const me = playerActor(); if (me) for (const n of angers(buyer)) useDiplomacyStore.getState().applyDelta(n, me, -USED.anger); }

/* ---- at the table (store/dealItems `lot`) ---------------------------------------------------------------------------------------------- */

lotDesk.words = (id) => { const l = lotById(id); return !l ? 'something that is sold already' : l.unit ? `${unitName(l.unit)} (${whatIs(l.unit).toLowerCase()})` : lotIs(l); };
lotDesk.list = (g, them) => (g === 'us' ? ourLots().filter((l) => !l.busy) : S().lots.filter((l) => l.seller === them)).map((l) => l.id);
lotDesk.block = (id, g, them) => {
  const l = lotById(id), me = playerActor(); if (!l || !me || l.seller !== (g === 'us' ? me : them)) return 'It is sold already';
  return g === 'them' ? buyWhyNot(l) : (l.unit ? listWhyNot(l.unit) : null) ?? wontSell(me, them);
};
lotDesk.worth = (id, g, them) => { const l = lotById(id); return !l ? 0 : g === 'them' ? askedFor(l) * 0.9 : finds(them, l, shortOf(them, l, armyOf(them).units) ?? 'few') * 1.02; };
lotDesk.deliver = (id, g, them) => {
  const l = lotById(id), me = playerActor(); if (!l || !me) return;
  if (g === 'them') { send(l, me); return; }
  hand(l, them); annoy(them);
};
/** One of ours goes to its buyer; its people come home. */
function hand(l: Lot, buyer: string): string {
  let first = '';
  if (l.unit) { const u = passed(l.unit, l.seller, buyer); first = firstOne(buyer, u); takeFrom(l.seller, l.unit); peopleHome(l.seller, l.unit); giveTo(buyer, u); } else goodsTo(buyer, l.goods!);
  listOff(l.id);
  return first;
}

/* ---- the turn ---------------------------------------------------------------------------------------------------------------------------- */

const firstOne = (n: string, u: Unit): string => { const d = domainOfType(u.type), army = armyOf(n).units; return army.some((x) => domainOfType(x.type) === d && x.id !== u.id) ? '' : d === 'naval' ? 'It is their first ship.' : d === 'air' ? 'It is their first squadron.' : ''; };
/** Between two others. */
function sell(l: Lot, buyer: string): void {
  const p = askedFor(l); if (!aiPay(buyer, p)) return;
  aiReceive(l.seller, p); drop(l.id);
  if (l.unit) { const u = passed(l.unit, l.seller, buyer); takeFrom(l.seller, l.unit); giveTo(buyer, u); } else { addMade(l.seller, l.goods!.design, -Math.min(l.goods!.count, heldOf(l.seller, l.goods!.design))); goodsTo(buyer, l.goods!); }
}
const without = <T,>(r: Record<string, T>, id: string): Record<string, T> => { if (!(id in r)) return r; const x = { ...r }; delete x[id]; return x; };
const listOff = (id: string) => { if (dealsNow().listed.includes(id)) setDeals({ listed: dealsNow().listed.filter((x) => x !== id) }); useUsed.setState((s) => ({ since: without(s.since, id), asks: without(s.asks, id), looks: without(s.looks, id), ours: s.ours.filter((x) => x.id !== id) })); };
const looked = (id: string, by: string, says: Look['says']) => useUsed.setState((s) => ({ looks: { ...s.looks, [id]: [{ by, at: now(), says }, ...(s.looks[id] ?? []).filter((x) => x.by !== by)].slice(0, 8) } }));
/** A country wants one of ours: it writes to us, at our price or at its own. */
function asks(buyer: string, l: Lot, need: 'none' | 'few'): boolean {
  const worth = Math.min(finds(buyer, l, need), aiMoney(buyer) * USED.purse), rest = `lot:${buyer}:${l.id}`;
  if (resting(rest) || dealsNow().offers.some((o) => o.deal.give.some((i) => i.kind === 'lot' && i.id === l.id))) return false;
  if (l.price > worth * USED.finds.haggle) { looked(l.id, buyer, 'dear'); return false; }
  const pays = l.price <= worth ? l.price : Math.floor(worth / (worth < 1e8 ? 1e5 : 1e6)) * (worth < 1e8 ? 1e5 : 1e6); if (pays < 1e5) return false;
  const deal: Deal = { partner: buyer, turns: 1, give: [{ kind: 'lot', id: l.id }], get: [{ kind: 'money', amount: pays }] };
  const first = need === 'none' ? ` They have none of their own.` : '';
  looked(l.id, buyer, 'bid'); setRest(rest, USED.again);
  lotDesk.offer(deal, `${nm(buyer)} wants to buy ${lotDesk.words(l.id)}\n${pays < l.price ? `They offer ${money(pays)}. We ask ${money(l.price)}.` : `They pay the ${money(pays)} we ask, all at once.`}${first}\n${angerSays(buyer)}.`);
  return true;
}

/** Where it stands now, if its army stands on the map: gone, busy or well. */
const still = (l: Lot): boolean => { const n = l.seller; if (!isSovereign(n) || foesOf(n).length) return false; if (l.goods) return heldOf(n, l.goods.design) >= l.goods.count; const u = armyOf(n).units.find((x) => x.id === l.unit!.id); return !!u && isActive(u) && !u.order && !u.carrier && u.strength > 0.4; };
/** So many new things on the list: old units of whoever has more than one of the kind, and crates of missiles. */
function* newLots(h: number, wk: number, free: readonly string[], most: number): Bits {
  for (let k = 0, put = 0; k < most * 3 && put < most && S().lots.length < USED.most; k++) {
    const n = free[Math.floor(chance('used', wk, k) * free.length)]; if (foesOf(n).length || S().lots.filter((l) => l.seller === n).length > 2) continue;
    // whoever makes missiles and has its store full sells a crate
    if (chance('used', wk, k, 'crate') < 0.35) { const id = crateOf(n); if (id && !S().lots.some((l) => l.seller === n && l.goods)) { useUsed.setState((s) => ({ lots: [...s.lots, { id: `${wk}.${k}`, seller: n, goods: { design: id, count: USED.crate }, price: goodsWorth(id, USED.crate), since: h }] })); put++; continue; } }
    const army = armyOf(n).units, old = army.filter((u) => canBeSold(u.type) && u.type !== 'CARRIER' && isActive(u) && !u.order && !u.carrier && u.strength > 0.6 && wearOf(u, h) >= USED.worn && !S().lots.some((l) => l.unit?.id === u.id) && S().lots.filter((l) => l.unit?.type === u.type).length < USED.alike && army.filter((x) => x.type === u.type).length > 1);
    yield; if (!old.length) continue;
    const u = old.sort((a, b) => wearOf(b, h) - wearOf(a, h) || (a.id < b.id ? -1 : 1))[Math.floor(chance('used', wk, k, 'which') * Math.min(4, old.length))], price = worthUsed(n, u); if (!(price > 0)) continue;
    useUsed.setState((s) => ({ lots: [...s.lots, { id: `${wk}.${k}`, seller: n, unit: u, price, since: h }] })); put++;
  }
}
const sellersNow = (): string[] => { const me = playerActor(); return [...useWorldStore.getState().nations.keys()].filter((n) => n !== me && isSovereign(n)).sort(); };
/** Before the first turn ends the list is made the moment somebody looks. */
export function openList(): void { const s = S(); if (s.week < 0 && !s.lots.length && playerActor()) { const h = now(); whole(newLots(h, -1, sellersNow(), USED.opens)); } }
export function* usedSteps(h: number): Bits {
  const me = playerActor(), wk = Math.floor(h / TURN + 1e-6); if (!me || S().week === wk) return;
  const first = S().week < 0 && !S().lots.length;
  useUsed.setState({ week: wk });
  // what we bought comes in
  for (const c of S().coming) if (c.due <= h) {
    if (c.goods) { useUsed.setState((s) => ({ coming: s.coming.filter((x) => x.id !== c.id) })); addMade(me, c.goods.design, c.goods.count); if (batchOf(c.goods.design)) tellMade(c.goods.design, nm(c.from)); else say('INFO', `${pieces(c.goods.count, c.goods.design)} from ${nm(c.from)}`, 'They are in our stock.'); continue; }
    const u = c.unit!, at = baseFor(me, u.type);
    if (at === undefined) { if (!c.told) { say('HIGH', `${whatIs(u)} from ${nm(c.from)} has nowhere to go`, 'Every base of the right kind is full. It waits until one has room.'); useUsed.setState((s) => ({ coming: s.coming.map((x) => (x === c ? { ...x, told: true } : x)) })); } continue; }
    useUsed.setState((s) => ({ coming: s.coming.filter((x) => x.id !== c.id) })); giveTo(me, u, at);
    say('INFO', `${whatIs(u)} from ${nm(c.from)} is here`, `It joins us at ${useWorldStore.getState().provinces.get(at)?.name}${bornAs(u.id)}.`);
  }
  const mine = new Set(useUnitStore.getState().units.filter((u) => u.nation === me).map((u) => u.id)); for (const id of dealsNow().listed) if (!mine.has(id)) listOff(id);
  // off the list: gone, busy, at war, or wanted by nobody for half a year
  for (const l of S().lots) {
    if (!still(l)) { drop(l.id); continue; }
    if (h - l.since < USED.stays * TURN) continue;
    drop(l.id); if (!l.unit) continue; if (useUnitStore.getState().units.some((u) => u.id === l.unit!.id)) retire(l.unit.id); else { aiReceive(l.seller, scrapOf(l.unit)); takeFrom(l.seller, l.unit); }
  }
  yield;
  const free = sellersNow();
  yield* newLots(h, wk, free, first ? USED.opens : USED.new);
  // the others look, the poorest first
  const lookers = free.filter((n) => chance('looks', n, wk) * USED.looks < 1).map((n) => ({ n, rich: perCapitaFor(n) })).sort((a, b) => a.rich - b.rich || (a.n < b.n ? -1 : 1)), mineNow = ourLots().filter((l) => !l.busy);
  let sales = 0, letters = 0;
  for (const { n } of lookers) {
    if (sales >= USED.sales && (letters || !mineNow.length)) break;
    const purse = aiMoney(n) * USED.purse, can: Lot[] = [...(letters ? [] : mineNow), ...(sales >= USED.sales ? [] : S().lots)].filter((l) => l.seller !== n && (l.seller === me || askedFor(l) <= purse)); if (!can.length) continue;
    const keep = aiIncome(n).revenue * USED.keep, army = armyOf(n).units, gen = forcesOf(n).generation, asked = new Map<string, string | null>(), ok = (s: string) => { if (!asked.has(s)) asked.set(s, wontSell(s, n) ?? wontSell(n, s)); return asked.get(s) === null; };
    const need = can.map((l) => ({ l, s: shortOf(n, l, army) })).filter((x) => x.s && ok(x.l.seller) && (!x.l.unit || ((modelByCode.get(code(x.l.unit))?.gen ?? 0) >= gen - USED.behind && keepPerYear(n, x.l.unit.type, x.l.unit.model) <= keep)));
    const pick = need.sort((a, b) => Number(b.s === 'none') - Number(a.s === 'none') || chance('picks', n, wk, a.l.id) - chance('picks', n, wk, b.l.id))[0];
    if (pick) { if (pick.l.seller !== me) { sell(pick.l, n); sales++; } else if (asks(n, pick.l, pick.s!)) letters++; } yield;
  }
}
/** Missiles it makes and holds as many of as it wants. */
const crateOf = (n: string): MissileId | null => { const full = openingRounds(n), held = roundsOf(n); if (!plantsOf(n).some((s) => s.code === MISSILE_PLANT)) return null; return MISSILE_IDS.filter((id) => mayMake(n, id) && full[id] >= USED.crate * 2 && held[id] >= full[id] * USED.plenty)[0] ?? null; };
/** ", as PNS Tariq": the name it sails under now. */
const bornAs = (id: string): string => { const u = useUnitStore.getState().units.find((x) => x.id === id); return u ? ` as ${unitName(u)}` : ''; };
export const usedTurn = (h: number): void => whole(usedSteps(h));
onStatecraftTurn(usedSteps);
