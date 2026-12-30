/** The Deals tab: our contracts, and asking a country for a new one. */
import { Country } from '@/ui/Country';
import { useMemo, useState } from 'react';
import { deals, cancelDeal, keepDeal, type Deal, type Offer } from '@/store/stockpiles';
import { renewStanding, dealIdea } from '@/store/dealDesk';
import { Owed } from './Owed';
import { Button } from '@/ui/kit';
import { money } from '@/lib/format';
import { bagWords } from '@/features/hud/BagChips';
import { countriesFor } from '@/store/orgStore';
import { openTable } from '@/store/meeting';
import { changed, field, nameOf, Note } from './common';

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

export function Deals({ me }: { me: string }) {
  const others = useMemo(() => countriesFor(me), [me]);
  const [said, setSaid] = useState<string | null>(null);
  const [sure, setSure] = useState<string | null>(null);
  const list = deals();
  return (
    <div className="flex flex-col gap-2 p-2">
      {list.length === 0 && <p className="text-th-row text-th-muted">No deals in goods yet. A deal fixes the price and the amount for a number of turns. Weapons on order are under Arms.</p>}
      {list.map((d) => (
        <div key={d.id} data-deal={d.partner} className="flex items-center gap-2 border-b border-th-hair pb-1">
          <div className="min-w-0 flex-1 text-th-row">
            <b><Country id={d.partner} /></b> <span className="text-th-muted">· turn {d.served} of {d.term}, {d.turnsLeft} to go{d.arrives < 0.995 ? ` · only ${Math.round(d.arrives * 100)}% gets through` : ''}</span>
            {(() => { const t = dealTerms(d); return (<>
              <p>Each turn: we send {t.send}; we get {t.get}.{d.family ? ' One part of a larger deal: they end together.' : ''}</p>
              <p className="text-th-muted">Whole term: {t.sendAll} out, {t.getAll} in.</p>
              <p className="text-th-muted">{d.cancelCost < 0 ? `Keeping it builds trust with them. Ending it now costs ${Math.abs(d.cancelCost)} points of their regard, and so does failing to deliver.${d.payBack > 0 ? ` What they paid ahead goes back too: ${money(d.payBack)}.` : ''}` : ''}</p>
            </>); })()}
          </div>
          {!d.family && <label className="flex shrink-0 items-center gap-2 text-th-label" title="Signed again by itself as it runs out, at the price it has then, if they still will"><input type="checkbox" checked={!!d.keep} onChange={(e) => { keepDeal(d.id, e.target.checked); changed(); }} />Goes on</label>}
          {sure === d.id ? (
            <>
              <Button kind="danger" className="shrink-0" title="They will think less of us" onClick={() => { cancelDeal(d.id); setSure(null); changed(); }}>End it</Button>
              <Button className="shrink-0" onClick={() => setSure(null)}>Keep</Button>
            </>
          ) : (
            <>
              <Button className="shrink-0" title="Run on for another term, at the price it has then" onClick={() => { const r = renewStanding(d.id); setSaid(r.ok ? null : r.reason ?? 'They will not renew'); changed(); }}>Renew</Button>
              <Button className="shrink-0" onClick={() => setSure(d.id)}>Cancel</Button>
            </>
          )}
        </div>
      ))}
      {said && <Note bad>{said}</Note>}
      <Owed />
      <div className="flex gap-2">
        <select aria-label="Make a new deal with" value="" onChange={(e) => openTable(e.target.value)} className={`${field} flex-1`}><option value="">Make a new deal with…</option>{others.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}</select>
        <Button title="Our advisor looks for a deal somebody would sign now" onClick={() => { const i = dealIdea(); if (i) openTable(i.deal.partner, i.deal); else setSaid('Our advisor sees no good deal now.'); }}>Suggest one</Button>
      </div>
    </div>
  );
}
