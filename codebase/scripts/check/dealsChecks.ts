/** Slice S7c (D4): the deal desk: how close, what they ask, counters, loans, orders for units, knowledge, promises, offers. Registered from run.ts. */
import { readFileSync } from 'node:fs';
import { dealsDictionaryMarkdown } from './dealsDoc';
import { ASK, DEAL_CALIBRATION as C, GOODS_TIER, HONOUR, ITEM_TIER, LOAN, OFFER, ORDER, SIZE, TECH, TIER, type Tier } from '@/config/dealsDictionary';
import { TURN_DAYS, STOCK_IDS, type StockId } from '@/config/stockpiles';
import { TECHS } from '@/config/research';
import { MODELS, PLAIN, modelByCode } from '@/config/models';
import { RAISED_AT } from '@/config/installations';
import { isRetired } from '@/config/unitSpecs';
import { askOf, closeness, loanLife, rateFor, stopChance, tierGap, weigh, type Deal, type DealItem } from '@/sim/deals';
import { dirKey, isRival, pairKey } from '@/sim/diplomacy';
import { ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { domainOfType, isActive } from '@/sim/units';
import { forcesOf } from '@/sim/military';
import { unit } from '@/sim/people';
import { aiMoney, useAiTreasury } from '@/store/aiTreasury';
import { moveTrust } from '@/store/bonds';
import * as K from '@/store/dealDesk';
import { caseOf, TURNS_A_YEAR, warsOf } from '@/store/dealCase';
import { fillOf, handlerOf } from '@/store/dealItems';
import { dealsNow, resetDeals, setDeals, useDeals } from '@/store/dealState';
import * as L from '@/store/loans';
import { useCovertStore } from '@/store/covertStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { useOrgStore, ballotOf } from '@/store/orgStore';
import { usePeopleStore, holderOf } from '@/store/peopleStore';
import { modelWhyNot } from '@/store/recruit';
import { trustOf } from '@/store/reputation';
import { knows, useResearchStore } from '@/store/research';
import { useSimStore } from '@/store/simStore';
import { useStockpiles, tickStockpiles } from '@/store/stockpiles';
import { useSessionStore } from '@/store/sessionStore';
import { deals, cancelDeal, tradeFacts, useMarket } from '@/store/stockTrade';
import { useNotificationStore } from '@/store/notificationStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { nm } from '@/store/statecraft';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (d: number) => void) => void };
/** Words a player must never read: codes, store names, days as a unit of time. */
const WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|casus belli|\bdays?\b|\bkm\b|\b[A-Z]{2,4}-\d\d\b/;

export function dealsChecks({ run, ok, freshCampaign, play }: Kit) {
  const D = () => useDiplomacyStore.getState(), hours = () => useSimStore.getState().gameHours, cash = () => useSimStore.getState().treasury;
  const said = (re: RegExp) => useNotificationStore.getState().log.some((n) => re.test(n.headline));
  const plain = (list: (string | undefined | null)[], what: string) => { const bad = list.find((x) => x && WORDS.test(x)); ok(!bad, `${what} read as plain words${bad ? `: "${bad}"` : ''}`); };
  /** Turns of the desk alone: the rest of the world stands still. */
  const pass = (turns: number, each?: () => void) => { for (let i = 0; i < turns; i++) { const h = hours() + TURN_DAYS * 24; useSimStore.setState({ gameHours: h }); K.dealsTurn(h); each?.(); } };
  const rich = (n = 5e11) => useSimStore.setState({ treasury: n });
  /** Put `them` at this regard and trust of `me`. */
  const near = (them: string, me: string, regard: number, trust = 80) => {
    useDiplomacyStore.setState((s) => ({ deltas: { ...s.deltas, [dirKey(them, me)]: (s.deltas[dirKey(them, me)] ?? 0) + regard - s.opinionOf(them, me) }, rev: s.rev + 1 }));
    for (let i = 0; i < 6 && Math.abs(trustOf(them, me) - trust) > 1; i++) moveTrust(them, me, trust - trustOf(them, me));
  };
  const deal = (partner: string, give: DealItem[], get: DealItem[], turns = 1): Deal => ({ partner, give, get, turns });
  const stock = (n: string, r: StockId, units: number) => useStockpiles.setState((s) => ({ stock: { ...s.stock, [n]: { ...s.stock[n], [r]: units } }, rev: s.rev + 1 }));
  /** Another leader takes office until one fits: people are what their name says, so they are picked, not edited. */
  const head = (n: string, fits: (s: ReturnType<typeof holderOf>['stats']) => boolean) => { for (let i = 0; i < 200 && !fits(holderOf(n, 'head').stats); i++) usePeopleStore.getState().vacate(n, 'head', 'retired', hours()); return holderOf(n, 'head').stats; };
  const mine = () => useSessionStore.getState().playerNation!;
  const powers = () => ACTING_POWERS.filter((n) => n !== mine() && !D().wars[pairKey(n, mine())] && !!tradeFacts(n));
  /** A new campaign one turn old, so the depots exist. */
  const begin = (n: string) => { freshCampaign(n); useSimStore.setState({ gameHours: 169 }); tickStockpiles(169); };

  run('deals: the table obeys its own rules and the page is the table', () => {
    ok(TIER.regard.every((v, i) => !i || v > TIER.regard[i - 1]) && TIER.trust.every((v, i) => !i || v > TIER.trust[i - 1]), 'each step of closeness asks for more than the last');
    for (const [k, v] of Object.entries(SIZE)) ok(v.every((x, i) => !i || x >= v[i - 1]) && v[0] === 0, `${k}: a closer friend may always have at least as much, a hostile one nothing`);
    ok(ASK.least >= -0.05 && ASK.least < 0, `nobody takes less than ${100 + ASK.least * 100}% of what they give`);
    const at = (regard: number, trust = 80, x = {}) => closeness({ regard, trust, fear: 0, bloc: false, sworn: false, hostile: null, ...x });
    ok(at(0).tier === 1 && at(35).tier === 2 && at(55).tier === 3 && at(70).tier === 4 && at(-50).tier === 0, 'regard sets the step');
    ok(at(70, 45).tier === 2 && at(70, 10).tier === 0, 'and trust holds it back');
    ok(at(25, 80, { bloc: true }).tier === 2 && at(20, 80, { fear: 90 }).tier === 2 && at(90, 90, { hostile: 'We are at war' }).tier === 0, 'ties and fear help; a war ends it');
    ok(tierGap(2, at(18)) === 'must be friendly with us first: their regard for us is 18 of the 30 it takes', `the reason names what is missing (${tierGap(2, at(18))})`);
    const base = { premium: 0, close: at(80, 90), need: 1 as Tier, leader: { corruption: 0.45, ambition: 0.5, loyalty: 0.5 }, turns: 1, far: 0, binds: false, creed: 'neither' as const, rival: false, sanctioned: false, sameEnemy: false, theirWar: false, leanOnUs: 0, leanOnThem: 0, friendObjects: null, mood: 0 };
    ok(askOf({ ...base, leader: { ...base.leader, corruption: 1 } }).total > askOf(base).total && askOf({ ...base, rival: true }).total > askOf(base).total && askOf({ ...base, sameEnemy: true }).total < askOf(base).total, 'greed and rivalry ask more, a shared enemy less');
    ok(askOf({ ...base, premium: -1, mood: -1 }).total === ASK.least, 'and the floor holds whatever else is true');
    ok(!weigh([{ worth: -1e8 }, { worth: 9.4e7 }], ASK.least).ok && weigh([{ worth: -1e8 }, { worth: 1e8 }], 0).ok, 'an even trade passes at even odds; a poor one does not at any');
    ok(readFileSync('../docs/DEALS_DICTIONARY.md', 'utf8').replace(/\r\n/g, '\n') === dealsDictionaryMarkdown(), 'docs/DEALS_DICTIONARY.md is the table as it stands (node scripts/combat-dict.mjs rewrites it)');
  });

  run('deals: how close we are decides what may be asked, and the refusal says what is missing', () => {
    freshCampaign('IND'); rich();
    const seller = powers().find((n) => (tradeFacts(n)?.spare('them', 'OIL', true) ?? 0) >= 20 && !tradeFacts(n)!.link.blocked)!;
    const ask = () => K.quoteDeal(deal(seller, [{ kind: 'money', amount: 2e9, each: true }], [{ kind: 'goods', res: 'OIL', units: 5, each: true }], 13));
    near(seller, 'IND', 0);
    const no = ask();
    ok(!no.ok && /must be friendly with us first: their regard for us is -?\d+ of the 30/.test(no.says), `${nm(seller)} at regard 0 will not sell oil: ${no.says}`);
    near(seller, 'IND', 45);
    ok(ask().ok, `and at 45 it will (${ask().says})`);
    near(seller, 'IND', 45, 25);
    ok(!ask().ok && /trust us -?\d+ of the 40/.test(ask().says), `but not when it does not trust us: ${ask().says}`);
    near(seller, 'IND', 33); near(seller, 'IND', 33);
    const much = K.quoteDeal(deal(seller, [{ kind: 'money', amount: 9e10, each: true }], [{ kind: 'goods', res: 'OIL', units: Math.floor(tradeFacts(seller)!.spare('them', 'OIL', true)), each: true }], 13));
    ok(!much.ok && much.counters.length > 0, `half of what they can spare is the most a friend gets (closeness ${(caseOf(seller) as { close: { tier: number } }).close.tier}, regard ${D().opinionOf(seller, "IND")}): ${much.says}`);
    for (const x of MODELS.filter((m) => !isRetired(m.code))) ok(handlerOf({ kind: 'units', code: x.code, count: 1 }).tier({ kind: 'units', code: x.code, count: 1 }, caseOf(seller) as never) >= (x.gen >= 5 ? 4 : x.gen >= 4 ? 3 : 2), `${x.name}: the newer the design, the closer the friend`);
    D().aiAct(seller, 'IND', 'sanctions');
    useDiplomacyStore.setState((s) => ({ sanctions: { ...s.sanctions, [dirKey(seller, 'IND')]: ['EMBARGO'] as never }, rev: s.rev + 1 }));
    ok(!ask().ok && !ask().counters.length, `an embargo stops everything: ${ask().says}`);
    const v = K.verbsWith(powers().find((n) => n !== seller)!);
    ok(v.verbs.length >= 8 && v.verbs.every((x) => x.ok || !!x.why), `the country card lists ${v.verbs.length} things to ask, each open or with its reason`);
    void GOODS_TIER; void ITEM_TIER;
  });

  run('deals: a hungry buyer pays more, a greedy leader asks more, and the four reasons say so', () => {
    begin('BRA'); rich();
    const facts = (n: string) => tradeFacts(n)!;
    const buyer = powers().find((n) => facts(n).need('FOOD') >= 100 && !facts(n).link.blocked && facts(n).spare('us', 'FOOD', true) >= 100)!;
    near(buyer, 'BRA', 20);
    const price = () => { const p = K.namePrice(deal(buyer, [{ kind: 'goods', res: 'FOOD', units: 100, each: true }], [], 13)); const m = p?.get.find((i) => i.kind === 'money'); return m?.kind === 'money' ? m.amount : 0; };
    const use = facts(buyer).need('FOOD');
    stock(buyer, 'FOOD', use * 40); const full = price();
    stock(buyer, 'FOOD', 0); const hungry = price();
    ok(full > 0 && hungry > full * 1.05, `${nm(buyer)} pays ${(hungry / 1e6).toFixed(0)}M for food with bare shelves, ${(full / 1e6).toFixed(0)}M with full ones`);
    const seller = powers().find((n) => n !== buyer && !facts(n).link.blocked && facts(n).spare('them', 'FOOD', true) >= 20)!;
    near(seller, 'BRA', 20);
    const q = () => K.quoteDeal(deal(seller, [{ kind: 'money', amount: 1e6, each: true }], [{ kind: 'goods', res: 'FOOD', units: 4, each: true }], 13));
    head(seller, (s) => s.corruption < 0.45 && s.ambition >= 0.4 && s.loyalty <= 0.6); const clean = q();
    head(seller, (s) => s.corruption > 0.75 && s.ambition >= 0.4 && s.loyalty <= 0.6); const greedy = q();
    ok(greedy.threshold > clean.threshold + 2, `a greedy leader wants ${greedy.threshold} for every 100 given, a clean one ${clean.threshold}`);
    ok(greedy.why.some((w) => /greedy/.test(w.says)) && greedy.why.length >= 4, `and we are told why: ${greedy.why.map((w) => `${w.title}: ${w.says}`).join(' | ')}`);
    plain([greedy.says, ...greedy.why.map((w) => w.says), ...greedy.counters.map((c) => c.says)], 'the reasons');
  });

  run('deals: every counter is a deal they sign, reached in a few rounds, and nobody signs below their floor', () => {
    freshCampaign('IND'); rich(2e12);
    let asked = 0, countered = 0, yes = 0, bad = '', worst = 999, rounds = 0, texts: string[] = [];
    const list = powers().slice(0, 12);
    list.forEach((n, k) => near(n, 'IND', [20, 35, 55, 75][k % 4]));
    for (let t = 0; t < 240; t++) {
      const n = list[t % list.length], pick = (w: string, m: number) => Math.floor(unit(w, n, t) * m), turns = [1, 13, 26][pick('turns', 3)], each = turns > 1 ? { each: true as const } : {};
      const has = STOCK_IDS.filter((r) => tradeFacts(n)!.spare('them', r, true) >= 1), res = has[pick('res', has.length)] ?? 'FOOD', things = K.thingsWith(n, 'them'), ours = K.thingsWith(n, 'us');
      const get: DealItem[] = t % 3 === 0 ? [{ kind: 'goods', res, units: 1 + pick('u', 60), ...each }] : things.length ? [things[pick('thing', things.length)].item] : [];
      const give: DealItem[] = t % 4 === 0 && ours.length ? [ours[pick('own', ours.length)].item] : [{ kind: 'money', amount: 1e6 * (1 + pick('m', 900)), ...(t % 3 === 0 ? each : {}) }];
      if (get[0]?.kind === 'loan') { give.length = 0; get[0] = { ...get[0], rate: Math.round(get[0].rate * (0.4 + 0.1 * pick('rate', 8)) * 1000) / 1000 }; }
      let d = deal(n, give, get, turns), a = K.quoteDeal(d); asked++;
      texts.push(a.says, ...a.why.map((w) => w.says));
      for (const c of a.counters) { countered++; texts.push(c.says); const b = K.quoteDeal(c.deal); if (!b.ok) bad ||= `${c.says} -> ${b.says}`; else worst = Math.min(worst, b.score); }
      let r = 0; while (!a.ok && a.counters.length && r < 9) { d = a.counters[a.counters.length - 1].deal; a = K.quoteDeal(d); r++; } rounds = Math.max(rounds, r);
      if (a.ok) { yes++; if (a.score < a.threshold - 1) bad ||= `accepted at ${a.score} against ${a.threshold}`; }
    }
    ok(countered >= 50 && !bad, `${asked} deals, ${countered} counters, each one signed when sent${bad ? `: ${bad}` : ''}`);
    ok(rounds <= C.rounds, `${yes} end in a yes within ${rounds} rounds (limit ${C.rounds})`);
    ok(worst >= 95, `no deal is signed below 95 for every 100 they give (worst ${worst})`);
    plain(texts, `${texts.length} answers`);
    const before = JSON.stringify([useDeals.getState(), D().deltas, cash(), useStockpiles.getState().stock, useAiTreasury.getState().money]);
    K.quoteDeal(deal(list[2], [{ kind: 'money', amount: 1e9 }], [{ kind: 'goods', res: 'FOOD', units: 5 }]));
    ok(JSON.stringify([useDeals.getState(), D().deltas, cash(), useStockpiles.getState().stock, useAiTreasury.getState().money]) === before, 'asking changes nothing');
  });

  run('deals: a poor rate is answered with a rate by every lender', () => {
    freshCampaign('IND'); rich(5e10);
    // the closest friend, who takes a little less than even, and the coolest that still lends
    const named = [92, 60, 34].flatMap((regard) => powers().slice(0, 12).map((n) => { near(n, 'IND', regard, 92); const a = K.quoteDeal(deal(n, [], [{ kind: 'loan', amount: 5e8, rate: 0.001, turns: 52 }])); return !a.counters.length || a.counters.some((c) => /interest/.test(c.says)) ? null : `${nm(n)} at ${regard}: ${a.counters.map((c) => c.says).join(' / ')}`; })).filter(Boolean);
    ok(!named.length, `every lender answers a poor rate with a rate, however friendly${named.length ? `: not ${named.length}, ${named[0]}` : ''}`);
  });

  run('deals: a loan is paid out, paid back, and cannot be farmed', () => {
    freshCampaign('IND'); rich(5e10);
    const them = powers().map((n) => { near(n, 'IND', 60); return n; }).map(() => K.loanOffers()[0]?.lender).find(Boolean)!;
    const o = K.loanOffers().find((x) => x.lender === them)!;
    ok(!!o && o.rate > 0 && K.loanOffers().every((x, i, l) => !i || x.rate >= l[i - 1].rate), `${nm(them)} would lend ${(o.amount / 1e9).toFixed(1)}B at ${(o.rate * 100).toFixed(1)}%, the cheapest of ${K.loanOffers().length}`);
    const small = deal(them, [], [{ kind: 'loan', amount: 1e9, rate: o.rate, turns: 104 }]);
    const low = K.quoteDeal(deal(them, [], [{ kind: 'loan', amount: 1e9, rate: 0.001, turns: 104 }]));
    ok(!low.ok && low.counters.some((c) => /interest/.test(c.says)), `asked for next to nothing, they name their rate: ${low.counters.map((c) => c.says).join(' / ')}`);
    const c0 = cash(), g0 = D().opinionOf(them, 'IND'), r = K.sendDeal(small);
    ok(r.ok && (r.waits ? true : Math.abs(cash() - c0 - 1e9) < 1), `the money arrives (${r.reason ?? 'signed'})`);
    if (r.waits) pass(r.waits);
    const book = useEconomyStore.getState().finance.loans.find((l) => l.lender === them)!;
    ok(!!book && book.kind === 'bilateral' && !!dealsNow().owing[book.id], 'and the loan is in the books');
    ok(!K.quoteDeal(deal(powers().find((n) => n !== them)!, [{ kind: 'loan', amount: 1e8, rate: 0.03, turns: 26 }], [])).ok, 'we cannot lend on what we owe');
    const mid = cash(); useEconomyStore.getState().repayLoan(book.id);
    ok(mid - cash() > 1e9 && !useEconomyStore.getState().finance.loans.length, 'paid back at once it costs a fee');
    const lap = () => { const q = K.sendDeal(small); if (q.waits) pass(q.waits); const b = useEconomyStore.getState().finance.loans.find((l) => l.lender === them); if (b) useEconomyStore.getState().repayLoan(b.id); };
    const c1 = cash(); for (let i = 0; i < 5; i++) lap();
    ok(cash() < c1 && D().opinionOf(them, 'IND') < g0 + 4, `five times round: ${((c1 - cash()) / 1e6).toFixed(0)}M poorer, regard ${(D().opinionOf(them, 'IND') - g0).toFixed(1)}`);
    // borrow cheap and lend dear, by the table alone: after the ones that stop, nobody beats the safe rate by much
    for (const market of [0.03, 0.06, 0.1, 0.14, 0.2]) ok(market - stopChance(market) * LOAN.lost <= LOAN.safe + C.loanProfit, `lending at ${(market * 100).toFixed(0)}% brings ${((market - stopChance(market) * LOAN.lost) * 100).toFixed(1)}% once defaults are counted`);
    ok(rateFor({ market: 0.06, own: 0.05, regard: 100, war: false, standing: 80, pledge: true, ask: -0.05 }) >= 0.05, 'and nobody lends for less than they pay themselves');
    void loanLife;
  });

  run('deals: payments missed cost trust, then new terms, then the debt is broken and what we pledged is taken', () => {
    freshCampaign('IND'); rich(5e10);
    powers().forEach((n) => near(n, 'IND', 60));
    stock('IND', 'OIL', 400_000);
    const o = K.loanOffers()[0], c = caseOf(o.lender) as Exclude<ReturnType<typeof caseOf>, string>;
    void c;
    const r = K.sendDeal(deal(o.lender, [], [{ kind: 'loan', amount: 1e9, rate: o.rate + 0.02, turns: 104, pledge: 'stock' }]));
    ok(r.ok, `borrowed with our depots pledged (${r.reason ?? 'signed'})`); if (r.waits) pass(r.waits);
    const id = useEconomyStore.getState().finance.loans[0].id, owed = () => useEconomyStore.getState().finance.loans.find((l) => l.id === id)?.outstanding ?? 0;
    const t0 = trustOf(o.lender, 'IND'), o0 = owed();
    const broke = () => useEconomyStore.getState().stopPaying('interest', 1);
    broke(); pass(1);
    ok(dealsNow().owing[id].missed === 1 && owed() > o0 && trustOf(o.lender, 'IND') < t0 && said(/We miss a payment/), `a missed turn is added to the debt and costs trust (${t0.toFixed(0)} to ${trustOf(o.lender, 'IND').toFixed(0)})`);
    for (let i = 0; i < 2; i++) { broke(); pass(1); }
    const terms = K.offers().find((x) => x.terms === id);
    ok(!!terms && /new terms/.test(terms.says), `after ${LOAN.missed.ask} they offer new terms: ${terms?.says}`);
    const rate0 = useEconomyStore.getState().finance.loans[0].rate;
    ok(K.answerOffer(terms!.id, true).ok && dealsNow().owing[id].missed === 0 && useEconomyStore.getState().finance.loans[0].rate > rate0, 'taken, the count starts again at a higher rate');
    const oil = useStockpiles.getState().stock.IND.OIL ?? 0;
    for (let i = 0; i < LOAN.missed.broken + 1 && owed(); i++) { broke(); pass(1); }
    ok(!owed() && !dealsNow().owing[id], `after ${LOAN.missed.broken} missed in a row the debt is broken`);
    ok((useStockpiles.getState().stock.IND.OIL ?? 0) < oil && (D().sanctions[dirKey(o.lender, 'IND')] ?? []).length > 0, 'they take from our depots and put sanctions on us');
    ok(!K.quoteDeal(deal(powers().find((n) => n !== o.lender)!, [], [{ kind: 'loan', amount: 1e9, rate: 0.2, turns: 104 }])).ok, 'and nobody lends to us now');
  });

  run('deals: money we lend comes back, or stops, and then the choice is ours', () => {
    const lend = () => {
      freshCampaign('USA'); rich(3e12);
      const who = [...useWorldStore.getState().nations.keys()].find((n) => { if (n === 'USA') return false; const c = caseOf(n); return typeof c !== 'string' && !c.hostile && c.income > 5e9 && c.market > 0.06 && !warsOf(n).length; })!;
      near(who, 'USA', 45);
      const t = K.thingsWith(who, 'us').find((x) => x.item.kind === 'loan')!.item as Extract<DealItem, { kind: 'loan' }>;
      const q = K.quoteDeal(deal(who, [{ ...t, amount: 1e8, rate: 0.3 }], []));
      const d = q.counters.find((x) => /interest/.test(x.says))?.deal ?? deal(who, [{ ...t, amount: 1e8 }], []);
      const r = K.sendDeal(d); if (r.waits) pass(r.waits);
      return { who, r };
    };
    const { who, r } = lend();
    const l = dealsNow().lent[0];
    ok(r.ok && !!l && l.borrower === who && l.rate < 0.3, `${nm(who)} takes our money at ${((l?.rate ?? 0) * 100).toFixed(1)}%, not at 30%`);
    const c0 = cash(); useAiTreasury.setState((s) => ({ money: { ...s.money, [who]: { ...s.money[who], m: 5e10 } } }));
    setDeals({ lent: [{ ...l, rate: 0.02 }] }); pass(4);
    ok(cash() > c0 && dealsNow().lent[0].owed < l.owed && dealsNow().turnIn > 0, `four turns bring ${((cash() - c0) / 1e6).toFixed(1)}M back`);
    const stop = () => setDeals({ lent: dealsNow().lent.map((x) => ({ ...x, stopped: true as const })) });
    stop(); const owed = dealsNow().lent[0].owed;
    ok(L.easeLent(dealsNow().lent[0].id).ok && dealsNow().lent[0].owed < owed && !dealsNow().lent[0].stopped, 'new terms: less owed, paid again');
    const g = D().opinionOf(who, 'USA'), tr = trustOf(who, 'USA');
    ok(L.forgiveLent(dealsNow().lent[0].id).ok && !dealsNow().lent.length && D().opinionOf(who, 'USA') >= g && trustOf(who, 'USA') >= tr, `forgiven: regard ${g.toFixed(1)} to ${D().opinionOf(who, 'USA').toFixed(1)}`);
    const two = lend(); stop();
    ok(L.punishLent(dealsNow().lent[0].id).ok && (D().sanctions[dirKey('USA', two.who)] ?? []).length > 0 && D().hasCasusBelli('USA', two.who), 'or made to pay: sanctions and a reason for war');
    // a shaky one does stop, in time
    let stopped = 0; for (let k = 0; k < 400; k++) if (unit('stops', `L${k}`, 1) < stopChance(0.14) / TURNS_A_YEAR) stopped++;
    ok(stopped <= 12, `a shaky borrower stops rarely in any one turn (${stopped} in 400)`);
  });

  run('deals: units ordered are built, arrive at the right base when we were told, and cannot be sold on for profit', () => {
    freshCampaign('IND'); rich(2e12);
    let found: { them: string; code: string } | undefined;
    for (const n of powers()) { near(n, 'IND', 75, 90); const t = K.thingsWith(n, 'them').find((x) => x.item.kind === 'units' && domainOfType(modelByCode.get(x.item.code)!.type) === 'land' && !fillOf(x.item.code, 1, caseOf(n) as never).used); if (t && t.item.kind === 'units') { const c = caseOf(n) as never; if (!fillOf(t.item.code, 1, c).used) { found = { them: n, code: t.item.code }; break; } } }
    ok(!!found, `somebody will build us a brigade: ${found ? `${nm(found.them)}, ${modelByCode.get(found.code)!.name}` : 'nobody'}`);
    if (!found) return;
    const { them, code } = found, x = modelByCode.get(code)!;
    { const s = useUnitStore.getState(), was = s.installations; useUnitStore.setState({ installations: was.filter((n) => !(n.nation === 'IND' && n.kind === 'ACADEMY')) }); const full = K.quoteDeal(deal(them, [{ kind: 'money', amount: 9e10 }], [{ kind: 'units', code, count: 1 }])); ok(!full.ok && /with room for it/.test(full.says), `with no base for it we are told before we sign: ${full.says}`); useUnitStore.setState({ installations: was }); }
    const d = K.namePrice(deal(them, [], [{ kind: 'units', code, count: 1 }]))!;
    const paid = (d.give.find((i) => i.kind === 'money') as { amount: number }).amount, own = handlerOf({ kind: 'units', code, count: 1 }).worth({ kind: 'units', code, count: 1 }, 'us', caseOf(them) as never, 1, 0);
    ok(own < paid, `it costs ${(paid / 1e9).toFixed(2)}B, and nobody would give us more than ${(own / 1e9).toFixed(2)}B for it`);
    const says = K.dealWords(d).get, first = Number(/in (\d+) turns/.exec(says)![1]);
    const r = K.sendDeal(d); if (r.waits) pass(r.waits);
    const n0 = useUnitStore.getState().units.length;
    ok(r.ok && dealsNow().orders.length === 1 && dealsNow().promises.some((p) => p.kind === 'endUse'), `ordered: ${says}`);
    // the seller has what it needs to build
    pass(first - 1, () => STOCK_IDS.forEach((s) => stock(them, s, 1e5)));
    ok(useUnitStore.getState().units.length === n0, `nothing yet a turn before (${first} turns)`);
    pass(1);
    const u = useUnitStore.getState().units.find((q) => dealsNow().bound.includes(q.id));
    ok(!!u && u.nation === 'IND' && u.type === x.type && !dealsNow().orders.length, `and on the turn we were told, it is ours (${useNotificationStore.getState().log[0]?.headline})`);
    ok(useUnitStore.getState().installations.some((i) => i.nation === 'IND' && i.province === u!.location && i.kind === RAISED_AT[domainOfType(x.type)]), 'at a base of its own kind');
    useUnitStore.getState().tickUnits(hours());
    const idle = useUnitStore.getState().units.filter((q) => q.nation === 'IND' && q.type === x.type && (q.model ?? PLAIN[q.type]) === code && isActive(q) && !q.order && !q.carrier && q.strength > 0.6).length;
    ok(/only|no idle/.test(handlerOf({ kind: 'units', code, count: idle }).block?.({ kind: 'units', code, count: idle }, 'us', caseOf(them) as never) ?? ''), 'what we promised to keep is not ours to sell');
    // ours sold: their army grows by what ours loses
    { const mineOf = (n: string) => K.thingsWith(n, 'us').find((t) => t.item.kind === 'units' && domainOfType(modelByCode.get(t.item.code)!.type) === 'land')?.item as Extract<DealItem, { kind: 'units' }>, buyer = powers().find((n) => n !== them && !isRival(n, 'IND') && (near(n, 'IND', 75, 90), !!mineOf(n)) && !K.quoteDeal(K.namePrice(deal(n, [mineOf(n)], [])) ?? deal(n, [], [])).waits)!; const it = mineOf(buyer); useUnitStore.getState().ensureOrbat(buyer); const [a0, b0] = [forcesOf('IND').land, forcesOf(buyer).land]; const s = K.sendDeal(K.namePrice(deal(buyer, [it], []))!); pass(1); useUnitStore.getState().tickUnits(hours()); ok(s.ok && forcesOf('IND').land < a0 && forcesOf(buyer).land > b0, `a brigade sold to ${nm(buyer)}: our land power ${a0.toFixed(1)} to ${forcesOf('IND').land.toFixed(1)}, theirs ${b0.toFixed(1)} to ${forcesOf(buyer).land.toFixed(1)}`); }
    // we turn it on a friend of theirs
    const friend = powers().find((n) => n !== them && D().opinionOf(them, n) >= 30 && !warsOf(n).length);
    if (friend) { const t0 = trustOf(them, 'IND'); D().aiAct('IND', friend, 'declare_war', 'test'); pass(1); ok(trustOf(them, 'IND') < t0 - HONOUR.promise.trust / 2 && said(/We broke our word/), `war on ${nm(friend)} breaks the promise: trust ${t0.toFixed(0)} to ${trustOf(them, 'IND').toFixed(0)}`); }
    void ORDER;
  });

  run('deals: knowledge is bought, learned, not passed on; a design under licence can be built; joint work is shared; a theft may fail', () => {
    freshCampaign('IND'); rich(2e12);
    const them = powers()[0], other = powers()[1];
    near(them, 'IND', 75, 90); near(other, 'IND', 75, 90);
    const t = TECHS.find((x) => !x.needs.length && x.year <= 2026)!;
    useResearchStore.setState((s) => ({ done: { ...s.done, [them]: [t.id], IND: [], [other]: [] } }));
    const d = K.namePrice(deal(them, [], [{ kind: 'tech', tech: t.id }]))!, paid = (d.give.find((i) => i.kind === 'money') as { amount: number }).amount;
    ok(paid < t.cost * TECH.point && paid > t.cost * TECH.point * C.techLeast, `${t.name} costs ${(paid / 1e9).toFixed(2)}B: less than finding it out (${((t.cost * TECH.point) / 1e9).toFixed(1)}B), not a gift`);
    const r = K.sendDeal(d); if (r.waits) pass(r.waits);
    ok(r.ok && !knows('IND', t.id) && dealsNow().learning.length === 1, 'bought, it still has to be learned');
    const wait = Math.ceil((dealsNow().learning[0].ready - hours()) / (TURN_DAYS * 24));
    ok(wait >= TECH.turns[0] - 1 && wait <= TECH.turns[1], `${wait} turns of it`);
    pass(wait); ok(knows('IND', t.id), 'then we know it');
    const on = K.quoteDeal(deal(other, [{ kind: 'tech', tech: t.id }], [{ kind: 'money', amount: 1e6 }]));
    ok(!on.ok && /may not pass it on/.test(on.says), `and may not sell it on: ${on.says}`);
    // a design
    let lic: { n: string; code: string } | undefined;
    for (const n of powers()) { near(n, 'IND', 80, 95); const q = K.thingsWith(n, 'them').find((x) => x.item.kind === 'design'); if (q && q.item.kind === 'design') { lic = { n, code: q.item.code }; break; } }
    ok(!!lic, `a licence to be had: ${lic ? modelByCode.get(lic.code)!.name : 'none'}`);
    if (lic) { const m = modelByCode.get(lic.code)!; ok(!!modelWhyNot('IND', m), 'we cannot build it'); const l = K.sendDeal(K.namePrice(deal(lic.n, [], [{ kind: 'design', code: lic.code }]))!); if (l.waits) pass(l.waits); pass(TECH.designTurns + 1); ok(!modelWhyNot('IND', m), `and ${TECH.designTurns} turns later we can (${modelWhyNot('IND', m) ?? 'yes'})`); }
    // joint work
    const j = TECHS.find((x) => x.id !== t.id && x.needs.every((n) => knows('IND', n) && knows(them, n)) && x.year <= 2026 && !knows(them, x.id))!;
    const jd = K.quoteDeal(deal(them, [], [{ kind: 'joint', tech: j.id }])), go = jd.ok ? deal(them, [], [{ kind: 'joint', tech: j.id }]) : jd.counters[0]?.deal;
    ok(!!go && K.sendDeal(go).ok && useResearchStore.getState().current.IND?.id === j.id && useResearchStore.getState().current[them]?.id === j.id, `both work on ${j.name.toLowerCase()}`);
    pass(6);
    if (!dealsNow().joint.length) ok(false, 'joint work goes on'); else { useResearchStore.setState((s) => ({ done: { ...s.done, [them]: [...s.done[them], j.id] } })); pass(1); ok(knows('IND', j.id) && !dealsNow().joint.length, 'and what one finds, both have'); }
    // theft
    useResearchStore.setState((s) => ({ done: { ...s.done, [other]: [...(s.done[them] ?? []), ...TECHS.filter((x) => x.year <= 2026 && x.needs.every((n) => knows('IND', n))).map((x) => x.id)] } }));
    const p = useCovertStore.getState().preview('THEFT', other);
    ok(p.ok, `our service can go after ${nm(other)}'s secrets (${p.reason ?? `${Math.round(p.reach * 100)}% reach`})`);
    let won = 0; for (let k = 0; k < 60; k++) { const h = hours() + 168; useCovertStore.setState({ ops: [{ id: `T${k}`, kind: 'THEFT', actor: 'IND', target: other, since: 0, until: h, reach: 0.8, evidence: 0, sight: 0, sightAt: 0 }] }); setDeals({ learning: [] }); pass(1); if (dealsNow().learning.some((x) => x.stolen)) won++; }
    { const t0 = trustOf(other, 'IND'); useCovertStore.setState({ ops: [{ id: 'TX', kind: 'THEFT', actor: 'IND', target: other, since: 0, until: hours() + 900, reach: 0.8, evidence: 1, sight: 1, sightAt: 0, exposedAt: hours() + 100 }] }); pass(1); ok(trustOf(other, 'IND') < t0 - 5, `caught at it: trust ${t0.toFixed(0)} to ${trustOf(other, 'IND').toFixed(0)}`); }
    ok(won > 20 && won < 48, `sixty tries at good reach: ${won} come back with something`);
  });

  run('deals: a treaty, a vote and a stand can be part of the price, and a promise broken costs', () => {
    freshCampaign('IND'); rich(2e12);
    const them = powers().find((n) => { near(n, 'IND', 45, 70); const c = caseOf(n); return typeof c !== 'string' && !(D().treaties[pairKey(n, 'IND')] ?? []).includes('TRADE') && !handlerOf({ kind: 'treaty', treaty: 'TRADE' }).block?.({ kind: 'treaty', treaty: 'TRADE' }, 'them', c); })!;
    const q = K.quoteDeal(deal(them, [], [{ kind: 'treaty', treaty: 'TRADE' }])), d = q.ok ? deal(them, [], [{ kind: 'treaty', treaty: 'TRADE' }]) : q.counters[0].deal;
    const r = K.sendDeal(d); if (r.waits) pass(r.waits);
    ok((D().treaties[pairKey(them, 'IND')] ?? []).includes('TRADE'), `${nm(them)} signs a trade treaty (${q.says})`);
    const foe = [...useWorldStore.getState().nations.keys()].find((n) => n !== 'IND' && n !== them && !D().wars[pairKey(n, 'IND')] && D().opinionOf(them, n) < -12 && D().opinionOf('IND', n) < 25);
    if (foe) {
      const s = K.sendDeal(deal(them, [{ kind: 'stand', against: foe }], [{ kind: 'money', amount: 1e6 }])); if (s.waits) pass(s.waits);
      ok(s.ok && (D().sanctions[dirKey('IND', foe)] ?? []).includes('SANCTIONS'), `our sanctions on ${nm(foe)} for their money (${s.reason ?? 'signed'})`);
      const t0 = trustOf(them, 'IND'); useDiplomacyStore.setState((x) => ({ sanctions: { ...x.sanctions, [dirKey('IND', foe)]: [] }, rev: x.rev + 1 })); pass(1);
      ok(trustOf(them, 'IND') < t0 - 5 && !dealsNow().promises.length, `lifted early, trust falls ${t0.toFixed(0)} to ${trustOf(them, 'IND').toFixed(0)}`);
    } else ok(false, 'somebody they dislike');
    // a vote
    let res: string | undefined;
    play(1.2, () => { res ??= useOrgStore.getState().open.find((x) => ballotOf(x.id, 'IND')?.member && !ballotOf(x.id, 'IND')?.cast)?.id; });
    if (res && useOrgStore.getState().open.some((x) => x.id === res)) {
      const n = powers().find((p) => { const b = ballotOf(res!, p, true); return b?.member && Math.abs(b.score) > 5; });
      if (n) { near(n, 'IND', 45, 70); const v = ballotOf(res, n, true)!.score > 0 ? 'YES' as const : 'NO' as const; const s = K.sendDeal(deal(n, [{ kind: 'vote', resolution: res, vote: v }], [{ kind: 'money', amount: 1e6 }])); ok(s.ok, `our vote is worth something to ${nm(n)} (${s.reason ?? 'signed'})`); }
    }
    { let asked = 0, poor = '', silly = '';
      for (const n of powers()) {
        near(n, 'IND', 60, 80);
        const l = K.thingsWith(n, 'them').find((x) => x.item.kind === 'loan')?.item, gun = K.thingsWith(n, 'them').find((x) => x.item.kind === 'units')?.item;
        if (!l || l.kind !== 'loan') continue;
        const a = K.quoteDeal(deal(n, [], [l]));
        if (a.gap > 0) poor ||= `${n}: ${a.says}`; else if (a.ok) asked++;
        if (gun) for (const x of K.quoteDeal(deal(n, [], [l, gun])).counters) if (/interest/.test(x.says)) silly ||= x.says;
      }
      ok(asked > 3 && !poor, `the loan put on the table is at a rate they sign (${asked} countries)${poor}`);
      ok(!silly, `nobody hides the price of a gun in the interest of a loan${silly}`); }
    plain(K.thingsWith(them, 'them').concat(K.thingsWith(them, 'us')).map((x) => x.text), 'everything that can be put in a deal');
    plain(K.verbsWith(them).verbs.flatMap((v) => [v.label, v.why]), 'the country card');
  });

  const seller2 = () => powers().find((n) => !tradeFacts(n)!.link.blocked && tradeFacts(n)!.spare('them', 'FOOD', true) >= 10)!;
  run('deals: a great deal goes home first, a broken one costs trust and name, a mean offer insults the proud', () => {
    freshCampaign('IND'); rich(9e12);
    let big: Deal | undefined, them = '';
    for (const n of powers()) { near(n, 'IND', 80, 95); const l = K.loanOffers().find((x) => x.lender === n); if (l && K.quoteDeal(l.deal).waits) { big = l.deal; them = n; break; } }
    ok(!!big, `a loan large for ${nm(them)} must be asked about at home`);
    if (big) {
      const c0 = cash(), r = K.sendDeal(big);
      ok(r.ok && !!r.waits && cash() === c0 && dealsNow().pending.length === 1, `${r.waits} turns, and nothing moves until then`);
      ok(!K.sendDeal(big).ok, 'one question at a time'); pass(r.waits!);
      ok(cash() > c0 && !dealsNow().pending.length && said(/says yes/), 'then they say yes and it is done');
    }
    const seller = powers().find((n) => n !== them && !tradeFacts(n)!.link.blocked && tradeFacts(n)!.spare('them', 'FOOD', true) >= 10)!;
    near(seller, 'IND', 45, 70); deals(); useMarket.setState({ contracts: [] }); // (without the deals a campaign opens with)
    ok(K.sendDeal(K.goodsTerms(seller, 'FOOD', 5, true, 13)!).ok && deals().length === 1, `food from ${nm(seller)} for 13 turns`);
    const t0 = trustOf(seller, 'IND'); cancelDeal(deals()[0].id);
    ok(trustOf(seller, 'IND') < t0 - 5, `ended at once: trust ${t0.toFixed(0)} to ${trustOf(seller, 'IND').toFixed(0)}`);
    // no way round: the same thing twice, money now for goods some day, and keeping what was paid ahead
    freshCampaign('BRA'); useSimStore.setState({ gameHours: 169 }); tickStockpiles(169); rich(5e11); deals(); useMarket.setState({ contracts: [] });
    near(seller2(), 'BRA', 45, 70);
    const s2 = seller2(), cut = tradeFacts(s2)!.spare('them', 'FOOD', true), one: DealItem = { kind: 'goods', res: 'FOOD', units: Math.floor(cut * 0.5), each: true };
    ok(!K.quoteDeal(deal(s2, [{ kind: 'money', amount: 9e10, each: true }], [one, one], 13)).ok, 'the same goods on two lines are one amount');
    const b2 = powers().find((n) => tradeFacts(n)!.need('FOOD') >= 40 && tradeFacts(n)!.spare('us', 'FOOD', true) >= 40 && !tradeFacts(n)!.link.blocked)!;
    near(b2, 'BRA', 55, 90);
    const flow = (turns: number) => { const f = K.namePrice(deal(b2, [{ kind: 'goods', res: 'FOOD', units: 20, each: true }], [], turns))!.get[0] as { amount: number }; return f.amount * turns; };
    const now = (() => { let lo = 0, hi = flow(26); for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (K.quoteDeal(deal(b2, [{ kind: 'goods', res: 'FOOD', units: 20, each: true }], [{ kind: 'money', amount: m }], 26)).ok) lo = m; else hi = m; } return lo; })();
    ok(now > 0 && now < flow(26), `all the money today is less than the same money by the turn (${(now / 1e6).toFixed(0)}M against ${(flow(26) / 1e6).toFixed(0)}M)`);
    const c0 = cash(), up = K.sendDeal(deal(b2, [{ kind: 'goods', res: 'FOOD', units: 20, each: true }], [{ kind: 'money', amount: now }], 26)); if (up.waits) pass(up.waits);
    const got = cash() - c0; cancelDeal(deals()[0].id);
    ok(got > 0 && cash() <= c0 + 1, `paid ${(got / 1e6).toFixed(0)}M ahead, and ending it at once gives it all back`);
    freshCampaign('IND'); rich(9e12); near(seller, 'IND', 45, 70);
    head(seller, (s) => s.ambition > HONOUR.insult.proud); near(seller, 'IND', 45, 70); const g0 = D().opinionOf(seller, 'IND');
    const mean = K.sendDeal(deal(seller, [{ kind: 'money', amount: 1e6 }], [{ kind: 'goods', res: 'FOOD', units: 100 }]));
    ok(!mean.ok && /insult/.test(mean.reason ?? '') && D().opinionOf(seller, 'IND') < g0, `a proud leader takes a mean offer badly: ${mean.reason}`);
  });

  run('deals: others make us offers through the same scales, and it all reloads the same', () => {
    begin('BRA'); rich(5e11);
    powers().forEach((n, k) => near(n, 'BRA', k % 2 ? 60 : 25));
    let seen = 0, most = 0, bad = ''; const words: string[] = [], ids = new Set<string>();
    pass(40, () => { const l = K.offers(); most = Math.max(most, l.length); let fresh = 0; for (const o of l) if (!ids.has(o.id)) { ids.add(o.id); fresh++; seen++; words.push(o.says); if (!o.favour && !o.terms && !K.quoteDeal(o.deal).ok) bad ||= `${o.says} (${K.quoteDeal(o.deal).says})`; } if (fresh > 2) bad ||= `${fresh} at once`; });
    ok(seen >= 5 && most <= OFFER.atMost && !bad, `${seen} offers in forty turns, at most ${most} waiting, each one they would sign${bad ? `: ${bad}` : ''}`);
    ok(new Set(words.map((w) => w.replace(/^.*? (offers|asks|is|would)\b.*$/, '$1'))).size >= 1, words.slice(0, 5).join(' / '));
    plain(words, 'offers');
    const idea = K.dealIdea(); ok(!idea || K.quoteDeal(idea.deal).ok, `our advisor: ${idea?.says ?? 'nothing now'}`); plain([idea?.says], 'the advisor');
    const o = K.offers()[0];
    if (o) { const r = K.answerOffer(o.id, true); ok(r.ok || !!r.reason, `taking one: ${r.ok ? 'signed' : r.reason}`); }
    // reload
    const d = deal(powers()[1], [{ kind: 'money', amount: 3e8 }], [{ kind: 'goods', res: 'FOOD', units: 6 }]);
    const saved = JSON.stringify(dealsNow()), look = () => JSON.stringify([K.quoteDeal(d), dealsNow()]), before = look();
    resetDeals(); ok(!dealsNow().offers.length && !dealsNow().seq, 'a new campaign starts clean');
    useDeals.setState(JSON.parse(saved)); ok(look() === before, 'and a saved one reads the same');
    const again = () => { begin('BRA'); rich(5e11); powers().forEach((n, k) => near(n, 'BRA', k % 2 ? 60 : 25)); pass(20); return JSON.stringify([dealsNow().offers, dealsNow().seq]); };
    ok(again() === again(), 'the same campaign makes the same offers');
    void aiMoney;
  });
}
