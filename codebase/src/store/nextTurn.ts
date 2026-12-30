/**
 * What the next turn should do to the treasury, line by line: the budget as it stands this minute, and everything already agreed that pays or costs money within
 * the week (deals, standing purchases, plants, arms handed over, rents, loans, instalments). Each part is asked of the store that will charge it, so an order given
 * now changes the figure now. It reads everything and changes nothing.
 */
import { MONEY, type MoneyCause } from '@/config/notices';
import { TURN_DAYS } from '@/config/stockpiles';
import { YEAR_HOURS } from '@/config/economy';
import { nextArmsMoney } from '@/store/armsOrders';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { nextPowerMoney } from '@/store/powerLines';
import { nextRents } from '@/store/leases';
import { nextLent } from '@/store/loans';
import { homeless } from '@/sim/homeless';
import { nextStakes } from '@/store/overseas';
import { nextTurnHas } from '@/sim/worksChannel';
import { nextBills } from '@/store/works';
import { useSimStore } from '@/store/simStore';
import { nextTribute } from '@/store/statecraft';
import { nextGoodsMoney, useMarket } from '@/store/stockTrade';
import { imfTrancheSize, imfTranchesDue } from '@/sim/finance';

const TURN_H = TURN_DAYS * 24, TURNS = YEAR_HOURS / TURN_H;
export interface NextLine { label: string; amount: number; /** Part of the yearly budget; the rest is paid beside it. */ budget?: true }
export interface NextMoney { total: number; /** Things that will pause, because they cannot be paid whole. */ stops: number; /** Borrowed each turn to cover the gap. */ bonds: number; lines: NextLine[] }

/** Instalments of a peace that fall due before `until`: what we are paid, less what we pay. */
function instalments(me: string, until: number): number {
  let n = 0;
  for (const t of Object.values(useDiplomacyStore.getState().peace)) {
    const s = t.schedule;
    if (!s || s.paid >= s.of || s.nextAt > until) continue;
    if (s.payee === me) n += s.each; else if (s.payer === me) n -= s.each;
  }
  return n;
}
/** The next part of the rescue loan, if it is due. */
function rescuePart(until: number): number {
  const imf = useEconomyStore.getState().finance.imf;
  return imf?.active ? Math.max(0, imfTranchesDue(imf, until) - imf.released) * imfTrancheSize(imf) : 0;
}
/** The same without what is built and made: that is paid out of what this leaves. */
const beside = (): number => { const all = running().lines; return useSimStore.getState().treasury + all.reduce((n, l) => n + (l.label === MONEY.goods ? 0 : l.amount), 0); };
function running(): { bonds: number; lines: NextLine[] } {
  const { ledger, financing } = useEconomyStore.getState(), me = playerActor();
  if (!ledger || !me) return { bonds: 0, lines: [] };
  const now = useSimStore.getState().gameHours, until = (Math.floor(now / TURN_H + 1e-6) + 1) * TURN_H;
  const steady = financing?.treasuryDriftPerYear ?? ledger.balance, income = ledger.revenue.total, bonds = financing?.bondIssuancePerYear ?? 0;
  const by = (k: MoneyCause, amount: number): NextLine => ({ label: MONEY[k], amount });
  const all: NextLine[] = [
    { label: 'Taxes, trade and royalties', amount: income / TURNS, budget: true },
    { label: 'Running the country and its debts', amount: (steady - income - bonds) / TURNS, budget: true },
    { label: 'Bonds sold', amount: bonds / TURNS, budget: true },
    by('arms', nextArmsMoney()),
    by('power', nextPowerMoney()),
    by('bases', nextRents(me)),
    by('invest', nextStakes(me, now, until)),
    by('peace', instalments(me, until) + nextTribute(me)),
    by('loans', nextLent() + rescuePart(until)),
    { label: 'Camps and settlements', amount: -homeless.bill(me) },
  ];
  // the deals are settled with what the rest of the week leaves
  all.splice(3, 0, by('goods', nextGoodsMoney(useSimStore.getState().treasury + all.reduce((n, l) => n + l.amount, 0)).sum));
  return { bonds: bonds / TURNS, lines: all.filter((l) => Math.abs(l.amount) >= 1) };
}
nextTurnHas.money = () => useSimStore.getState().treasury + running().lines.reduce((n, l) => n + l.amount, 0);

nextTurnHas.waiting = () => { const c = useMarket.getState().contracts; return c.some((x) => (x.give.money ?? 0) > 0) ? nextGoodsMoney(beside()).waiting : NONE; };
const NONE: ReadonlySet<string> = new Set();

export function nextTurnMoney(): NextMoney {
  const { bonds, lines } = running(), bills = nextBills();
  for (const [k, v] of Object.entries(bills.money) as [MoneyCause, number][]) if (v >= 1) lines.push({ label: MONEY[k], amount: -v });
  return { total: lines.reduce((n, l) => n + l.amount, 0), stops: bills.stops, bonds, lines };
}
