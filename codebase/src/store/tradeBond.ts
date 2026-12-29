/** Trade makes friends (docs/SPEC_CLEAR_PLAY.md 9b): every turn goods change hands both sides like each other a little more, by what it means to each, and double for what one of them lacks. It has a limit of its own and fades once the trade stops. */
import { TRADE_BOND } from '@/config/quarrel';
import type { StockId } from '@/config/stockpiles';
import { STOCKS } from '@/config/stockpiles';
import { getNationStat } from '@/features/menu/nationStats';
import { YEAR_HOURS } from '@/config/economy';
import { addOpinionTerm } from '@/sim/fearChannel';
import { dirKey, pairKey } from '@/sim/diplomacy';
import { playerActor } from '@/store/diplomacyStore';
import { useQuarrels, type Bond } from '@/store/quarrelState';
import { useSimStore } from '@/store/simStore';

const hours = () => useSimStore.getState().gameHours;
/** What was traded since the last turn: seller, buyer, dollars, the good, and whether the buyer lacks it. Kept until the turn is reckoned. */
let flows = new Map<string, { a: string; b: string; money: number; lack: number; good: string; most: number }>();
export function noteTrade(seller: string, buyer: string, money: number, good: string, lacks: boolean): void {
  if (!(money > 0) || seller === buyer) return;
  const k = dirKey(seller, buyer), f = flows.get(k);
  if (!f) flows.set(k, { a: seller, b: buyer, money, lack: lacks ? money : 0, good, most: money });
  else { f.money += money; if (lacks) f.lack += money; if (money > f.most) { f.most = money; f.good = good; } }
}
export const dropFlows = (): void => { flows = new Map(); };
const fade = (x: Bond, h: number): number => x.v * TRADE_BOND.yearly ** (Math.max(0, h - x.at) / YEAR_HOURS);
/** Warmth `a` feels for `b` from their trade. */
export const tradeWarmth = (a: string, b: string): number => { const x = useQuarrels.getState().bonds[dirKey(a, b)]; return x ? fade(x, hours()) : 0; };
/** Turns in a row goods or a trade agreement have run between them. */
export const tradedFor = (a: string, b: string): number => useQuarrels.getState().trades[pairKey(a, b)]?.turns ?? 0;
const turnOutput = (n: string): number => Math.max(1e6, (getNationStat(n)?.gdp ?? 0) / 52);
/** Once a turn. `agreed`: every pair with a trade agreement in force, whose trade runs whether or not a depot moved. */
export function tradeBondTurn(turn: number, agreed: readonly string[]): void {
  const h = hours(), s = useQuarrels.getState(), bonds = { ...s.bonds }, trades = { ...s.trades }, on = new Set(agreed), us = playerActor();
  for (const f of flows.values()) {
    on.add(pairKey(f.a, f.b));
    for (const [who, whom, sells] of [[f.a, f.b, true], [f.b, f.a, false]] as const) {
      const share = f.money / turnOutput(who); if (share < TRADE_BOND.least / 100) continue;
      const k = dirKey(who, whom), was = bonds[k], add = TRADE_BOND.turn * Math.sqrt(Math.min(1, share)) * (sells ? 1 : 1 + (TRADE_BOND.lack - 1) * (f.lack / f.money));
      bonds[k] = { v: Math.round(100 * Math.min(TRADE_BOND.most, (was ? fade(was, h) : 0) + add)) / 100, at: h, ...(f.a === us || f.b === us ? { good: f.good, ...(sells ? { sells: true as const } : {}) } : {}) };
    }
  }
  // (what has faded is put away once a month: there are thousands of them)
  if (turn % 4 === 0) for (const [k, b] of Object.entries(bonds)) if (b.at < h && fade(b, h) < 0.2) delete bonds[k];
  for (const k of on) { const t = trades[k]; trades[k] = { turns: t && turn - t.last <= 2 ? t.turns + 1 : 1, last: turn }; }
  for (const [k, t] of Object.entries(trades)) if (turn - t.last > 2) delete trades[k];
  flows = new Map();
  useQuarrels.setState({ bonds, trades });
}
/** "Buys oil from us": what `a` has from trading with `b`, as `b` reads it. */
export function tradeWords(a: string, b: string): string {
  const x = useQuarrels.getState().bonds[dirKey(a, b)]; if (!x) return 'Trade between us';
  const good = STOCKS[x.good as StockId]?.label.toLowerCase() ?? x.good ?? 'goods';
  return x.sells ? `Sells us ${good}` : `Buys ${good} from us`;
}
export const TRADE_TERM = 'Trade between us';
addOpinionTerm((a, b) => tradeWarmth(a, b), TRADE_TERM);
