/** Putting a deal together: what we give, what we get, and their answer while we do (S7c; the looks are S13's). */
import { playerActor } from '@/store/diplomacyStore';
import { typedToUnits, typedUnit, unitsToTyped } from '@/lib/amount';
import { stockView } from '@/store/stockpiles';
import { useMemo, useState } from 'react';
import { STOCK_IDS, STOCKS, type StockId } from '@/config/stockpiles';
import { CONTRACT_TURNS } from '@/config/stockMarket';
import type { Deal, DealItem } from '@/sim/deals';
import { dealWords, namePrice, quoteDeal, sendDeal, thingsWith } from '@/store/dealDesk';
import { useWorldStore } from '@/store/worldStore';
import { sitesFor } from '@/store/leaseTerms';
import { baseName } from '@/store/overseas';
import { BASES } from '@/config/overseas';
import { designWord } from '@/config/armsDictionary';
import { lotOf } from '@/store/armsOrders';
import { useZoneSelect } from '@/features/units3d/zoneSelect';
import { useSimStore } from '@/store/simStore';
import { countriesFor } from '@/store/orgStore';
import { Button } from '@/ui/kit';
import { changed, field, nameOf, Choice, Line, Note } from './common';

const provinceName = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
const same = (a: DealItem, b: DealItem) => JSON.stringify(a) === JSON.stringify(b);

/** A fair amount to begin with: a turn of what we use of it, or a tenth of that each turn. */
const someOf = (id: StockId, standing: boolean): number => Math.max(1, Math.round((stockView(playerActor() ?? '').find((r) => r.id === id)?.used ?? 10) * (standing ? 0.1 : 1)));

function Side({ who, title, items, partner, res, standing, set }: { who: 'us' | 'them'; title: string; items: DealItem[]; partner: string; res: StockId; standing: boolean; set: (x: DealItem[]) => void }) {
  const day = useSimStore((s) => Math.floor(s.gameHours / 168));
  const things = useMemo(() => { void day; return partner ? thingsWith(partner, who) : []; }, [partner, who, day]);
  const picked = useZoneSelect();
  const each = standing ? ({ each: true } as const) : {};
  const put = (k: number, i: DealItem) => set(items.map((x, q) => (q === k ? i : x)));
  const num = (label: string, value: number, go: (n: number) => void, step = 1) => <input aria-label={label} type="number" min={0} step={step} value={value} onChange={(e) => go(Math.max(0, Number(e.target.value) || 0))} className={`${field} w-24 `} />;
  return (
    <div data-side={who} className="flex flex-col gap-1 border-t border-th-hair pt-1">
      <p className="text-th-label font-semibold">{title}</p>
      {items.map((i, k) => (
        <div key={k} className="flex flex-wrap items-center gap-2 text-th-row">
          {i.kind === 'money' && <>{num('Millions of dollars', i.amount / 1e6, (n) => put(k, { ...i, amount: n * 1e6 }))}<span>million dollars{i.each ? ' a turn' : ''}</span></>}
          {i.kind === 'goods' && <>{num('Amount', unitsToTyped(i.res, i.units), (n) => put(k, { ...i, units: typedToUnits(i.res, n) }), unitsToTyped(i.res, 1))}<span>{typedUnit(i.res)} of</span><select aria-label="Resource" value={i.res} onChange={(e) => { const r = e.target.value as StockId; put(k, { ...i, res: r, units: someOf(r, standing) }); }} className={field}>{STOCK_IDS.map((r) => <option key={r} value={r}>{STOCKS[r].label}</option>)}</select>{i.each && <span>a turn</span>}</>}
          {i.kind === 'loan' && <>
            <span>A loan of</span>{num('Loan in millions of dollars', i.amount / 1e6, (n) => put(k, { ...i, amount: n * 1e6 }), 10)}<span>million dollars at</span>{num('Interest a year, percent', Math.round(i.rate * 1000) / 10, (n) => put(k, { ...i, rate: n / 100 }), 0.1)}<span>% over</span>{num('Turns to pay back', i.turns, (n) => put(k, { ...i, turns: Math.floor(n) }), 13)}<span>turns</span>
            {who === 'them' && <select aria-label="What we pledge" value={i.pledge ?? ''} onChange={(e) => put(k, { ...i, pledge: (e.target.value || undefined) as 'stock' | undefined })} className={field}><option value="">Nothing pledged</option><option value="stock">Our depots pledged</option><option value="stakes">What we own abroad pledged</option></select>}
          </>}
          {i.kind === 'base' && !i.renew && <>
            <span>Ground for our</span>
            <select aria-label="Size" value={i.size} onChange={(e) => put(k, { ...i, size: Number(e.target.value) as 1 | 2 | 3 })} className={field}>{([1, 2, 3] as const).map((n) => <option key={n} value={n}>{baseName(i.base, n)}</option>)}</select>
            <span>in</span>
            <select aria-label="Where" value={i.zone !== undefined ? 'zone' : i.province ?? ''} onChange={(e) => { const v = e.target.value; if (v === 'zone') put(k, { ...i, province: picked.pid!, zone: picked.zone! }); else put(k, { ...i, province: Number(v), zone: undefined }); }} className={field}>
              {sitesFor(partner, i.base).map((s) => <option key={s.province} value={s.province}>{s.name}</option>)}
              {i.zone === undefined && i.province !== undefined && !sitesFor(partner, i.base).some((s) => s.province === i.province) && <option value={i.province}>{provinceName(i.province)}</option>}
              {(i.zone !== undefined || (picked.zone !== null && picked.pid !== null && useWorldStore.getState().provinces.get(picked.pid)?.nationId === partner)) && <option value="zone">The zone picked on the map ({provinceName(i.zone !== undefined ? i.province! : picked.pid!)})</option>}
            </select>
            <span>for</span>{num('Rent in millions of dollars a year', Math.round((i.rent ?? 0) / 1e5) / 10, (n) => put(k, { ...i, rent: n * 1e6 }), 1)}<span>million dollars a year, over</span>
            <select aria-label="Turns of the lease" value={i.turns} onChange={(e) => put(k, { ...i, turns: Number(e.target.value) })} className={field}>{[...new Set([...BASES.lease.terms, i.turns ?? BASES.lease.standard])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n}</option>)}</select><span>turns</span>
          </>}
          {i.kind === 'units' && num('How many', i.count, (n) => put(k, { ...i, count: Math.max(1, Math.floor(n)) }))}
          {i.kind === 'made' && <>{num('How many', i.count, (n) => put(k, { ...i, count: Math.max(1, Math.floor(n)) }), lotOf(i.design))}<span>{designWord(i.count, i.design)}, built new, at</span>{num('Millions of dollars for one', i.price / 1e6, (n) => put(k, { ...i, price: n * 1e6 }), 0.1)}<span>million dollars each as they arrive</span></>}
          {i.kind !== 'money' && i.kind !== 'goods' && i.kind !== 'loan' && i.kind !== 'made' && (i.kind !== 'base' || i.renew) && <span className="min-w-0 flex-1">{things.find((t) => same(t.item, i.kind === 'units' ? { ...i, count: 1 } : i))?.text ?? 'No longer possible'}</span>}
          <Button onClick={() => set(items.filter((_, q) => q !== k))}>Remove</Button>
        </div>
      ))}
      <select aria-label={`Add to what ${who === 'us' ? 'we give' : 'we get'}`} value="" className={field} disabled={!partner}
        onChange={(e) => { const v = e.target.value; if (v === 'money') set([...items, { kind: 'money', amount: 1e8, ...each }]); else if (v === 'goods') set([...items, { kind: 'goods', res, units: someOf(res, standing), ...each }]); else if (v) set([...items, things[Number(v)].item]); }}>
        <option value="">Add…</option>
        <option value="money">Money</option>
        <option value="goods">Goods</option>
        {things.map((t, k) => <option key={k} value={k}>{t.text}</option>)}
      </select>
    </div>
  );
}

export function NewDeal({ me, res, partner: first, start, done }: { me: string; res: StockId; partner?: string; start?: Deal; done: () => void }) {
  const [deal, setDeal] = useState<Deal>(start ?? { partner: first ?? '', give: [], get: [], turns: 13 });
  const [said, setSaid] = useState<{ text: string; bad: boolean } | null>(null);
  const day = useSimStore((s) => Math.floor(s.gameHours / 24));
  const change = (d: Partial<Deal>) => { setSaid(null); setDeal((x) => ({ ...x, ...d })); };
  const empty = !deal.give.length && !deal.get.length;
  const answer = useMemo(() => { void day; return deal.partner && !empty ? quoteDeal(deal) : null; }, [deal, empty, day]);
  const others = useMemo(() => countriesFor(me), [me]);
  const standing = deal.turns > 1;
  const run = (turns: number) => { const fix = (l: DealItem[]) => l.map((i) => (i.kind === 'money' || i.kind === 'goods' ? { ...i, each: turns > 1 ? (true as const) : undefined } : i)); change({ turns, give: fix(deal.give), get: fix(deal.get) }); };
  const send = () => {
    const r = sendDeal(deal);
    setSaid(r.ok ? { text: r.waits ? `Sent. ${nameOf(deal.partner)} answers in ${r.waits} turns.` : `Agreed with ${nameOf(deal.partner)}.`, bad: false } : { text: r.reason ?? 'They say no.', bad: true });
    if (r.ok) setDeal((x) => ({ ...x, give: [], get: [] }));
    changed();
  };
  const price = () => { const p = namePrice(deal); if (p) change(p); else { const a = quoteDeal(deal); setSaid({ text: [`Money alone would not settle this. ${a.says}.`, ...a.why.map((w) => `${w.title}: ${w.says}`)].join(' '), bad: true }); } };
  return (
    <div data-testid="new-deal" className="flex flex-col gap-2 border border-th-hair bg-th-panel p-2 shadow-th-card">
      <Line label="Country">
        <select aria-label="Country" value={deal.partner} onChange={(e) => { const own = (l: DealItem[]) => l.filter((i) => i.kind === 'money' || i.kind === 'goods'); change({ partner: e.target.value, give: own(deal.give), get: own(deal.get) }); }} className={`${field} flex-1`}>
          <option value="">Choose a country</option>
          {others.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
        </select>
      </Line>
      <Line label="Turns"><Choice label="How long" value={deal.turns} onChange={run} options={CONTRACT_TURNS.map((v) => ({ v, text: v === 1 ? 'Once' : String(v) }))} /></Line>
      <Side who="us" title="We give" items={deal.give} partner={deal.partner} res={res} standing={standing} set={(give) => change({ give })} />
      <Side who="them" title="We get" items={deal.get} partner={deal.partner} res={res} standing={standing} set={(get) => change({ get })} />
      {answer && !said && (
        <div data-testid="deal-answer">
          <Note bad={!answer.ok}>{answer.says}.</Note>
          {answer.why.map((w) => <p key={w.title} className="text-th-label"><b>{w.title}:</b> {w.says}</p>)}
          {answer.counters.length > 0 && <p className="mt-1 text-th-label font-semibold">They would sign this instead:</p>}
          {answer.counters.map((c) => <Button key={c.says} className="mt-1 w-full" title={`We give ${dealWords(c.deal).give}. We get ${dealWords(c.deal).get}.`} onClick={() => change(c.deal)}>{c.says}</Button>)}
        </div>
      )}
      {said && <Note bad={said.bad}>{said.text}</Note>}
      <div className="flex justify-end gap-2">
        <Button onClick={done}>Close</Button>
        <Button disabled={!deal.partner || empty} onClick={price}>Let them name the price</Button>
        <Button kind="primary" disabled={!answer} onClick={send}>Send</Button>
      </div>
    </div>
  );
}
