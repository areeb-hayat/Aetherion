/** Trade in resources: pick what we want, pay in money or barter it, once or every turn. All rules live in store/stockpiles. */
import { useState } from 'react';
import { create } from 'zustand';
import { STOCK_IDS, STOCKS, type StockId } from '@/config/stockpiles';
import { stockView, tradeQuote, trade, deals, cancelDeal, type Offer } from '@/store/stockpiles';
import { useWorldStore } from '@/store/worldStore';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { isSovereign } from '@/sim/sovereignty';
import { Button } from '@/ui/kit';
import { Icon } from '@/ui/icons';
import { compact, money } from '@/lib/format';
import { z } from '@/config/tokens';
import { STOCK_ICON, bagWords } from '@/features/hud/BagChips';

export const useTrade = create<{ want: StockId | null }>(() => ({ want: null }));
export const openTrade = (want: StockId) => useTrade.setState((s) => ({ want: s.want === want ? null : want }));

const EVERY_TURNS = 8;
const field = 'w-24 border-th border-th-ink bg-th-panel px-1 font-mono text-th-row tabular-nums';

function Pick({ value, onChange, label }: { value: StockId; onChange: (id: StockId) => void; label: string }) {
  return (
    <span className="flex gap-0.5" role="group" aria-label={label}>
      {STOCK_IDS.map((id) => <button key={id} title={STOCKS[id].label} aria-pressed={id === value} onClick={() => onChange(id)} className={`grid h-7 w-7 place-items-center border-th border-th-ink ${id === value ? 'bg-th-action text-th-onAction' : 'bg-th-header'}`}><Icon name={STOCK_ICON[id]} size={14} /></button>)}
    </span>
  );
}

export function TradePanel() {
  const want = useTrade((s) => s.want);
  const me = useSessionStore((s) => s.playerNation);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const [amount, setAmount] = useState(100);
  const [barter, setBarter] = useState(false);
  const [payWith, setPayWith] = useState<StockId>('FOOD');
  const [price, setPrice] = useState(100);
  const [every, setEvery] = useState(false);
  const [partner, setPartner] = useState('');
  const [msg, setMsg] = useState('');
  if (!want || !me) return null;
  const nations = useWorldStore.getState().nations;
  // who holds the most of it
  const sellers = [...nations.keys()].filter((id) => id !== me && isSovereign(id) && !/disputed/i.test(nations.get(id)!.name))
    .map((id) => ({ id, has: stockView(id).find((r) => r.id === want)?.stock ?? 0 }))
    .sort((a, b) => b.has - a.has || nations.get(a.id)!.name.localeCompare(nations.get(b.id)!.name)).slice(0, 8);
  const who = sellers.some((s) => s.id === partner) ? partner : sellers[0]?.id ?? '';
  const give: Offer = barter ? { bag: { [payWith]: price } } : { money: price * 1e6 };
  const get: Offer = { bag: { [want]: amount } };
  const quote = tradeQuote(who, give, get);
  const mine = deals();
  return (
    <div data-hud data-testid="trade-panel" className="pointer-events-auto absolute left-1/2 top-[7rem] w-[24rem] -translate-x-1/2 space-y-1.5 border-th border-th-ink bg-th-panel p-2 text-th-row text-th-ink shadow-th-card" style={{ zIndex: z.hud }}>
      <div className="flex items-center gap-2"><b className="flex-1">Buy {STOCKS[want].label.toLowerCase()}</b><button aria-label="Close" onClick={() => useTrade.setState({ want: null })}>✕</button></div>
      <div className="flex items-center gap-2"><span className="w-14 text-th-muted">Want</span><Pick label="Resource to buy" value={want} onChange={(id) => useTrade.setState({ want: id })} /><input aria-label="Amount wanted" type="number" min={1} value={amount} onChange={(e) => setAmount(Math.max(1, +e.target.value || 1))} className={field} /></div>
      <div className="flex items-center gap-2"><span className="w-14 text-th-muted">From</span>
        <select aria-label="Trade partner" value={who} onChange={(e) => setPartner(e.target.value)} className="min-w-0 flex-1 border-th border-th-ink bg-th-panel">
          {sellers.map((s) => <option key={s.id} value={s.id}>{nations.get(s.id)?.name ?? s.id} (has {compact(s.has)})</option>)}
        </select>
      </div>
      <div className="flex items-center gap-2"><span className="w-14 text-th-muted">Pay</span>
        <button aria-pressed={!barter} onClick={() => setBarter(false)} className={`border-th border-th-ink px-2 ${!barter ? 'bg-th-action text-th-onAction' : 'bg-th-header'}`}>Money</button>
        <button aria-pressed={barter} onClick={() => setBarter(true)} className={`border-th border-th-ink px-2 ${barter ? 'bg-th-action text-th-onAction' : 'bg-th-header'}`}>Barter</button>
        <input aria-label={barter ? 'Amount given' : 'Money offered, millions'} type="number" min={1} value={price} onChange={(e) => setPrice(Math.max(1, +e.target.value || 1))} className={field} />
        {!barter && <span className="text-th-muted">{money(price * 1e6)}</span>}
      </div>
      {barter && <div className="flex items-center gap-2"><span className="w-14 text-th-muted">Give</span><Pick label="Resource to give" value={payWith} onChange={setPayWith} /></div>}
      <div className="flex items-center gap-2">
        <label className="flex flex-1 items-center gap-1"><input type="checkbox" checked={every} onChange={(e) => setEvery(e.target.checked)} />Every turn, {EVERY_TURNS} turns</label>
        <Button kind="primary" disabled={!quote.ok} onClick={() => { const r = trade(who, give, get, every ? EVERY_TURNS : 1); setMsg(r.ok ? 'Done' : r.reason ?? 'Not possible'); }}>Trade</Button>
      </div>
      {(msg || !quote.ok) && <p role="alert" className="text-th-label text-th-muted">{quote.ok ? msg : quote.reason}</p>}
      {mine.map((d) => (
        <div key={d.id} className="flex items-center gap-2 border-t-th border-th-ink text-th-label">
          <span className="min-w-0 flex-1 truncate">{nations.get(d.partner)?.name}: {bagWords(d.get.bag ?? {}) || money(d.get.money ?? 0)} for {bagWords(d.give.bag ?? {}) || money(d.give.money ?? 0)}, {d.turnsLeft} turns left</span>
          <button onClick={() => { cancelDeal(d.id); setMsg('Deal cancelled'); }} className="border-th border-th-ink px-1">Cancel</button>
        </div>
      ))}
    </div>
  );
}
