/** Offers other countries have made us: the Trade panel's third tab, and a section of the Inbox. */
import { useState } from 'react';
import { offers, answerOffer, dealWords } from '@/store/dealDesk';
import { Button } from '@/ui/kit';
import { useTradeTick, changed, Note } from './common';

export function Offers() {
  useTradeTick();
  const [said, setSaid] = useState<{ text: string; bad: boolean } | null>(null);
  const list = offers();
  const answer = (id: string, yes: boolean) => {
    const r = answerOffer(id, yes);
    setSaid(r.ok ? { text: yes ? 'Agreed. What is still to come is under Deals.' : 'Declined.', bad: false } : { text: r.reason ?? 'That did not work.', bad: true });
    changed();
  };
  return (
    <div className="flex flex-col gap-2 p-2">
      {said && <Note bad={said.bad}>{said.text}</Note>}
      {list.length === 0 && <p className="text-th-row text-th-muted">No offers waiting.</p>}
      {list.map((o, i) => (
        <article key={o.id} data-offer={o.partner} className="border-th border-th-ink bg-th-panel p-2 shadow-th-card">
          <p className="text-th-row font-semibold">{o.says}</p>
          <p className="text-th-label text-th-muted">{o.terms || o.favour || o.deal.give.some((i) => i.kind === 'made') ? '' : `${dealWords(o.deal).runs} · `}the offer goes away in {o.expiresIn} turn{o.expiresIn === 1 ? '' : 's'}</p>
          <div className="mt-1 flex justify-end gap-2">
            <Button className="min-h-9" onClick={() => answer(o.id, false)}>Decline</Button>
            <Button kind={i === 0 ? 'primary' : 'secondary'} className="min-h-9 px-4" onClick={() => answer(o.id, true)}>Accept</Button>
          </div>
        </article>
      ))}
    </div>
  );
}
