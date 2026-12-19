/** What can be done about a notice, on the notice itself: answer the offer it brings, reply to the country it names, buy what is running out,
 *  or go where it happened. Nothing here is a new rule: each button is an existing order. */
import { useState } from 'react';
import { useDialogueStore, type Proposal } from '@/store/dialogueStore';
import { answerProposal } from '@/sim/dialogueEngine';
import { dipOrders, dipClick, useArmed } from '@/store/dipRing';
import { playerActor } from '@/store/diplomacyStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useUIStore } from '@/store/uiStore';
import { effectiveForeignPolicyNation, isSovereign } from '@/sim/sovereignty';
import { capitalProvinceOf } from '@/sim/territory';
import { mapControl } from '@/map/mapControl';
import { STOCK_IDS, STOCKS } from '@/config/stockpiles';
import { openTrade } from '@/features/state/TradePanel';
import { actionFor } from './alerts';
import type { GameEvent } from '@/types';

const YES: Record<Proposal['kind'], string> = { TREATY: 'Accept', CEASEFIRE: 'Agree', ULTIMATUM: 'Comply' };
const NO: Record<Proposal['kind'], string> = { TREATY: 'Reject', CEASEFIRE: 'Fight on', ULTIMATUM: 'Defy' };
const btn = 'border-th border-th-ink px-2 text-th-label font-bold';

/** The other country a notice speaks of (the longest name found, so "Niger" does not answer for "Nigeria"). */
function namedNation(e: GameEvent): string | null {
  if (e.category !== 'DIPLOMATIC' && e.category !== 'MILITARY') return null;
  if (e.headline.startsWith('World desk')) return null;
  const me = playerActor();
  if (!me) return null;
  const text = `${e.headline} ${e.detail ?? ''}`;
  let found: { id: string; name: string } | null = null;
  for (const [id, n] of useWorldStore.getState().nations) {
    if (n.name.length > (found?.name.length ?? 3) && text.includes(n.name) && isSovereign(id) && effectiveForeignPolicyNation(id) !== effectiveForeignPolicyNation(me)) found = { id, name: n.name };
  }
  return found?.id ?? null;
}

function openNation(id: string) {
  const pid = capitalProvinceOf(id);
  const p = pid === null ? undefined : useWorldStore.getState().provinces.get(pid);
  if (!p?.centroid) return;
  useUIStore.getState().select(p.id);
  mapControl.focus(p.centroid[0], p.centroid[1], 'keep');
}

export function NoticeActions({ event, onDone }: { event: GameEvent; onDone?: () => void }) {
  const pending = useDialogueStore((s) => s.pending);
  const armed = useArmed((s) => s.armed);
  const [said, setSaid] = useState('');
  const nation = namedNation(event);
  const offer = nation ? pending.find((p) => p.from === nation) : undefined;
  const short = event.category === 'ECONOMIC' ? STOCK_IDS.find((id) => event.headline.startsWith(STOCKS[id].label) && /run/.test(event.headline)) : undefined;
  const other = actionFor(event);
  const stop = (run: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); run(); };
  const answer = (p: Proposal, yes: boolean) => {
    const taken = useDialogueStore.getState().take(p.id);
    if (taken) answerProposal(taken, yes, useSimStore.getState().gameHours);
    setSaid(yes ? 'Answered: yes' : 'Answered: no');
  };
  const replies = nation ? dipOrders(nation).filter((o) => o.id === 'talk' || o.id === 'threaten') : [];
  if (said) return <p className="mt-1 text-th-label font-semibold">{said}</p>;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1" data-testid="notice-actions">
      {offer && <>
        <button onClick={stop(() => answer(offer, true))} className={`${btn} bg-green-300 text-th-ink`} title={offer.headline}>{YES[offer.kind]}</button>
        <button onClick={stop(() => answer(offer, false))} className={`${btn} bg-red-300 text-th-ink`} title={offer.consequence}>{NO[offer.kind]}</button>
      </>}
      {replies.map((o) => (
        <button key={o.id} disabled={o.tone === 'bad'} title={o.why} onClick={stop(() => { const r = dipClick(nation!, o); setSaid(r === 'Done' ? (o.id === 'talk' ? 'Relations improved' : 'Denounced') : r); })}
          className={`${btn} bg-th-header text-th-ink disabled:opacity-40`}>
          {armed === o.id ? 'Sure?' : o.id === 'talk' ? 'Improve ties' : 'Denounce'}
        </button>
      ))}
      {nation && <button onClick={stop(() => { openNation(nation); onDone?.(); })} className={`${btn} bg-th-header text-th-ink`}>Open country</button>}
      {short && <button onClick={stop(() => { openTrade(short); onDone?.(); })} className={`${btn} bg-th-action text-th-onAction`}>Buy {STOCKS[short].label.toLowerCase()}</button>}
      {other && !offer && <button onClick={stop(() => { onDone?.(); other.run(); })} className={`${btn} bg-th-action text-th-onAction`}>{other.label}</button>}
    </div>
  );
}

/** Whether a notice has anything to press: such a notice stays up longer. */
export const hasActions = (e: GameEvent): boolean => !!namedNation(e) || !!actionFor(e) || e.category === 'ECONOMIC';
