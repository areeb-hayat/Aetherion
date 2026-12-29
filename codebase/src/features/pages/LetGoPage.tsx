/** Letting units go (docs/SPEC_DOMINATION.md 7.4): sell them, scrap them, or keep them in reserve. Each says what it brings before it is done. */
import { useMemo, useState } from 'react';
import { bagText } from '@/store/stockpiles';
import { crewSize } from '@/store/manpower';
import { money } from '@/lib/format';
import { reserveUpkeep } from '@/store/recruit';
import { retire, scrapGoods, scrapOf } from '@/store/aging';
import { callUp, reserveWhyNot, reservesOf, RESERVE_TURNS, rests, toReserve } from '@/store/reserve';
import { canBeSold, listUnit, listWhyNot, ourPrice, wantedBy } from '@/store/usedMarket';
import { closePage } from '@/store/pages';
import { playerActor } from '@/store/diplomacyStore';
import { useDeals } from '@/store/dealState';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { sellThis } from '@/store/marketOpen';
import { unitName, type Unit } from '@/sim/units';
import type { Bag, StockId } from '@/config/stockpiles';
import { Flag } from '@/ui/Flag';
import { Sheet } from './PageHost';
import { UnitTile } from './CarrierPage';

const sum = <T,>(l: readonly T[], f: (x: T) => number) => l.reduce((n, x) => n + f(x), 0), men = (l: readonly Unit[]) => (Math.round(sum(l, (u) => crewSize(u.type)) / 100) * 100).toLocaleString('en-US');
const firstWhy = (l: readonly Unit[], why: (u: Unit) => string | null | undefined) => l.map(why).find((x) => x) ?? '';
export function LetGoPage({ ids }: { ids: readonly string[] }) {
  const all = useUnitStore((s) => s.units), listed = useDeals((s) => s.listed), us = all.filter((u) => ids.includes(u.id) && u.nation === playerActor()), [msg, setMsg] = useState(''), [did, setDid] = useState('');
  const asleep = us.filter(rests), up = us.filter((u) => !rests(u)), one = us.length === 1, key = up.map((u) => u.id).join(), buyers = useMemo(() => [...new Set(up.flatMap((u) => (canBeSold(u.type) ? wantedBy(u) : [])))], [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const N = useWorldStore.getState().nations;
  if (!us.length) return <Sheet title={did || 'It is gone'}><p className="letgo-gone">{did ? 'Its men go home and can be called again.' : 'It is no longer ours.'}</p></Sheet>;
  const sale = up.filter((u) => canBeSold(u.type) && !listWhyNot(u) && !listed.includes(u.id)), go = up.filter((u) => !reserveWhyNot(u)), wait = firstWhy(up, reserveWhyNot), keep = sum(go, (u) => u.upkeep ?? 0), goods = go.reduce<Bag>((b, u) => { for (const [k, v] of Object.entries(scrapGoods(u))) b[k as StockId] = (b[k as StockId] ?? 0) + v!; return b; }, {});
  const each = (l: readonly Unit[], f: (id: string) => { ok: boolean; reason?: string }, done: string) => { let n = 0, why = ''; for (const u of l) { const r = f(u.id); if (r.ok) n++; else why ||= r.reason ?? ''; } if (n) setDid(done); setMsg(n < l.length || !l.length ? why || 'Not possible' : done); };
  const onList = up.filter((u) => listed.includes(u.id));
  return (
    <Sheet title={one ? unitName(us[0]) : `${us.length} units`} sub={asleep.length === us.length ? 'In reserve' : one ? 'What shall become of it?' : 'What shall become of them?'} foot={<><p role="status">{msg || 'Nothing is done until you press one of the three'}</p><button data-plain type="button" className="page-two" onClick={closePage}>Leave {one ? 'it' : 'them'} as {one ? 'it is' : 'they are'}</button></>}>
      <div className="letgo">
        <div className="tile-grid">{us.map((u) => <UnitTile key={u.id} u={u} says={rests(u) ? 'In reserve' : listed.includes(u.id) ? 'For sale' : reserveWhyNot(u) ?? useWorldStore.getState().provinces.get(u.location)?.name} off={!rests(u) && !!reserveWhyNot(u)} />)}</div>
        {asleep.length > 0 && <section className="letgo-way"><h2>Call {asleep.length === 1 ? 'it' : 'them'} up</h2><b className="letgo-sum">{RESERVE_TURNS} turns</b><p>{men(asleep)} men come back, and {asleep.length === 1 ? 'it stands' : 'they stand'} where {asleep.length === 1 ? 'it was' : 'they were'} laid up.</p><button data-plain type="button" className="page-go" data-testid="call-up" onClick={() => each(asleep, callUp, `Ready in ${RESERVE_TURNS} turns`)}>Call up</button></section>}
        {up.length > 0 && <div className="letgo-ways">
          <section className="letgo-way"><h2>Sell</h2><b className="letgo-sum">{sale.length ? `About ${money(sum(sale, ourPrice))}` : onList.length ? 'On the list' : 'Nobody buys it'}</b>
            <p>{sale.length || onList.length ? 'It stays ours until somebody buys it.' : firstWhy(up, listWhyNot) || 'Men are not for sale, only weapons.'}</p>
            {buyers.length > 0 && <p className="letgo-flags">{buyers.slice(0, 4).map((n) => <span key={n}><Flag iso2={N.get(n)?.flag ?? null} />{N.get(n)?.name}</span>)}<small>{buyers.length === 1 ? 'has' : `${buyers.length > 4 ? `and ${buyers.length - 4} more ` : ''}have`} too few of these</small></p>}
            {onList.length > 0 && <button data-plain type="button" className="meet-chip" onClick={() => each(onList, (id) => listUnit(id, false), 'Off the list')}>Take {onList.length > 1 ? 'them' : 'it'} off the list</button>}
            <button data-plain type="button" className="page-go" data-testid="letgo-sell" disabled={!sale.length} onClick={() => { if (one) { closePage(); sellThis({ unit: us[0].id }); } else each(sale, (id) => listUnit(id, true), `${sale.length} are on the list`); }}>{sale.length > 1 ? `Offer ${sale.length} for sale` : 'Offer for sale'}</button></section>
          <section className="letgo-way"><h2>Scrap</h2><b className="letgo-sum">{money(sum(go, scrapOf))}</b>
            <p>{Object.keys(goods).length ? `${bagText(goods)} come back. ` : ''}{men(go)} men go home and can be called again.{keep > 0 ? ` We save ${money(keep / 52)} a turn.` : ''} It is gone for good.</p>
            <button data-plain type="button" className="page-go" data-testid="letgo-scrap" disabled={!go.length} title={wait || undefined} onClick={() => each(go, retire, one ? `${unitName(us[0])} is gone` : `${go.length} units are gone`)}>Scrap {go.length > 1 ? go.length : 'it'}</button></section>
          <section className="letgo-way"><h2>Keep in reserve</h2><b className="letgo-sum">{keep > 0 ? `${money(sum(go, reserveUpkeep) / 52)} a turn` : 'Costs next to nothing'}</b>
            <p>Locked away and greased.{keep > 0 ? ` In service it costs ${money(keep / 52)} a turn.` : ' It burns no oil and needs no food.'} It cannot fight, and takes {RESERVE_TURNS} turns to come back.</p>
            <button data-plain type="button" className="page-go" data-testid="letgo-rest" disabled={!go.length} title={wait || undefined} onClick={() => each(go, toReserve, go.length > 1 ? `${go.length} are in reserve` : 'It is in reserve')}>Put in reserve</button></section>
        </div>}
        {wait && up.length > 0 && <p className="text-th-war">{wait}</p>}
        {(() => { const rest = reservesOf(playerActor() ?? '').filter((u) => !ids.includes(u.id)); return rest.length > 0 && <section><h2>Also in reserve</h2><div className="tile-grid">{rest.map((u) => <UnitTile key={u.id} u={u} says="In reserve"><button data-plain type="button" className="tile-do" onClick={() => each([u], callUp, `${unitName(u)} is back in ${RESERVE_TURNS} turns`)}>Call up</button></UnitTile>)}</div></section>; })()}
      </div>
    </Sheet>
  );
}
