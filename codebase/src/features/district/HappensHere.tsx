/** What goes on in this province now: a flood, a strike in the port, a find, a fair (store/placeEvents). */
import { PLACE_ICON } from '@/config/placeEvents';
import { turnWord } from '@/lib/turnText';
import { useState } from 'react';
import { money } from '@/lib/format';
import { Button } from '@/ui/kit';
import { offerOf, titleOf, wordsOf } from '@/store/placeEvents';
import { happeningAt, useHappenings } from '@/store/placeState';
import { useSimStore } from '@/store/simStore';
import { Painted } from '@/ui/icons/Painted';

export function HappensHere({ pid }: { pid: number }) {
  const h = useSimStore((s) => Math.floor(s.gameHours / 24) * 24); useHappenings((s) => s.list);
  const [msg, setMsg] = useState(''), x = happeningAt(pid, h); if (!x) return null;
  const offer = offerOf(x), left = Math.max(1, Math.ceil((x.until - h) / 168)), state = x.done ? { flood: 'Help is there.', fair: 'It is a great one.', strike: 'Settled.', find: '' }[x.kind] : '';
  return (
    <div data-testid="happens-here" className="mb-2 flex gap-3 border-b border-th-hair pb-3">
      <span className="grid size-10 shrink-0 place-items-center border border-th-line"><Painted name={PLACE_ICON[x.kind]} size={24} /></span>
      <div className="min-w-0"><p className="text-th-row font-semibold">{titleOf(x)}</p><p className="text-th-label text-th-muted">{wordsOf(x)} {state} {x.kind !== 'find' && !x.done ? (x.kind === 'flood' ? `Help can still come for ${turnWord(left * 7)}.` : `${turnWord(left * 7)} more at most.`) : ''}</p>
        {offer && <Button kind="primary" className="mt-2" onClick={() => { const r = offer.run(); setMsg(r.ok ? '' : r.reason ?? 'Not possible'); }}>{offer.label}, {money(offer.cost)}</Button>}
        {msg && <p role="status" className="text-th-label text-th-war">{msg}</p>}
      </div>
    </div>
  );
}
