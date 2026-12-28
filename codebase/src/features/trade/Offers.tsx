/** Offers other countries have made us: the Trade panel's third tab, and a section of the Inbox. */
import { FlagRow } from '@/ui/Country';
import { useState } from 'react';
import { offers, answerOffer, dealWords } from '@/store/dealDesk';
import { openTable } from '@/store/meeting';
import { acceptOffer } from '@/store/acceptOffer';
import { Button } from '@/ui/kit';
import { useTradeTick, changed, Note } from './common';

export function Offers() {
  useTradeTick();
  const [said, setSaid] = useState<{ text: string; bad: boolean } | null>(null);
  const list = offers();
  const answer = (id: string, yes: boolean) => {
    const o = list.find((x) => x.id === id), r = yes && o ? acceptOffer(o) : answerOffer(id, yes); if (!r) return;
    setSaid(r.ok ? { text: yes ? 'Agreed. What is still to come is under Deals.' : 'Declined.', bad: false } : { text: r.reason ?? 'That did not work.', bad: true });
    changed();
  };
  return (
    <div className="flex flex-col">
      {said && <Note bad={said.bad}>{said.text}</Note>}
      {list.length === 0 && <p className="text-th-row text-th-muted">No offers waiting.</p>}
      {list.map((o, i) => (
        <article key={o.id} data-offer={o.partner} className="border-b border-th-hair px-2 py-3">
          <p className="flex items-start gap-2 text-th-row font-semibold"><FlagRow ids={[o.partner]} /><span className="whitespace-pre-line">{o.says}</span></p>
          <p className="text-th-label text-th-muted">{o.terms || o.favour || o.deal.give.some((i) => i.kind === 'made') ? '' : `${dealWords(o.deal).runs} · `}the offer goes away in {o.expiresIn} turn{o.expiresIn === 1 ? '' : 's'}</p>
          <div className="mt-1 flex justify-end gap-2">
            <Button onClick={() => answer(o.id, false)}>Decline</Button>
            {!o.terms && <Button title="Sit down with them over their offer" onClick={() => openTable(o.partner, o.deal, o.id)}>Negotiate</Button>}
            <Button kind={i === 0 ? 'primary' : 'secondary'} onClick={() => answer(o.id, true)}>Accept</Button>
          </div>
        </article>
      ))}
    </div>
  );
}
