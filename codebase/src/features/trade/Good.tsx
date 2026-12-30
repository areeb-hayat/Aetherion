/** Buying and selling one good, on its own page (docs/SPEC_CLEAR_PLAY.md 5). Nothing is bought unless we sign for it: once, or so much a turn. */
import { useState, type ReactNode } from 'react';
import { amountGoods, amountNumber, amountOf, priceOfOne, typedToUnits, typedUnit, unitsToTyped } from '@/lib/amount';
import { money } from '@/lib/format';
import { MARKUPS, type Markup } from '@/config/stockMarket';
import { REAL } from '@/config/realGoods';
import { STOCKS, type StockId } from '@/config/stockpiles';
import { stance } from '@/sim/diplomacy';
import type { Deal } from '@/sim/deals';
import { netOf } from '@/store/barFacts';
import { renewStanding } from '@/store/dealDesk';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { keepDeal, askOf, buy, buyATurn, canPost, deals, listingsFor, post, posts, reprice, sellersOf, sellTo, withdraw, type Post, type Seller1, type StockRow } from '@/store/stockpiles';
import { openTable } from '@/store/meeting';
import { Bar } from '@/ui/Bar';
import { Country } from '@/ui/Country';
import { Button } from '@/ui/kit';
import { Painted } from '@/ui/icons/Painted';
import { changed, Choice, field, Line, nameOf, Note, stepWord } from './common';

/** The terms a deal may run. */
export const TERMS = [4, 13, 26, 52] as const;
type How = 'turn' | 'once';
type Said = { text: string; bad: boolean } | null;
const unitOne = (id: StockId) => (REAL[id].unit === 't' ? 'a tonne' : REAL[id].unit === 'barrels' ? 'a barrel' : `a ${REAL[id].unit}`);
/** "+4K" and "−120K": what the bar reads. */
const flow = (id: StockId, n: number, used: number) => (Math.abs(n) < 0.005 * Math.max(used, 1) ? '0' : `${n < 0 ? '−' : '+'}${amountNumber(id, Math.abs(n))}`);
const talkTo = (partner: string, draft: Deal) => openTable(partner, draft);
const Terms = ({ value, onChange }: { value: number; onChange: (n: number) => void }) => <Line label="For"><Choice label="Turns" value={value} onChange={onChange} options={TERMS.map((v) => ({ v: v as number, text: `${v}` }))} /><span className="shrink-0 text-th-label text-th-muted">turns</span></Line>;
const HowMuch = ({ how, onChange }: { how: How; onChange: (h: How) => void }) => <Choice label="Once or every turn" value={how} onChange={onChange} options={[{ v: 'turn' as How, text: 'So much a turn' }, { v: 'once' as How, text: 'Once' }]} />;

/** How much: the figure, what it is counted in, and the quick choices beside it. */
const Amount = ({ label, unit, max, value, onChange, children }: { label: string; unit: string; max: number; value: string | number; onChange: (v: string) => void; children: ReactNode }) => (
  <div><p className="mb-1 text-th-label text-th-muted">Amount, {unit}</p><div className="flex gap-2"><input aria-label={label} type="number" min={0} max={max} value={value} onChange={(e) => onChange(e.target.value)} className={`${field} min-w-0 flex-1`} />{children}</div></div>
);

/** The deals that bring this good, or take it: how much, how long they still run. */
export function Running({ id, way }: { id: StockId; way: 'buy' | 'sell' }) {
  const [said, setSaid] = useState<string | null>(null);
  const list = deals().filter((d) => (way === 'buy' ? d.get : d.give).bag?.[id]);
  if (!list.length) return null;
  return (
    <div data-testid="good-deals" className="mb-3">
      {list.map((d) => { const inn = d.get.bag?.[id], n = inn ? inn * d.arrives : d.give.bag![id]!, pay = inn ? d.give.money : d.get.money; return (
        <div key={d.id} data-deal={d.partner} className="flex min-h-9 items-center gap-2 border-b border-th-hair py-1 text-th-row last:border-b-0">
          <span className="min-w-0 flex-1 leading-tight"><Country id={d.partner} className="font-semibold" /><span className="block text-th-label text-th-muted">{d.waited ? 'waits for our money' : `${d.turnsLeft} turn${d.turnsLeft === 1 ? '' : 's'} left`}{pay ? `, ${money(pay * (inn ? d.arrives : 1))} a turn` : ''}</span></span>
          <b className={`shrink-0 tabular-nums ${inn ? 'text-th-good' : ''}`}>{inn ? '+' : '−'}{amountNumber(id, n)}</b>
          {!d.family && <label className="flex shrink-0 items-center gap-1 text-th-label" title="Signed again by itself as it runs out, at the price it has then, if they still will"><input type="checkbox" checked={!!d.keep} onChange={(e) => { keepDeal(d.id, e.target.checked); changed(); }} />Goes on</label>}
          {d.turnsLeft <= 13 && !d.keep && <Button className="shrink-0" title={`For ${d.term} turns more, at the price it has then`} onClick={() => { const r = renewStanding(d.id); setSaid(r.ok ? null : r.reason ?? 'They will not renew'); changed(); }}>Renew</Button>}
        </div>
      ); })}
      {said && <Note bad>{said}</Note>}
    </div>
  );
}

export function BuyGood({ me, id, row }: { me: string; id: StockId; row: StockRow }) {
  const net = netOf(row), need = -net > 0.005 * Math.max(row.used, 1) ? -net : 0;
  const [how, setHow] = useState<How>(row.used > 0 ? 'turn' : 'once');
  const [more, setMore] = useState(false), [pick, setPick] = useState<string | null>(null), [typed, setTyped] = useState<string | null>(null), [turns, setTurns] = useState<number>(26), [said, setSaid] = useState<Said>(null);
  const can = (s: Seller1) => (how === 'turn' ? s.turn : s.once);
  const all = sellersOf(id).filter((s) => can(s) >= 1), open = all.filter((s) => s.ok), shown = more || !open.length ? all : open.slice(0, 5), top = Math.max(1, ...shown.map(can));
  const chosen = open.find((s) => s.seller === pick) ?? open[0];
  const room = Math.max(0, Math.floor(row.cap - row.stock)), most = chosen ? Math.floor(how === 'turn' ? chosen.turn : Math.min(chosen.once, room)) : 0;
  const amount = typed === null ? Math.min(most, Math.max(1, Math.ceil(how === 'turn' ? need || row.used * 0.1 : row.used * 4 || most))) : typedToUnits(id, Number(typed) || 0);
  const bill = chosen ? amount * chosen.each : 0, over = amount > most * (1 + 1e-6);
  const go = () => {
    if (!chosen) return;
    const r = how === 'turn' ? buyATurn(id, chosen.seller, amount, turns) : buy(listingsFor(me, id).find((l) => l.seller === chosen.seller)?.id ?? '', amount);
    setSaid(r.ok ? { text: how === 'turn' ? `Signed. ${amountGoods(id, amount)} a turn from ${nameOf(chosen.seller)}, for ${turns} turns.` : `Bought ${amountGoods(id, amount)} from ${nameOf(chosen.seller)} for ${money(bill)}.`, bad: false } : { text: r.reason ?? 'That did not work.', bad: true });
    if (r.ok) setTyped(null);
    changed();
  };
  const each = how === 'turn' ? { each: true as const } : {};
  return (
    <div data-testid="buy-good" className="flex flex-col gap-3">
      <HowMuch how={how} onChange={(h) => { setHow(h); setTyped(null); setPick(null); setSaid(null); }} />
      {all.length === 0 ? <p className="text-th-row text-th-muted">{how === 'turn' ? 'Nobody makes more than it uses just now. Some may sell once, out of their stores.' : 'Nobody has any to sell just now.'}</p> : (
        <div>
          {!open.length && <p className="mb-2 text-th-row text-th-war">Nobody sells it to us just now. Each says why:</p>}
          <div className="flex items-center gap-2 border-b border-th-ink pb-1 text-th-micro font-semibold text-th-muted"><span className="flex-1">Seller</span><span className="w-24 text-right">{REAL[id].per === 1 ? 'Price' : `Price ${unitOne(id)}`}</span><span className="w-16 text-right">{how === 'turn' ? 'A turn' : 'Has now'}</span></div>
          <div className={more ? 'hud-scroll max-h-72 overflow-y-auto' : ''}>
            {shown.map((s) => (
              <button key={s.seller} type="button" data-seller={s.seller} disabled={!s.ok} aria-pressed={s.seller === chosen?.seller} onClick={() => { setPick(s.seller); setTyped(null); setSaid(null); }}
                className={`flex min-h-11 w-full items-center gap-2 border-b border-l-4 border-b-th-hair pl-2 text-left text-th-row last:border-b-0 disabled:opacity-60 ${s.seller === chosen?.seller ? 'border-l-th-action bg-th-header font-semibold' : 'border-l-transparent bg-transparent enabled:hover:bg-th-header'}`}>
                <span className="min-w-0 flex-1 leading-tight"><Country id={s.seller}>{nameOf(s.seller)}</Country><span className="block text-th-label font-medium text-th-muted">{s.reason ?? `${stance(s.regard).label}${s.add > 0 ? `, asks ${Math.round(s.add * 100)}% more` : s.add < 0 ? `, ${Math.round(-s.add * 100)}% off` : ''}${s.arrives < 0.9 ? `, only ${Math.round(s.arrives * 100)}% gets through` : ''}`}</span></span>
                <span className="w-14 shrink-0 text-right tabular-nums">{money(s.each / REAL[id].per)}</span>
                <span className="w-16 shrink-0 text-right tabular-nums">{amountNumber(id, can(s))}<Bar value={can(s) / top} color="var(--th-action)" height={5} /></span>
              </button>
            ))}
          </div>
          {all.length > shown.length || more ? <button type="button" onClick={() => setMore(!more)} className="mt-1 min-h-8 bg-transparent text-th-label font-semibold underline">{more ? 'Show the 5 cheapest' : `Show all ${all.length}`}</button> : null}
        </div>
      )}
      {chosen && (<>
        <Amount label="Amount to buy" unit={`${typedUnit(id)}${how === 'turn' ? ' a turn' : ''}`} max={unitsToTyped(id, most)} value={typed ?? unitsToTyped(id, amount)} onChange={(v) => { setTyped(v); setSaid(null); }}>
          <Button onClick={() => setTyped(String(unitsToTyped(id, most)))}>Most</Button>
          {how === 'turn' && need >= 1 && need < most && <Button title="What the bar says we lose a turn" onClick={() => setTyped(String(unitsToTyped(id, Math.ceil(need))))}>All we lack</Button>}
        </Amount>
        {how === 'turn' && <Terms value={turns} onChange={setTurns} />}
        <p data-testid="after-line" className="border-l-4 border-th-action pl-3 text-th-row">{how === 'turn'
          ? <>{STOCKS[id].label}: from <b>{flow(id, net, row.used)}</b> to <b>{flow(id, net + amount, row.used)}</b> a turn. <b>{money(bill)}</b> a turn.</>
          : room < 1 ? 'Our store is full.' : <>{STOCKS[id].label}: from <b>{amountNumber(id, row.stock)}</b> to <b>{amountOf(id, row.stock + amount)}</b>, at once. <b>{money(bill)}</b> now.</>}</p>
        <div className="grid grid-cols-2 gap-2">
          <Button kind="primary" disabled={amount < 1 || over} title={over ? `${nameOf(chosen.seller)} can send ${amountOf(id, most)}` : undefined} onClick={go}>{how === 'turn' ? 'Sign' : 'Buy'}</Button>
          <Button title="Talk about the price, or pay with something else" onClick={() => talkTo(chosen.seller, { partner: chosen.seller, turns: how === 'turn' ? turns : 1, give: [{ kind: 'money', amount: Math.round(bill), ...each }], get: [{ kind: 'goods', res: id, units: Math.floor(amount), ...each }] })}>Negotiate</Button>
        </div>
      </>)}
      {said && <Note bad={said.bad}>{said.text}</Note>}
    </div>
  );
}

/** Put goods up, wait a turn, choose the buyer. */
export function SellGood({ id, row }: { id: StockId; row: StockRow }) {
  const spare = canPost(id, true);
  const [how, setHow] = useState<How>(spare >= 1 ? 'turn' : 'once'), [turns, setTurns] = useState<number>(26), [typed, setTyped] = useState<string | null>(null), [markup, setMarkup] = useState<Markup>(0), [said, setSaid] = useState<Said>(null);
  const most = how === 'turn' ? spare : canPost(id), up = posts().filter((p) => p.res === id);
  // a fair start: what we can miss without running short ourselves
  const amount = typed === null ? (how === 'turn' ? most : Math.min(most, Math.max(0, Math.floor(row.stock - row.used * 8)))) : typedToUnits(id, Number(typed) || 0), ask = askOf(id, markup), over = amount > most;
  const say = (r: { ok: boolean; reason?: string }, text: string) => { setSaid(r.ok ? { text, bad: false } : { text: r.reason ?? 'That did not work.', bad: true }); changed(); return r.ok; };
  return (
    <div data-testid="sell-good" className="flex flex-col gap-3">
      {[...up].sort((a, b) => (b.bids?.length ?? 0) - (a.bids?.length ?? 0)).map((p) => <PostCard key={p.id} p={p} say={say} />)}
      <section aria-label="Put up for sale" className="flex flex-col gap-3">
        <HowMuch how={how} onChange={(h) => { setHow(h); setTyped(null); setSaid(null); }} />
        <Amount label="Amount to sell" unit={`${typedUnit(id)}${how === 'turn' ? ' a turn' : ''}`} max={unitsToTyped(id, most)} value={typed ?? unitsToTyped(id, amount)} onChange={(v) => { setTyped(v); setSaid(null); }}>
          <Button disabled={most < 1} onClick={() => setTyped(String(unitsToTyped(id, most)))}>Most</Button>
        </Amount>
        {how === 'turn' && <Terms value={turns} onChange={setTurns} />}
        <div><p className="mb-1 text-th-label text-th-muted">Price, against the world's</p><Choice label="Price" value={markup} onChange={setMarkup} options={MARKUPS.map((v) => ({ v, text: v ? stepWord(v) : 'Same' }))} /></div>
        <p data-testid="ask-line" className="border-l-4 border-th-action pl-3 text-th-row">{most < 1 ? (how === 'turn' ? 'We use all we make of it. What lies in our store can be sold once.' : 'We have none of our own to sell.') : <>{priceOfOne(id, ask)}, <b>{money(ask * amount)}</b> {how === 'turn' ? 'a turn' : 'in all'}.{how === 'turn' ? ` ${STOCKS[id].label}: from ${flow(id, netOf(row), row.used)} to ${flow(id, netOf(row) - amount, row.used)} a turn.` : row.used > 0 && amount > 0 ? ` It leaves us ${Math.floor(Math.max(0, row.stock - amount) / row.used)} turns of it.` : ''}</>}</p>
        <Button kind="primary" disabled={amount < 1 || over} onClick={() => { if (say(post(id, amount, markup, how === 'turn' ? turns : undefined), 'It is up. Buyers answer next turn.')) setTyped(how === 'turn' ? null : '0'); }}>Put it up for sale</Button>
        {said && <Note bad={said.bad}>{said.text}</Note>}
      </section>
    </div>
  );
}

/** One offer of ours, and whoever wants it. */
function PostCard({ p, say }: { p: Post; say: (r: { ok: boolean; reason?: string }, text: string) => boolean }) {
  const at = MARKUPS.indexOf(p.markup), wide = Math.max(1, ...(p.bids ?? []).map((b) => b.units * b.each)), long = p.turns ? ' a turn' : '';
  return (
    <article data-post={p.res} className="border-th border-th-line bg-th-panel text-th-ink">
      <header className="flex items-center gap-2 border-b border-th-line bg-th-header px-2 py-1 text-th-ink">
        <Painted name={p.res} size={24} />
        <b className="min-w-0 flex-1 text-th-row leading-tight tabular-nums">{amountGoods(p.res, p.units)}{p.turns ? ` a turn, for ${p.turns} turns` : ''} <span className="block font-medium text-th-muted">at {priceOfOne(p.res, askOf(p.res, p.markup))}</span></b>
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
            <div className="min-w-0 flex-1 text-th-row leading-tight">
              <Country id={b.nation} className="font-semibold">{nameOf(b.nation)}</Country>
              <span className="block text-th-label tabular-nums text-th-muted">{stance(useDiplomacyStore.getState().opinionOf(b.nation, playerActor() ?? '')).label}. {amountOf(p.res, b.units)}{long} at {priceOfOne(p.res, b.each)}{b.regard ? ', running short: will thank us' : ''}{b.arrives < 0.9 ? `, only ${Math.round(b.arrives * 100)}% gets through` : ''}</span>
            </div>
            <span className="w-20 shrink-0 text-right text-th-row font-semibold tabular-nums">{money(b.units * b.each)}<Bar value={(b.units * b.each) / wide} color="var(--th-action)" height={5} /></span>
            <Button className="shrink-0" kind={i === 0 ? 'primary' : 'secondary'} onClick={() => say(sellTo(p.id, b.nation), p.turns ? `Signed. ${amountGoods(p.res, b.units)} a turn to ${nameOf(b.nation)}, for ${p.turns} turns.` : `Sold ${amountGoods(p.res, b.units)} to ${nameOf(b.nation)} for ${money(b.units * b.each)}.`)}>Sell</Button>
          </div>
        ))}
    </article>
  );
}
