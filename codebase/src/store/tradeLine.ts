/** The turn's trade in one line: "Sold 214 oil for $455M · bought 80 food for $28M · deal with Iran ended: …". */
import type { TradeReport } from '@/store/stockTrade';
import { useWorldStore } from '@/store/worldStore';
import { STOCKS, type StockId } from '@/config/stockpiles';
import { money } from '@/lib/format';

const nameOf = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const goods = (id: StockId) => STOCKS[id].label.toLowerCase();
const count = (n: number) => Math.floor(n + 1e-6).toLocaleString('en-US');

function byResource(rows: { res: StockId; units: number; money: number }[], verb: string): string[] {
  const sum = new Map<StockId, { units: number; money: number }>();
  for (const r of rows) {
    const s = sum.get(r.res) ?? { units: 0, money: 0 };
    sum.set(r.res, { units: s.units + r.units, money: s.money + r.money });
  }
  return [...sum].filter(([, s]) => s.units >= 1).sort((a, b) => b[1].money - a[1].money).map(([res, s]) => `${verb} ${count(s.units)} ${goods(res)} for ${money(s.money)}`);
}

export function reportLine(r: TradeReport): string | null {
  const ended = r.ended.map((e) => `deal with ${nameOf(e.partner)} ended: ${e.why}`);
  const sold = byResource(r.sold, 'sold'), bought = byResource(r.bought, 'bought');
  const rest = Math.max(0, sold.length - 2) + Math.max(0, bought.length - 2) + Math.max(0, ended.length - 2);
  const parts = [...sold.slice(0, 2), ...bought.slice(0, 2), ...ended.slice(0, 2), ...(rest ? [`${rest} more`] : [])];
  if (!parts.length) return null;
  const line = parts.join(' · ');
  return line[0].toUpperCase() + line.slice(1);
}
