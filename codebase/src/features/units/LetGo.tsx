/** Letting units go, one or many (docs/SPEC_REALISM.md 6): disbanded for the scrap, or put on the world's list of used ships and aircraft. What each brings is said first. */
import { useState } from 'react';
import { money } from '@/lib/format';
import { ageView, retire, scrapOf } from '@/store/aging';
import { useDeals } from '@/store/dealState';
import { crewSize } from '@/store/manpower';
import { canBeSold, listUnit, listWhyNot, ourPrice } from '@/store/usedMarket';
import type { Unit } from '@/sim/units';
import { Button } from '@/ui/kit';
import { openMarket, sellThis } from '@/store/marketOpen';

const people = (n: number) => Math.round(n / 100) * 100;
export function LetGo({ units }: { units: readonly Unit[] }) {
  const listed = useDeals((s) => s.listed), [sure, setSure] = useState(''), [said, setSaid] = useState(''), key = units.map((u) => u.id).join();
  const go = units.filter((u) => !ageView(u).retireWhy), sale = units.filter((u) => canBeSold(u.type)), on = sale.filter((u) => listed.includes(u.id)), can = sale.filter((u) => !listed.includes(u.id) && !listWhyNot(u));
  const each = (l: readonly Unit[], f: (id: string) => { ok: boolean; reason?: string }, done: (n: number) => string) => { let n = 0, why = ''; for (const u of l) { const r = f(u.id); if (r.ok) n++; else why ||= r.reason ?? ''; } setSure(''); setSaid(n ? `${done(n)}${n < l.length ? ` ${l.length - n} could not: ${why}` : ''}` : why || 'Not possible'); };
  const many = units.length > 1, back = go.reduce((n, u) => n + crewSize(u.type), 0), scrap = go.reduce((n, u) => n + scrapOf(u), 0), keep = go.reduce((n, u) => n + (u.upkeep ?? 0), 0);
  return (
    <div className="space-y-2" data-testid="let-go">
      {can.length === 1 && <Button className="w-full" title="We name the price. It stays ours until somebody buys it" onClick={() => sellThis({ unit: can[0].id })}>Sell it, about {money(ourPrice(can[0]))}</Button>}
      {can.length > 1 && <Button className="w-full" title="Each at what it is worth. They stay ours until somebody buys them" onClick={() => each(can, (id) => listUnit(id, true), (n) => (n > 1 ? `${n} are on the list.` : 'It is on the list.'))}>{`Offer ${can.length} for sale, about ${money(can.reduce((n, u) => n + ourPrice(u), 0))} in all`}</Button>}
      {on.length === 1 && <Button className="w-full" onClick={() => openMarket('ours', on[0].id)}>For sale at {money(ourPrice(on[0]))}: price and who looked</Button>}
      {on.length > 0 && <Button className="w-full" onClick={() => each(on, (id) => listUnit(id, false), () => 'Off the list.')}>{on.length > 1 ? `Take ${on.length} off the list` : 'Take it off the market'}</Button>}
      {sure === key ? (
        <div className="space-y-2 border-th border-th-line bg-th-header p-2">
          <p className="text-th-row">{many ? `${go.length} units leave` : 'It leaves'} the army for good. {people(back).toLocaleString('en-US')} soldiers go home and can be called again; the scrap brings {money(scrap)}{keep > 0 ? `, and we save ${money(keep)} a year` : ''}.</p>
          <div className="flex gap-2"><Button kind="danger" className="flex-1" onClick={() => each(go, retire, (n) => (n > 1 ? `${n} disbanded.` : 'Disbanded.'))}>Yes, disband</Button><Button className="flex-1" onClick={() => setSure('')}>Keep {many ? 'them' : 'it'}</Button></div>
        </div>
      ) : <Button className="w-full" disabled={!go.length} title={go.length ? 'Out of the army for good' : ageView(units[0]).retireWhy ?? ''} onClick={() => { setSaid(''); setSure(key); }}>{many ? `Disband${go.length < units.length ? ` ${go.length} of them` : ''}` : 'Disband'}</Button>}
      {said && <p role="status" className="text-th-label">{said}</p>}
    </div>
  );
}
