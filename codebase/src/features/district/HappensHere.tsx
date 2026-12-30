/** What goes on in this province now: a flood, a strike in the port, a find, a fair (store/placeEvents). */
import { PLACE_ICON } from '@/config/placeEvents';
import { turnWord } from '@/lib/turnText';
import { useState } from 'react';
import { money } from '@/lib/format';
import { Button } from '@/ui/kit';
import { offerOf, titleOf, wordsOf } from '@/store/placeEvents';
import { happeningAt, useHappenings } from '@/store/placeState';
import { useSimStore } from '@/store/simStore';
import { DISASTERS } from '@/config/disasters';
import { disasterAt, useDisasters } from '@/store/disasterState';
import { titleOf as calamity, wordsOf as calamityWords } from '@/store/disasters';
import { openPage } from '@/store/pages';
import { Painted } from '@/ui/icons/Painted';

/** A disaster that is here, or on its way. */
function CalamityHere({ pid }: { pid: number }) {
  useDisasters((s) => s.list); const d = disasterAt(pid); if (!d) return null;
  return (
    <div data-testid="calamity-here" className="mb-2 flex gap-3 border-b border-th-hair pb-3"><span className="grid size-10 shrink-0 place-items-center border border-th-line"><Painted name={DISASTERS[d.kind].icon} size={24} /></span>
      <div className="min-w-0"><p className="text-th-row font-semibold">{d.struck ? calamity(d) : `${DISASTERS[d.kind].label} on its way`}</p><p className="text-th-label text-th-muted">{d.struck ? calamityWords(d) : 'We see it a turn ahead. There is time to bring people out.'}</p>
        <Button kind="primary" className="mt-2" data-noorder onClick={() => openPage({ kind: 'disaster', id: d.id })}>See what we can do</Button></div></div>
  );
}
export function HappensHere({ pid }: { pid: number }) {
  const h = useSimStore((s) => Math.floor(s.gameHours / 24) * 24); useHappenings((s) => s.list);
  const [msg, setMsg] = useState(''), x = happeningAt(pid, h); if (!x) return <CalamityHere pid={pid} />;
  const offer = offerOf(x), left = Math.max(1, Math.ceil((x.until - h) / 168)), state = x.done ? { fair: 'It is a great one.', strike: 'Settled.', find: '' }[x.kind] : '';
  return (
    <><CalamityHere pid={pid} /><div data-testid="happens-here" className="mb-2 flex gap-3 border-b border-th-hair pb-3">
      <span className="grid size-10 shrink-0 place-items-center border border-th-line"><Painted name={PLACE_ICON[x.kind]} size={24} /></span>
      <div className="min-w-0"><p className="text-th-row font-semibold">{titleOf(x)}</p><p className="text-th-label text-th-muted">{wordsOf(x)} {state} {x.kind !== 'find' && !x.done ? `${turnWord(left * 7)} more at most.` : ''}</p>
        {offer && <Button kind="primary" className="mt-2" onClick={() => { const r = offer.run(); setMsg(r.ok ? '' : r.reason ?? 'Not possible'); }}>{offer.label}, {money(offer.cost)}</Button>}
        {msg && <p role="status" className="text-th-label text-th-war">{msg}</p>}
      </div>
    </div></>
  );
}
