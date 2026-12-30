/**
 * The arms market (A4, docs/SPEC_ARMS.md 6): weapons built to order, ours and everybody else's, by one set of rules. An order is a number of one design out of one seller's plants, a third paid at signing and the rest by the turn.
 * What a country owes comes before its own stock (store/plants), so its plants work until the order is filled. Late, or called off, it costs the seller its good name.
 * An order to us is given to one factory of ours, which puts its own work aside until it is filled (docs/SPEC_CLEAR_PLAY.md 8b).
 * Orders are saved with the deals (store/dealState). The talking is done at the deal desk (store/dealItems `made`, store/dealDesk).
 */
import { type PlantKind, ARMS_TRADE, batchOf, DESIGNS, loadOf, isKit, INTERCEPTOR, isMissileId, MISSILE_IDS, pieces, PLANT_BY_CODE, PLANTS, unitOf } from '@/config/armsDictionary';
import { DRILL_FRIENDS, UNIT_STATE } from '@/config/combatDictionary';
import { ORDER, type Tier } from '@/config/dealsDictionary';
import { modelByCode } from '@/config/models';
import { TECHS } from '@/config/research';
import type { UnitType } from '@/config/units';
import { spendTreasury } from '@/engine/engineSingleton';
import { gameDate, money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { genTier } from '@/sim/deals';
import { dirKey, isRival, pairKey } from '@/sim/diplomacy';
import { isSovereign } from '@/sim/sovereignty';
import { isActive, type Unit } from '@/sim/units';
import { wearOf } from '@/sim/competence';
import { aiMoney, aiPay, aiReceive } from '@/store/aiTreasury';
import { useBuildingStore, type Site } from '@/store/buildings';
import { atWar, closeTo, foesOf, hours, me, nm, TURN_H } from '@/store/dealCase';
import { dealsNow, keptFor, nextId, owedBy, setDeals, type ArmsOrder } from '@/store/dealState';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { addMade, comesNext, heldOf, jobTurns, jobWhyNot, lendTo, lineOf, mayMake, plantsOf, stopped, takeBack, tellMade, wantMade } from '@/store/plants';
import { waitsOn } from '@/store/works';
import { wanted } from '@/store/recruit';
import { adjust } from '@/store/reputation';
import { knows } from '@/store/research';
import { lentDesk } from '@/store/lentDesk';
import { useNotificationStore } from '@/store/notificationStore';
import { useSimStore } from '@/store/simStore';
import { news, resting, setRest } from '@/store/statecraft';
import { basePrice } from '@/store/stockTrade';
import { useWorldStore } from '@/store/worldStore';
import { countsOf } from '@/sim/orbat';
import { unit } from '@/sim/people';
import { YEAR_HOURS } from '@/config/economy';
import type { StockId } from '@/config/stockpiles';
import { armsBanned, moneyBarred } from '@/store/tradeState';
import { trainedWith } from '@/store/training';
import { useUnitStore } from '@/store/unitStore';
import { openingRounds, roundsOf } from '@/store/warfare';

const D = () => useDiplomacyStore.getState();
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** What is handed over at a time, and asked for at a time: a unit's worth, or a crate of missiles. */
export const lotOf = (design: string): number => batchOf(design)?.size ?? ARMS_TRADE.lot;
/** How close two countries must be before one sells it to the other. */
export const designTier = (design: string): Tier => { const d = DESIGNS[design], x = modelByCode.get(design); return x ? genTier(x.gen) : d.tech ? genTier(TECHS.find((t) => t.id === d.tech)?.gen ?? 9) : 2; };

/** Finished plants by nation, looked up once for as long as nothing is built and the clock stands. */
let memo: { sites: unknown; h: number; by: Map<string, Site[]> } | null = null;
function plantsBy(nation: string): Site[] {
  const sites = useBuildingStore.getState().sites, h = hours();
  if (memo?.sites !== sites || memo.h !== h) { const by = new Map<string, Site[]>(); for (const s of plantsOf()) by.set(s.nation, [...(by.get(s.nation) ?? []), s]); memo = { sites, h, by }; }
  return memo.by.get(nation) ?? [];
}
export const plantsFor = (nation: string, design: string): Site[] => plantsBy(nation).filter((s) => PLANT_BY_CODE.get(s.code) === DESIGNS[design].kind);

/** The factories of ours that could build this for somebody: the idle first, then the soonest done. `why`: what keeps one from it. `idle`: it stands still now anyway. */
export function orderSites(design: string, count: number): { id: string; turns: number; idle: boolean; why: string | null }[] {
  return plantsFor(me(), design).map((s) => { const l = lineOf(s.id), why = jobWhyNot(s.id, design); return { id: s.id, turns: why ? Infinity : jobTurns(s.id, design, count), idle: !l.study && !l.job && !!l.order && l.order.n <= l.order.done, why }; })
    .sort((a, b) => Number(!!a.why) - Number(!!b.why) || Number(b.idle) - Number(a.idle) || a.turns - b.turns || (a.id < b.id ? -1 : 1));
}
const promised = (turns: number): number => Math.ceil(turns * ARMS_TRADE.slack) + ORDER.ship;
/** Turns until `count` more of a design could be handed over, behind everything already owed: what the lines on it make, or one plant turned over to it. */
export function turnsToFill(seller: string, design: string, count: number): number {
  if (seller === me()) return promised(Math.min(...orderSites(design, count).map((x) => x.turns), Infinity));
  const all = plantsFor(seller, design), on = all.filter((s) => lineOf(s.id).design === design);
  // a plant that owes something else is not free to turn over
  const free = all.find((s) => !owedBy(seller, lineOf(s.id).design)), lines = on.reduce((n, s) => n + lineOf(s.id).level, 0) || (free ? lineOf(free.id).level : 0);
  if (!lines) return Infinity;
  const load = loadOf(design), loads = Math.ceil(Math.max(0, count + owedBy(seller, design) - heldOf(seller, design)) / load - 1e-9), d = DESIGNS[design], at = on.length ? on.map((s) => lineOf(s.id).level) : [lines];
  // whole units leave a factory: two factories make two sooner, but never one
  let turns = 0; if (loads) { const one = load / d.perTurn; turns = Math.ceil(one / Math.max(...at)); while (at.reduce((n, l) => n + Math.floor((turns * l) / one + 1e-9), 0) < loads) turns++; }
  return (on.length || !loads ? 0 : PLANTS[d.kind].tool.turns) + Math.ceil(turns * ARMS_TRADE.slack) + ORDER.ship + (seller !== me() && atWar(seller) ? ORDER.warDelay : 0);
}

/** Why trade in arms between two countries is off altogether, or null. */
function cutOff(seller: string, buyer: string): string | null {
  if (foesOf(seller).includes(buyer)) return 'We are at war';
  if (D().severed[pairKey(seller, buyer)]) return 'Ties between us are cut';
  return armsBanned(seller, buyer) ? 'Arms sales are banned' : moneyBarred(seller, buyer) ? 'Sanctions stop the money' : null;
}
/** Why `seller` could not or would not build this for `buyer`, whatever the price, or null. How close they must be is the desk's business (or `aiMarket`'s). */
export function saleWhyNot(seller: string, buyer: string, design: string): string | null {
  const us = me(), who = seller === us ? 'We' : nm(seller), it = seller === us ? '' : 's';
  if (!mayMake(seller, design)) return `${who} cannot make it`;
  if (!plantsFor(seller, design).length) return `${who} ${seller === us ? 'have' : 'has'} no plant for it`;
  if (!Number.isFinite(turnsToFill(seller, design, 1))) return `${who} ${seller === us ? 'have no factory free for it' : 'has every plant busy with other orders'}`;
  if (seller !== us && ARMS_TRADE.kept.includes(design)) return `${who} sell${it} it to nobody`;
  const tech = DESIGNS[design].tech;
  if (dealsNow().designs[seller]?.includes(design) && tech && !knows(seller, tech)) return `${who} build${it} it under licence and may not sell it`;
  if (seller === us && dealsNow().secret?.includes(design)) return 'We keep it secret';
  const kept = seller === us ? keptFor(design, buyer) : undefined;
  if (kept) return `We promised ${nm(kept)} not to pass these on`;
  const friend = foesOf(buyer).find((f) => f !== seller && D().opinionOf(seller, f) >= 30);
  if (friend && seller !== us) return `${who} will not arm ${buyer === us ? 'us' : nm(buyer)} against ${nm(friend)}`;
  return cutOff(seller, buyer);
}
/** What one takes to make, its goods at their opening price counted in. */
export const worthOf = (design: string): number => DESIGNS[design].cost + (Object.entries(DESIGNS[design].needs) as [StockId, number][]).reduce((n, [r, v]) => n + v * basePrice(r), 0);
/** What the order books of the world do to the price of a kind of weapon: orders that wait, against the countries that make it. */
let books: { arms: unknown; sites: unknown; by: Map<PlantKind, { orders: number; makers: number; add: number }> } | null = null;
export function needOf(design: string): { orders: number; makers: number; add: number } {
  const arms = dealsNow().arms, sites = useBuildingStore.getState().sites, kind = DESIGNS[design].kind, N = ARMS_TRADE.need;
  if (books?.arms !== arms || books.sites !== sites) books = { arms, sites, by: new Map() };
  let x = books.by.get(kind);
  if (!x) {
    const orders = arms.filter((o) => DESIGNS[o.design]?.kind === kind).length, makers = new Set(plantsOf().filter((s) => PLANT_BY_CODE.get(s.code) === kind).map((s) => s.nation)).size;
    books.by.set(kind, (x = { orders, makers, add: orders === 0 ? N.least : Math.min(N.most, Math.max(0, orders / Math.max(1, makers) - 1) * N.each * 4 + (orders > 1 ? 0 : N.least / 2)) }));
  }
  return x;
}
/** What one costs new from abroad: what it takes to make, and the maker's margin; more in a war and while many wait for the same, less from an army the buyer trains with. */
export const fairPrice = (seller: string, buyer: string, design: string): number =>
  worthOf(design) * (1 + needOf(design).add) * (1 + ORDER.margin[designTier(design)] * (1 - DRILL_FRIENDS.margin * trainedWith(seller, buyer)) + (atWar(buyer) ? ORDER.warBuyer : 0));

/** What is paid at signing, and each turn while it is being made. */
export function termsOf(total: number, turns: number): { signed: number; pay: number } {
  const step = (v: number) => (v < 1e7 ? 1e5 : 1e6), signed = Math.round((total * ARMS_TRADE.first) / step(total * ARMS_TRADE.first)) * step(total * ARMS_TRADE.first), each = (total - signed) / Math.max(1, turns);
  return { signed, pay: Math.ceil(each / step(each)) * step(each) };
}
/** Turns of making the money is spread over: without the slack that is promised. */
const making = (turns: number): number => Math.max(1, Math.round((turns - ORDER.ship) / ARMS_TRADE.slack));
export const payTerms = (seller: string, design: string, count: number, price: number, site?: string): { signed: number; pay: number; turns: number } => {
  const turns = making(site ? promised(jobTurns(site, design, count)) : turnsToFill(seller, design, count)); return { ...termsOf(price * count, turns), turns };
};
/** The factory picked for the order that is being signed (features/factory/OrderAsk); none: the first that stands idle, else the soonest done. */
let picked: string | undefined;
export function withFactory<T>(site: string | undefined, sign: () => T): T { picked = site; try { return sign(); } finally { picked = undefined; } }

/** Sign it: the seller owes it from now on. `fair`: what a piece is worth, so a price below it (the rest was paid in the deal) comes back if the order dies. */
export function placeOrder(seller: string, buyer: string, design: string, count: number, price: number): ArmsOrder {
  const h = hours(), mine = seller === me(), site = mine ? picked ?? orderSites(design, count).find((x) => !x.why)?.id : undefined, turns = site ? promised(jobTurns(site, design, count)) : turnsToFill(seller, design, count), t = termsOf(price * count, making(turns));
  let o: ArmsOrder = { id: nextId('A'), seller, buyer, design, left: count, total: count, price, fair: fairPrice(seller, buyer, design), from: h + ORDER.ship * TURN_H, due: h + (Number.isFinite(turns) ? turns : ARMS_TRADE.longest) * TURN_H, paid: 0, signed: t.signed, pay: t.pay, ...(mine ? { ready: 0 } : {}) };
  if (settle(buyer, seller, t.signed)) o = { ...o, paid: t.signed };
  setDeals({ arms: [...dealsNow().arms, o] });
  if (site) o = giveOrder(o.id, site).ok ? { ...o, site } : o;
  if (!mine) wantMade(seller, design, false);
  const f = forceOf(design);
  if (f && buyer !== me()) setRest(`renew:${f}:${buyer}`, Math.ceil(renewEvery(buyer, f) / 2));
  return o;
}

const change = (id: string, next: Partial<ArmsOrder>) => setDeals({ arms: dealsNow().arms.map((x) => (x.id === id ? { ...x, ...next } : x)) });
/** The factory of ours that works on it, or undefined. */
export const siteOf = (o: ArmsOrder): string | undefined => (o.site && lineOf(o.site).job?.order === o.id && plantsBy(me()).some((s) => s.id === o.site) ? o.site : undefined);
/** Give an order of ours to a factory. */
export function giveOrder(id: string, site: string): { ok: boolean; reason?: string } {
  const o = dealsNow().arms.find((x) => x.id === id); if (!o || o.seller !== me()) return { ok: false, reason: 'That order is over' };
  const n = o.left - (o.ready ?? 0); if (n <= 0) return { ok: false, reason: 'It is made already' };
  const r = lendTo(site, id, o.buyer, o.design, n); if (r.ok) change(id, { site, told: undefined });
  return r;
}
lentDesk.made = (id, n) => { const o = dealsNow().arms.find((x) => x.id === id); if (o) change(id, { ready: (o.ready ?? 0) + n }); };

type Force = keyof typeof ARMS_TRADE.renew;
const FORCES = Object.keys(ARMS_TRADE.renew) as Force[];
const forceOf = (design: string): Force | undefined => FORCES.find((f) => unitOf(design) && DESIGNS[design].kind === f);
/** Units of a kind of force a country keeps: squadrons, hulls, and the half of its brigades that rides or fires. */
const sizeOfForce = (n: string, f: Force): number => { const c = countsOf(n); return f === 'AIRCRAFT' ? c.aircraft / 18 : f === 'SHIP' ? c.surface + c.subs : c.brigades / 2; };
/** Turns between the units it replaces. */
const renewEvery = (n: string, f: Force): number => Math.min(ARMS_TRADE.renew[f].most, Math.max(13, YEAR_HOURS / TURN_H / Math.max(1e-6, sizeOfForce(n, f) * ARMS_TRADE.renew[f].year)));
/** It is a good deal stronger than the best of its kind they have or could build: worth paying for, one unit at a time. */
function outclasses(buyer: string, x: { type: UnitType; power: number; code: string }, units: readonly Unit[]): boolean {
  const f = forceOf(x.code); if (!f || sizeOfForce(buyer, f) < 1 || resting(`renew:${f}:${buyer}`)) return false;
  let best = 0; for (const u of units) if (u.nation === buyer && u.type === x.type) best = Math.max(best, modelByCode.get(u.model ?? '')?.power ?? 0);
  if (!best || x.power < best * ARMS_TRADE.fresh.better) return false;
  return !DESIGNS_OF(x.type).some((d) => modelByCode.get(d)!.power >= x.power && plantsFor(buyer, d).length && mayMake(buyer, d));
}
/** Would another lot of this be of use to them: they are short of its kind, or it is time to replace some and they cannot make one as good themselves. */
export function hasUseFor(buyer: string, design: string, count: number, units: readonly Unit[]): boolean {
  if (design === INTERCEPTOR) return heldOf(buyer, design) + count <= Math.max(ARMS_TRADE.lot, openingRounds(buyer).interceptor);
  if (isMissileId(design)) return heldOf(buyer, design) + count <= Math.max(ARMS_TRADE.lot, openingRounds(buyer)[design]);
  if (isKit(design)) return heldOf(buyer, design) < lotOf(design); // one brigade's worth at a time
  const x = modelByCode.get(design)!, f = forceOf(design);
  if (wanted(buyer, units).includes(x.type) || outclasses(buyer, x, units)) return true;
  // an army on the map replaces what is worn (A6); of the rest we know only its size
  const mine = units.filter((u) => u.nation === buyer);
  if (mine.length && !mine.some((u) => u.type === x.type && wearOf(u, hours()) >= UNIT_STATE.worn)) return false;
  return !!f && ARMS_TRADE.renew[f].mix.some(([t]) => t === x.type) && sizeOfForce(buyer, f) >= 1 && !resting(`renew:${f}:${buyer}`) && !DESIGNS_OF(x.type).some((d) => modelByCode.get(d)!.power >= x.power && plantsFor(buyer, d).length && mayMake(buyer, d));
}

const purse = (n: string) => (n === me() ? useSimStore.getState().treasury : aiMoney(n));
/** Money for arms from one to the other; false when the payer has not got it. */
function settle(from: string, to: string, amount: number): boolean {
  if (amount <= 0) return true;
  if (from === me()) spendTreasury(amount, 'arms'); else if (!aiPay(from, amount)) return false;
  if (to === me()) spendTreasury(-amount, 'arms'); else aiReceive(to, amount);
  return true;
}
/** The order is over with some of it undelivered. Whoever let the other down is thought less of; what was paid ahead comes back. */
function endOrder(o: ArmsOrder, fault: 'seller' | 'buyer' | null, says: string, quiet = false): void {
  setDeals({ arms: dealsNow().arms.filter((x) => x.id !== o.id) });
  // paid ahead: the money for what never came; a buyer who walks away leaves what was paid at signing
  const ahead = Math.max(0, (o.paid ?? 0) - o.price * (o.total - o.left)), back = fault === 'buyer' ? Math.max(0, ahead - (o.signed ?? 0)) : ahead + Math.max(0, o.fair - o.price) * o.left, us = me(), other = o.seller === us ? o.buyer : o.seller, ours = o.seller === us || o.buyer === us;
  if (o.site && lineOf(o.site).job?.order === o.id) takeBack(o.site);
  if (o.ready) addMade(o.seller, o.design, o.ready); // what stands finished stays with whoever built it
  if (fault !== null && back > 0) settle(o.seller, o.buyer, o.seller === us ? back : Math.min(back, aiMoney(o.seller)));
  if (fault) {
    const [bad, hurt] = fault === 'seller' ? [o.seller, o.buyer] : [o.buyer, o.seller], share = o.left / o.total, R = ARMS_TRADE.broken;
    adjust(bad, hurt, -R.name * share, `Let ${nm(hurt)} down on an arms order`, hours(), -R.trust * share);
    D().applyDelta(hurt, bad, -R.regard * share);
  }
  if (ours && !quiet) news(fault && (fault === 'seller') === (o.seller === us) ? 'HIGH' : 'MEDIUM', `Our arms order with ${nm(other)} is over`, `${says}. ${cap(pieces(o.left, o.design))} will not be ${o.seller === us ? 'sold' : 'coming'}.${back > 0 && fault !== null ? ` ${o.seller === us ? 'We pay' : 'They pay'} back ${money(back)}.` : ''}`);
}
/** An embargo ends it: the letter about that tells of it (store/embargo). */
export const dropOrder = (id: string, by: 'seller' | 'buyer'): void => { const o = dealsNow().arms.find((x) => x.id === id); if (o) endOrder(o, by, '', true); };
/** We end an order ourselves, as its seller or its buyer. */
export function callOffOrder(id: string): { ok: boolean; reason?: string } {
  const o = dealsNow().arms.find((x) => x.id === id), us = me();
  if (!o || (o.seller !== us && o.buyer !== us)) return { ok: false, reason: 'That order is over' };
  endOrder(o, o.seller === us ? 'seller' : 'buyer', 'We called it off');
  return { ok: true };
}

/** Our factory stands still, so the buyer does not pay for the turn. */
const halted = (o: ArmsOrder): boolean => { const id = siteOf(o), s = id ? plantsBy(me()).find((x) => x.id === id) : undefined; return o.seller === me() && (o.ready ?? 0) < o.left && (!s || !!stopped(s) || !!waitsOn(`line:${id}`)); };
/** What the buyer owes this turn: its share while the thing is being made, and all that is left when the last of it is handed over. */
const owes = (o: ArmsOrder, last: boolean): number => { const open = Math.max(0, o.price * o.total - (o.paid ?? 0)); return last ? open : halted(o) ? 0 : Math.min(open, (o.pay ?? 0) * (1 + (o.unpaid ?? 0))); };

/** Arms money that should change hands next turn: what we are paid, less what we pay. */
export function nextArmsMoney(): number {
  const us = me(), h = hours() + TURN_H;
  let n = 0;
  for (const o of dealsNow().arms) {
    if (o.seller !== us && o.buyer !== us) continue;
    if (cutOff(o.seller, o.buyer)) continue;
    // what the plants add this week counts: it is made before it is handed over
    const lot = Math.min(lotOf(o.design), o.left), mine = o.seller === us, site = mine ? siteOf(o) : undefined;
    const has = mine ? (o.ready ?? 0) + (site ? comesNext(site) : 0) : heldOf(o.seller, o.design) + plantsFor(o.seller, o.design).reduce((x, s) => x + (lineOf(s.id).design === o.design ? comesNext(s.id) : 0), 0);
    const bill = owes(o, h >= o.from && has >= lot && o.left - lot <= 0);
    if (purse(o.buyer) >= bill) n += mine ? bill : -bill;
  }
  return n;
}

/** Hand over what is ready; tell off who is late. */
export function armsTurn(h: number): void {
  const us = me();
  for (const o0 of dealsNow().arms) {
    let o = o0;
    const mine = o.seller === us, forUs = o.buyer === us, off = cutOff(o.seller, o.buyer), lot = Math.min(lotOf(o.design), o.left);
    const keep = (next: Partial<ArmsOrder>) => { o = { ...o, ...next }; change(o.id, next); };
    if (off) {
      // a ban or sanctions of the seller's own making is a recall, and breaks its word; a war is a war
      const recall = !foesOf(o.seller).includes(o.buyer) && (armsBanned(o.seller, o.buyer) || (D().sanctions[dirKey(o.seller, o.buyer)] ?? []).length > 0);
      endOrder(o, recall ? 'seller' : null, off);
      continue;
    }
    if (mine) lost(o);
    if (!mine) {
      wantMade(o.seller, o.design, false);
      if (!o.delayed && atWar(o.seller) && h < o.due) {
        keep({ delayed: true, from: Math.max(o.from, h + ORDER.warDelay * TURN_H), due: o.due + ORDER.warDelay * TURN_H });
        if (forUs) news('MEDIUM', `Our order from ${nm(o.seller)} is late`, 'They are at war, and their own army comes first.');
      }
    }
    const go = h >= o.from && (mine ? o.ready ?? 0 : heldOf(o.seller, o.design)) >= lot, bill = owes(o, go && o.left - lot <= 0);
    if (bill > 0) {
      if (purse(o.buyer) < bill || !settle(o.buyer, o.seller, bill)) {
        const unpaid = (o.unpaid ?? 0) + 1;
        if (unpaid === 1 && (mine || forUs)) news('MEDIUM', forUs ? `We cannot pay ${nm(o.seller)}` : `${nm(o.buyer)} cannot pay us yet`, `${cap(pieces(o.left, o.design))} wait for ${money(bill)}.`);
        if (unpaid > ARMS_TRADE.late.over) endOrder(o, 'buyer', forUs ? 'We never paid for it' : `${nm(o.buyer)} never paid for it`); else keep({ unpaid });
        continue;
      }
      keep({ paid: (o.paid ?? 0) + bill, unpaid: undefined });
    }
    if (go) {
      const left = o.left - lot;
      if (mine) keep({ left, ready: (o.ready ?? 0) - lot }); else { addMade(o.seller, o.design, -lot); keep({ left }); }
      if (forUs || isMissileId(o.design) || heldOf(o.buyer, o.design) < lot) addMade(o.buyer, o.design, lot); // one lot stands ready; past that they take the place of what is worn out
      if (forUs) { if (batchOf(o.design)) tellMade(o.design, nm(o.seller)); else news('INFO', `${cap(pieces(lot, o.design))} from ${nm(o.seller)}`, `They are in our stock.${left ? ` ${left} still to come.` : ''}`); }
      if (mine) news(left ? 'INFO' : 'MEDIUM', `${cap(pieces(lot, o.design))} handed to ${nm(o.buyer)}`, left ? `${left} still to go. They have paid ${money(o.paid ?? 0)} of ${money(o.price * o.total)}.` : `The order is filled, and all ${money(o.price * o.total)} of it is paid.${o.site ? ` ${backAt(o.site)}` : ''}`);
      if (left <= 0 && mine && (o.ready ?? 0) > 0) { addMade(us, o.design, o.ready!); if (batchOf(o.design)) tellMade(o.design); } // a factory makes whole units: what is over is ours
      if (left <= 0) {
        setDeals({ arms: dealsNow().arms.filter((x) => x.id !== o.id) });
        if (!o.late) { const R = ARMS_TRADE.word; adjust(o.seller, o.buyer, 0, `Filled an arms order for ${nm(o.buyer)}`, h, R.trust); D().applyDelta(o.buyer, o.seller, R.regard); }
        continue;
      }
    }
    if (h > o.due) {
      const late = (o.late ?? 0) + 1, L = ARMS_TRADE.late;
      if (o.unpaid) continue; // the goods are there: it is the buyer who is late
      if (late > L.over) { endOrder(o, 'seller', mine ? 'They waited long enough' : 'It never came'); continue; }
      if (late % L.every === 1) {
        D().applyDelta(o.buyer, o.seller, -L.regard);
        adjust(o.seller, o.buyer, 0, `Late with an arms order for ${nm(o.buyer)}`, h, -L.trust);
        if (mine) news('MEDIUM', `We are late with an order for ${nm(o.buyer)}`, `${cap(pieces(o.left, o.design))} are still owed. In ${turnsText(L.over - late + 1)} they walk away.`);
        else if (forUs) news('LOW', `${nm(o.seller)} is late with our order`, `${cap(pieces(o.left, o.design))} are still to come.`);
      }
      keep({ late });
    }
  }
}

/** "The factory in Lahore goes on with its own work: multirole fighter." */
function backAt(site: string): string {
  const s = plantsBy(me()).find((x) => x.id === site); if (!s) return '';
  const l = lineOf(site), at = useWorldStore.getState().provinces.get(s.pid)?.name ?? 'our province', what = l.study ? TECHS.find((t) => t.id === l.study)?.name : l.order && l.order.n <= l.order.done ? null : DESIGNS[l.design].name;
  return what ? `The factory in ${at} goes on with its own work: ${what.toLowerCase()}.` : `The factory in ${at} is free again.`;
}
export const ORDER_NOTICE = 'order:';
/** Its factory is gone (taken, destroyed, or there was none free): an idle one takes over by itself; else we are asked, once. */
function lost(o: ArmsOrder): void {
  if (siteOf(o) || (o.ready ?? 0) >= o.left) return;
  const idle = orderSites(o.design, o.left).find((x) => !x.why && x.idle); if (idle && giveOrder(o.id, idle.id).ok) return;
  if (o.told) return;
  change(o.id, { site: undefined, told: true });
  useNotificationStore.getState().push({ id: `${ORDER_NOTICE}${o.id}`, gameDate: gameDate(hours()), category: 'MILITARY', kind: 'works', severity: 'HIGH', headline: `Nobody makes the order for ${nm(o.buyer)}`, detail: `${cap(pieces(o.left, o.design))} are owed. Give it to one of our factories, or we shall be late.` });
}

/* ---- the others buy -------------------------------------------------------------------------------------------------- */

export interface ArmsAsk { buyer: string; design: string; count: number; price: number }
const DESIGNS_OF = (type: UnitType): string[] => Object.keys(DESIGNS).filter((d) => modelByCode.get(d)?.type === type);
/** Would they do business: the seller thinks enough of the buyer for this design (us: we are as close as the desk asks), and the buyer has nothing against the seller. */
const willing = (seller: string, buyer: string, design: string, close: () => number): boolean =>
  !isRival(seller, buyer) && D().opinionOf(buyer, seller) >= 0 && (seller === me() ? close() >= designTier(design) : D().opinionOf(seller, buyer) >= ARMS_TRADE.floor[designTier(design)] - DRILL_FRIENDS.regard * trainedWith(seller, buyer));
/** How close each buyer is to us: dear to work out and the same for every design, so it is kept for one look round the market. */
const tiers = new Map<string, number>();
/** The best offer on the market for one of these designs. `not`: sellers left out. */
function bestSeller(buyer: string, designs: readonly string[], count: (design: string) => number, sellers: readonly string[], not: ReadonlySet<string>): (ArmsAsk & { seller: string }) | null {
  let best: (ArmsAsk & { seller: string }) | null = null, top = 0;
  const purseful = aiMoney(buyer) * ARMS_TRADE.purse;
  const close = () => tiers.get(buyer) ?? (tiers.set(buyer, closeTo(buyer).arms.tier), tiers.get(buyer)!);
  for (const design of designs) for (const seller of sellers) {
    if (seller === buyer || not.has(seller) || !plantsFor(seller, design).length) continue;
    const n = count(design), price = fairPrice(seller, buyer, design);
    if (n * price > purseful || saleWhyNot(seller, buyer, design) || !willing(seller, buyer, design, close)) continue;
    const turns = turnsToFill(seller, design, n);
    if (turns > ARMS_TRADE.longest) continue;
    const score = (modelByCode.get(design)?.power ?? 1) * (1 + D().opinionOf(buyer, seller) / 100 + trainedWith(seller, buyer) * 0.5) * (1 - turns / (ARMS_TRADE.longest * 2));
    if (score > top) { top = score; best = { seller, buyer, design, count: n, price }; }
  }
  return best;
}
/** Who cannot make what it is short of looks for a seller: one order each at a time. What would come to us is returned, for the desk to put to us; `busy`: those who asked us not long ago. */
export function aiMarket(busy: ReadonlySet<string>, /** Only these look: between the rounds, whoever is in a hurry. */ only?: ReadonlySet<string>): ArmsAsk[] {
  tiers.clear();
  const us = me(), asks: ArmsAsk[] = [], by = new Map<string, Unit[]>(), waiting = new Set(dealsNow().arms.map((o) => o.buyer));
  for (const u of useUnitStore.getState().units) { const l = by.get(u.nation); if (l) l.push(u); else by.set(u.nation, [u]); }
  const sellers = [...new Set(plantsOf().map((s) => s.nation))].sort();
  for (const buyer of [...by.keys()].sort()) {
    if (buyer === us || (only && !only.has(buyer)) || waiting.has(buyer) || !isSovereign(buyer) || aiMoney(buyer) <= 0) continue;
    const not = new Set(busy.has(buyer) && us ? [us] : []);
    let found: (ArmsAsk & { seller: string }) | null = null;
    for (const type of wanted(buyer, by.get(buyer)!)) {
      const list = DESIGNS_OF(type);
      if (!list.length || list.some((d) => heldOf(buyer, d) >= lotOf(d) || (plantsFor(buyer, d).length && mayMake(buyer, d)))) continue;
      if ((found = bestSeller(buyer, list, lotOf, sellers, not))) break;
    }
    if (!found && !plantsBy(buyer).some((s) => PLANT_BY_CODE.get(s.code) === 'MISSILE')) {
      const full = openingRounds(buyer), held = roundsOf(buyer), short = MISSILE_IDS.filter((id) => full[id] >= ARMS_TRADE.lot && held[id] < full[id] * ARMS_TRADE.refill);
      if (short.length) found = bestSeller(buyer, short, (id) => (isMissileId(id) ? Math.min(ARMS_TRADE.lot * 3, Math.floor((full[id] - held[id]) / ARMS_TRADE.lot) * ARMS_TRADE.lot) || ARMS_TRADE.lot : 0), sellers, not);
    }
    if (!found) continue;
    if (found.seller === us) asks.push(found); else placeOrder(found.seller, buyer, found.design, found.count, found.price);
  }
  // and whoever uses what it cannot make replaces it as it wears out, whether its army is on the map or not
  const turn = Math.floor(hours() / TURN_H);
  for (const buyer of [...useWorldStore.getState().nations.keys()].sort()) {
    if (buyer === us || (only && !only.has(buyer)) || !isSovereign(buyer)) continue;
    for (const f of FORCES) {
    const army = by.get(buyer), old = army?.filter((u) => isActive(u) && wearOf(u, hours()) >= UNIT_STATE.worn && ARMS_TRADE.renew[f].mix.some(([t]) => t === u.type)).sort((a, b) => wearOf(b, hours()) - wearOf(a, hours()) || (a.id < b.id ? -1 : 1))[0];
    if (army ? !old : unit(`renew ${f}`, buyer, turn) * renewEvery(buyer, f) >= ARMS_TRADE.every) continue;
    if (sizeOfForce(buyer, f) < 1 || resting(`renew:${f}:${buyer}`)) continue;
    if (dealsNow().arms.some((o) => o.buyer === buyer) || asks.some((a) => a.buyer === buyer) || plantsBy(buyer).some((s) => PLANT_BY_CODE.get(s.code) === f)) continue;
    const roll = unit('renew kind', buyer, turn), type = old?.type ?? (ARMS_TRADE.renew[f].mix.find(([, p]) => roll < p)![0] as UnitType), found = bestSeller(buyer, DESIGNS_OF(type), lotOf, sellers, new Set(busy.has(buyer) && us ? [us] : []));
    if (!found) continue;
    if (found.seller === us) asks.push(found); else placeOrder(found.seller, buyer, found.design, found.count, found.price);
    }
  }
  return asks;
}

/* ---- for the screens ------------------------------------------------------------------------------------------------- */

/** Everybody with a plant for this design: the price of one, how long a first lot takes, or why not. The deal desk has the last word on how close we are. */
export function armsSellers(design: string): { seller: string; price: number; turns: number; why: string | null }[] {
  const us = me();
  return [...new Set(plantsOf().filter((s) => PLANT_BY_CODE.get(s.code) === DESIGNS[design].kind).map((s) => s.nation))]
    .filter((n) => n !== us && isSovereign(n) && mayMake(n, design))
    .map((seller) => ({ seller, price: fairPrice(seller, us, design), turns: turnsToFill(seller, design, lotOf(design)), why: saleWhyNot(seller, us, design) }))
    .sort((a, b) => Number(!!a.why) - Number(!!b.why) || a.price - b.price || a.turns - b.turns);
}
