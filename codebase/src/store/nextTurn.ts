/**
 * What the next turn should do to the treasury, line by line: the budget as it stands this minute, and everything already agreed that pays or costs money within
 * the week (deals, standing purchases, plants, arms handed over, rents, loans, instalments). Each part is asked of the store that will charge it, so an order given
 * now changes the figure now. It reads everything and changes nothing.
 */
import { MONEY, type MoneyCause } from '@/config/notices';
import { TURN_DAYS } from '@/config/stockpiles';
import { useAccount } from '@/store/accountState';
import { nextArmsMoney } from '@/store/armsOrders';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { nextRents } from '@/store/leases';
import { nextLent } from '@/store/loans';
import { useNuclearStore } from '@/store/nuclearStore';
import { NUCLEAR } from '@/config/nuclear';
import { atomPace } from '@/store/atom';
import { nextStakes } from '@/store/overseas';
import { nextPlantMoney } from '@/store/plants';
import { useSimStore } from '@/store/simStore';
import { nextTribute } from '@/store/statecraft';
import { nextGoodsMoney } from '@/store/stockTrade';
import { imfTrancheSize, imfTranchesDue } from '@/sim/finance';

const TURN_H = TURN_DAYS * 24, TURNS = 52;
export interface NextLine { label: string; amount: number; /** Part of the yearly budget; the rest is paid beside it. */ budget?: true }
export interface NextMoney { total: number; /** Borrowed each turn to cover the gap. */ bonds: number; lines: NextLine[] }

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
function bombs(me: string): number {
  const p = useNuclearStore.getState().programmes[me];
  if (p && !p.halted && p.stage === 5) return ((NUCLEAR.arsenalGrowthPerYear * TURN_DAYS) / 360) * atomPace(me, 5) * NUCLEAR.warhead.cost;
  return p && !p.halted && p.stage <= 4 ? (useNuclearStore.getState().costPerYear(me) * TURN_DAYS) / 360 : 0;
}

export function nextTurnMoney(): NextMoney {
  const { ledger, financing } = useEconomyStore.getState(), me = playerActor();
  if (!ledger || !me) return { total: 0, bonds: 0, lines: [] };
  const now = useSimStore.getState().gameHours, until = (Math.floor(now / TURN_H + 1e-6) + 1) * TURN_H;
  const steady = financing?.treasuryDriftPerYear ?? ledger.balance, income = ledger.revenue.total, bonds = financing?.bondIssuancePerYear ?? 0;
  const last = useAccount.getState().records[0]?.money ?? [];
  const by = (k: MoneyCause, amount: number): NextLine => ({ label: MONEY[k], amount });
  const all: NextLine[] = [
    { label: 'Taxes, trade and royalties', amount: income / TURNS, budget: true },
    { label: 'Running the country and its debts', amount: (steady - income - bonds) / TURNS, budget: true },
    { label: 'Bonds sold to cover the gap', amount: bonds / TURNS, budget: true },
    by('goods', nextGoodsMoney()),
    by('plants', -nextPlantMoney(me)),
    by('arms', nextArmsMoney()),
    by('bases', nextRents(me)),
    by('invest', nextStakes(me, now, until)),
    by('peace', instalments(me, until) + nextTribute(me)),
    by('loans', nextLent() + rescuePart(until)),
    by('nuclear', -bombs(me)),
    // what the ministers of the regions spend is up to them: as much as last turn
    ...last.filter((l) => l.label === MONEY.regions),
  ];
  const lines = all.filter((l) => Math.abs(l.amount) >= 1);
  return { total: lines.reduce((n, l) => n + l.amount, 0), bonds: bonds / TURNS, lines };
}
