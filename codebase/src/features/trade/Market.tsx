/** The Market tab: one resource at a time, buy from the cheapest sellers or put ours on sale. */
import { useState } from 'react';
import { STOCK_IDS, STOCKS, type StockId } from '@/config/stockpiles';
import { LISTING_TURNS, SHARES, MARKUPS, type Markup, type Share } from '@/config/stockMarket';
import { marketView, listingsFor, stockView, buy, buyOrder, setBuyOrder, myListing, setListing, cancelListing, tradeReport, type StockRow } from '@/store/stockpiles';
import { Button } from '@/ui/kit';
import { money } from '@/lib/format';
import { Painted } from '@/ui/icons/Painted';
import { Country } from '@/ui/Country';
import { Bar } from '@/ui/Bar';
import { useTrade, changed, nameOf, goods, count, stepWord, field, Choice, Line, Note } from './common';

const SHARE_WORD: Record<string, string> = { '1': 'All spare', '0.5': 'Half', '0.25': 'Quarter' };
const BUY_STEPS: (Markup | 'off')[] = ['off', 0, 0.15, 0.3, 0.5];

function moved(change: number): string {
  const pct = Math.round(Math.abs(change) * 100);
  return pct === 0 ? 'no change this turn' : `${change > 0 ? 'up' : 'down'} ${pct}% this turn`;
}

export function Market({ me, res }: { me: string; res: StockId }) {
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const k = STOCK_IDS.indexOf(res);
  const row = marketView(me)[k];
  const held = stockView(me)[k];
  return (
    <div className="flex flex-col gap-2 p-2">
      <div role="group" aria-label="Resource" className="grid grid-cols-6 gap-1">
        {STOCK_IDS.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === res}
            onClick={() => useTrade.setState({ want: id })}
            className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-th border border-th-hair px-1 text-center text-th-row font-semibold leading-tight ${id === res ? 'bg-th-header ' : 'bg-th-panel hover:bg-th-header'}`}
          >
            <Painted name={id} size={20} />
            {STOCKS[id].label}
          </button>
        ))}
      </div>
      <div>
        <p data-testid="market-line" className="text-th-title font-semibold" title={row.says}>
          {row.price === null ? `${STOCKS[res].label}: nobody is selling` : `${STOCKS[res].label}: ${money(row.price)} a unit · ${row.sellers === 1 ? 'one big seller' : `${row.sellers} big sellers`} · ${moved(row.change)}`}
        </p>
        <p className="text-th-label text-th-muted">We hold {count(held.stock)} of {count(held.cap)} · we burn {count(held.used)} a turn and make {count(held.mined)}</p>
      </div>
      <Choice label="Buy or sell" value={side} onChange={setSide} options={[{ v: 'buy', text: 'Buy' }, { v: 'sell', text: 'Sell' }]} />
      {side === 'buy' ? <Buy key={res} me={me} res={res} held={held} /> : <Sell key={res} res={res} held={held} />}
    </div>
  );
}

function Buy({ me, res, held }: { me: string; res: StockId; held: StockRow }) {
  const [more, setMore] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const [said, setSaid] = useState<{ text: string; bad: boolean } | null>(null);
  const all = listingsFor(me, res);
  const open = all.filter((l) => l.ok);
  const shown = more ? all : open.slice(0, 5), most = Math.max(1, ...shown.map((l) => l.units));
  const chosen = open.find((l) => l.id === pick) ?? open[0];
  const room = Math.max(0, Math.floor(held.cap - held.stock));
  const can = chosen ? Math.floor(Math.min(chosen.units * chosen.arrives, room)) : 0;
  const amount = typed === null ? Math.min(can, Math.max(10, Math.ceil(held.used * 4))) : Math.max(0, Math.floor(Number(typed) || 0));
  const order = buyOrder(res);

  const go = () => {
    if (!chosen) return;
    const n = amount;
    const r = buy(chosen.id, n);
    setSaid(r.ok ? { text: `Bought ${count(n)} ${goods(res)} from ${nameOf(chosen.seller)} for ${money(n * chosen.delivered)}.`, bad: false } : { text: r.reason ?? 'That did not work.', bad: true });
    if (r.ok) setTyped(null);
    changed();
  };

  return (
    <div className="flex flex-col gap-2">
      {shown.length === 0 ? (
        <p className="text-th-row text-th-muted">{all[0]?.reason ?? 'Nobody has any to sell right now.'}</p>
      ) : (
        <div>
          <div className="flex items-center gap-2 border-b border-th-ink px-2 text-th-micro font-semibold text-th-muted">
            <span className="flex-1">
              Seller
              {all.length > 5 && <button type="button" onClick={() => setMore(!more)} className="ml-2 min-h-8 font-semibold text-th-ink underline">{more ? 'show the 5 cheapest' : `show all ${all.length}`}</button>}
            </span><span className="w-24 text-right">Price delivered</span><span className="w-24 text-right">On sale</span>
          </div>
          <div className={more ? 'hud-scroll max-h-44 overflow-y-auto' : ''}>
            {shown.map((l) => (
              <button
                key={l.id}
                type="button"
                data-seller={l.seller}
                disabled={!l.ok}
                aria-pressed={l.id === chosen?.id}
                onClick={() => { setPick(l.id); setTyped(null); setSaid(null); }}
                className={`flex min-h-10 w-full items-center gap-2 border-b border-l-4 border-b-th-hair px-2 text-left text-th-row last:border-b-0 disabled:opacity-50 ${l.id === chosen?.id ? 'border-l-th-action bg-th-header font-semibold' : 'border-l-transparent enabled:hover:bg-th-header'}`}
              >
                <Country id={l.seller} className="flex-1">{nameOf(l.seller)}{l.reason ? ` · ${l.reason}` : l.arrives < 0.9 ? ` · only ${Math.round(l.arrives * 100)}% gets through` : ''}</Country>
                <span className="w-24 shrink-0 text-right tabular-nums">{money(l.delivered)}</span>
                <span data-stock className="w-24 shrink-0 text-right tabular-nums">{count(l.units)}<Bar value={l.units / most} color="var(--th-action)" height={5} /></span>
              </button>
            ))}
          </div>
        </div>
      )}
      {chosen && (
        <Line label="Amount">
          <input aria-label="Amount to buy" type="number" min={0} max={can} value={amount} onChange={(e) => { setTyped(e.target.value); setSaid(null); }} className={`${field} w-24 `} />
          <Button className="min-h-9" onClick={() => setTyped(String(can))}>Most: {count(can)}</Button>
          <span className="min-w-0 flex-1 text-right text-th-row tabular-nums">{money(amount * chosen.delivered)}</span>
          <Button kind="primary" className="min-h-9 px-4" disabled={amount <= 0} onClick={go}>Buy</Button>
        </Line>
      )}
      {chosen && room < 1 && <p className="text-th-label text-th-muted">Our depot is full.</p>}
      {said && <Note bad={said.bad}>{said.text}</Note>}
      <div className="border-t border-th-hair pt-2">
        <p className="mb-1 text-th-label font-semibold">Each turn, buy what we are short of, up to:</p>
        <div className="flex">
          <Choice<Markup | 'off'>
            label="Buy what we are short of, up to"
            value={order.on ? order.maxMarkup : 'off'}
            onChange={(v) => { setBuyOrder(res, v !== 'off', v === 'off' ? order.maxMarkup : v); changed(); }}
            options={BUY_STEPS.map((v) => ({ v, text: v === 'off' ? 'Off' : stepWord(v) }))}
          />
        </div>
      </div>
    </div>
  );
}

function Sell({ res, held }: { res: StockId; held: StockRow }) {
  const sale = myListing(res);
  const [draft, setDraft] = useState<{ amount: Share; markup: Markup; turns: number | null }>(() => ({ amount: sale?.amount ?? 1, markup: sale?.markup ?? 0, turns: sale ? sale.turnsLeft : null }));
  const same = !!sale && sale.amount === draft.amount && sale.markup === draft.markup && sale.turnsLeft === draft.turns;
  const sold = tradeReport().sold.filter((s) => s.res === res);
  const soldUnits = sold.reduce((n, s) => n + s.units, 0);
  return (
    <div className="flex flex-col gap-2">
      <Line label="Amount"><Choice label="Amount to sell" value={draft.amount} onChange={(amount) => setDraft({ ...draft, amount })} options={SHARES.map((v) => ({ v, text: SHARE_WORD[String(v)] }))} /></Line>
      <Line label="Price"><Choice label="Price" value={draft.markup} onChange={(markup) => setDraft({ ...draft, markup })} options={MARKUPS.map((v) => ({ v, text: stepWord(v) }))} /></Line>
      <Line label="For"><Choice label="How long" value={draft.turns} onChange={(turns) => setDraft({ ...draft, turns })} options={LISTING_TURNS.map((v) => ({ v, text: v === null ? 'Until we stop it' : v === 1 ? '1 turn' : `${v} turns` }))} /></Line>
      <p data-testid="listing-state" className="text-th-row">
        {sale
          ? `On the market: ${SHARE_WORD[String(sale.amount)].toLowerCase()} at ${sale.markup === 0 ? 'the standard price' : `${stepWord(sale.markup)} on the standard price`}, ${sale.turnsLeft === null ? 'until we stop it' : `${sale.turnsLeft} more turn${sale.turnsLeft === 1 ? '' : 's'}`}. ${held.listed >= 1 ? `${count(held.listed)} ${goods(res)} on offer now.` : 'Nothing spare to offer right now.'}`
          : 'Not on the market.'}
      </p>
      {soldUnits > 0 && <p className="text-th-label text-th-muted">Sold last turn: {count(soldUnits)} for {money(sold.reduce((n, s) => n + s.money, 0))}.</p>}
      <div className="flex justify-end gap-2">
        <Button className="min-h-9" disabled={!sale} onClick={() => { cancelListing(res); changed(); }}>Take off</Button>
        <Button kind="primary" className="min-h-9 px-4" disabled={same} onClick={() => { setListing(res, draft.amount, draft.markup, draft.turns); changed(); }}>Put on market</Button>
      </div>
    </div>
  );
}
