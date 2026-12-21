/** The Deals tab: our contracts, and asking a country for a new one. */
import { useState } from 'react';
import { STOCK_IDS, STOCKS, type StockId } from '@/config/stockpiles';
import { CONTRACT_TURNS } from '@/config/stockMarket';
import { deals, cancelDeal, renewDeal, trade, tradeQuote, listingsFor, type Deal, type Offer, type Quote } from '@/store/stockpiles';
import { useWorldStore } from '@/store/worldStore';
import { isSovereign, hasNoGovernment } from '@/sim/sovereignty';
import { Button } from '@/ui/kit';
import { money } from '@/lib/format';
import { bagWords } from '@/features/hud/BagChips';
import { changed, nameOf, goods, count, field, Choice, Line, Note } from './common';

export function dealLine(d: Deal): string {
  const give = d.give.money ? money(d.give.money) : bagWords(d.give.bag ?? {});
  const get = d.get.money ? money(d.get.money) : bagWords(d.get.bag ?? {});
  const extra = d.give.money && d.give.bag ? ` and ${bagWords(d.give.bag)}` : '';
  const terms = d.get.money ? `we send ${give}${extra} for ${get}` : d.give.money ? `${get} for ${give}${extra}` : `${get} for our ${give}`;
  return `${nameOf(d.partner)}: ${terms} a turn, ${d.turnsLeft} left${d.arrives < 0.995 ? ` (only ${Math.round(d.arrives * 100)}% gets through)` : ''}`;
}

/** Each side's part, per turn and over the whole term, in words. */
export function dealTerms(d: Deal): { send: string; get: string; sendAll: string; getAll: string } {
  const side = (o: Offer, k: number) => [o.money ? money(o.money * k) : '', o.bag && Object.keys(o.bag).length ? bagWords(Object.fromEntries(Object.entries(o.bag).map(([a, b]) => [a, (b as number) * k]))) : ''].filter(Boolean).join(' and ') || 'nothing';
  return { send: side(d.give, 1), get: side(d.get, 1), sendAll: side(d.give, d.term), getAll: side(d.get, d.term) };
}

export function Deals({ me, res }: { me: string; res: StockId }) {
  const [adding, setAdding] = useState(false);
  const [sure, setSure] = useState<string | null>(null);
  const list = deals();
  return (
    <div className="flex flex-col gap-2 p-2">
      {list.length === 0 && !adding && <p className="text-th-row text-th-muted">No deals yet. A deal fixes the price and the amount for a number of turns.</p>}
      {list.map((d) => (
        <div key={d.id} data-deal={d.partner} className="flex items-center gap-2 border-b border-th-hair pb-1">
          <div className="min-w-0 flex-1 text-th-row">
            <b>{nameOf(d.partner)}</b> <span className="text-th-muted">· turn {d.served} of {d.term}, {d.turnsLeft} to go{d.arrives < 0.995 ? ` · only ${Math.round(d.arrives * 100)}% gets through` : ''}</span>
            {(() => { const t = dealTerms(d); return (<>
              <p>Each turn: we send {t.send}; we get {t.get}.</p>
              <p className="text-th-muted">Whole term: {t.sendAll} out, {t.getAll} in.</p>
              <p className="text-th-muted">{d.cancelCost < 0 ? `Keeping it builds trust with them. Ending it now costs ${Math.abs(d.cancelCost)} points of their regard, and so does failing to deliver.` : ''}</p>
            </>); })()}
          </div>
          {sure === d.id ? (
            <>
              <Button kind="danger" className="min-h-9 shrink-0" title="They will think less of us" onClick={() => { cancelDeal(d.id); setSure(null); changed(); }}>End it</Button>
              <Button className="min-h-9 shrink-0" onClick={() => setSure(null)}>Keep</Button>
            </>
          ) : (
            <>
              <Button className="min-h-9 shrink-0" title="Run on for another term, same terms" onClick={() => { renewDeal(d.id); changed(); }}>Renew</Button>
              <Button className="min-h-9 shrink-0" onClick={() => setSure(d.id)}>Cancel</Button>
            </>
          )}
        </div>
      ))}
      {adding
        ? <NewDeal me={me} res={res} done={() => setAdding(false)} />
        : <Button kind="primary" className="min-h-9 self-start px-4" onClick={() => setAdding(true)}>New deal</Button>}
    </div>
  );
}

interface Terms { give: Offer; get: Offer; says: string; yes: string }
type Answer = { key: string; terms?: Terms; reason?: string; done?: string };

/** The most they will pay a turn for `give`: the engine has no counter for this, so ask it amount by amount. */
function theirBest(partner: string, give: Offer, turns: number): Quote & { money?: number } {
  const ask = (m: number) => tradeQuote(partner, give, { money: m * 1e6 }, turns);
  const first = ask(1);
  if (!first.ok) return first;
  let lo = 1, hi = 2;
  while (hi < 1e7 && ask(hi).ok) { lo = hi; hi *= 2; }
  while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2); if (ask(mid).ok) lo = mid; else hi = mid; }
  return { ok: true, money: lo * 1e6 };
}

function NewDeal({ me, res, done }: { me: string; res: StockId; done: () => void }) {
  const [partner, setPartner] = useState('');
  const [way, setWay] = useState<'buy' | 'sell'>('buy');
  const [want, setWant] = useState<StockId>(res);
  const [amount, setAmount] = useState('50');
  const [pay, setPay] = useState<'money' | 'goods'>('money');
  const [own, setOwn] = useState<StockId>(STOCK_IDS.find((id) => id !== res)!);
  const [ownAmount, setOwnAmount] = useState('50');
  const [turns, setTurns] = useState(13);
  const [answer, setAnswer] = useState<Answer | null>(null);

  const units = Math.max(0, Math.floor(Number(amount) || 0));
  const ownUnits = Math.max(0, Math.floor(Number(ownAmount) || 0));
  const key = [partner, way, want, units, pay, own, ownUnits, turns].join('|');
  const shown = answer?.key === key ? answer : null;
  const each = turns > 1 ? ' a turn' : '';

  const selling = way === 'buy' ? listingsFor(me, want).filter((l) => l.ok).map((l) => l.seller) : [];
  const others = [...useWorldStore.getState().nations.values()]
    .filter((n) => n.id !== me && !selling.includes(n.id) && isSovereign(n.id) && !hasNoGovernment(n.id))
    .sort((a, b) => a.name.localeCompare(b.name));

  const ask = () => {
    if (!partner || !units) return setAnswer({ key, reason: 'Pick a country and an amount.' });
    if (way === 'sell') {
      const give: Offer = { bag: { [want]: units } };
      const q = theirBest(partner, give, turns);
      return setAnswer(q.money
        ? { key, terms: { give, get: { money: q.money }, says: `They will pay ${money(q.money)}${each}. Accept?`, yes: 'Accept' } }
        : { key, reason: q.reason });
    }
    // to buy for money, offer a token dollar: what they ask back is their price
    const give: Offer = pay === 'money' ? { money: 1 } : { bag: { [own]: ownUnits } };
    const get: Offer = { bag: { [want]: units } };
    const q = tradeQuote(partner, give, get, turns);
    if (q.ok) return setAnswer({ key, terms: { give, get, says: 'They agree to the swap.', yes: 'Sign' } });
    if (!q.counter) return setAnswer({ key, reason: q.reason });
    const { counter } = q;
    const got = counter.get.bag?.[want] ?? 0;
    const price = counter.give.money ?? 0;
    const less = got < units ? `They can spare ${count(got)} ${goods(want)}. ` : '';
    const wants = price > 1 ? `They want ${money(price)}${each}${pay === 'goods' ? ' on top' : ''}. Accept?` : 'Accept that?';
    return setAnswer({ key, terms: { give: counter.give, get: counter.get, says: less + wants, yes: 'Accept' } });
  };

  const sign = (t: Terms) => {
    const r = trade(partner, t.give, t.get, turns);
    setAnswer(r.ok ? { key, done: turns > 1 ? `Signed with ${nameOf(partner)} for ${turns} turns.` : `Done with ${nameOf(partner)}.` } : { key, reason: r.reason });
    changed();
  };

  const resources = (label: string, value: StockId, set: (v: StockId) => void) => (
    <select aria-label={label} value={value} onChange={(e) => set(e.target.value as StockId)} className={`${field} flex-1`}>
      {STOCK_IDS.map((id) => <option key={id} value={id}>{STOCKS[id].label}</option>)}
    </select>
  );
  const number = (label: string, value: string, set: (v: string) => void) => (
    <input aria-label={label} type="number" min={0} value={value} onChange={(e) => set(e.target.value)} className={`${field} w-24 font-mono`} />
  );

  return (
    <div className="flex flex-col gap-2 border-th border-th-ink bg-th-panel p-2 shadow-th-card">
      <Line label="We want to"><Choice label="Buy or sell" value={way} onChange={setWay} options={[{ v: 'buy', text: 'Buy' }, { v: 'sell', text: 'Sell' }]} /></Line>
      <Line label="Country">
        <select aria-label="Country" value={partner} onChange={(e) => setPartner(e.target.value)} className={`${field} flex-1`}>
          <option value="">Choose a country</option>
          {selling.length > 0 && <optgroup label="Selling now, cheapest first">{selling.map((id) => <option key={id} value={id}>{nameOf(id)}</option>)}</optgroup>}
          <optgroup label={selling.length ? 'Everyone else' : 'Countries'}>{others.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}</optgroup>
        </select>
      </Line>
      <Line label={way === 'buy' ? 'Get' : 'Send'}>
        {number('Amount', amount, setAmount)}
        {resources('Resource', want, setWant)}
      </Line>
      {way === 'buy' && (
        <Line label="Pay with">
          <Choice label="Pay with" value={pay} onChange={setPay} options={[{ v: 'money', text: 'Money' }, { v: 'goods', text: 'Goods' }]} />
        </Line>
      )}
      {way === 'buy' && pay === 'goods' && (
        <Line label="We give">
          {number('Amount we give', ownAmount, setOwnAmount)}
          {resources('Resource we give', own, setOwn)}
        </Line>
      )}
      <Line label="Turns"><Choice label="How long" value={turns} onChange={setTurns} options={CONTRACT_TURNS.map((v) => ({ v, text: v === 1 ? 'Once' : String(v) }))} /></Line>
      {shown?.reason && <Note bad>{shown.reason}</Note>}
      {shown?.done && <Note>{shown.done}</Note>}
      {shown?.terms && <Note>{shown.terms.says}</Note>}
      <div className="flex justify-end gap-2">
        <Button className="min-h-9" onClick={done}>Close</Button>
        {shown?.terms ? (
          <>
            <Button className="min-h-9" onClick={() => setAnswer(null)}>No</Button>
            <Button kind="primary" className="min-h-9 px-5" onClick={() => sign(shown.terms!)}>{shown.terms.yes}</Button>
          </>
        ) : (
          <Button kind="primary" className="min-h-9 px-5" onClick={ask}>Ask</Button>
        )}
      </div>
    </div>
  );
}
