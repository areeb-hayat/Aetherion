/** Calling friends into a war of ours: who would come, for what, and who would not. */
import { useState } from 'react';
import { Flag } from '@/ui/Flag';
import { Button } from '@/ui/kit';
import { callAlly, callOdds } from '@/store/statecraft';
import { askIn, priceOf } from '@/store/allies';
import { bindsToFight } from '@/config/diplomacy';
import { pactPartnersOf } from '@/sim/diplomacy';
import { sideOf } from '@/sim/war';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';

const named = (n: string, says: string) => `${useWorldStore.getState().nations.get(n)?.name ?? n}: ${says}`;
/** Our friends and what each would do in this war: who fights beside us, and for what; who sends supplies; who neither. The ones that come stand first. */
export function CallFriends({ pk, us }: { pk: string; us: string }) {
  const [said, setSaid] = useState(''), [all, setAll] = useState(false);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const war = useDiplomacyStore((s) => s.wars[pk]);
  if (!war || !sideOf(war, us)) return null;
  const sworn = [...new Set([...pactPartnersOf(us), ...Object.entries(useDiplomacyStore.getState().treaties).filter(([k, l]) => k.split('|').includes(us) && bindsToFight(l)).map(([k]) => k.split('|').find((n) => n !== us)!)])].filter((n) => !sideOf(war, n));
  const rows = sworn.map((n) => ({ n, o: callOdds(pk, n, us) })).sort((a, b) => Number(b.o.join) - Number(a.o.join) || Number(b.o.supplies) - Number(a.o.supplies) || b.o.score - a.o.score);
  if (!rows.length) return null;
  return (
    <div className="mb-3" data-testid="call-friends">
      <h3 className="mb-1 text-th-row font-semibold">Call on a friend</h3>
      {said && <p className="mb-2 text-th-row font-semibold">{said}</p>}
      <ul>
        {rows.slice(0, all ? undefined : 4).map(({ n, o }) => { const price = o.join ? priceOf(pk, n) : null; return (
          <li key={n} className="flex items-center gap-2 border-b border-th-hair py-2">
            <Flag iso2={useWorldStore.getState().nations.get(n)?.flag ?? null} className="h-5 w-8 shrink-0" />
            <p className="min-w-0 flex-1 text-th-label"><b className="block text-th-row">{useWorldStore.getState().nations.get(n)?.name ?? n}</b>{o.says}{price ? `, but it ${price.says}` : ''}</p>
            {o.join ? <Button onClick={() => { const r = askIn(pk, n); setSaid(r.ok ? r.says : named(n, r.says)); }}>{price ? 'Agree' : 'Ask to join'}</Button> : o.supplies ? <Button kind="secondary" onClick={() => setSaid(named(n, callAlly(pk, n, 'supplies').reason ?? 'It sends supplies'))}>Ask for supplies</Button> : null}
          </li>); })}
      </ul>
      {rows.length > 4 && <button className="mt-2 text-th-label font-semibold underline" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${rows.length}`}</button>}
    </div>
  );
}
