/** The books behind the turn account (S10): every lump of money that moved since the last account and why, and the accounts of the last turns. Saved with the campaign.
 *  Imports no other store but the clock's: the engine writes here. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { useSimStore } from '@/store/simStore';
import { ACCOUNT, type MoneyCause } from '@/config/notices';
import type { StockId } from '@/config/stockpiles';
import type { StrikeNote } from '@/store/strikeBook';
import type { ReportSection } from '@/types';

export interface TurnRecord {
  turn: number; date: string;
  before: number; after: number;
  /** What moved it, biggest first; it adds up to `after - before`. */
  money: { label: string; amount: number }[];
  sections: ReportSection[];
}
interface State {
  /** The treasury when the last account was closed; null before the first money moves. */
  opened: number | null;
  lumps: Partial<Record<MoneyCause, number>>;
  records: TurnRecord[];
  /** Stock that left or came in one go since the last account, and for what: beside what a turn makes and uses. */
  goods?: Partial<Record<StockId, Record<string, number>>>;
  /** What the last turn changed of the six values in the top bar, and why where it was a lot (store/whyMoved; stocks too). */
  week?: Partial<Record<string, number>>;
  why?: Partial<Record<string, string>>;
  /** The strikes of the last turns, ours and theirs (store/strikeBook). */
  strikes?: StrikeNote[];
}
const fresh = (): State => ({ opened: null, lumps: {}, records: [], goods: {} });
export const useAccount = create<State>()(persist(fresh, { name: 'aetherion-account', version: 1, storage: deferredStorage<State>() }));
export const resetAccount = () => useAccount.setState(fresh(), true);

/** Money left (positive) or came in (negative) in one go. Called before the treasury changes. */
export function noteSpend(amount: number, why: MoneyCause): void {
  if (!amount) return;
  const s = useAccount.getState();
  useAccount.setState({ opened: s.opened ?? useSimStore.getState().treasury, lumps: { ...s.lumps, [why]: (s.lumps[why] ?? 0) - amount } });
}

/** Stock of ours that left (negative) or came (positive) in one go, and what for. */
export function noteGoods(moved: Partial<Record<StockId, number>>, why: string): void {
  const goods = { ...useAccount.getState().goods };
  for (const [id, n] of Object.entries(moved) as [StockId, number][]) if (n) goods[id] = { ...goods[id], [why]: (goods[id]?.[why] ?? 0) + n };
  useAccount.setState({ goods });
}

export const keepRecord = (r: TurnRecord, week?: State['week'], why?: State['why']): void => useAccount.setState((s) => ({ week, why, goods: {}, opened: r.after, lumps: {}, records: [r, ...s.records].slice(0, ACCOUNT.keep) }));
