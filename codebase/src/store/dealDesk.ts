/**
 * ============================================================================
 *  AETHERION — THE DEAL DESK  (slice S7c; spec section 21; numbers in config/dealsDictionary)
 * ============================================================================
 *  One engine for every bargain: goods, money, loans, units, knowledge, treaties, bases, votes and stands, in one bundle. It says
 *  yes, asks for more, asks for time, or says no and why; its counters are deals it has already agreed to. What others offer us
 *  goes through the same scales. Answers read the world as the last turn left it; what is owed settles when the turn is made up.
 *  Writes happen only through the item handlers (store/dealItems), the trade store's settlement and the loans.
 */
import { whole, type Bits } from '@/sim/bits';
import { HONOUR, ITEM_TIER, LOAN, OFFER, ORDER, SIZE, TECH, TIER, type Tier } from '@/config/dealsDictionary';
import { MARKET_RULES } from '@/config/stockMarket';
import { BILATERAL } from '@/config/finance';
import { STOCK_IDS, STOCKS, type Bag, type StockId } from '@/config/stockpiles';
import { MODELS, modelByCode, PLAIN } from '@/config/models';
import { TECHS } from '@/config/research';
import { isRetired } from '@/config/unitSpecs';
import { loanLife, runOf, tierGap, weigh, type Ask, type Deal, type DealItem, type Weighed } from '@/sim/deals';
import { baselineOpinion } from '@/sim/diplomacy';
import { recipeOf } from '@/sim/stockpiles';
import { domainOfType } from '@/sim/units';
import { unit } from '@/sim/people';
import { isSovereign } from '@/sim/sovereignty';
import { spendTreasury } from '@/engine/engineSingleton';
import { aiMoney, aiPay } from '@/store/aiTreasury';
import { freshness, goodwill, markDone, moveTrust, warm } from '@/store/bonds';
import { RELATION, VERBS } from '@/config/diplomacyDictionary';
import { statecraft } from '@/sim/statecraftChannel';
import { priceOf } from '@/config/influence';
import { lacksInfluence, payInfluence } from '@/store/influence';
import { gainPrestige, losePrestige } from '@/store/prestige';
import { sabotageTurn } from '@/store/sabotage';
import { atWar, caseOf, closeTo, foesOf, hours, me, nm, theirMost, theirRate, TURN_H, TURNS_A_YEAR, warsOf, type Case } from '@/store/dealCase';
import { TREATY_ACT, costOfItem, handOver, priceAt, friendOf, handlerOf, baseFor, fairMade, fairPower, loanMost, sanctioning, spareUnits, worthToUs, type Giver } from '@/store/dealItems';
import { dealsNow, nextId, setDeals, type DealOffer, type UnitOrder } from '@/store/dealState';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { ballotOf, useOrgStore } from '@/store/orgStore';
import { formingUnit, keepPerYear, modelWhyNot, wanted } from '@/store/recruit';
import { adjust } from '@/store/reputation';
import { isNuclearTech } from '@/config/nuclear';
import { advance, knows, leak, learn, licencePrice, worthStealing } from '@/store/research';
import { SPOILS } from '@/config/research';
import { useCovertStore } from '@/store/covertStore';
import { useSimStore } from '@/store/simStore';
import { news, onStatecraftTurn, resting, setRest } from '@/store/statecraft';
import { bagShort, spendBag, touchStockpiles, type Offer, type Result } from '@/store/stockpiles';
import { askToday, deals, goodsIdeas, keepDeal, keptDeals, renewDeal, shipNow, signContract } from '@/store/stockTrade';
import { useUnitStore } from '@/store/unitStore';
import { turnsText } from '@/lib/turnText';
import { useWorldStore } from '@/store/worldStore';
import { loansTurn, takeTerms } from '@/store/loans';
import { gridOf } from '@/sim/powerChannel';
import { spareGw, wireWhyNot } from '@/store/gridWays';
import { powerTurn } from '@/store/powerLines';
import { fairRent, sitesFor, termOf } from '@/store/leaseTerms';
import { baseCost } from '@/store/overseas';
import { BASES } from '@/config/overseas';
import { ARMS_TRADE, DESIGNS, unitOf } from '@/config/armsDictionary';
import { aiMarket, armsTurn, designTier, lotOf, orderSites, withFactory, type ArmsAsk } from '@/store/armsOrders';
import { orderFacts } from '@/store/orderLetter';
import { askForNew, inAHurry } from '@/store/armsWishes';
import { lotDesk } from '@/store/lotDesk';
import { useNotificationStore } from '@/store/notificationStore';
import { gameDate, money } from '@/lib/format';

const D = () => useDiplomacyStore.getState();
/** Closeness for one thing: arms go by the closer of regard and what two armies know of each other. */
/** Money in a deal goes by whole millions, and small sums by the hundred thousand. */
const stepOf = (v: number): number => (v < 2e7 ? 1e5 : 1e6), roundUp = (v: number): number => Math.ceil(v / stepOf(v)) * stepOf(v), roundDown = (v: number): number => Math.floor(v / stepOf(v)) * stepOf(v);
const closeFor = (i: DealItem, c: Case) => (i.kind === 'units' || i.kind === 'made' || i.kind === 'lot' || i.kind === 'design' ? c.arms : c.close);
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/* ---- the answer ------------------------------------------------------------------------------------------------------------------ */

export interface Counter { deal: Deal; says: string }
export interface Reason { title: string; says: string }
export interface Answer {
  ok: boolean; answer: 'yes' | 'counter' | 'no';
  /** Their answer in one line, and the four things behind it. */
  says: string; reason?: string; why: Reason[];
  score: number; threshold: number; /** Dollars still missing, in their eyes. */ gap: number;
  counters: Counter[];
}
const refuse = (says: string, why: Reason[] = [], counters: Counter[] = []): Answer => ({ ok: false, answer: counters.length ? 'counter' : 'no', says, reason: says, why, score: 0, threshold: 100, gap: 0, counters });

const twoWay = (i: DealItem) => i.kind === 'loan' || i.kind === 'made' || i.kind === 'base' || i.kind === 'power' || i.kind === 'treaty' || i.kind === 'joint'; // (a lease carries its own rent, arms built to order their own price)
const each = (i: DealItem): boolean => (i.kind === 'money' || i.kind === 'goods') && !!i.each;
const parts = (d: Deal): [DealItem, Giver][] => [...d.give.map((i): [DealItem, Giver] => [i, 'us']), ...d.get.map((i): [DealItem, Giver] => [i, 'them'])];
const binds = (d: Deal) => parts(d).some(([i]) => i.kind === 'treaty' && (i.treaty === 'ALLIANCE' || i.treaty === 'DEFENCE'));
/** The same thing twice is one thing of double size: no limit is passed by writing it on two lines. */
function tidy(d: Deal): Deal {
  const side = (l: DealItem[]) => {
    const out: DealItem[] = [];
    for (const i of l) {
      const k = out.findIndex((x) => x.kind === i.kind && (i.kind === 'loan' ? true : i.kind === 'base' ? (x as typeof i).base === i.base : i.kind === 'money' ? !!i.each === each(x) && (x as typeof i).turns === i.turns : i.kind === 'goods' ? !!i.each === each(x) && (x as typeof i).turns === i.turns && (x as typeof i).res === i.res : i.kind === 'units' ? (x as typeof i).code === i.code : i.kind === 'made' ? (x as typeof i).design === i.design : JSON.stringify(x) === JSON.stringify(i)));
      const was = out[k];
      if (!was) out.push(i);
      else if (i.kind === 'money' && was.kind === 'money') out[k] = { ...was, amount: was.amount + i.amount };
      else if (i.kind === 'loan' && was.kind === 'loan') out[k] = { ...was, amount: was.amount + i.amount };
      else if (i.kind === 'goods' && was.kind === 'goods') out[k] = { ...was, units: was.units + i.units };
      else if (i.kind === 'made' && was.kind === 'made') out[k] = { ...was, count: was.count + i.count };
      else if (i.kind === 'units' && was.kind === 'units') out[k] = { ...was, count: was.count + i.count };
    }
    return out;
  };
  const own = Math.max(1, Math.floor(d.turns)), terms = new Set(parts(d).filter(([i]) => each(i)).map(([i]) => runOf(i, { turns: own }))), one = terms.size <= 1;
  // every line as long as the others: the deal itself has that length; else each line says its own
  const say = (l: DealItem[]) => l.map((i) => { if ((i.kind !== 'money' && i.kind !== 'goods') || !i.each) return i; const { turns: _, ...rest } = i; return one ? rest : { ...rest, turns: runOf(i, { turns: own }) }; });
  return { ...d, turns: terms.size ? Math.max(...terms) : own, give: side(say(d.give)), get: side(say(d.get)) };
}
/** What a side hands over in money the day it is signed, loans and all. */
const cashOf = (l: DealItem[]) => l.reduce((n, i) => n + (i.kind === 'loan' || (i.kind === 'money' && !i.each) ? i.amount : 0), 0);
const cannotPay = (d: Deal, c: Case): string | null => (cashOf(d.give) + d.get.reduce((n, i) => n + (i.kind === 'base' && !i.renew ? baseCost(i.base, i.size) : 0), 0) > useSimStore.getState().treasury ? 'The treasury cannot pay all of that at once' : cashOf(d.get) > c.reserves ? `${nm(c.them)} cannot pay all of that at once` : null);
/** Part now and part over the turns to come: what comes later is worth less by the interest, or a deal would be a loan for nothing. */
const even = (d: Deal) => { const all = parts(d); return all.every(([i]) => each(i)) && new Set(all.map(([i]) => runOf(i, d))).size <= 1; };
const later = (d: Deal, c: Case, i: DealItem): number => (each(i) && !even(d) ? 1 / (1 + Math.max(c.ours, c.market) * loanLife(runOf(i, d), TURNS_A_YEAR)) : 1);
/** The longest anything in the deal runs. */
const runs = (d: Deal) => Math.max(d.turns, ...parts(d).map(([i]) => (i.kind === 'loan' ? i.turns : i.kind === 'base' ? termOf(i) : i.kind === 'power' ? i.turns : 1)));

/** Things no answer about price can mend: null when the deal can be weighed. `bad`: the items in the way; `less`: the deal cut to what can be had. */
/** The deal in our own books: what goes out at what it costs us, what comes in at what it is worth. `floor`: the part that is used up, under which we do not sell. */
/** What lines that carry their own price bring whoever gives them. */
const ownPrice = (side: readonly DealItem[]): number => side.reduce((n, i) => n + (i.kind === 'made' ? i.price * i.count : i.kind === 'power' ? i.pay * i.turns : 0), 0);
function balance(d: Deal, c: Case): { cost: number; gain: number; floor: number } {
  const cost = d.give.reduce((n, i) => n + costOfItem(i, 'us', c, runOf(i, d)), 0), floor = d.give.reduce((n, i) => n + (i.kind === 'money' ? 0 : costOfItem(i, 'us', c, runOf(i, d))), 0);
  return { cost, floor, gain: d.get.reduce((n, i) => n + worthToUs(i, c, runOf(i, d)), 0) + ownPrice(d.give) - ownPrice(d.get) };
}
export function inOurBooks(asked: Deal): { cost: number; gain: number } | null { const d = tidy(asked), c = caseOf(d.partner); return typeof c === 'string' ? null : balance(d, c); }
function obstacle(d: Deal, c: Case): { says: string; bad: DealItem[]; less?: Deal; /** We would sell under what it costs us. */ under?: true } | null {
  const all = parts(d);
  if (!all.length) return { says: 'Put something in the deal', bad: [] };
  if (c.hostile) return { says: c.hostile, bad: all.map(([i]) => i) };
  // a prisoner is bought back from anybody: against money, or one of ours for one of theirs
  const swap = all.some(([i]) => i.kind === 'agent') && all.every(([i]) => i.kind === 'agent' || i.kind === 'money');
  if (c.close.tier === 0 && !swap) return { says: `${nm(c.them)} will not deal with us: it ${tierGap(1, c.close)}`, bad: all.map(([i]) => i) };
  if (!all.some(([i]) => twoWay(i))) {
    if (!d.give.length) return { says: 'Offer something', bad: [] };
    if (!d.get.length) return { says: 'Ask for something in return. To give without asking, send a gift', bad: [] };
  }
  const bad: DealItem[] = [], less: Deal = { ...d, give: [], get: [] };
  let says = '', cut = '';
  for (const [i, g] of all) {
    const h = handlerOf(i), need = h.tier(i, c), gap = swap ? null : g === 'them' || h.mutual ? tierGap(need, closeFor(i, c)) : null;
    const why = gap ? `${nm(c.them)} will not agree to ${g === 'them' && !twoWay(i) ? 'give us ' : ''}${h.words(i, g, c)}: it ${gap}` : h.block?.(i, g, c) ?? null;
    if (why) { bad.push(i); says ||= why; continue; }
    const l = h.limit?.(i, g, c, runOf(i, d));
    if (l) { cut ||= l.why; if (!l.item) { bad.push(i); continue; } less[g === 'us' ? 'give' : 'get'].push(l.item); } else less[g === 'us' ? 'give' : 'get'].push(i);
  }
  const standing = all.some(([i]) => each(i));
  if (standing && d.turns > SIZE.turns[c.close.tier]) { const most = SIZE.turns[c.close.tier], fit = (l: DealItem[]) => l.map((i) => ('turns' in i && i.turns && each(i) ? { ...i, turns: Math.min(i.turns, most) } : i)); less.turns = most; less.give = fit(less.give); less.get = fit(less.get); cut ||= `${nm(c.them)} signs for ${SIZE.turns[c.close.tier]} turns at most at this closeness`; }
  const only = (list: DealItem[], k: DealItem['kind']) => list.length > 0 && list.every((i) => i.kind === k);
  if (only(d.give, 'money') && only(d.get, 'money')) return { says: 'Money for money is a loan: ask for one', bad: all.map(([i]) => i) };
  if (only(d.give, 'goods') && d.get.some((i) => i.kind === 'money') && d.give.every((i) => i.kind === 'goods' && c.facts.need(i.res) <= 0)) return { says: `${nm(c.them)} only pays for what it is short of`, bad: all.map(([i]) => i) };
  const broke = says || cut ? null : cannotPay(d, c);
  if (broke) return { says: broke, bad: [] };
  const b = says || cut ? null : balance(d, c);
  if (b && b.floor > 0 && b.gain < b.floor * 0.99) return { says: `That is less than it costs us: ${money(b.gain)} for what takes ${money(b.floor)}`, bad: [], under: true };
  return says || cut ? { says: says || cut, bad, less: atCost(less, c) } : null;
}
/** So much less of our goods as what they can pay covers: nobody sells under cost. */
function atCost(d: Deal, c: Case): Deal {
  const b = balance(d, c); if (!(b.floor > 0) || b.gain >= b.floor || !d.give.every((i) => i.kind === 'goods') || !(b.gain > 0)) return d;
  return { ...d, give: d.give.map((i) => (i.kind === 'goods' ? { ...i, units: Math.floor((i.units * b.gain) / b.floor) } : i)).filter((i) => i.kind !== 'goods' || i.units >= 1) };
}

interface Judged { ask: Ask; w: Weighed }
function judge(d: Deal, c: Case): Judged {
  const all = parts(d), need = Math.max(1, ...all.map(([i, g]) => (g === 'them' || handlerOf(i).mutual ? handlerOf(i).tier(i, c) : 1))) as Tier;
  const ask = c.ask(need, runs(d), binds(d));
  const w = weigh(all.map(([i, g]) => ({ worth: handlerOf(i).worth(i, g, c, runOf(i, d), ask.total) * later(d, c, i) })), ask.total);
  return { ask, w };
}
/** What signing binds us to besides handing things over. */
const promised = (d: Deal): Reason[] => [
  ...(d.get.some((i) => i.kind === 'units' || i.kind === 'made') ? [{ title: 'Our promise', says: 'Not to use these weapons against their friends, and not to pass them on' }] : []),
  ...(d.give.some((i) => i.kind === 'vote' || i.kind === 'stand') ? [{ title: 'Our promise', says: `Kept for ${HONOUR.promise.turns} turns, or it costs us their trust` }] : []),
];
const reasons = (j: Judged): Reason[] => [
  { title: 'Value', says: j.w.losses > 0 ? `In their eyes they give ${money(j.w.losses)} and get ${money(j.w.gains)}` : j.w.gains > 0 ? `In their eyes they are ${money(j.w.gains)} better off` : 'In their eyes it costs them nothing' },
  ...j.ask.parts.filter((p) => p.id !== 'mood' || Math.abs(p.add) > 0.01).map((p) => ({ title: { closeness: 'Closeness', leader: 'Leader', position: 'Position', mood: 'Mood' }[p.id], says: p.says })),
];
const words = (i: DealItem, g: Giver, c: Case) => handlerOf(i).words(i, g, c);

/** Deals near this one they would sign, each already weighed and accepted. */
function countersTo(d: Deal, c: Case): Counter[] {
  const out: Counter[] = [], seen = new Set<string>();
  const yes = (x: Deal) => !obstacle(x, c) && judge(x, c).w.ok;
  const add = (x: Deal, says: string) => { const k = JSON.stringify([x.give, x.get, x.turns]); if (!seen.has(k) && out.length < 3 && yes(x)) { seen.add(k); out.push({ deal: x, says }); } };
  const o = obstacle(d, c);
  if (o && !o.less) return [];
  const base = o?.less ?? d, dropped = o?.bad ?? [];
  if (!base.give.length && !base.get.length) return [];
  const without = dropped.length ? `without ${dropped.map((i) => words(i, d.give.includes(i) ? 'us' : 'them', c)).join(' and ')}` : '';
  const less = o && !dropped.length ? `at ${[...base.get, ...base.give].filter((i) => !d.get.includes(i) && !d.give.includes(i)).map((i) => words(i, base.give.includes(i) ? 'us' : 'them', c)).join(' and ') || turnsText(base.turns)}` : '';
  const lead = [without, less].filter(Boolean).join(', '), say = (s: string) => cap([lead, s].filter(Boolean).join(', '));
  if (o) add(base, `${cap(lead)}: yes`);
  const missing = obstacle(base, c) ? base.give.length ? null : 0 : judge(base, c).w.gap;
  if (missing === null) return out;
  const flow = base.turns > 1 && [...base.give, ...base.get].filter((i) => i.kind === 'money' || i.kind === 'goods').every(each) && !base.get.some((i) => !each(i)) && even({ ...base, give: base.give.filter(each) });
  const n = flow ? base.turns : 1, short = roundUp((missing / c.cash / n) * 1.0001), tag = flow ? ({ each: true } as const) : {};
  // 1. a loan answers in interest (better terms shrink what they lose, and what they ask on top of it with it)
  const over = 1 + judge(base, c).ask.total;
  const li = base.get.findIndex((i) => i.kind === 'loan'), lo = base.give.findIndex((i) => i.kind === 'loan');
  if (missing > 0 && li >= 0 && base.get.length === 1) {
    const l = base.get[li] as Extract<DealItem, { kind: 'loan' }>, rate = Math.ceil((l.rate + missing / over / (l.amount * loanLife(l.turns, TURNS_A_YEAR))) * 1000 - 1e-6) / 1000;
    add({ ...base, get: base.get.map((i, k) => (k === li ? { ...l, rate } : i)) }, say(`at ${(rate * 100).toFixed(1)}% interest`));
    if (!l.pledge) for (const pledge of ['stakes', 'stock'] as const) { const x = { ...l, pledge }, r2 = Math.ceil(theirRate(c, true, judge(base, c).ask.total) * 1000) / 1000; if (r2 < rate - 0.001) add({ ...base, get: base.get.map((i, k) => (k === li ? { ...x, rate: Math.max(l.rate, r2) } : i)) }, say(`at ${(Math.max(l.rate, r2) * 100).toFixed(1)}% with ${pledge === 'stakes' ? 'what we own abroad' : 'our depots'} pledged`)); }
  }
  if (missing > 0 && lo >= 0 && base.give.length === 1) {
    const l = base.give[lo] as Extract<DealItem, { kind: 'loan' }>, rate = Math.floor((l.rate - missing / over / (l.amount * loanLife(l.turns, TURNS_A_YEAR))) * 1000 + 1e-6) / 1000;
    if (rate > 0) add({ ...base, give: base.give.map((i, k) => (k === lo ? { ...l, rate } : i)) }, say(`at ${(rate * 100).toFixed(1)}% interest`));
  }
  // ...and a lease in rent
  const le = base.get.findIndex((i) => i.kind === 'base');
  if (missing > 0 && le >= 0) {
    const l = base.get[le] as Extract<DealItem, { kind: 'base' }>, rent = fairRent(l, c, judge(base, c).ask.total);
    if (rent > (l.rent ?? 0)) add({ ...base, get: base.get.map((i, k) => (k === le ? { ...l, rent } : i)) }, say(`at ${money(rent)} a year in rent`));
  }
  // ...and arms built to order in what one costs
  if (missing > 0 && [...base.give, ...base.get].some((i) => i.kind === 'made')) {
    const ask = judge(base, c).ask.total, at: string[] = [], fix = (l: DealItem[], g: Giver) => l.map((i) => { if (i.kind !== 'made') return i; const price = fairMade(i, g, c, ask); if (g === 'us' ? price < i.price : price > i.price) { at.push(money(price)); return { ...i, price }; } return i; });
    const x = { ...base, give: fix(base.give, 'us'), get: fix(base.get, 'them') };
    if (at.length) add(x, say(`at ${at.join(' and ')} each`));
  }
  // 2. less money for us, or more from us
  const mi = base.get.findIndex((i) => i.kind === 'money');
  if (missing > 0 && mi >= 0) {
    const m = base.get[mi] as Extract<DealItem, { kind: 'money' }>, k = m.each ? runOf(m, base) * later(base, c, m) : 1, amount = roundDown(m.amount - missing / c.cash / k / (1 + Math.max(-0.05, judge(base, c).ask.total)));
    if (amount >= 1e5) add({ ...base, get: base.get.map((i, q) => (q === mi ? { ...m, amount } : i)) }, say(`they pay ${money(amount)}${m.each ? ' a turn' : ''}`));
  }
  if (missing > 0 && !base.get.some((i) => i.kind === 'money')) {
    const gi = base.give.findIndex((i) => i.kind === 'money' && !!i.each === flow), was = gi >= 0 ? (base.give[gi] as Extract<DealItem, { kind: 'money' }>).amount : 0;
    const pay: DealItem = { kind: 'money', amount: was + short, ...tag }, give = gi >= 0 ? base.give.map((i, q) => (q === gi ? pay : i)) : [...base.give, pay];
    add({ ...base, give }, say(gi >= 0 && was > 1e6 ? `if we add ${money(short)}${flow ? ' a turn' : ''}` : `for ${money(was + short)}${flow ? ' a turn' : ''}${base.give.length > (gi >= 0 ? 1 : 0) ? ' more' : ''}`));
  }
  // 3. without the dearest thing we ask for
  if (missing > 0 && base.get.length > 1) for (const i of [...base.get].sort((a, b) => handlerOf(a).worth(a, 'them', c, base.turns, 0) - handlerOf(b).worth(b, 'them', c, base.turns, 0))) add({ ...base, get: base.get.filter((x) => x !== i) }, say(`if we drop ${words(i, 'them', c)}`));
  // 4. with a favour instead of money
  if (missing > 0 && out.length < 3) for (const i of favoursFor(c, base)) add({ ...base, give: [...base.give, i] }, say(`if we add ${words(i, 'us', c)}`));
  return out;
}
/** What else we have that they want: goods they are short of, a vote, sanctions on somebody they hate. */
function favoursFor(c: Case, d: Deal): DealItem[] {
  const out: DealItem[] = [];
  for (const r of STOCK_IDS) { const n = Math.floor(Math.min(c.facts.spare('us', r, false), c.facts.need(r) * MARKET_RULES.rebuildTurns)); if (n >= 1 && !d.get.some((i) => i.kind === 'goods' && i.res === r)) out.push({ kind: 'goods', res: r, units: n }); }
  for (const r of useOrgStore.getState().open) { const s = ballotOf(r.id, c.them, true)?.score ?? 0; if (Math.abs(s) > 5) out.push({ kind: 'vote', resolution: r.id, vote: s > 0 ? 'YES' : 'NO' }); }
  const foe = foesOf(c.them).find((f) => !friendOf(c.me, f)) ?? [...useWorldStore.getState().nations.keys()].find((n) => n !== c.me && sanctioning(c.them, n) && !sanctioning(c.me, n));
  if (foe) out.push({ kind: 'stand', against: foe });
  // ...and what we do to their trade now, undone
  const ease: DealItem[] = [{ kind: 'duty' }, { kind: 'lift', what: 'sanctions' }, { kind: 'lift', what: 'controls' }, { kind: 'lift', what: 'border' }];
  for (const i of ease) if (!handlerOf(i).block?.(i, 'us', c) && !d.give.some((x) => x.kind === i.kind)) out.push(i);
  return out;
}

/** What would they say to this? Changes nothing. */
export function quoteDeal(asked: Deal): Answer {
  const d = tidy(asked), c = caseOf(d.partner);
  if (typeof c === 'string') return refuse(c);
  const o = obstacle(d, c);
  if (o) return refuse(o.says, [{ title: 'Closeness', says: `${nm(c.them)} is ${TIER.names[c.close.tier].toLowerCase()} to us` }], countersTo(d, c));
  const j = judge(d, c), base = { why: [...reasons(j), ...promised(d)], score: j.w.score, threshold: j.w.threshold, gap: j.w.gap };
  if (!j.w.ok) {
    const counters = countersTo(d, c), says = `${nm(c.them)} wants more: ${money(j.w.gap)} is missing`;
    return { ...base, ok: false, answer: counters.length ? 'counter' : 'no', says, reason: says, counters };
  }
  return { ...base, ok: true, answer: 'yes', says: `${nm(c.them)} agrees`, counters: [] };
}

/** Power at the price they would sign for as things stand. */
export function pricePower(them: string, i: Extract<DealItem, { kind: 'power' }>, g: Giver): Extract<DealItem, { kind: 'power' }> {
  const c = caseOf(them); if (typeof c === 'string') return i;
  const fair = fairPower(i, g, c, judge({ partner: them, turns: 1, give: g === 'us' ? [i] : [], get: g === 'us' ? [] : [i] }, c).ask.total); return { ...i, pay: g === 'us' ? Math.floor(fair / 1e5) * 1e5 : Math.ceil(fair / 1e5) * 1e5 };
}
/** The lease at the least rent they would sign for as things stand. */
export function priceLease(them: string, i: Extract<DealItem, { kind: 'base' }>): Extract<DealItem, { kind: 'base' }> {
  const c = caseOf(them);
  return typeof c === 'string' || c.close.tier < handlerOf(i).tier(i, c as never) ? { ...i, rent: 0 } : // (no rent buys it: naming one would mislead)
    { ...i, rent: fairRent(i, c, judge({ partner: them, turns: 1, give: [], get: [i] }, c).ask.total) };
}

/** The deal in words: what each side gives. */
export function dealWords(d: Deal): { give: string; get: string; runs: string } {
  const c = caseOf(d.partner), say = (list: DealItem[], g: Giver) => (typeof c === 'string' ? '' : list.map((i) => words(i, g, c)).join(', '));
  return { give: say(d.give, 'us') || 'nothing more', get: say(d.get, 'them') || 'nothing more', runs: parts(d).some(([i]) => each(i)) ? `Every turn for ${d.turns} turns` : 'Once' };
}

/* ---- signing ----------------------------------------------------------------------------------------------------------------------- */

const offerOf = (list: DealItem[], standing: boolean, term?: number, d?: Deal): Offer => {
  const bag: Bag = {}; let m = 0;
  for (const i of list) if (each(i) === standing && (term === undefined || runOf(i, d!) === term)) { if (i.kind === 'goods') bag[i.res] = (bag[i.res] ?? 0) + i.units; else if (i.kind === 'money') m += i.amount; }
  return { ...(m ? { money: m } : {}), ...(Object.keys(bag).length ? { bag } : {}) };
};
/** Hand everything over. The answer has been given: this only does it. */
const toBuildAny = (d: Deal): boolean => [...d.give, ...d.get].some((i) => i.kind === 'made');
function carryOut(d: Deal, c: Case): void {
  // what they are owed over the turns for what they hand over today (below 0: what we are)
  const ahead = parts(d).filter(([i]) => !each(i) && !twoWay(i)).reduce((n, [i, g]) => n + (g === 'them' ? 1 : -1) * (i.kind === 'money' ? i.amount : Math.abs(handlerOf(i).worth(i, g, c, runOf(i, d), 0))), 0);
  for (const g of ['us', 'them'] as const) for (const i of g === 'us' ? d.give : d.get) {
    if (each(i) || (g === 'us' && twoWay(i) && i.kind !== 'loan' && d.get.some((x) => JSON.stringify(x) === JSON.stringify(i)))) continue;
    handlerOf(i).deliver(i, g, c);
  }
  // an order for money alone: its price is all there is to pay back, should it end (in a wider deal the rest of the price went another way)
  if (d.give.length + d.get.length === 1 && toBuildAny(d)) setDeals({ arms: dealsNow().arms.map((x, k, l) => (k === l.length - 1 ? { ...x, fair: Math.min(x.fair, x.price) } : x)) });
  const give = offerOf(d.give, false), get = offerOf(d.get, false);
  if (give.bag || get.bag) shipNow(c.them, give.bag ?? {}, get.bag ?? {});
  // one contract for each length; signed on one paper, they stand and fall together
  const terms = [...new Set(parts(d).filter(([i]) => each(i)).map(([i]) => runOf(i, d)))].sort((a, b) => a - b), every = terms.map((t) => ({ t, give: offerOf(d.give, true, t, d), get: offerOf(d.get, true, t, d) }));
  if (every.length === 1) signContract(c.them, every[0].give, every[0].get, every[0].t, ahead);
  else if (every.length) {
    const most = terms[terms.length - 1], flow = (n: number) => parts(d).reduce((s, [i, g]) => s + (each(i) ? (g === 'them' ? 1 : -1) * (Math.abs(handlerOf(i).worth(i, g, c, runOf(i, d), 0)) / runOf(i, d)) * Math.min(n, runOf(i, d)) : 0), 0);
    const owed = Array.from({ length: most + 1 }, (_, n) => ahead + flow(n)), family = nextId('F');
    // whoever pays first, pays first
    for (const x of [...every].sort((a, b) => Number(!!b.give.money) - Number(!!a.give.money))) signContract(c.them, x.give, x.get, x.t, 0, { family, ...(x.t === most ? { owed } : {}) });
  }
  const k = `signed:${c.them}`;
  if (!resting(k)) { warm(c.them, c.me, HONOUR.signed.regard); setRest(k, HONOUR.signed.rest); }
  // credit binds the pair, and the lender's old enemies notice
  if (d.get.some((i) => i.kind === 'loan')) for (const n of useWorldStore.getState().nations.keys()) if (n !== c.me && n !== c.them && isSovereign(n) && baselineOpinion(n, c.them) <= BILATERAL.acceptOpinion.rivalThreshold) D().applyDelta(n, c.me, BILATERAL.acceptOpinion.rivals);
  touchStockpiles();
}
/** What it costs in Influence to put this to them: a price for every treaty in it, paid by whoever proposes. Goods, money and arms cost none. */
export const dealInfluence = (d: Deal): number => parts(d).reduce((n, [i]) => n + (i.kind === 'treaty' ? priceOf(TREATY_ACT[i.treaty] ?? '') : 0), 0);
export type Sent = Result & { answer?: Answer };
/** Put the deal to them for good: signed if they agree, sent home for approval if they must ask, and a poor offer may be taken badly. */
export function sendDeal(asked: Deal, /** The factory of ours that builds what they order. */ site?: string): Sent {
  const d = tidy(asked), a = quoteDeal(d), c = caseOf(d.partner);
  if (typeof c === 'string') return { ok: false, reason: c, answer: a };
  const price = dealInfluence(d), poor = a.ok ? lacksInfluence(c.me, price) : null;
  if (poor) return { ok: false, reason: poor, answer: a };
  if (a.ok && price) payInfluence(c.me, price, { why: `Treaty: ${nm(c.them)}`, at: hours() });
  if (a.ok) { withFactory(site, () => carryOut(d, c)); return { ok: true, answer: a }; }
  const k = `insult:${d.partner}`;
  if (a.gap > 0 && a.score < HONOUR.insult.below * 100 && c.leader.ambition >= HONOUR.insult.proud && !resting(k)) {
    setRest(k, HONOUR.insult.rest);
    D().applyDelta(d.partner, c.me, HONOUR.insult.regard);
    return { ok: false, reason: `${a.says}. Their leader takes the offer as an insult`, answer: a };
  }
  return { ok: false, reason: a.says, answer: a };
}
/** Run a standing deal on for another term, if they would still sign it. */
export function renewStanding(id: string): Result & { turns?: number } {
  const x = deals().find((q) => q.id === id);
  if (!x) return { ok: false, reason: 'That deal is over' };
  if (x.family) return { ok: false, reason: 'It is one part of a larger deal: sit down with them for a new one' };
  const term = Math.min(52, x.term), d: Deal = { partner: x.partner, turns: term, give: itemsOf(x.give, true), get: itemsOf(x.get, true) };
  const c = caseOf(x.partner);
  if (typeof c === 'string') return { ok: false, reason: c };
  // what the deal itself already moves is not spare any more: only the price and the closeness are asked again
  if (c.hostile || c.close.tier === 0) return { ok: false, reason: c.hostile ?? `${nm(x.partner)} will not deal with us any more` };
  const gate = d.get.map((i) => tierGap(handlerOf(i).tier(i, c), closeFor(i, c))).find(Boolean);
  if (gate) return { ok: false, reason: `${nm(x.partner)} ${gate}` };
  // goods for money, bought as on the market: it goes on at the price it has then
  const g = d.get[0], m = d.give[0];
  if (d.get.length === 1 && d.give.length === 1 && g.kind === 'goods' && m.kind === 'money') { const each = askToday(g.res, x.partner); if (each !== null) return { ok: true, turns: renewDeal(id, Math.min(m.amount * 1.5, g.units * each)) }; }
  if (d.give.length && d.get.length && !judge(d, c).w.ok) return { ok: false, reason: `${nm(x.partner)} wants a better price now: ask for a new deal` };
  return { ok: true, turns: renewDeal(id) };
}
/** Money and goods as things in a deal. */
export const itemsOf = (o: Offer, standing: boolean): DealItem[] => [...(o.money ? [{ kind: 'money' as const, amount: o.money, ...(standing ? { each: true as const } : {}) }] : []), ...STOCK_IDS.filter((r) => (o.bag?.[r] ?? 0) > 0).map((r) => ({ kind: 'goods' as const, res: r, units: o.bag![r]!, ...(standing ? { each: true as const } : {}) }))];

/* ---- the turn ------------------------------------------------------------------------------------------------------------------------ */

const orderName = (o: UnitOrder) => modelByCode.get(o.code)!.name;
function ordersTurn(h: number): void {
  const left: UnitOrder[] = [];
  for (const o0 of dealsNow().orders) {
    let o = o0;
    const c = caseOf(o.seller), hostile = typeof c === 'string' ? c : c.hostile, bag = recipeOf(o.type);
    if (hostile) {
      const war = foesOf(me()).includes(o.seller), back = war ? 0 : Math.min(o.left * o.each, aiMoney(o.seller));
      if (back > 0 && aiPay(o.seller, back)) spendTreasury(-back, 'arms');
      news('HIGH', `${nm(o.seller)} stops our order`, `${hostile}. ${o.left} still to come will not. ${back > 0 ? `They return ${money(back)}.` : 'The money is gone.'}`);
      continue;
    }
    if (o.due <= h && !o.used && !o.delayed && atWar(o.seller)) { o = { ...o, delayed: true, due: h + ORDER.warDelay * TURN_H }; news('MEDIUM', `Our order from ${nm(o.seller)} is late`, 'They are at war, and their own army comes first.'); }
    while (o.left > 0 && o.due <= h) {
      if (!o.used && bagShort(o.seller, bag)) { o = { ...o, due: h + TURN_H }; break; }
      const at = baseFor(me(), o.type);
      if (at === undefined) {
        const waiting = (o.waiting ?? 0) + 1;
        if (waiting === 1) news('HIGH', `${orderName(o)} from ${nm(o.seller)} has nowhere to go`, 'Every base of the right kind is full. Build one, or make room.');
        o = { ...o, waiting, due: h + TURN_H };
        if (waiting > ORDER.waits) { o = { ...o, left: 0 }; news('HIGH', `${nm(o.seller)} keeps what we ordered`, 'We never found room for it.'); }
        break;
      }
      const s = useUnitStore.getState();
      if (o.used) {
        const u = spareUnits(o.seller, o.code)[0];
        if (!u) { const back = o.left * o.each; if (aiPay(o.seller, back)) spendTreasury(-back, 'arms'); news('MEDIUM', `${nm(o.seller)} cannot spare any more`, `They return ${money(back)}.`); o = { ...o, left: 0 }; break; }
        handOver(new Set([u.id]), o.seller, me(), at, keepPerYear(me(), o.type, o.code));
        setDeals({ bound: [...dealsNow().bound, u.id] });
      } else {
        spendBag(o.seller, bag, 'Arms we sold'); aiPay(o.seller, Math.min(aiMoney(o.seller), priceAt(o.seller, o.type, o.code)));
        const u = { ...formingUnit(me(), o.type, PLAIN[o.type] === o.code ? undefined : o.code, at, 0, h, s.units), id: `${me()}:${o.type}:${o.id}.${o.left}`, upkeep: keepPerYear(me(), o.type, o.code), ...(domainOfType(o.type) === 'naval' ? { home: at } : {}) };
        useUnitStore.setState({ units: [...s.units, u], rev: s.rev + 1 });
        setDeals({ bound: [...dealsNow().bound, u.id] });
      }
      news('INFO', `${orderName(o)} delivered by ${nm(o.seller)}`, `It joins us at ${useWorldStore.getState().provinces.get(at)?.name}.${o.left > 1 ? ` ${o.left - 1} still to come.` : ''}`);
      o = { ...o, left: o.left - 1, due: o.due + o.every, waiting: undefined };
    }
    if (o.left > 0) left.push(o);
  }
  setDeals({ orders: left });
}

const learnt = learn;
/** Our spies come home (covert operation THEFT): with what they went for, or without it. Being caught is the covert system's. */
function theftTurn(h: number): void {
  for (const op of useCovertStore.getState().ops) {
    if (op.kind === 'THEFT' && op.exposedAt !== undefined && op.exposedAt > h - TURN_H && op.exposedAt <= h) {
      moveTrust(op.target, op.actor, -TECH.theft.caught.trust);
      if (op.target === me()) { const t = worthStealing(op.actor, op.target); if (t) leak({ id: t.id, who: op.actor, at: h, ours: true, share: 0 }); }
      if (op.actor === me()) losePrestige(TECH.theft.caught.prestige, `caught stealing from ${nm(op.target)}`);
    }
    if (op.kind !== 'THEFT' || op.exposedAt !== undefined || op.until > h || op.until <= h - TURN_H) continue;
    const t = worthStealing(op.actor, op.target), won = !!t && unit('theft', op.id) < TECH.theft.chance * op.reach;
    if (won) { advance(op.actor, t.id, SPOILS.theft); if (op.actor === me()) leak({ id: t.id, who: op.target, at: h, ours: false, share: SPOILS.theft }); }
    if (op.actor === me()) news(won ? 'INFO' : 'LOW', won ? `Our agents bring home ${Math.round(SPOILS.theft * 100)}% of ${t.name.toLowerCase()}` : `Our people come back from ${nm(op.target)} with nothing`, won ? `Nobody in ${nm(op.target)} has noticed. Our own engineers go on from there.` : 'What they were after was too well kept.');
  }
}
function learningTurn(h: number): void {
  const st = dealsNow(), ready = st.learning.filter((l) => l.ready <= h);
  if (ready.length) {
    const designs = { ...st.designs }, licensed = { ...st.licensed };
    for (const l of ready) {
      if (l.design) designs[l.nation] = [...(designs[l.nation] ?? []), l.what];
      else { if (!l.stolen) licensed[l.nation] = [...(licensed[l.nation] ?? []), l.what]; learnt(l.nation, l.what); }
      if (l.nation === me()) news('INFO', l.design ? `We can build the ${modelByCode.get(l.what)!.name.toLowerCase()} now` : `We have learnt ${TECHS.find((t) => t.id === l.what)!.name.toLowerCase()}`, l.stolen ? `What we copied from ${nm(l.from)} is in use.` : `What ${nm(l.from)} showed us is in use. We may not pass it on.`);
    }
    setDeals({ designs, licensed, learning: dealsNow().learning.filter((l) => l.ready > h) });
  }
  const joint = dealsNow().joint.filter((j) => {
    const one = knows(j.a, j.tech), two = knows(j.b, j.tech), other = j.a === me() ? j.b : j.a, name = TECHS.find((t) => t.id === j.tech)!.name.toLowerCase();
    if (one || two) { learnt(j.a, j.tech); learnt(j.b, j.tech); news('INFO', `Our work with ${nm(other)} is done`, `Both of us know ${name} now.`); return false; }
    const c = closeTo(other);
    if (c.hostile || c.close.tier < 2) { news('MEDIUM', `${nm(other)} leaves our joint work`, `We go on with ${name} alone.`); return false; }
    return true;
  });
  if (joint.length !== dealsNow().joint.length) setDeals({ joint });
}

function promisesTurn(h: number): void {
  const us = me(), st = dealsNow();
  if (!st.promises.length) return;
  const keep = st.promises.filter((p) => {
    const ballot = p.kind === 'vote' ? ballotOf(p.about, us) : null;
    if (h >= p.until || (p.kind === 'vote' && !ballot)) return false;
    const friend = p.kind === 'endUse' ? warsOf(us).filter((w) => w.attacker === us).map((w) => w.defender).find((f) => friendOf(p.to, f)) : undefined;
    const broke = p.kind === 'vote' ? ballot!.cast !== p.vote : p.kind === 'stand' ? !sanctioning(us, p.about) : !!friend;
    if (!broke) return true;
    const R = HONOUR.promise, what = p.kind === 'vote' ? 'how we would vote' : p.kind === 'stand' ? `sanctions on ${nm(p.about)}` : `never using their weapons on ${nm(friend!)}`;
    adjust(us, p.to, -R.name, `Broke a promise to ${nm(p.to)}`, h, -R.trust);
    D().applyDelta(p.to, us, -R.regard);
    if (p.kind === 'endUse') setDeals({ orders: dealsNow().orders.filter((o) => o.seller !== p.to), arms: dealsNow().arms.filter((o) => o.seller !== p.to || o.buyer !== us) });
    news('HIGH', `We broke our word to ${nm(p.to)}`, `We promised ${what}. They trust us less${p.kind === 'endUse' ? ', and nothing more will come from them' : ''}.`);
    return false;
  });
  if (keep.length !== st.promises.length) setDeals({ promises: keep });
}

/* ---- what they offer us --------------------------------------------------------------------------------------------------------------- */

/** An order and a buyer say in the headline what they want; the rest is under it. */
const letterOf = (o: DealOffer): { headline: string; detail: string } => {
  const [first, ...rest] = o.says.split('\n');
  return rest.length ? { headline: first, detail: rest.join('\n') } : { headline: o.favour ? `${nm(o.partner)} asks a favour` : o.terms ? `${nm(o.partner)} asks for new terms` : `${nm(o.partner)} offers a deal`, detail: o.says };
};
/** Somebody wants our weapons, or our factory: a letter of its own on the table. Other offers lie together. */
const wantsArms = (o: DealOffer): boolean => o.deal.give.some((i) => i.kind === 'made' || i.kind === 'lot');
export const tellOffer = (o: DealOffer) => useNotificationStore.getState().push({ id: `trade:${o.id}`, gameDate: gameDate(hours()), category: 'ECONOMIC', severity: wantsArms(o) ? 'MEDIUM' : 'LOW', ...(wantsArms(o) ? { kind: 'answer' as const } : {}), ...letterOf(o) });
function put(d: Deal, says: string, extra: Partial<DealOffer> = {}): void {
  const o: DealOffer = { id: nextId('O'), partner: d.partner, deal: d, turns: d.turns, expiresIn: OFFER.lasts, says, ...extra };
  setDeals({ offers: [...dealsNow().offers, o] });
  setRest(`offer:${d.partner}`, OFFER.again);
  tellOffer(o);
}
lotDesk.offer = (d, says) => put(d, says);
const standard = (partner: string, give: DealItem[], get: DealItem[], turns = 1): Deal => ({ partner, give, get, turns });
/** Let them name the price: the same deal with the money that settles it, or null when no money would. */
export function namePrice(d: Deal): Deal | null {
  if ([...d.give, ...d.get].some((i) => i.kind === 'made')) {
    const c = caseOf(d.partner);
    if (typeof c === 'string') return null;
    const ask = judge(d, c).ask.total, fix = (l: DealItem[], g: Giver) => l.map((i) => (i.kind === 'made' && handlerOf(i).block?.(i, g, c) == null ? { ...i, price: fairMade(i, g, c, ask) } : i));
    d = { ...d, give: fix(d.give, 'us'), get: fix(d.get, 'them') };
    if (quoteDeal(d).ok) return d;
  }
  const flow = d.turns > 1 && [...d.give, ...d.get].some(each) ? ({ each: true } as const) : {}, ours = d.get.some((i) => i.kind !== 'money');
  const rest = { ...d, give: d.give.filter((i) => i.kind !== 'money'), get: d.get.filter((i) => i.kind !== 'money') };
  let x: Deal | undefined = ours ? { ...rest, give: [...rest.give, { kind: 'money', amount: 1e6, ...flow }] } : { ...rest, get: [{ kind: 'money', amount: 1e15, ...flow }] };
  const same = (a: DealItem[], b: DealItem[]) => a.filter((i) => i.kind !== 'money').length === b.filter((i) => i.kind !== 'money').length && a.some((i) => i.kind === 'money') === b.some((i) => i.kind === 'money'), units = (l: DealItem[]) => l.reduce((n, i) => n + (i.kind === 'goods' ? i.units : 0), 0);
  for (let k = 0; k < 3 && x; k++) { const a: Answer = quoteDeal(x), was: Deal = x; if (a.ok) return x; x = a.counters.find((c) => same(c.deal.give, was.give) && same(c.deal.get, was.get) && (ours || units(c.deal.give) >= units(was.give)))?.deal; }
  return null;
}
/** What is on our side and nothing asked for it: given for nothing. Why it cannot be, or null. */
export function giftWhyNot(asked: Deal): string | null {
  const d = tidy(asked), c = caseOf(d.partner);
  if (typeof c === 'string') return c;
  if (c.hostile) return c.hostile;
  if (!d.give.length || d.get.length) return 'A gift asks for nothing';
  for (const i of d.give) {
    if (i.kind !== 'money' && i.kind !== 'goods' && i.kind !== 'units' && i.kind !== 'forgive') return 'Only money, goods, units or a debt can be given away';
    if (each(i)) return 'A gift is given once: choose "once"';
    const h = handlerOf(i), l = h.block?.(i, 'us', c) ?? h.limit?.(i, 'us', c, 1)?.why; if (l) return l;
  }
  return cannotPay({ ...d, turns: 1 }, c) ?? lacksInfluence(c.me, priceOf('gift'));
}
/** How much warmer a gift of this worth makes them: the size of it against what a usual gift to them costs, and half for each one that follows too soon. */
export function giftWarms(asked: Deal): number {
  const d = tidy(asked), c = caseOf(d.partner); if (typeof c === 'string' || giftWhyNot(d)) return 0;
  const worth = d.give.reduce((n, i) => n + (i.kind === 'forgive' ? Math.abs(handlerOf(i).worth(i, 'us', c, 1, 0)) / c.cash : costOfItem(i, 'us', c, 1)), 0), usual = Math.max(1, D().availability('gift', c.them).cost), row = VERBS.gift.regard!;
  return Math.min(RELATION.goodwillMost - goodwill(c.them, c.me), row * Math.min(2, Math.sqrt(worth / usual)) * freshness(c.me, c.them, 'gift') * statecraft().bend(c.them, 'gift'));
}
export function giveGift(asked: Deal): Result {
  const d = tidy(asked), why = giftWhyNot(d), c = caseOf(d.partner); if (why || typeof c === 'string') return { ok: false, reason: why ?? String(c) };
  const by = giftWarms(d), full = VERBS.gift.regard! * freshness(c.me, c.them, 'gift') * statecraft().bend(c.them, 'gift'), size = full > 0 ? Math.min(1, by / full) : 0;
  payInfluence(c.me, priceOf('gift'), { why: `Send a gift: ${nm(c.them)}`, at: hours() });
  for (const i of d.give) handlerOf(i).deliver(i, 'us', c);
  const bag = offerOf(d.give, false).bag; if (bag) shipNow(c.them, bag, {});
  warm(c.them, c.me, by); moveTrust(c.them, c.me, VERBS.gift.trust! * size); gainPrestige(VERBS.gift.prestige! * size, 'send a gift'); markDone(c.me, c.them, 'gift');
  touchStockpiles();
  return { ok: true };
}
/** The least that would make them sign, or null: they sign already, or nothing would. */
export const mend = (d: Deal): Counter | null => quoteDeal(d).counters[0] ?? null;
/** "What would you want for this?": they fill in the other side themselves. What they need most of ours first, then money; for what we give, what they would pay. */
export function wantFor(asked: Deal): Counter | null {
  const d = tidy(asked), c = caseOf(d.partner);
  if (typeof c === 'string' || c.hostile || (!d.give.length && !d.get.length)) return null;
  const say = (x: Deal, w: string): Counter => ({ deal: x, says: w }), flow = d.turns > 1 && parts(d).some(([i]) => each(i)) ? ({ each: true } as const) : {}, one = (r: StockId): DealItem => ({ kind: 'goods', res: r, units: 1, ...flow });
  if (!d.get.length) {
    const p = namePrice(d); if (p) return say(p, `We would give ${dealWords(p).get}`);
    // no money for it: goods they have over
    for (const r of STOCK_IDS.filter((x) => !d.give.some((i) => i.kind === 'goods' && i.res === x)).sort((a, b) => c.facts.spare('them', b, !!flow.each) * c.facts.price(b) - c.facts.spare('them', a, !!flow.each) * c.facts.price(a))) {
      const w = judge({ ...d, get: [] }, c).w, each1 = Math.abs(goodsWorth(one(r), 'them', c, d)); if (!(each1 > 0)) continue;
      let units = Math.floor(w.gains / each1 / (1 + Math.max(0, judge({ ...d, get: [one(r)] }, c).ask.total)));
      for (let n = 0; n < 4 && units >= 1; n++, units = Math.floor(units * 0.7)) { const x: Deal = { ...d, get: [{ ...one(r), units } as DealItem] }, a = quoteDeal(x); if (a.ok) return say(x, `We have no money for it. We would give ${dealWords(x).get}`); }
    }
    return null;
  }
  // they ask: what they are short of, as much as we can miss and it takes, then money for what is still missing
  let x: Deal = { ...d, give: d.give.filter((i) => i.kind !== 'money') }; const named: string[] = [];
  const lack = STOCK_IDS.filter((r) => !parts(d).some(([i]) => i.kind === 'goods' && i.res === r) && c.facts.need(r) >= 1 && c.facts.spare('us', r, !!flow.each) >= 1).sort((a, b) => c.facts.need(b) * c.facts.price(b) - c.facts.need(a) * c.facts.price(a)).slice(0, 2);
  for (const r of lack) {
    const gap = judge(x, c).w.gap, worth = goodsWorth(one(r), 'us', c, d); if (!(gap > 0) || !(worth > 0)) break;
    const units = Math.floor(Math.min(gap / worth, c.facts.need(r) * (flow.each ? 1 : MARKET_RULES.rebuildTurns), c.facts.spare('us', r, !!flow.each) * (flow.each ? 1 : 0.5))); if (units < 1) continue;
    const y: Deal = { ...x, give: [...x.give, { ...one(r), units } as DealItem] }, o = obstacle(y, c); if (o && !o.under) continue;
    x = y; named.push(STOCKS[r].label.toLowerCase());
  }
  if (quoteDeal(x).ok) return say(x, named.length ? `${cap(named.join(' and '))}: we are short of it` : 'We want nothing more for it');
  const paid = (y: Deal | null) => (y?.give ?? []).reduce((n, i) => n + (i.kind === 'money' ? i.amount : 0), 0), bare = named.length ? namePrice({ ...d, give: d.give.filter((i) => i.kind !== 'money') }) : null;
  let p = namePrice(x) ?? namePrice({ ...d, give: d.give.filter((i) => i.kind !== 'money') });
  if (p && bare && paid(bare) <= paid(p)) { p = bare; named.length = 0; } // money alone, and no more of it
  if (!p) { const less = mend(d)?.deal; if (less && less.get.length && less.get.length < d.get.length) return wantFor(less); p = less ?? null; } // what they never give is off the paper first
  return p && quoteDeal(p).ok ? say(p, named.length ? `${cap(named.join(' and '))}: we are short of it. And the rest in money` : `We want ${dealWords(p).give}`) : null;
}
const goodsWorth = (i: DealItem, g: Giver, c: Case, d: Deal): number => handlerOf(i).worth(i, g, c, runOf(i, d), 0) * later(d, c, i);
/** The most of a good a side can put on this line. */
export function mostOf(partner: string, i: DealItem, g: Giver): number | null {
  const c = caseOf(partner); if (typeof c === 'string') return null;
  if (i.kind === 'goods') return Math.floor(c.facts.spare(g, i.res, !!i.each) * (g === 'them' ? SIZE.goods[c.close.tier] : 1));
  if (i.kind === 'money') return g === 'us' ? Math.max(0, i.each ? Math.floor(useSimStore.getState().treasury / Math.max(4, i.turns ?? 13) / 1e6) * 1e6 : Math.floor(useSimStore.getState().treasury / 1e6) * 1e6) : Math.max(0, Math.floor((i.each ? c.facts.weekly * MARKET_RULES.aiMoneyShare : c.reserves * SIZE.money[c.close.tier]) / 1e5) * 1e5);
  return null;
}
/** The terms they would take for this much of a good, bought from them or sold to them: what an offer of theirs, or our advisor, says. */
export function goodsTerms(partner: string, res: StockId, units: number, toUs: boolean, turns = MARKET_RULES.offerTurns): Deal | null {
  const goods: DealItem = { kind: 'goods', res, units, each: true }, n = Math.min(turns, SIZE.turns[closeTo(partner).close.tier]);
  return n < 1 ? null : namePrice(toUs ? standard(partner, [], [goods], n) : standard(partner, [goods], [], n));
}
function goodsOffer(): boolean {
  const busy = new Set([...useWorldStore.getState().nations.keys()].filter((n) => resting(`offer:${n}`)));
  for (const i of goodsIdeas(OFFER.atMost, busy)) {
    const d = goodsTerms(i.partner, i.res, i.units, i.toUs);
    if (!d) continue;
    const w = dealWords(d);
    put(d, i.toUs ? `${nm(i.partner)} offers ${w.get} for ${w.give}, for ${d.turns} turns.` : `${nm(i.partner)} asks to buy ${w.give} for ${w.get}, for ${d.turns} turns.`);
    return true;
  }
  return false;
}
/** Somebody close to us wants something else: money, one of our units, or to sell what they know or make. */
function otherOffer(h: number): void {
  const us = me(), t = Math.floor(h / TURN_H), opinion = D().opinionOf;
  const near = [...useWorldStore.getState().nations.keys()].filter((n) => n !== us && isSovereign(n) && !resting(`offer:${n}`) && opinion(n, us) >= TIER.regard[2]);
  if (!near.length) return;
  const at = Math.floor(unit('other offer', t) * near.length);
  for (let k = 0; k < Math.min(OFFER.atMost, near.length); k++) {
    const them = near[(at + k) % near.length], c = caseOf(them);
    if (typeof c === 'string' || c.close.tier < 2) continue;
    const treasury = useSimStore.getState().treasury, tries: [Deal, (w: ReturnType<typeof dealWords>) => string][] = [];
    const most = Math.floor((loanMost(us, them, c.close.tier) * 0.5) / 1e7) * 1e7;
    if (c.cash > 1 && most >= LOAN.least$ && treasury > most * 4) tries.push([standard(them, [{ kind: 'loan', amount: most, rate: Math.floor(theirMost(c, c.ask(2, 104, false).total) * 1000) / 1000, turns: 104 }], []), (w) => `${nm(them)} asks to borrow: ${w.give.replace(' (we lend)', '')}.`]);
    if (c.theirWar) for (const type of wanted(them, useUnitStore.getState().units).slice(0, 2)) {
      const mine = MODELS.filter((x) => x.type === type && spareUnits(us, x.code).length > 3).sort((a, b) => b.power - a.power)[0];
      if (mine) { const price = Math.floor(Math.min(handlerOf({ kind: 'units', code: mine.code, count: 1 }).worth({ kind: 'units', code: mine.code, count: 1 }, 'us', c, 1, 0) / 1.3, c.reserves * SIZE.money[c.close.tier]) / 1e6) * 1e6; if (price >= 1e6) tries.push([standard(them, [{ kind: 'units', code: mine.code, count: 1 }], [{ kind: 'money', amount: price }]), (w) => `${nm(them)} is at war and asks for ${w.give}, for ${w.get}.`]); }
    }
    if (c.close.tier >= 3) for (const x of TECHS) if (!isNuclearTech(x.id) && knows(them, x.id) && !knows(us, x.id)) { const p = Math.ceil((licencePrice(x) * 1.3) / 1e6) * 1e6; if (p < treasury) tries.push([standard(them, [{ kind: 'money', amount: p }], [{ kind: 'tech', tech: x.id }]), (w) => `${nm(them)} offers ${w.get}, for ${w.give}.`]); }
    const better = MODELS.filter((x) => !isRetired(x.code) && (x.type === 'FIGHTER' || x.type === 'ARMOURED') && modelWhyNot(us, x) && !modelWhyNot(them, x)).sort((a, b) => b.power - a.power)[0];
    if (better && unitOf(better.code)) { const i = { kind: 'made' as const, design: better.code, count: lotOf(better.code), price: 0 }, price = fairMade(i, 'them', c, c.ask(designTier(better.code), 1, false).total); if (price * i.count < treasury * 0.25) tries.push([standard(them, [], [{ ...i, price }]), (w) => `${nm(them)} would build us ${w.get}.`]); }
    else if (better) { const p = Math.ceil((priceAt(them, better.type, better.code) * 1.8) / 1e6) * 1e6; if (p < treasury * 0.25) tries.push([standard(them, [{ kind: 'money', amount: p }], [{ kind: 'units', code: better.code, count: 1 }]), (w) => `${nm(them)} would sell us ${w.get}, for ${w.give}.`]); }
    for (const [d, says] of tries) if (quoteDeal(d).ok) { put(d, says(dealWords(d))); return; }
  }
}
/** Somebody short of what our factories make asks us for it (store/armsOrders found that nobody serves it better). */
function askArms(a: ArmsAsk): void {
  const c = caseOf(a.buyer);
  if (typeof c === 'string' || dealsNow().offers.length >= OFFER.atMost) return;
  // what any other maker would ask, or a little less from somebody not quite so close
  const i = { kind: 'made' as const, design: a.design, count: a.count, price: a.price }, d = standard(a.buyer, [{ ...i, price: Math.min(Math.floor(a.price / 1e5) * 1e5, fairMade(i, 'us', c, c.ask(designTier(a.design), 1, false).total)) }], []);
  if (quoteDeal(d).ok && orderSites(a.design, a.count).some((x) => !x.why)) put(d, orderFacts(a.buyer, d.give[0] as typeof i).says);
}
/** Whoever we owe may ask for a vote or a stand: saying no is allowed, and noticed. */
function favourTurn(h: number): void {
  for (const l of useEconomyStore.getState().finance.loans) {
    const o = dealsNow().owing[l.id];
    if (!o || h - (o.asked ?? l.startedAt) < LOAN.favourEvery * TURN_H || dealsNow().offers.some((x) => x.partner === l.lender)) continue;
    const c = caseOf(l.lender);
    if (typeof c === 'string' || c.hostile) continue;
    const ask = favoursFor(c, standard(l.lender, [], [])).find((i) => i.kind !== 'goods' && !handlerOf(i).block?.(i, 'us', c));
    if (!ask) continue;
    setDeals({ owing: { ...dealsNow().owing, [l.id]: { ...o, asked: h } } });
    put(standard(l.lender, [ask], []), `${nm(l.lender)}, who lent us money, asks for ${words(ask, 'us', c)}.`, { favour: true });
    return;
  }
}
export const offers = (): DealOffer[] => dealsNow().offers;
/** What of an offer has to be given to a factory of ours before we can say yes. */
export const toBuild = (d: Deal): Extract<DealItem, { kind: 'made' }> | undefined => d.give.find((i): i is Extract<DealItem, { kind: 'made' }> => i.kind === 'made');
export function answerOffer(id: string, yes: boolean, site?: string): Result {
  const o = dealsNow().offers.find((x) => x.id === id);
  if (!o) return { ok: false, reason: 'That offer has lapsed' };
  const gone = () => setDeals({ offers: dealsNow().offers.filter((x) => x.id !== id) });
  if (!yes) {
    gone();
    if (o.favour) { D().applyDelta(o.partner, me(), -HONOUR.refuseCreditor.regard); adjust(me(), o.partner, 0, `Refused ${nm(o.partner)} a favour while in its debt`, hours(), -HONOUR.refuseCreditor.trust); }
    return { ok: true };
  }
  if (o.terms) { const r = takeTerms(o.terms); gone(); return r; }
  const c = caseOf(o.partner);
  if (typeof c === 'string') return { ok: false, reason: c };
  // the offer stands as they made it: only what has become impossible since can stop it
  if (c.hostile) return { ok: false, reason: c.hostile };
  const why = parts(o.deal).map(([i, g]) => handlerOf(i).block?.(i, g, c)).find(Boolean);
  if (why ?? cannotPay(o.deal, c)) return { ok: false, reason: why ?? cannotPay(o.deal, c)! };
  gone(); payInfluence(o.partner, dealInfluence(o.deal));
  withFactory(site, () => carryOut(o.deal, c));
  return { ok: true };
}

/** Their offer was talked over at the table instead: it is settled there, and nobody takes it badly. */
export const dropOffer = (id: string): void => { setDeals({ offers: dealsNow().offers.filter((x) => x.id !== id) }); useNotificationStore.getState().dismiss(`trade:${id}`); };
/** One line of a deal in words. */
export function itemWords(partner: string, i: DealItem, g: Giver): string { const c = caseOf(partner); return typeof c === 'string' ? '' : cap(words(i, g, c)); }
/** What they lack of ours, a turn. */
export const theyLack = (partner: string, r: StockId): number => { const c = caseOf(partner); return typeof c === 'string' ? 0 : c.facts.need(r); };
export const dealsTurn = (h: number): void => whole(dealsSteps(h));
export function* dealsSteps(h: number): Bits {
  if (!me()) return;
  loansTurn(h);
  ordersTurn(h);
  theftTurn(h);
  sabotageTurn(useCovertStore.getState().ops, h);
  learningTurn(h);
  promisesTurn(h);
  powerTurn(h);
  yield;
  armsTurn(h);
  yield;
  { const round = Math.floor(h / TURN_H) % ARMS_TRADE.every === 1, hurry = round ? undefined : inAHurry(); if (round || hurry!.size) for (const a of aiMarket(dealsNow().offers.length >= OFFER.atMost ? new Set(useWorldStore.getState().nations.keys()) : new Set([...useWorldStore.getState().nations.keys()].filter((n) => resting(`offer:${n}`))), hurry)) askArms(a); }
  for (const a of askForNew(h)) askArms(a);
  for (const id of keptDeals()) { const partner = deals().find((x) => x.id === id)?.partner, r = renewStanding(id); if (!r.ok && partner) { keepDeal(id, false); news('MEDIUM', `${nm(partner)} will not go on with our deal`, `${r.reason}. It ends with this turn.`); } }
  yield;
  const live = dealsNow().offers.map((o) => ({ ...o, expiresIn: o.expiresIn - 1 })).filter((o) => o.expiresIn > 0 && !closeTo(o.partner).hostile);
  if (live.length || dealsNow().offers.length) setDeals({ offers: live });
  favourTurn(h);
  yield;
  if (dealsNow().offers.length >= OFFER.atMost) return;
  if (Math.floor(h / TURN_H) % OFFER.otherEvery === 0) otherOffer(h); else goodsOffer();
}
onStatecraftTurn(dealsSteps);

/* ---- for the screens ------------------------------------------------------------------------------------------------------------------- */

/** Who would lend to us now, on what terms: the largest loan each would make, best rate first. */
export function loanOffers(turns = 208): { lender: string; deal: Deal; amount: number; rate: number; turns: number }[] {
  const us = me(), out: { lender: string; deal: Deal; amount: number; rate: number; turns: number }[] = [];
  if (!us) return out;
  const near = [...useWorldStore.getState().nations.keys()].filter((n) => n !== us && isSovereign(n) && D().opinionOf(n, us) >= TIER.regard[2] - TIER.sworn - TIER.bloc).map((n) => ({ n, most: loanMost(n, us, 4) })).filter((x) => x.most >= LOAN.least$ * 10).sort((a, b) => b.most - a.most).slice(0, 12);
  for (const { n } of near) {
    const c = caseOf(n);
    if (typeof c === 'string' || c.close.tier < 2) continue;
    const t = Math.min(turns, LOAN.mostTurns[c.close.tier]), rate = Math.ceil(theirRate(c, false, c.ask(ITEM_TIER.loan, t, false).total) * 1000) / 1000;
    const amount = Math.floor(Math.min(loanMost(n, us, c.close.tier), c.reserves) / 1e7) * 1e7, deal = standard(n, [], [{ kind: 'loan', amount, rate, turns: t }]);
    if (quoteDeal(deal).ok) out.push({ lender: n, deal, amount, rate, turns: t });
  }
  return out.sort((a, b) => a.rate - b.rate || b.amount - a.amount).slice(0, BILATERAL.maxOffers);
}
export interface Verb { id: string; label: string; tier: Tier; ok: boolean; why?: string }
const VERB_ROWS: [string, string, Tier][] = [
  ['goods1', 'Trade every good but uranium', 1],
  ['goods2', 'Sell us uranium', 3],
  ['loan', 'Borrow or lend money', ITEM_TIER.loan], ['vote', 'Ask for a vote or a stand', ITEM_TIER.vote], ['base', 'Lease land for a base', ITEM_TIER.lease], ['arms2', 'Buy older weapons', 2],
  ['arms3', 'Buy modern weapons', 3], ['tech', 'Buy, sell or swap knowledge', ITEM_TIER.tech], ['arms4', 'Buy their newest weapons', 4], ['sellArms', 'Sell them what our factories make', 2], ['joint', 'Work on a technology together', ITEM_TIER.joint],
];
/** What can be asked of a country at all, and what is missing for the rest (the country card). */
export function verbsWith(them: string): { tier: string; verbs: Verb[] } {
  const { close, hostile } = closeTo(them);
  return { tier: TIER.names[close.tier], verbs: VERB_ROWS.map(([id, label, tier]) => { const why = tierGap(tier, close, hostile); return { id, label, tier, ok: !why, why: why ? cap(why) : undefined }; }) };
}
/** What can be put in a deal with them besides money and goods, by side: only what is there to give. */
export function thingsWith(them: string, g: Giver): { item: DealItem; text: string }[] {
  const c = caseOf(them);
  if (typeof c === 'string') return [];
  const us = c.me, from = g === 'us' ? us : them, to = g === 'us' ? them : us, out: DealItem[] = [];
  const amount = Math.max(LOAN.least$, Math.floor((loanMost(from, to, Math.max(2, c.close.tier) as Tier) * 0.5) / 1e7) * 1e7);
  const draft: DealItem = { kind: 'loan', amount, turns: 104, rate: 0.1 }, loanAsk = judge({ partner: them, turns: 1, give: g === 'us' ? [draft] : [], get: g === 'us' ? [] : [draft] }, c).ask.total;
  out.push({ kind: 'loan', amount, turns: 104, rate: (g === 'us' ? Math.floor(theirMost(c, loanAsk) * 1000) : Math.ceil(theirRate(c, false, loanAsk) * 1000)) / 1000 });
  for (const l of dealsNow().lent) if (g === 'us' && l.borrower === them) out.push({ kind: 'forgive', loan: l.id });
  for (const l of useEconomyStore.getState().finance.loans) if (g === 'them' && l.lender === them) out.push({ kind: 'forgive', loan: l.id });
  for (const t of ['NAP', 'TRADE', 'TRANSIT', 'DEFENCE', 'ALLIANCE'] as const) if (g === 'them') out.push({ kind: 'treaty', treaty: t });
  if (g === 'them') for (const b of ['GARRISON', 'AIR', 'NAVAL'] as const) out.push(priceLease(them, { kind: 'base', base: b, size: 1, province: sitesFor(them, b)[0]?.province, turns: BASES.lease.standard }));
  if (!wireWhyNot(us, them)) { const lack = gridOf(to), i = { kind: 'power' as const, gw: Math.round(Math.max(0.1, Math.min(spareGw(from), Math.max(0.5, lack.asked * 1.02 - lack.can))) * 10) / 10, pay: 0, turns: 52 }; out.push(pricePower(them, i, g)); }
  for (const x of MODELS) if (!isRetired(x.code)) out.push({ kind: 'units', code: x.code, count: 1 }, { kind: 'design', code: x.code });
  for (const design of Object.keys(DESIGNS)) { const i = { kind: 'made' as const, design, count: lotOf(design), price: 0 }; out.push({ ...i, price: fairMade(i, g, c, c.ask(designTier(design), 1, false).total) }); }
  for (const id of lotDesk.list(g, them)) out.push({ kind: 'lot', id });
  for (const t of TECHS) if (!isNuclearTech(t.id)) { out.push({ kind: 'tech', tech: t.id }); if (g === 'them') out.push({ kind: 'joint', tech: t.id }); }
  for (const r of useOrgStore.getState().open) out.push({ kind: 'vote', resolution: r.id, vote: 'YES' }, { kind: 'vote', resolution: r.id, vote: 'NO' });
  for (const f of new Set([...foesOf(them), ...foesOf(us)])) out.push({ kind: 'stand', against: f });
  out.push({ kind: 'agent' }, { kind: 'duty' }, { kind: 'lift', what: 'sanctions' }, { kind: 'lift', what: 'controls' }, { kind: 'lift', what: 'border' });
  return out.filter((i) => !handlerOf(i).block?.(i, g, c) && !(i.kind === 'made' && g === 'us' && handlerOf(i).limit?.(i, g, c, 1)?.item === null)).map((item) => ({ item, text: cap(words(item, g, c)) }));
}
/** One good deal to be had now: what the advisor says. */
export function dealIdea(): { deal: Deal; says: string } | null {
  for (const i of goodsIdeas(4)) { const d = goodsTerms(i.partner, i.res, i.units, i.toUs); if (d) { const w = dealWords(d); return { deal: d, says: i.toUs ? `${nm(i.partner)} would sell us ${w.get} for ${w.give}` : `${nm(i.partner)} would buy ${w.give} for ${w.get}` }; } }
  return null;
}


