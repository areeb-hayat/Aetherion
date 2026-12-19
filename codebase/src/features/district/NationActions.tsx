/** What we can do to the nation that holds the picked province, on the right-hand panel (it replaces the ring on the map).
 *  The colour is the likely answer: green open and warm, amber open but thin, red refused (the reason is written under it). Keys 1 to 5 press them. */
import { useState } from 'react';
import { dipOrders, dipClick, useArmed } from '@/store/dipRing';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { ActionGlyph } from '@/ui/icons/actions';

const WORD: Record<string, string> = { talk: 'Improve', trade: 'Trade', ally: 'Ally', threaten: 'Denounce', war: 'War' };
const TONE = { good: 'bg-green-300', fair: 'bg-amber-300', bad: 'bg-red-300' } as const;

export function NationActions({ target }: { target: string }) {
  useDiplomacyStore((s) => s.rev);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const armed = useArmed((s) => s.armed);
  const [say, setSay] = useState('');
  const orders = dipOrders(target);
  const refused = orders.find((o) => o.tone === 'bad' && o.why);
  return (
    <div data-testid="nation-actions" className="mb-2">
      <div className="grid grid-cols-5 gap-1">
        {orders.map((o, i) => (
          <button key={o.id} data-dip={o.id} title={`${WORD[o.id]} (${i + 1})${o.why ? ': ' + o.why : ''}`} onClick={() => setSay(dipClick(target, o))}
            className={`flex min-h-12 flex-col items-center justify-center border-th border-th-ink text-th-micro font-semibold leading-tight text-th-ink ${armed === o.id ? 'bg-th-action' : TONE[o.tone]}`}>
            <ActionGlyph name={o.icon} size={18} />
            {armed === o.id ? 'Sure?' : WORD[o.id]}
          </button>
        ))}
      </div>
      <p role="status" className="mt-0.5 text-th-label text-th-muted">{say || (refused ? `${WORD[refused.id]}: ${refused.why}` : 'Green is likely, red is refused.')}</p>
    </div>
  );
}
