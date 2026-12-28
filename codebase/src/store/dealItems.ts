/**
 * What can be put in a deal (S7c, spec 21): for each kind of thing, how close two countries must be, what stands in the way, how much
 * of it can be had, what it is worth to the OTHER side, how it is handed over, and how it is said. The desk (store/dealDesk) asks
 * these and nothing else, so a new kind of thing (a lease in S7b, a tariff in S8) is one more entry here.
 */
import { freeTitle, titlesIn } from '@/config/unitNames';
import { amountGoods } from '@/lib/amount';
import { BILATERAL } from '@/config/finance';
import { GOODS_TIER, ITEM_TIER, LOAN, NEED, ORDER, SIZE, TECH, type Tier } from '@/config/dealsDictionary';
import { DRILL_FRIENDS } from '@/config/combatDictionary';
import { MARKET_RULES } from '@/config/stockMarket';
import { STOCKS } from '@/config/stockpiles';
import { MARKUPS } from '@/config/stockMarket';
import { TREATY_LABEL, type TreatyType } from '@/config/diplomacy';
import { BASES } from '@/config/overseas';
import { VOTING } from '@/config/orgs';
import { TECHS, type Tech } from '@/config/research';
import { INSTALLATION_LABEL, RAISED_AT } from '@/config/installations';
import { isRetired } from '@/config/unitSpecs';
import { modelByCode, weightOf, PLAIN, type ModelDef } from '@/config/models';
import { UNIT_TYPES } from '@/config/units';
import { aiCeiling, deliveredPrice } from '@/sim/stockMarket';
import { genTier, loanLife, techTier, type DealItem, type ItemKind } from '@/sim/deals';
import { treatyVerdict } from '@/sim/dialogue';
import { diplomacyView } from '@/sim/dialogueEngine';
import { isRival, pairKey } from '@/sim/diplomacy';
import { nationCoastal } from '@/sim/geography';
import { techNotYet } from '@/store/age';
import { nationLedger } from '@/sim/nationLedger';
import { recruitRefusal } from '@/sim/stockChannel';
import { capitalProvinceOf } from '@/sim/territory';
import { isSovereign } from '@/sim/sovereignty';
import { domainOfType, domainWeight, isActive, powerDomain, unitName, type Unit } from '@/sim/units';
import { forcesOf } from '@/sim/military';
import { buildOrbat, rivalsOf, seedInstallations, type Installation } from '@/sim/orbat';
import { spendTreasury } from '@/engine/engineSingleton';
import { aiPay, aiReceive } from '@/store/aiTreasury';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { ballotOf, useOrgStore } from '@/store/orgStore';
import { baseCost, baseName, investmentsOf, openBase, setBases } from '@/store/overseas';
import { leaseWorth, minded, mostTurns, siteOf, standing, termOf } from '@/store/leaseTerms';
import { baseFor, crewOf, modelWhyNot, priceOf, turnsFor } from '@/store/recruit';
import { STUDIED_AT, STUDY, unitOf } from '@/config/armsDictionary';
import { knows, licencePrice, researchRate, studyTurns, useResearchStore } from '@/store/research';
import { hasPlant } from '@/store/plants';
import { useSimStore } from '@/store/simStore';
import { publishRaisedOf, useUnitStore } from '@/store/unitStore';
import { useStockpiles } from '@/store/stockpiles';
import { STOCK_IDS } from '@/config/stockpiles';
import { lotDesk } from '@/store/lotDesk';
import { asBooked, useUsed } from '@/store/usedState';
import { dealsNow, keptFor, nextId, setDeals, type UnitOrder } from '@/store/dealState';
import { foesOf, hours, nm, sworn, theirMost, theirRate, TURN_H, TURNS_A_YEAR, type Case } from '@/store/dealCase';
import { HONOUR } from '@/config/dealsDictionary';
import { PRESSURE } from '@/config/tradeRules';
import { tariffRevenue, dependencyOn, tradeOf } from '@/sim/trade';
import { tradeView } from '@/sim/tradeView';
import { pledgeDuty } from '@/store/tradeActs';
import { armsBanned, moneyBarred, sanctionedSectors, T, weightOfSectors } from '@/store/tradeState';
import { money } from '@/lib/format';
import { GRID } from '@/config/grid';
import { gridOf } from '@/sim/powerChannel';
import { gwText } from '@/store/grid';
import { spareGw, wireWhyNot } from '@/store/gridWays';
import { openLine } from '@/store/powerLines';
import { AGENTS } from '@/config/agents';
import { heldWorth } from '@/store/agentCost';
import { dropHeld, heldBy } from '@/store/agentState';

import { ARMS_TRADE, batchOf, DESIGNS, pieces } from '@/config/armsDictionary';
import { designTier, fairPrice, hasUseFor, payTerms, lotOf, placeOrder, saleWhyNot, turnsToFill, worthOf } from '@/store/armsOrders';

export type Giver = 'us' | 'them';
type Of<K extends ItemKind> = Extract<DealItem, { kind: K }>;
export interface Handler<K extends ItemKind> {
  /** How close we must be before THEY give it (and, for a promise both make, before either does). */
  tier: (i: Of<K>, c: Case) => Tier;
  /** Both sides carry it: the tier holds whoever offers. */
  mutual?: true;
  /** Why it cannot be done at all, or null. */
  block?: (i: Of<K>, g: Giver, c: Case) => string | null;
  /** The most of it that can be had, and why no more; null: all of it. `item: null`: none. */
  limit?: (i: Of<K>, g: Giver, c: Case, turns: number) => { item: Of<K> | null; why: string } | null;
  /** Dollars better (above 0) or worse off THEY are for it, over the whole term. `ask`: what their leader wants on top (loans carry it in the rate). */
  worth: (i: Of<K>, g: Giver, c: Case, turns: number, ask: number) => number;
  deliver: (i: Of<K>, g: Giver, c: Case) => void;
  words: (i: Of<K>, g: Giver, c: Case) => string;
}

const D = () => useDiplomacyStore.getState();
const treasury = () => useSimStore.getState().treasury;
const lower = (s: string) => s[0].toLowerCase() + s.slice(1);
const plural = (n: number, s: string) => (n === 1 ? `one ${s}` : `${n} ${/(s|sh|ch|x)$/.test(s) ? `${s}es` : /[^aeiou]y$/.test(s) ? `${s.slice(0, -1)}ies` : `${s}s`}`);
const friendOf = (a: string, b: string) => sworn(a, b) || D().opinionOf(a, b) >= 30;
const techBy = new Map(TECHS.map((t) => [t.id, t]));

/* ---- money and goods -------------------------------------------------------------------------------------------------------- */

const moneyItem: Handler<'money'> = {
  tier: () => ITEM_TIER.money,
  block: (i, g) => (!(i.amount > 0) ? 'Name a sum' : g === 'us' && i.amount > treasury() ? 'The treasury cannot pay that' : null),
  limit: (i, g, c) => {
    if (g === 'us') return null;
    const most = i.each ? c.facts.weekly * MARKET_RULES.aiMoneyShare : c.reserves * SIZE.money[Math.max(1, c.close.tier)];
    return i.amount <= most + 1 ? null : { item: most >= 1e6 ? { ...i, amount: Math.floor(most / 1e6) * 1e6 } : null, why: `${nm(c.them)} cannot pay more than ${money(Math.max(0, most))}${i.each ? ' a turn' : ' at once'}` };
  },
  worth: (i, g, c, turns) => i.amount * (i.each ? turns : 1) * c.cash * (g === 'us' ? 1 : -1),
  deliver: (i, g, c) => { if (g === 'us') { spendTreasury(i.amount, 'deals'); aiReceive(c.them, i.amount); } else if (aiPay(c.them, i.amount)) spendTreasury(-i.amount, 'deals'); },
  words: (i) => `${money(i.amount)}${i.each ? ' a turn' : ''}`,
};

/** What a unit of a good is worth to them: the going price, more when they are nearly out, more in a war. */
const priceToThem = (r: Of<'goods'>['res'], c: Case): number =>
  c.facts.price(r) * (1 + aiCeiling(c.facts.cover(r)) + (c.theirWar && NEED.warGoods.includes(r) ? NEED.war : 0));
const goodsItem: Handler<'goods'> = {
  tier: (i) => GOODS_TIER[i.res],
  block: (i, g, c) => {
    if (!(i.units > 0)) return 'Name an amount';
    if (c.facts.link.arrives <= 0) return 'A blockade lets nothing through';
    const has = c.facts.spare(g, i.res, !!i.each);
    if (g === 'us' && i.units > has + 1e-6) return `We only have ${amountGoods(i.res, Math.floor(has))} to spare`;
    return g === 'them' && has < 1 ? `${nm(c.them)} has no ${STOCKS[i.res].label.toLowerCase()} to spare` : null;
  },
  limit: (i, g, c) => {
    if (g === 'us') return null;
    const has = c.facts.spare('them', i.res, !!i.each), most = Math.floor(has * SIZE.goods[c.close.tier]);
    return i.units <= most ? null : { item: most >= 1 ? { ...i, units: most } : null, why: `${nm(c.them)} can let us have ${amountGoods(i.res, most)}${i.each ? ' a turn' : ''}, no more${SIZE.goods[c.close.tier] < 1 ? ', unless we are closer' : ''}` };
  },
  worth: (i, g, c, turns) => {
    const n = i.each ? turns : 1;
    if (g === 'them') return -i.units * deliveredPrice(priceToThem(i.res, c), { ...c.facts.link, sanctioned: false }) * n;
    // what fills a need is worth its full price to them; what does not goes into the depot at a discount, while there is room
    const need = Math.min(i.units, c.facts.need(i.res) * (i.each ? 1 : MARKET_RULES.rebuildTurns)), rest = i.each ? 0 : Math.min(i.units - need, Math.max(0, c.facts.room(i.res) - need));
    return (need * priceToThem(i.res, c) + rest * c.facts.price(i.res) * MARKET_RULES.unwantedValue) * n * c.facts.link.arrives;
  },
  deliver: () => { /* goods move together, with their money, in one order: the desk ships them */ },
  words: (i) => `${amountGoods(i.res, i.units)}${i.each ? ' a turn' : ''}`,
};

/** The least a good may be sold for: what it takes to make it, as a share of the price it fetches. */
export const GOODS_COST = 1 + Math.min(...MARKUPS);
/** Dollars a thing takes from whoever gives it, so that nobody sells under it; 0 for what is not used up by giving (docs/SPEC_CLEAR_PLAY.md 5c). `turns`: how long this line runs. */
export function costOfItem(i: DealItem, g: Giver, c: Case, turns: number): number {
  const by = g === 'us' ? c.me : c.them, to = g === 'us' ? c.them : c.me;
  if (i.kind === 'goods') return i.units * c.facts.price(i.res) * GOODS_COST * turns;
  if (i.kind === 'made') return DESIGNS[i.design] ? worthOf(i.design) * i.count : 0;
  if (i.kind === 'units') { const x = modelByCode.get(i.code); return x ? spareUnits(by, i.code).slice(0, i.count).reduce((n, u) => n + wornShare(u, to), 0) * Math.min(newPrice(c.me, x.type, i.code), newPrice(c.them, x.type, i.code)) * ORDER.usedPrice * GOODS_COST : 0; }
  if (i.kind === 'power') return i.gw * GRID.price * GOODS_COST * i.turns;
  if (i.kind === 'lot') return 0; // what one of ours goes for is ours to say
  return i.kind === 'money' ? i.amount * turns : 0;
}
/** What a thing is worth to us, in dollars: money and goods at the going price, the rest at what they would have to be paid for it. */
export const worthToUs = (i: DealItem, c: Case, turns: number): number => (i.kind === 'money' ? i.amount * turns : i.kind === 'goods' ? i.units * c.facts.price(i.res) * turns * c.facts.link.arrives : i.kind === 'made' ? fairMade(i, 'them', c, 0) * i.count : i.kind === 'power' ? i.gw * GRID.price * i.turns : Math.max(0, -handlerOf(i).worth(i, 'them', c, turns, 0)) / c.cash);

/* ---- loans ---------------------------------------------------------------------------------------------------------------------- */

const ourLoans = () => useEconomyStore.getState().finance.loans.filter((l) => l.kind === 'bilateral');
const gdpOf = (n: string) => nationLedger(n)?.gdp ?? 0;
/** The largest loan between these two at this closeness. */
export const loanMost = (lender: string, borrower: string, tier: Tier): number => SIZE.loan[tier] * Math.min(BILATERAL.borrowerGdpFrac * gdpOf(borrower), BILATERAL.lenderGdpFrac * gdpOf(lender));
/** What we could pledge, in dollars: half our depots at the going price, or what we own abroad. */
export const pledgeWorth = (p: 'stock' | 'stakes', c: Case): number => (p === 'stakes' ? investmentsOf(c.me).reduce((n, s) => n + s.amount, 0) : STOCK_IDS.reduce((n, id) => n + 0.5 * (useStockpiles.getState().stock[c.me]?.[id] ?? 0) * c.facts.price(id), 0));
const loanItem: Handler<'loan'> = {
  tier: () => ITEM_TIER.loan, mutual: true,
  block: (i, g, c) => {
    if (!(i.amount >= LOAN.least$)) return `A loan starts at ${money(LOAN.least$)}`;
    if (!(i.rate >= 0) || !(i.turns >= 1)) return 'Name the interest and the turns';
    if (moneyBarred(c.me, c.them)) return 'Sanctions between us stop loans';
    if (g === 'us') {
      if (i.amount > treasury()) return 'The treasury does not hold that much';
      if (ourLoans().length) return 'We owe other countries money: they would not have us lend it on. Pay them back first';
      return dealsNow().lent.some((l) => l.borrower === c.them) ? `${nm(c.them)} still owes us the last loan` : null;
    }
    if (dealsNow().lent.length) return 'We are lending money ourselves: nobody lends to a lender';
    if (ourLoans().some((l) => l.lender === c.them)) return `We still owe ${nm(c.them)} the last loan`;
    if (useEconomyStore.getState().finance.defaultUntil) return 'We stopped paying a debt, and nobody lends to us until that is forgotten';
    return i.pledge && pledgeWorth(i.pledge, c) < i.amount * 0.25 ? 'What we pledge is worth too little for a loan this size' : null;
  },
  limit: (i, g, c) => {
    const [lender, borrower] = g === 'us' ? [c.me, c.them] : [c.them, c.me], turns = LOAN.mostTurns[c.close.tier];
    const most = Math.min(loanMost(lender, borrower, c.close.tier), g === 'them' ? c.reserves : Infinity);
    if (i.turns > turns) return { item: { ...i, turns, amount: Math.min(i.amount, most) }, why: `Nobody ${TIER_WORD[c.close.tier]} lends for more than ${turns} turns` };
    if (i.amount <= most + 1) return null;
    return { item: most >= LOAN.least$ ? { ...i, amount: Math.floor(most / 1e7) * 1e7 } : null, why: g === 'them' ? `${nm(c.them)} will lend no more than ${money(most)}` : `${nm(c.them)} can carry no more than ${money(most)}` };
  },
  worth: (i, g, c, _t, ask) => i.amount * loanLife(i.turns, TURNS_A_YEAR) * (g === 'them' ? i.rate - theirRate(c, !!i.pledge, ask) : theirMost(c, ask) - i.rate),
  deliver: (i, g, c) => {
    if (g === 'us') {
      spendTreasury(i.amount, 'deals'); aiReceive(c.them, i.amount);
      setDeals({ lent: [...dealsNow().lent, { id: nextId('L'), borrower: c.them, principal: i.amount, owed: i.amount, rate: i.rate, turns: i.turns, since: hours(), missed: 0 }] });
      return;
    }
    if (!aiPay(c.them, i.amount)) return;
    const id = nextId('L');
    useEconomyStore.getState().bookLoan({ id, lender: c.them, principal: i.amount, outstanding: i.amount, rate: i.rate, startedAt: hours(), termYears: i.turns / TURNS_A_YEAR, graceYears: 0, kind: 'bilateral' });
    setDeals({ owing: { ...dealsNow().owing, [id]: { turns: i.turns, missed: 0, pledge: i.pledge } } });
  },
  words: (i, g) => `a loan of ${money(i.amount)} at ${(i.rate * 100).toFixed(1)}% a year, paid back over ${i.turns} turns${i.pledge ? `, with ${i.pledge === 'stock' ? 'our depots' : 'what we own abroad'} pledged` : ''}${g === 'us' ? ' (we lend)' : ''}`,
};
const TIER_WORD = ['hostile', 'neutral', 'friendly', 'close', 'allied'] as const;

const forgiveItem: Handler<'forgive'> = {
  tier: () => ITEM_TIER.forgive,
  block: (i, g, c) => (g === 'us' ? dealsNow().lent.some((l) => l.id === i.loan && l.borrower === c.them) : ourLoans().some((l) => l.id === i.loan && l.lender === c.them)) ? null : 'There is no such debt',
  worth: (i, g) => (g === 'us' ? dealsNow().lent.find((l) => l.id === i.loan)?.owed ?? 0 : -(ourLoans().find((l) => l.id === i.loan)?.outstanding ?? 0)),
  deliver: (i, g) => {
    if (g === 'us') setDeals({ lent: dealsNow().lent.filter((l) => l.id !== i.loan) });
    else useEconomyStore.getState().dropLoan(i.loan);
  },
  words: (i, g) => (g === 'us' ? `the ${money(dealsNow().lent.find((l) => l.id === i.loan)?.owed ?? 0)} they owe us, forgiven` : `the ${money(ourLoans().find((l) => l.id === i.loan)?.outstanding ?? 0)} we owe them, forgiven`),
};

/* ---- units, technology, designs --------------------------------------------------------------------------------------------------- */

const modelTier = (x: ModelDef): Tier => genTier(x.gen);
/** A country's units and bases. An army nobody has met yet is worked out, not raised: asking about it must change nothing. */
let forcesAt = '', booksThen: unknown, goneThen: unknown;
const forcesOfCache = new Map<string, { units: Unit[]; bases: Installation[] }>();
export function armyOf(nation: string): { units: Unit[]; bases: Installation[] } {
  const s = useUnitStore.getState(), key = `${s.rev}|${Math.floor(hours() / TURN_H)}|${s.units.length}`, held = useUsed.getState(); if (held.books !== booksThen || held.gone !== goneThen) { booksThen = held.books; goneThen = held.gone; forcesAt = ''; }
  if (key !== forcesAt) { forcesAt = key; forcesOfCache.clear(); }
  let f = forcesOfCache.get(nation);
  if (!f) {
    const units = s.units.filter((u) => u.nation === nation), met = units.length ? units : asBooked(nation, buildOrbat(nation, Math.floor(hours() / TURN_H) * TURN_H, [...rivalsOf(nation)].sort()));
    forcesOfCache.set(nation, (f = { units: met, bases: units.length ? s.installations.filter((n) => n.nation === nation) : seedInstallations(nation, met) }));
  }
  return f;
}
/** What a unit costs them to raise. */
export const priceAt = (nation: string, type: Unit['type'], code: string): number => priceOf(nation, type, code);
/** What one costs new: what went into it where a plant makes it, else what it costs to raise. A brigade's soldiers and trucks count too. */
export const newPrice = (nation: string, type: Unit['type'], code: string): number => (unitOf(code) && Number.isFinite(priceAt(nation, type, code)) ? worthOf(code) * batchOf(code)!.size + crewOf(nation, code).money : priceAt(nation, type, code));
/** Units of this design that could change hands: whole, idle, and not promised to stay where they are. */
const spareUnits = (nation: string, code: string): Unit[] => { const x = modelByCode.get(code), listed = dealsNow().listed; return x ? armyOf(nation).units.filter((u) => u.type === x.type && (u.model ?? PLAIN[u.type]) === code && isActive(u) && !u.order && !u.carrier && u.strength > 0.6 && !dealsNow().bound.includes(u.id)).sort((a, b) => Number(listed.includes(b.id)) - Number(listed.includes(a.id))) : []; };
/** What is left of a used unit's price: its years, its strength, and how far behind the buyer's own army it is (A4). */
export const wornShare = (u: Unit, buyer: string): number => {
  const R = ARMS_TRADE.used, years = (hours() - (u.born ?? 0)) / (TURNS_A_YEAR * TURN_H), gap = Math.max(0, forcesOf(buyer).generation - (modelByCode.get(u.model ?? PLAIN[u.type] ?? '')?.gen ?? 0));
  return Math.max(R.least, u.strength * (1 - R.year * years) * (1 - R.gap * gap));
};
/** How an order would be filled: out of their ranks (an older design, sooner and cheaper) or built, behind what is already on their lines. */
export function fillOf(code: string, count: number, c: Case): { used: boolean; first: number; every: number; each: number } {
  const x = modelByCode.get(code)!, own = spareUnits(c.them, code), used = modelTier(x) <= 2 && !c.theirWar && own.length >= count * ORDER.fromRanks;
  const queue = used ? 0 : armyOf(c.them).units.filter((u) => !isActive(u) && domainOfType(u.type) === domainOfType(x.type)).length + dealsNow().orders.filter((o) => o.seller === c.them && !o.used).reduce((n, o) => n + o.left, 0);
  const build = used ? 0 : turnsFor(c.them, x.type, code);
  const margin = 1 + ORDER.margin[modelTier(x)] * (1 - DRILL_FRIENDS.margin * c.trained) + (c.ourWar ? ORDER.warBuyer : 0);
  return { used, first: Math.ceil(build * (1 + queue / ORDER.lines)) + ORDER.ship + (c.theirWar && !used ? ORDER.warDelay : 0), every: used ? 0 : Math.max(1, Math.ceil(build / ORDER.lines)), each: newPrice(c.them, x.type, code) * (used ? ORDER.usedPrice : 1) * margin };
}
const friendWeFight = (c: Case): string | undefined => foesOf(c.me).find((f) => friendOf(c.them, f));
const unitsItem: Handler<'units'> = {
  tier: (i) => (modelByCode.has(i.code) ? modelTier(modelByCode.get(i.code)!) : 4), mutual: true,
  block: (i, g, c) => {
    const x = modelByCode.get(i.code);
    if (!x || isRetired(i.code)) return 'Nobody makes that any more';
    if (!(i.count >= 1)) return 'Name how many';
    if (barred(g, c)) return barred(g, c);
    const buyer = g === 'us' ? c.them : c.me, domain = domainOfType(x.type), what = lower(x.name);
    if (domain === 'naval' && !nationCoastal(buyer)) return `${buyer === c.me ? 'We have' : `${nm(buyer)} has`} no coast to put a warship on`;
    // a squadron made of jets we bought is as bound as the jets were (A4)
    const kept = g === 'us' && unitOf(i.code) ? keptFor(i.code, c.them) : undefined;
    if (kept) return `We promised ${nm(kept)} not to pass these on`;
    if (g === 'us') { const n = spareUnits(c.me, i.code).length; return n < i.count ? (n ? `We have only ${n} idle ${what} to hand over` : `We have no idle ${what} to hand over: raise one first`) : isRival(c.them, c.me) ? 'They would not fly what a rival can ground' : null; }
    if (unitOf(i.code) && !fillOf(i.code, i.count, c).used) return `${nm(c.them)} builds ${what}s to order: ask for new ones`;
    const why = modelWhyNot(c.them, x, hours());
    if (why) return `${nm(c.them)} cannot make it: ${lower(why)}`;
    if (!armyOf(c.them).bases.some((n) => n.kind === RAISED_AT[domain])) return `${nm(c.them)} has nowhere to make it`;
    const lack = recruitRefusal(c.them);
    if (lack) return `${nm(c.them)} cannot fill an order now: ${lower(lack)}`;
    if (!Number.isFinite(priceAt(c.them, x.type, i.code))) return `${nm(c.them)} has no coast to build it on`;
    if (baseFor(c.me, x.type) === undefined) return `We have no ${INSTALLATION_LABEL[RAISED_AT[domain]].toLowerCase()} with room for it: build one first`;
    const friend = friendWeFight(c);
    return friend ? `${nm(c.them)} will not arm us against ${nm(friend)}` : null;
  },
  limit: (i, g, c) => { const most = SIZE.units[c.arms.tier]; return i.count <= most ? null : { item: most >= 1 ? { ...i, count: most } : null, why: `${g === 'them' ? `${nm(c.them)} sells` : 'They take'} no more than ${most} at a time at this closeness` }; },
  worth: (i, g, c) => {
    const x = modelByCode.get(i.code)!;
    if (g === 'them') return -i.count * fillOf(i.code, i.count, c).each;
    // a used unit is worth what the cheaper of us could have it for, less its wear: buying new to sell on always loses money
    return spareUnits(c.me, i.code).slice(0, i.count).reduce((n, u) => n + wornShare(u, c.them), 0) * Math.min(newPrice(c.me, x.type, i.code), newPrice(c.them, x.type, i.code)) * ORDER.usedPrice * (c.theirWar ? 1 + ORDER.warBuyer : 1);
  },
  deliver: (i, g, c) => {
    const x = modelByCode.get(i.code)!;
    useUnitStore.getState().ensureOrbat(c.them);
    if (g === 'us') {
      const go = new Set(spareUnits(c.me, i.code).slice(0, i.count).map((u) => u.id)), home = capitalProvinceOf(c.them);
      if (home !== null) handOver(go, c.me, c.them, baseFor(c.them, x.type) ?? home);
      return;
    }
    const f = fillOf(i.code, i.count, c), id = nextId('U');
    const o: UnitOrder = { id, seller: c.them, code: i.code, type: x.type, left: i.count, each: f.each, due: hours() + f.first * TURN_H, every: f.every * TURN_H, ...(f.used ? { used: true as const } : {}) };
    setDeals({ orders: [...dealsNow().orders, o], promises: [...dealsNow().promises, { id, by: c.me, to: c.them, kind: 'endUse', about: i.code, until: hours() + HONOUR.promise.turns * TURN_H }] });
  },
  words: (i, g, c) => {
    const x = modelByCode.get(i.code)!, kind = UNIT_TYPES[x.type].label.toLowerCase(), base = `${plural(i.count, kind)}${lower(x.name) === kind ? '' : ` (${lower(x.name)})`}`;
    if (g === 'us') return `${base} out of our ranks`;
    const f = fillOf(i.code, i.count, c);
    return `${base} ${f.used ? 'from their own ranks' : 'built for us'}, ${i.count > 1 ? 'the first ' : ''}in ${f.first} turns`;
  },
};
/** One thing on the arms market: the market has the last word on it. */
const lotItem: Handler<'lot'> = {
  tier: () => 1,
  block: (i, g, c) => lotDesk.block(i.id, g, c.them),
  worth: (i, g, c, _t, ask) => (g === 'us' ? lotDesk.worth(i.id, g, c.them) * (1 + Math.max(0, ask)) : -lotDesk.worth(i.id, g, c.them) / (1 + Math.max(0, ask))) * c.cash,
  deliver: (i, g, c) => lotDesk.deliver(i.id, g, c.them),
  words: (i) => lotDesk.words(i.id),
};
/** Weapons built to order (A4): the item carries its own price, a third paid at signing and the rest by the turn. `fairMade`: the price they would sign at, with what they ask on top. */
export const fairMade = (i: Of<'made'>, g: Giver, c: Case, ask: number): number => {
  const p = g === 'us' ? (fairPrice(c.me, c.them, i.design) * c.cash) / (1 + Math.max(0, ask)) : (fairPrice(c.them, c.me, i.design) * (1 + Math.max(0, ask))) / c.cash;
  // nobody could have it built for less than it takes to make, so nobody offers us less
  return g === 'us' ? Math.floor(Math.max(p, worthOf(i.design)) / 1e5) * 1e5 : Math.ceil(p / 1e5) * 1e5;
};
const madeItem: Handler<'made'> = {
  tier: (i) => (DESIGNS[i.design] ? designTier(i.design) : 4), mutual: true,
  block: (i, g, c) => {
    const x = modelByCode.get(i.design), [seller, buyer] = g === 'us' ? [c.me, c.them] : [c.them, c.me];
    if (!DESIGNS[i.design]) return 'Nobody makes that';
    if (!(i.count >= 1) || !(i.price >= 0)) return 'Name how many, and the price of one';
    const why = saleWhyNot(seller, buyer, i.design);
    if (why) return why;
    if (x && domainOfType(x.type) === 'naval' && !nationCoastal(buyer)) return `${buyer === c.me ? 'We have' : `${nm(buyer)} has`} no coast to put a warship on`;
    if (x && !Number.isFinite(priceAt(buyer, x.type, i.design))) return `${buyer === c.me ? 'We have' : `${nm(buyer)} has`} no coast to put a warship on`;
    if (dealsNow().arms.some((o) => o.seller === seller && o.buyer === buyer && o.design === i.design)) return 'An order for these is running between us already';
    if (g === 'us') return isRival(c.them, c.me) ? 'They would not fight with what a rival can take away' : null;
    return i.price * i.count * ARMS_TRADE.first > treasury() ? 'The treasury cannot pay what is due at signing' : null;
  },
  limit: (i, g, c) => {
    const lot = lotOf(i.design), size = SIZE.units[c.arms.tier] * lot, money$ = g === 'us' && i.price > 0 ? Math.floor((c.reserves * ARMS_TRADE.purse) / i.price) : Infinity, most = Math.min(size, money$);
    if (g === 'us' && !hasUseFor(c.them, i.design, i.count, armyOf(c.them).units)) return { item: null, why: `${nm(c.them)} has as many of those as it needs` };
    if (i.count <= most) return null;
    return { item: most >= 1 ? { ...i, count: most } : null, why: money$ < size ? `${nm(c.them)} can pay for no more than ${most}` : `${g === 'them' ? `${nm(c.them)} sells` : 'They take'} no more than ${most} at a time at this closeness` };
  },
  worth: (i, g, c, _t, ask) => { const over = (g === 'us' ? fairMade(i, g, c, ask) - i.price : i.price - fairMade(i, g, c, ask)) * i.count * c.cash; return over < 0 ? over / (1 + Math.max(0, ask)) : over; },
  deliver: (i, g, c) => {
    if (g === 'us') { placeOrder(c.me, c.them, i.design, i.count, i.price); return; }
    const o = placeOrder(c.them, c.me, i.design, i.count, i.price);
    setDeals({ promises: [...dealsNow().promises, { id: o.id, by: c.me, to: c.them, kind: 'endUse', about: i.design, until: hours() + HONOUR.promise.turns * TURN_H }] });
  },
  words: (i, g, c) => { const t = DESIGNS[i.design] ? turnsToFill(g === 'us' ? c.me : c.them, i.design, i.count) : Infinity; if (!DESIGNS[i.design]) return 'weapons'; const p = payTerms(g === 'us' ? c.me : c.them, i.design, i.count, i.price); return `${pieces(i.count, i.design)} built new, ${i.price > 0 ? `${money(i.price * i.count)}: ${money(p.signed)} at signing and ${money(p.pay)} a turn` : 'nothing more to pay'}${Number.isFinite(t) ? `, the last in ${t} turns` : ''}`; },
};
/** Units change sides: they join the new army as a unit just raised does, and the power they were leaves the old one (carried by a unit that stays). `to` null: they leave the service (A6). */
export const disband = (ids: ReadonlySet<string>, from: string): void => handOver(ids, from, null, 0);
export function handOver(ids: ReadonlySet<string>, from: string, to: string | null, at: number, upkeep?: number): void {
  const s = useUnitStore.getState(), go = s.units.filter((u) => ids.has(u.id)), h = hours(), less = new Map<string, number>();
  for (const u of go) {
    const dom = powerDomain(domainOfType(u.type)), w = domainWeight(s.units, from, dom), stays = s.units.find((x) => x.nation === from && !ids.has(x.id) && x.strength > 0 && powerDomain(domainOfType(x.type)) === dom);
    if (stays && w > 0 && !u.raised) less.set(stays.id, (less.get(stays.id) ?? 0) + (forcesOf(from)[dom] * weightOf(u)) / w);
  }
  const taken = to === null ? new Set<string>() : titlesIn(to, s.units), named = (u: Unit): { title?: string; once?: Unit['once'] } => { const title = freeTitle(to!, u.type, taken); if (title) taken.add(title); return { title, once: { nation: from, name: unitName(u), at: h } }; };
  const units = s.units.filter((u) => to !== null || !ids.has(u.id)).map((u): Unit => {
    if (to !== null && ids.has(u.id)) return { ...u, ...named(u), nation: to, location: at, strength: 0, raised: undefined, upkeep, home: undefined, commanderId: undefined, customName: undefined, zone: undefined, order: { kind: 'FORMING', until: h } };
    const l = less.get(u.id);
    return l ? { ...u, raised: (u.raised ?? 0) - l } : u;
  });
  useUnitStore.setState({ units, rev: s.rev + 1 });
  publishRaisedOf(units);
}
export { baseFor };

/** A ban on arms and technology sales stands in the way, whoever is selling. */
const barred = (g: Giver, c: Case): string | null => (g === 'us' ? (armsBanned(c.me, c.them) ? `We sell ${nm(c.them)} no arms and no technology` : null) : armsBanned(c.them, c.me) ? `${nm(c.them)} sells us no arms and no technology` : null);
const canStart = (nation: string, t: Tech): string | null => {
  { const wait = techNotYet(t.year, hours()); if (wait) return wait; }
  const need = t.needs.filter((n) => !knows(nation, n)).map((n) => lower(techBy.get(n)!.name));
  return need.length ? `it needs ${need.join(' and ')} first` : null;
};
const learning = (nation: string, what: string) => dealsNow().learning.some((l) => l.nation === nation && l.what === what);
const licence = licencePrice;
/** Turns to learn to use a technology somebody else found out. */
export const absorbTurns = (nation: string, t: Tech): number => Math.max(TECH.turns[0], Math.min(TECH.turns[1], Math.round(STUDIED_AT[t.id] ? studyTurns(t) * STUDY.learn : (t.cost / researchRate(nation)) * TURNS_A_YEAR * TECH.absorb)));
export const teach = (nation: string, what: string, turns: number, from: string, design?: true) => setDeals({ learning: [...dealsNow().learning, { nation, what, from, began: hours(), ready: hours() + turns * TURN_H, ...(design ? { design } : {}) }] });
const techItem: Handler<'tech'> = {
  tier: (i) => { const t = techBy.get(i.tech); return t ? techTier(t) : 4; }, mutual: true,
  block: (i, g, c) => {
    const t = techBy.get(i.tech), [from, to] = g === 'us' ? [c.me, c.them] : [c.them, c.me], who = (n: string) => (n === c.me ? 'We' : nm(n));
    if (!t) return 'No such technology';
    if (barred(g, c)) return barred(g, c);
    if (!knows(from, i.tech)) return `${who(from)} ${from === c.me ? 'do' : 'does'} not know it`;
    if (knows(to, i.tech)) return `${who(to)} already know${to === c.me ? '' : 's'} it`;
    if (learning(to, i.tech)) return `${who(to)} ${to === c.me ? 'are' : 'is'} learning it already`;
    if (dealsNow().licensed[from]?.includes(i.tech)) return `${who(from)} hold${from === c.me ? '' : 's'} it under licence and may not pass it on`;
    const why = canStart(to, t);
    if (why) return `${who(to)} cannot use it yet: ${why}`;
    return g === 'them' && (isRival(c.them, c.me) || friendWeFight(c)) ? 'They fear what we would do with it' : null;
  },
  worth: (i, g, c) => { const t = techBy.get(i.tech)!; return g === 'them' ? -licence(t) : Math.min(licence(t), 0.01 * gdpOf(c.them)); },
  deliver: (i, g, c) => { const to = g === 'us' ? c.them : c.me; teach(to, i.tech, absorbTurns(to, techBy.get(i.tech)!), g === 'us' ? c.me : c.them); },
  words: (i, g, c) => { const t = techBy.get(i.tech)!; return `how to do ${lower(t.name)}, ${absorbTurns(g === 'us' ? c.them : c.me, t)} turns to learn`; },
};
const designItem: Handler<'design'> = {
  tier: (i) => Math.max(ITEM_TIER.design, modelByCode.has(i.code) ? modelTier(modelByCode.get(i.code)!) : 4) as Tier, mutual: true,
  block: (i, g, c) => {
    const x = modelByCode.get(i.code), [from, to] = g === 'us' ? [c.me, c.them] : [c.them, c.me], who = (n: string) => (n === c.me ? 'We' : nm(n));
    if (!x || isRetired(i.code)) return 'Nobody makes that any more';
    if (barred(g, c)) return barred(g, c);
    const why = modelWhyNot(from, x);
    if (why) return `${who(from)} cannot make it: ${lower(why)}`;
    if (!Number.isFinite(priceAt(from, x.type, i.code))) return `${who(from)} ${from === c.me ? 'have' : 'has'} nobody who makes it`;
    if (dealsNow().designs[from]?.includes(i.code)) return `${who(from)} hold${from === c.me ? '' : 's'} it under licence and may not pass it on`;
    const theirs = modelWhyNot(to, x);
    if (!theirs) return `${who(to)} can make it already`;
    if (x.tech && !unitOf(i.code) && !knows(to, x.tech)) return `${who(to)} need${to === c.me ? '' : 's'} ${lower(techBy.get(x.tech)!.name)} first`;
    if (learning(to, i.code)) return `${who(to)} ${to === c.me ? 'are' : 'is'} tooling up for it already`;
    if (!armyOf(to).bases.some((n) => n.kind === RAISED_AT[domainOfType(x.type)])) return `${who(to)} need${to === c.me ? '' : 's'} a ${INSTALLATION_LABEL[RAISED_AT[domainOfType(x.type)]].toLowerCase()} to make it at`;
    return g === 'them' && (isRival(c.them, c.me) || friendWeFight(c)) ? 'They fear what we would do with it' : null;
  },
  worth: (i, g, c) => { const x = modelByCode.get(i.code)!, p = TECH.design * priceAt(g === 'us' ? c.me : c.them, x.type, i.code); return g === 'them' ? -p : Math.min(p, 0.005 * gdpOf(c.them)); },
  deliver: (i, g, c) => teach(g === 'us' ? c.them : c.me, i.code, TECH.designTurns, g === 'us' ? c.me : c.them, true),
  words: (i) => `the right to build ${lower(modelByCode.get(i.code)!.name)}s, ${TECH.designTurns} turns to tool up`,
};
const jointItem: Handler<'joint'> = {
  tier: () => ITEM_TIER.joint, mutual: true,
  block: (i, _g, c) => {
    const t = techBy.get(i.tech);
    if (!t) return 'No such technology';
    if (barred('us', c) || barred('them', c)) return barred('us', c) ?? barred('them', c);
    if (dealsNow().joint.some((j) => (j.a === c.me && j.b === c.them) || (j.a === c.them && j.b === c.me))) return 'We already work on something together';
    for (const n of [c.me, c.them]) { const who = n === c.me ? 'We' : nm(n); if (knows(n, i.tech)) return `${who} already know${n === c.me ? '' : 's'} it`; const why = canStart(n, t); if (why) return `${who} cannot start: ${why}`; const at = STUDIED_AT[i.tech]; if (at && !hasPlant(n, at)) return `${who} ha${n === c.me ? 've' : 's'} no factory that could work on it`; }
    return null;
  },
  // whoever brings the smaller share of the work owes the other something for it
  worth: (i, _g, c) => { const a = researchRate(c.me), b = researchRate(c.them); return licence(techBy.get(i.tech)!) * (a / (a + b) - 0.5); },
  deliver: (i, _g, c) => {
    setDeals({ joint: [...dealsNow().joint, { a: c.me, b: c.them, tech: i.tech }] });
    if (STUDIED_AT[i.tech]) return; // each works on it in a factory of its own, and what one finds out counts for both (store/plants)
    useResearchStore.setState((s) => { const current = { ...s.current }; for (const n of [c.me, c.them]) if (current[n]?.id !== i.tech) current[n] = { id: i.tech, points: Math.floor((current[n]?.points ?? 0) / 2) }; return { current }; });
  },
  words: (i) => `both of us work on ${lower(techBy.get(i.tech)!.name)} together, and both get it`,
};

/* ---- treaties, bases, votes and stands ----------------------------------------------------------------------------------------------- */

export const TREATY_ACT: Partial<Record<TreatyType, string>> = { ALLIANCE: 'alliance', DEFENCE: 'defence_pact', NAP: 'non_aggression', TRADE: 'trade_agreement', TRANSIT: 'transit' };
/** Points of regard short of signing (0: they would sign as it is), or the reason nothing would move them. */
function treatyShort(t: TreatyType, c: Case): number | string {
  const view = diplomacyView();
  for (let e = 0; e <= NEED.treatyPoints; e += 3) if (treatyVerdict(c.me, c.them, t, view, e).accept) return e;
  const v = treatyVerdict(c.me, c.them, t, view, NEED.treatyPoints);
  return v.score < v.threshold ? `${nm(c.them)} is too far from signing: it needs regard ${v.threshold}, you have ${Math.floor(c.regard)}` : `${nm(c.them)} will not sign: ${v.reason}`;
}
const treatyItem: Handler<'treaty'> = {
  tier: (i) => ITEM_TIER[i.treaty as 'NAP'] ?? 4, mutual: true,
  block: (i, _g, c) => {
    if (!TREATY_ACT[i.treaty]) return 'Nobody signs that at a table like this';
    if ((D().treaties[pairKey(c.me, c.them)] ?? []).includes(i.treaty)) return 'We have that treaty already';
    const s = treatyShort(i.treaty, c);
    return typeof s === 'string' ? s : null;
  },
  worth: (i, _g, c) => { const s = treatyShort(i.treaty, c); return typeof s === 'number' ? -s * c.point : 0; },
  deliver: (i, _g, c) => D().aiAct(c.me, c.them, TREATY_ACT[i.treaty]!),
  words: (i) => { const s = TREATY_LABEL[i.treaty].toLowerCase(); return `${/^[aeiou]/.test(s) ? 'an' : 'a'} ${s} between us`; },
};
const baseItem: Handler<'base'> = {
  tier: (i) => (i.renew ? 2 : i.size === 3 ? 4 : ITEM_TIER.lease),
  block: (i, g, c) => {
    if (g === 'us') return 'We do not offer bases in our own land';
    if (!i.renew && standing(c.me, c.them, i.base)) return 'We already have one of that kind there';
    if (i.base === 'NAVAL' && !nationCoastal(c.them)) return `${nm(c.them)} has no coast`;
    const s = siteOf(i, c);
    if (typeof s === 'string') return s;
    if (i.renew && standing(c.me, c.them, i.base)?.leaveBy !== undefined) return `${nm(c.them)} has told us to leave it`;
    if (i.renew && c.close.tier >= 3 && mostTurns(i, c) < BASES.lease.terms[0]) return 'It has nearly the longest term they allow already: ask again when less of it is left';
    return minded(i, c) > NEED.basePoints ? 'They do not want our soldiers in their country' : !i.renew && treasury() < baseCost(i.base, i.size) ? `Building it costs ${money(baseCost(i.base, i.size))}` : null;
  },
  limit: (i, _g, c) => {
    const most = mostTurns(i, c), least = BASES.lease.terms[0], turns = Math.max(least, Math.min(most, termOf(i)));
    return turns === termOf(i) ? null : { item: { ...i, turns }, why: turns === least ? `Nobody leases land for less than ${least} turns` : i.renew ? `${nm(c.them)} would add ${most} turns at most now` : `${nm(c.them)} leases land for ${most} turns at most at this closeness` };
  },
  worth: (i, _g, c, _t, ask) => leaseWorth(i, c, ask),
  deliver: (i, _g, c) => {
    const s = siteOf(i, c), b = standing(c.me, c.them, i.base), until = Math.max(hours(), (i.renew && b?.until) || 0) + termOf(i) * TURN_H, rent = i.rent ?? 0;
    if (typeof s === 'string') return;
    if (i.renew) { if (b) setBases((l) => l.map((x) => (x.id === b.id ? { ...x, rent, until, warned: undefined } : x))); } else openBase({ host: c.them, kind: i.base, tier: i.size, province: s.province, zone: s.zone, rent, until, land: s.land });
    useEconomyStore.getState().recompute();
  },
  words: (i, _g, c) => { const s = siteOf(i, c); return `${i.renew ? 'more time for our' : 'a lease on ground for our'} ${baseName(i.base, i.size)}${typeof s === 'string' ? '' : ` in ${s.name}`}${i.rent ? `, ${money(i.rent)} a year` : ''} for ${termOf(i)} turns`; },
};

/** What a gigawatt a turn is worth between these two, in dollars: the going price; one who is not short of it takes it only when it is cheap. */
export const fairPower = (i: Of<'power'>, g: Giver, c: Case, ask: number): number => { const each = i.gw * GRID.price; return g === 'them' ? (each * (1 + Math.max(0, ask))) / c.cash : (each * c.cash * (needsPower(c.them) > 0 ? 1 : 0.8)) / (1 + Math.max(0, ask)); };
const needsPower = (n: string): number => { const x = gridOf(n); return Math.max(0, x.asked - x.can); };
const powerItem: Handler<'power'> = {
  tier: () => ITEM_TIER.power, mutual: true,
  block: (i, g, c) => {
    if (!(i.gw > 0) || !(i.pay >= 0) || !(i.turns >= 1)) return 'Name how much, the price and the turns';
    const why = wireWhyNot(c.me, c.them); if (why) return why;
    if (g === 'them') return spareGw(c.them) < 0.1 ? `${nm(c.them)} has no Power to spare` : i.pay > treasury() ? 'The treasury cannot pay that' : null;
    return i.gw > spareGw(c.me) + 1e-6 ? `We have only ${gwText(spareGw(c.me))} GW to spare` : null;
  },
  limit: (i, g, c) => {
    const x = gridOf(g === 'them' ? c.me : c.them), most = Math.floor(Math.min(g === 'them' ? spareGw(c.them) : needsPower(c.them) + 0.05 * x.asked, Math.max(0, GRID.abroad * x.asked - x.bought)) * 100) / 100, turns = Math.min(i.turns, SIZE.turns[c.close.tier]);
    if (i.gw <= most && turns === i.turns) return null;
    return { item: most >= 0.05 ? { ...i, gw: Math.min(i.gw, most), turns } : null, why: i.gw > most ? `${nm(c.them)} ${g === 'them' ? 'can let us have' : 'would take'} ${gwText(most)} GW, no more` : `They sign for ${turns} turns at most` };
  },
  worth: (i, g, c, _t, ask) => { const over = (g === 'us' ? fairPower(i, g, c, ask) - i.pay : i.pay - fairPower(i, g, c, ask)) * i.turns * c.cash; return over < 0 ? over / (1 + Math.max(0, ask)) : over; },
  deliver: (i, g, c) => openLine(g === 'us' ? c.me : c.them, g === 'us' ? c.them : c.me, i.gw, i.pay, i.turns),
  words: (i) => `${gwText(i.gw)} GW of Power for ${money(i.pay)} a turn, ${i.turns} turns`,
};

const voteItem: Handler<'vote'> = {
  tier: () => ITEM_TIER.vote,
  block: (i, g, c) => {
    const b = ballotOf(i.resolution, g === 'us' ? c.me : c.them);
    if (!b) return 'That vote has closed';
    if (!b.member) return `${g === 'us' ? 'We have' : `${nm(c.them)} has`} no vote there`;
    if (b.cast) return b.cast === i.vote ? 'That vote is given already' : 'They have promised that vote to somebody else';
    return g === 'them' && votePoints(i, b.score) > NEED.votePoints ? `${nm(c.them)} will never vote that way` : null;
  },
  worth: (i, g, c) => {
    if (g === 'them') return -votePoints(i, ballotOf(i.resolution, c.them)?.score ?? 0) * c.point;
    const s = ballotOf(i.resolution, c.them, true)?.score ?? 0;
    return (s > 0) === (i.vote === 'YES') ? Math.min(NEED.votePoints, Math.abs(s)) * NEED.favour * c.point : 0;
  },
  deliver: (i, g, c) => { const who = g === 'us' ? c.me : c.them; useOrgStore.getState().cast(i.resolution, who, i.vote); if (g === 'us') promise(c, 'vote', i.resolution, i.vote); },
  words: (i, g) => `${g === 'us' ? 'our' : 'their'} vote ${i.vote === 'YES' ? 'for' : 'against'} "${ballotOf(i.resolution, '')?.title ?? 'the motion'}"`,
};
/** How far a vote has to be moved, in the points a lobby moves. */
const votePoints = (i: Of<'vote'>, score: number): number => Math.max(0, i.vote === 'YES' ? VOTING.decisive - score : score + VOTING.decisive);
const promise = (c: Case, kind: 'vote' | 'stand', about: string, vote?: 'YES' | 'NO') =>
  setDeals({ promises: [...dealsNow().promises, { id: nextId('P'), by: c.me, to: c.them, kind, about, vote, until: hours() + HONOUR.promise.turns * TURN_H }] });

const sanctioning = (a: string, b: string) => (D().sanctions[`${a}>${b}`] ?? []).includes('SANCTIONS');
const standItem: Handler<'stand'> = {
  tier: () => ITEM_TIER.stand,
  block: (i, g, c) => {
    const who = g === 'us' ? c.me : c.them;
    if (i.against === c.me || i.against === c.them || !isSovereign(i.against)) return 'Pick a third country';
    if (sanctioning(who, i.against)) return `${g === 'us' ? 'We have' : `${nm(c.them)} has`} sanctions on ${nm(i.against)} already`;
    return friendOf(who, i.against) ? `${nm(i.against)} is a friend of ${g === 'us' ? 'ours' : 'theirs'}` : null;
  },
  worth: (i, g, c) => { const op = D().opinionOf(c.them, i.against); return g === 'them' ? -Math.max(3, Math.min(30, 20 + op / 2)) * c.point : op < -10 ? Math.min(NEED.votePoints, -op) * NEED.favour * c.point : 0; },
  deliver: (i, g, c) => { const who = g === 'us' ? c.me : c.them; D().aiAct(who, i.against, 'sanctions', `keeping its word to ${nm(g === 'us' ? c.them : c.me)}`); if (g === 'us') promise(c, 'stand', i.against); },
  words: (i, g) => `${g === 'us' ? 'our' : 'their'} sanctions on ${nm(i.against)}`,
};

/* ---- trade between us (S8) ------------------------------------------------------------------------------------------------------------- */

const dutyItem: Handler<'duty'> = {
  tier: () => ITEM_TIER.duty,
  block: (_i, g, c) => { const [a, b] = g === 'us' ? [c.me, c.them] : [c.them, c.me]; return D().tariffOn(a, b) > 0 ? null : `${g === 'us' ? 'We have' : `${nm(c.them)} has`} no duty on ${g === 'us' ? 'their' : 'our'} goods`; },
  // whoever sells pays part of a duty in what it does not sell; whoever levies it gives up the money
  worth: (_i, g, c) => {
    const [a, b] = g === 'us' ? [c.me, c.them] : [c.them, c.me], rate = D().tariffOn(a, b), view = tradeView(), bought = tradeOf(a, view).imports * dependencyOn(a, b, view);
    return g === 'us' ? rate * bought * PRESSURE.dutyWorth : -tariffRevenue(rate, bought);
  },
  deliver: (_i, g, c) => (g === 'us' ? pledgeDuty(c.me, c.them) : pledgeDuty(c.them, c.me)),
  words: (_i, g, c) => `${g === 'us' ? 'our' : 'their'} ${Math.round((g === 'us' ? D().tariffOn(c.me, c.them) : D().tariffOn(c.them, c.me)) * 100)}% duty dropped, and none for ${PRESSURE.dutyTurns} turns`,
};
const LIFT = { sanctions: { act: 'lift_sanctions', says: 'sanctions lifted' }, controls: { act: 'lift_controls', says: 'ban on arms and technology sales lifted' }, border: { act: 'open_border', says: 'side of the border opened' } } as const;
const liftItem: Handler<'lift'> = {
  tier: () => ITEM_TIER.lift,
  block: (i, g, c) => {
    const [a, b] = g === 'us' ? [c.me, c.them] : [c.them, c.me], on = i.what === 'sanctions' ? sanctioning(a, b) : i.what === 'controls' ? armsBanned(a, b) : !!T().borders[`${a}>${b}`];
    return on ? null : 'There is nothing of that kind to lift';
  },
  worth: (i, g, c) => {
    const [a, b] = g === 'us' ? [c.me, c.them] : [c.them, c.me], points = PRESSURE.relief[i.what] * (i.what === 'sanctions' ? weightOfSectors(sanctionedSectors(a, b)) : 1);
    return (g === 'us' ? 1 : -1) * points * c.point;
  },
  deliver: (i, g, c) => (g === 'us' ? D().aiAct(c.me, c.them, LIFT[i.what].act) : D().aiAct(c.them, c.me, LIFT[i.what].act, 'keeping its side of a deal')),
  words: (i, g) => `${g === 'us' ? 'our' : 'their'} ${LIFT[i.what].says}`,
};

const agentItem: Handler<'agent'> = {
  tier: () => ITEM_TIER.agent,
  block: (_i, g, c) => (heldBy(g === 'us' ? c.me : c.them, g === 'us' ? c.them : c.me) ? null : g === 'us' ? 'We hold none of theirs' : 'They hold none of ours'),
  worth: (_i, g, c) => (g === 'us' ? heldWorth(c.them) : -heldWorth(c.me)) * c.cash,
  deliver: (_i, g, c) => {
    const [by, from] = g === 'us' ? [c.me, c.them] : [c.them, c.me], h = heldBy(by, from); if (!h) return;
    dropHeld(h.id); D().applyDelta(from, by, AGENTS.held.regard);
  },
  words: (_i, g) => (g === 'us' ? 'their agent, sent home' : 'our agent, sent home'),
};

export const HANDLERS: { [K in ItemKind]: Handler<K> } = { money: moneyItem, goods: goodsItem, loan: loanItem, forgive: forgiveItem, units: unitsItem, lot: lotItem, made: madeItem, tech: techItem, design: designItem, joint: jointItem, treaty: treatyItem, base: baseItem, power: powerItem, vote: voteItem, duty: dutyItem, lift: liftItem, agent: agentItem, stand: standItem };
export const handlerOf = (i: DealItem): Handler<ItemKind> => HANDLERS[i.kind] as unknown as Handler<ItemKind>;
export { sanctioning, spareUnits, friendOf };
