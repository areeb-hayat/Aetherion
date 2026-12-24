/** The Market tab: one resource at a time, buy from the cheapest sellers or put ours on sale. */
import { amountGoods, amountNumber, amountOf, priceOfOne, typedToUnits, typedUnit, unitsToTyped } from '@/lib/amount';
import { REAL } from '@/config/realGoods';
import { useState } from 'react';
import { useSimStore } from '@/store/simStore';
import { TURN_H } from '@/store/dealCase';
import { STOCK_IDS, STOCKS, type StockId } from '@/config/stockpiles';
import { MARKUPS, type Markup } from '@/config/stockMarket';
import { marketView, listingsFor, stockView, buy, buyOrder, setBuyOrder, posts, post, reprice, withdraw, sellTo, askOf, canPost, type Post, type StockRow } from '@/store/stockpiles';
import { Button } from '@/ui/kit';
import { money } from '@/lib/format';
import { Painted } from '@/ui/icons/Painted';
import { Country } from '@/ui/Country';
import { stance } from '@/sim/diplomacy';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { Bar } from '@/ui/Bar';
import { useTrade, changed, nameOf, stepWord, field, Choice, Line, Note } from './common';

const BUY_STEPS: (Markup | 'off')[] = ['off', 0, 0.15, 0.3, 0.5];

function moved(change: number): string {
  const pct = Math.round(Math.abs(change) * 100);
  return pct === 0 ? 'no change this turn' : `${change > 0 ? 'up' : 'down'} ${pct}% this turn`;
}

export function Market({ me, res }: { me: string; res: StockId }) {
  const side = useTrade((s) => s.side), setSide = (v: 'buy' | 'sell') => useTrade.setState({ side: v });
  const asked = posts().reduce((n, p) => n + (p.bids?.length ? 1 : 0), 0);
  // what was said of an order goes with the turn it was said in
  const turn = useSimStore((s) => Math.floor(s.gameHours / TURN_H));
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
            className={`flex min-h-12 flex-col items-center justify-center gap-1 border border-th-hair px-1 text-center text-th-row font-semibold leading-tight ${id === res ? 'bg-th-header ' : 'bg-th-panel hover:bg-th-header'}`}
          >
            <Painted name={id} size={20} />
            {STOCKS[id].label}
          </button>
        ))}
      </div>
      <div>
        <p data-testid="market-line" className="text-th-title font-semibold" title={row.says}>
          {row.price === null ? `${STOCKS[res].label}: nobody is selling` : `${STOCKS[res].label}: ${priceOfOne(res, row.price)} · ${row.sellers === 1 ? 'one big seller' : `${row.sellers} big sellers`} · ${moved(row.change)}`}
        </p>
        <p className="text-th-label text-th-muted">We hold {amountNumber(res, held.stock)} of {amountOf(res, held.cap)} · a turn we use {amountNumber(res, held.used)} and make {amountNumber(res, held.mined)}</p>
      </div>
      <Choice label="Buy or sell" value={side} onChange={setSide} options={[{ v: 'buy', text: 'Buy' }, { v: 'sell', text: asked ? `Sell (${asked} with buyers)` : 'Sell' }]} />
      {side === 'buy' ? <Buy key={`${res}${turn}`} me={me} res={res} held={held} /> : <Sell key={`${res}${turn}`} res={res} held={held} />}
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
  const amount = typed === null ? Math.min(can, Math.max(1, Math.ceil(held.used * 4))) : typedToUnits(res, Number(typed) || 0);
  const order = buyOrder(res);

  const go = () => {
    if (!chosen) return;
    const n = amount;
    const r = buy(chosen.id, n);
    setSaid(r.ok ? { text: `Bought ${amountGoods(res, n)} from ${nameOf(chosen.seller)} for ${money(n * chosen.delivered)}.`, bad: false } : { text: r.reason ?? 'That did not work.', bad: true });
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
            </span><span className="w-24 text-right">Price {REAL[res].unit === 't' ? 'a tonne' : 'a barrel'}</span><span className="w-24 text-right">On sale</span>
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
                <span className="w-24 shrink-0 text-right tabular-nums">{money(l.delivered / REAL[res].per)}</span>
                <span data-stock className="w-24 shrink-0 text-right tabular-nums">{amountOf(res, l.units)}<Bar value={l.units / most} color="var(--th-action)" height={5} /></span>
              </button>
            ))}
          </div>
        </div>
      )}
      {chosen && (
        <Line label="Amount">
          <input aria-label="Amount to buy" type="number" min={0} max={unitsToTyped(res, can)} value={typed ?? unitsToTyped(res, amount)} onChange={(e) => { setTyped(e.target.value); setSaid(null); }} className={`${field} w-24 `} />
          <span className="shrink-0 text-th-label text-th-muted">{typedUnit(res)}</span>
          <Button onClick={() => setTyped(String(unitsToTyped(res, can)))}>Most</Button>
          <span className="min-w-0 flex-1 text-right text-th-row tabular-nums">{money(amount * chosen.delivered)}</span>
          <Button kind="primary" disabled={amount <= 0} onClick={go}>Buy</Button>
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

/** Put goods up, wait a turn, choose the buyer. */
function Sell({ res, held }: { res: StockId; held: StockRow }) {
  const most = canPost(res), up = posts();
  const answered = up.filter((p) => p.bids?.length), rest = up.filter((p) => !p.bids?.length);
  const [typed, setTyped] = useState<string | null>(null);
  const [markup, setMarkup] = useState<Markup>(0);
  const [said, setSaid] = useState<{ text: string; bad: boolean } | null>(null);
  // a fair start: what we can miss without running short ourselves
  const amount = typed === null ? Math.min(most, Math.max(0, Math.floor(held.stock - held.used * 8))) : typedToUnits(res, Number(typed) || 0);
  const ask = askOf(res, markup);
  const say = (r: { ok: boolean; reason?: string }, text: string) => { setSaid(r.ok ? { text, bad: false } : { text: r.reason ?? 'That did not work.', bad: true }); changed(); return r.ok; };
  return (
    <div className="flex flex-col gap-3">
      {answered.map((p) => <PostCard key={p.id} p={p} say={say} />)}
      <section aria-label="Put up for sale" className="flex flex-col gap-2">
        <Line label="Amount">
          <input aria-label="Amount to sell" type="number" min={0} max={unitsToTyped(res, most)} value={typed ?? unitsToTyped(res, amount)} onChange={(e) => { setTyped(e.target.value); setSaid(null); }} className={`${field} w-24`} />
          <span className="shrink-0 text-th-label text-th-muted">{typedUnit(res)}</span>
          <Button disabled={most < 1} onClick={() => setTyped(String(unitsToTyped(res, most)))}>Most</Button>
        </Line>
        <Line label="Price"><Choice label="Price" value={markup} onChange={setMarkup} options={MARKUPS.map((v) => ({ v, text: stepWord(v) }))} /></Line>
        <div className="flex items-center gap-2">
          <p data-testid="ask-line" className="min-w-0 flex-1 text-th-row tabular-nums">{priceOfOne(res, ask)} · <b>{money(ask * amount)}</b> in all{held.used > 0 && amount > 0 && <span className="block text-th-label text-th-muted">Leaves us {Math.floor(Math.max(0, held.stock - amount) / held.used)} turns of it.</span>}</p>
          <Button kind="primary" icon="trade" disabled={amount < 1} onClick={() => { if (say(post(res, amount, markup), 'It is up. Buyers answer next turn.')) setTyped('0'); }}>Post it</Button>
        </div>
        {most < 1 && <p className="text-th-label text-th-muted">We have none of our own to sell.</p>}
        {said && <Note bad={said.bad}>{said.text}</Note>}
      </section>
      {rest.map((p) => <PostCard key={p.id} p={p} say={say} />)}
          </div>
  );
}

/** One offer of ours, and whoever wants it. */
function PostCard({ p, say }: { p: Post; say: (r: { ok: boolean; reason?: string }, text: string) => boolean }) {
  const at = MARKUPS.indexOf(p.markup), wide = Math.max(1, ...(p.bids ?? []).map((b) => b.units * b.each));
  return (
    <article data-post={p.res} className="border-th border-th-line bg-th-panel">
      <header className="flex items-center gap-2 border-b border-th-line bg-th-header px-2 py-1">
        <Painted name={p.res} size={24} />
        <b className="min-w-0 flex-1 text-th-row tabular-nums">{amountGoods(p.res, p.units)} <span className="font-medium text-th-muted">at {priceOfOne(p.res, askOf(p.res, p.markup))}</span></b>
        <Button onClick={() => { withdraw(p.id); changed(); }}>Take down</Button>
      </header>
      {p.bids === null ? <p className="px-2 py-3 text-th-row text-th-muted">Waiting. Buyers answer next turn.</p>
        : p.bids.length === 0 ? (
          <div className="flex items-center gap-2 px-2 py-2">
            <p className="min-w-0 flex-1 text-th-row text-th-muted">Nobody wants it at this price.</p>
            {at > 0 && <Button onClick={() => { reprice(p.id, MARKUPS[at - 1]); changed(); }}>Ask less: {stepWord(MARKUPS[at - 1])}</Button>}
          </div>
        ) : p.bids.map((b, i) => (
          <div key={b.nation} data-bid={b.nation} className="flex min-h-12 items-center gap-2 border-b border-th-hair px-2 py-1 last:border-b-0">
            <div className="min-w-0 flex-1 text-th-row">
              <Country id={b.nation} className="font-semibold">{nameOf(b.nation)} <span className="font-medium text-th-muted">· {stance(useDiplomacyStore.getState().opinionOf(b.nation, playerActor() ?? '')).label}</span></Country>
              <span className="block text-th-label tabular-nums text-th-muted">{amountOf(p.res, b.units)} at {priceOfOne(p.res, b.each)}{b.regard ? ' · running short: will thank us' : ''}{b.arrives < 0.9 ? ` · only ${Math.round(b.arrives * 100)}% gets through` : ''}</span>
            </div>
            <span className="w-20 shrink-0 text-right text-th-row font-semibold tabular-nums">{money(b.units * b.each)}<Bar value={(b.units * b.each) / wide} color="var(--th-action)" height={5} /></span>
            <Button className="shrink-0" kind={i === 0 ? 'primary' : 'secondary'} onClick={() => say(sellTo(p.id, b.nation), `Sold ${amountGoods(p.res, b.units)} to ${nameOf(b.nation)} for ${money(b.units * b.each)}.`)}>Sell</Button>
          </div>
        ))}
    </article>
  );
}
