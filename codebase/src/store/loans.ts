/**
 * Debts after they are signed (S7c, spec 21.4): what is paid each turn, what happens when it is not, and what a creditor may do about it.
 * Who gets a loan and at what rate is the deal desk's; a loan of ours sits in the finance books (economyStore), so its interest is in the ledger.
 */
import { LOAN } from '@/config/dealsDictionary';
import { STOCK_IDS, STOCKS, type Bag } from '@/config/stockpiles';
import { loanPayment, stopChance } from '@/sim/deals';
import { nationLedger } from '@/sim/nationLedger';
import { unit } from '@/sim/people';
import { spendTreasury } from '@/engine/engineSingleton';
import { aiPay } from '@/store/aiTreasury';
import { moveTrust, warm } from '@/store/bonds';
import { hours, me, nm, TURN_H, TURNS_A_YEAR } from '@/store/dealCase';
import { dealsNow, nextId, setDeals, type Lent } from '@/store/dealState';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { useOverseasStore } from '@/store/overseas';
import { baseTitle, endLease } from '@/store/leases';
import { losePrestige } from '@/store/prestige';
import { useSimStore } from '@/store/simStore';
import { news } from '@/store/statecraft';
import { shipNow, tradeFacts } from '@/store/stockTrade';
import { money } from '@/lib/format';

const D = () => useDiplomacyStore.getState();
type Result = { ok: boolean; reason?: string };

/* ---- money we lent ------------------------------------------------------------------------------------------------------------ */

export const paymentOf = (l: Lent) => loanPayment(l.principal, l.owed, l.rate, l.turns, TURNS_A_YEAR);
function lentTurn(h: number): void {
  const turn = Math.floor(h / TURN_H), stops: Lent[] = [];
  let got = 0;
  const lent = dealsNow().lent.flatMap((l): Lent[] => {
    if (l.stopped) return [l];
    const p = paymentOf(l), hostile = tradeFacts(l.borrower)?.link.blocked;
    // a shaky borrower stops one day: the chance is what its rate was paying for
    if (hostile || unit('stops', l.id, turn) < stopChance(l.rate) / TURNS_A_YEAR) { stops.push(l); return [{ ...l, stopped: true }]; }
    if (!aiPay(l.borrower, p.part + p.interest)) {
      const missed = l.missed + 1;
      if (missed >= LOAN.missed.ask) { stops.push(l); return [{ ...l, owed: l.owed + p.interest, missed, stopped: true }]; }
      return [{ ...l, owed: l.owed + p.interest, missed }];
    }
    got += p.part + p.interest;
    const owed = l.owed - p.part;
    if (owed <= 1) { news('INFO', `${nm(l.borrower)} has paid us back`, `The whole ${money(l.principal)}, with interest.`); return []; }
    return [{ ...l, owed, missed: 0 }];
  });
  if (got > 0) spendTreasury(-got, 'loans');
  setDeals({ lent, turnIn: got });
  for (const l of stops) news('HIGH', `${nm(l.borrower)} stops paying us`, `It still owes ${money(l.owed)}. Under Trade, Deals: give it new terms, forgive it, or make it pay in other ways.`);
}
const lentBy = (id: string) => dealsNow().lent.find((l) => l.id === id);
/** New terms: part of the debt is given up, and the rest is paid over longer, at a higher rate. */
export function easeLent(id: string): Result {
  const l = lentBy(id);
  if (!l?.stopped) return { ok: false, reason: 'They are paying: there is nothing to change' };
  const owed = l.owed * LOAN.again.keep;
  setDeals({ lent: dealsNow().lent.map((x) => (x.id === id ? { id: x.id, borrower: x.borrower, principal: owed, owed, rate: x.rate + LOAN.again.rate, turns: Math.ceil(x.turns * LOAN.again.longer), since: hours(), missed: 0 } : x)) });
  warm(l.borrower, me(), LOAN.repaid);
  news('INFO', `New terms for ${nm(l.borrower)}`, `It owes ${money(owed)} now, at ${((l.rate + LOAN.again.rate) * 100).toFixed(1)}% a year.`);
  return { ok: true };
}
/** What forgiving this debt would do for their regard. */
export const thanksFor = (l: Lent): number => Math.min(LOAN.forgive.most, LOAN.forgive.perPercent * 100 * (l.owed / Math.max(1, nationLedger(l.borrower)?.gdp ?? Infinity)));
export function forgiveLent(id: string): Result {
  const l = lentBy(id);
  if (!l) return { ok: false, reason: 'There is no such debt' };
  const v = thanksFor(l);
  setDeals({ lent: dealsNow().lent.filter((x) => x.id !== id) });
  warm(l.borrower, me(), v);
  moveTrust(l.borrower, me(), v * LOAN.forgive.trust);
  news('INFO', `We forgive ${nm(l.borrower)} its debt`, `${money(l.owed)} written off. They will remember it.`);
  return { ok: true };
}
/** Take what goods they can spare, put sanctions on them, and keep the reason for war it gives us. */
export function punishLent(id: string): Result {
  const l = lentBy(id);
  if (!l?.stopped) return { ok: false, reason: 'They are paying: there is nothing to punish' };
  const f = tradeFacts(l.borrower), bag: Bag = {};
  let left = l.owed * LOAN.seize;
  if (f && f.link.arrives > 0) for (const r of STOCK_IDS) { const n = Math.floor(Math.min(f.spare('them', r, false), left / f.price(r))); if (n >= 1) { bag[r] = n; left -= n * f.price(r); } }
  setDeals({ lent: dealsNow().lent.filter((x) => x.id !== id) });
  if (Object.keys(bag).length) shipNow(l.borrower, {}, bag, 0);
  D().aiAct(me(), l.borrower, 'sanctions');
  D().applyDelta(l.borrower, me(), LOAN.punish);
  D().addCasusBelli(me(), l.borrower, 'Unpaid debts', 'unpaidDebt');
  news('HIGH', `We make ${nm(l.borrower)} pay`, `${Object.keys(bag).length ? `We take ${(Object.keys(bag) as (keyof typeof STOCKS)[]).map((r) => `${bag[r]} ${STOCKS[r].label.toLowerCase()}`).join(', ')}` : 'They had nothing we could take'}. Sanctions are on, and we have a reason to go to war.`);
  return { ok: true };
}

/** What those who owe us should pay next turn. */
export const nextLent = (): number => dealsNow().lent.reduce((n, l) => { if (l.stopped || tradeFacts(l.borrower)?.link.blocked) return n; const p = paymentOf(l); return n + p.part + p.interest; }, 0);

/* ---- money we owe ------------------------------------------------------------------------------------------------------------- */

const books = () => useEconomyStore.getState();
function owedTurn(): void {
  const loans = books().finance.loans.filter((l) => l.kind === 'bilateral');
  let owing = { ...dealsNow().owing }, out = 0;
  for (const id of Object.keys(owing)) if (!loans.some((l) => l.id === id)) delete owing[id];
  const broke = books().financing?.mode === 'reserves' && useSimStore.getState().treasury < 0;
  for (const l of loans) {
    const o = owing[l.id] ?? { turns: l.termYears * TURNS_A_YEAR, missed: 0 }, p = loanPayment(l.principal, l.outstanding, l.rate, o.turns, TURNS_A_YEAR), due = p.part + p.interest;
    if (!broke) { out += due; if (o.missed) owing = { ...owing, [l.id]: { ...o, missed: 0, termsAsked: undefined } }; continue; }
    // the week's payment was not there: it is added to what we owe, and they notice
    spendTreasury(-due, 'loans');
    books().changeLoan(l.id, { outstanding: l.outstanding + due });
    const missed = o.missed + 1;
    owing = { ...owing, [l.id]: { ...o, missed } };
    moveTrust(l.lender, me(), -LOAN.missed.trust);
    D().applyDelta(l.lender, me(), -LOAN.missed.regard);
    losePrestige(LOAN.missed.prestige, `missed a payment to ${nm(l.lender)}`);
    if (missed === 1) news('HIGH', `We miss a payment to ${nm(l.lender)}`, `The treasury is empty and nobody else will lend. After ${LOAN.missed.broken} turns like this they call the debt broken.`);
    if (missed >= LOAN.missed.ask && !o.termsAsked) {
      owing = { ...owing, [l.id]: { ...o, missed, termsAsked: true } };
      const id = nextId('O');
      setDeals({ offers: [...dealsNow().offers, { id, partner: l.lender, deal: { partner: l.lender, give: [], get: [], turns: 1 }, turns: 1, expiresIn: LOAN.missed.broken - missed, terms: l.id, says: `${nm(l.lender)} offers new terms on what we owe: ${LOAN.again.longer} times as long to pay, at ${((l.rate + LOAN.again.rate) * 100).toFixed(1)}% a year.` }] });
    }
    if (missed >= LOAN.missed.broken) { setDeals({ owing }); breakLoan(l.id); owing = { ...dealsNow().owing }; }
  }
  setDeals({ owing, turnOut: out });
}
/** We take the creditor's new terms: longer and dearer, and the missed turns are forgotten. */
export function takeTerms(loan: string): Result {
  const l = books().finance.loans.find((x) => x.id === loan), o = dealsNow().owing[loan];
  if (!l || !o) return { ok: false, reason: 'That debt is settled' };
  const turns = Math.ceil(o.turns * LOAN.again.longer);
  books().changeLoan(loan, { principal: l.outstanding, rate: l.rate + LOAN.again.rate, termYears: turns / TURNS_A_YEAR, startedAt: hours() });
  setDeals({ owing: { ...dealsNow().owing, [loan]: { turns, missed: 0, pledge: o.pledge } } });
  return { ok: true };
}
/** We stop paying for good: the finance books take the blow to our name, and the creditor takes what we pledged. */
export function breakLoan(loan: string): Result {
  const l = books().finance.loans.find((x) => x.id === loan), o = dealsNow().owing[loan];
  if (!l) return { ok: false, reason: 'No such loan' };
  const r = books().repudiateLoan(loan);
  if (!r.ok) return r;
  moveTrust(l.lender, me(), -LOAN.missed.trust * LOAN.missed.broken);
  let left = l.outstanding, took = '';
  if (o?.pledge === 'stock') {
    const f = tradeFacts(l.lender), bag: Bag = {};
    if (f && f.link.arrives > 0) for (const s of STOCK_IDS) { const n = Math.floor(Math.min(0.5 * f.spare('us', s, false), left / f.price(s))); if (n >= 1) { bag[s] = n; left -= n * f.price(s); } }
    if (Object.keys(bag).length) { shipNow(l.lender, bag, {}, 0); took = 'goods out of our depots'; }
  } else if (o?.pledge === 'stakes') {
    const go = new Set<string>();
    for (const s of useOverseasStore.getState().stakes) if (s.investor === me() && left > 0) { go.add(s.id); left -= s.amount; }
    if (go.size) { useOverseasStore.setState((s) => ({ stakes: s.stakes.map((x) => (go.has(x.id) ? { ...x, investor: l.lender } : x)) })); took = 'what we owned abroad'; }
  }
  // a creditor with a base of ours on its land takes the ground back (S7b)
  for (const b of useOverseasStore.getState().bases.filter((x) => x.owner === me() && x.host === l.lender)) { endLease(b, 'peace'); took += `${took ? ', and ' : ''}the ground under our ${baseTitle(b)}`; }
  D().aiAct(l.lender, me(), 'sanctions', 'owed money that will not come back');
  if (took) news('HIGH', `${nm(l.lender)} takes what it can for the debt`, `They take ${took}.`);
  const owing = { ...dealsNow().owing };
  delete owing[loan];
  setDeals({ owing, offers: dealsNow().offers.filter((x) => x.terms !== loan) });
  return { ok: true };
}
export function loansTurn(h: number): void { lentTurn(h); owedTurn(); }
