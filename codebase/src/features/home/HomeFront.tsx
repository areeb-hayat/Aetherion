/** Politics at home (docs/SPEC_SHIP.md 10): how the vote would go, who wants what, what we promised, what people remember. */
import { useState } from 'react';
import { GROUPS, type GroupId } from '@/config/home';
import { POPS } from '@/config/pops';
import { turnsText } from '@/lib/turnText';
import { governmentFor } from '@/sim/economy';
import { popsFor } from '@/sim/popsView';
import { familyOf } from '@/sim/regime';
import { openTopic } from '@/store/askOrder';
import { usePleas } from '@/store/pleaState';
import { poll, promiseBlocked, promisesAllowed, promiseWish, useHome, wishViews, type WishView } from '@/store/home';
import { holderOf } from '@/store/peopleStore';
import { useSimStore } from '@/store/simStore';
import { order } from '@/store/undo';
import { moodOf } from '@/store/barFacts';
import { Button, Section } from '@/ui/kit';
import { Face } from '@/ui/kit/pictures';

const PARTY = ['#3f6fa8', '#a8482b', '#7a6a3a'];
/** Us against the rest: one bar, a line at the half. */
export function PollBar({ me }: { me: string }) {
  const p = poll(me); if (!p) return null;
  const rivals = p.rivals;
  return (
    <div data-testid="poll" className="mt-4 border-t border-th-hair pt-3">
      <p className="flex items-baseline justify-between text-th-row font-semibold"><span>{p.kind === 'vote' ? 'If they voted today' : 'If it were settled today'}</span><span className="text-th-label text-th-muted">{p.kind === 'vote' ? 'The vote is' : 'The struggle at the top is'} in {turnsText(p.turns)}</span></p>
      <div role="img" aria-label={`We ${Math.round(p.ours)}, ${rivals.map((r) => `${r.party} ${Math.round(r.share)}`).join(', ')}`} className="relative mt-2 flex h-6 gap-px overflow-hidden">
        <span className={`h-full transition-all duration-th ${p.ahead ? 'bg-th-good' : 'bg-th-war'}`} style={{ width: `${p.ours}%` }} />
        {rivals.map((r, i) => <span key={r.party} title={`${r.party}: ${Math.round(r.share)}`} className="h-full transition-all duration-th" style={{ width: `${r.share}%`, background: PARTY[i], opacity: 0.8 }} />)}
        <span className="absolute inset-y-0 left-1/2 w-0.5 bg-th-ink" />
      </div>
      <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-th-label">
        <li className="flex items-baseline gap-2"><span className={`h-2 w-2 shrink-0 ${p.ahead ? 'bg-th-good' : 'bg-th-war'}`} /><span className="min-w-0 flex-1">We</span><b>{Math.round(p.ours)}</b></li>
        {rivals.map((r, i) => <li key={r.party} title={r.leader ? `Led by ${r.leader}` : undefined} className="flex items-baseline gap-2"><span className="h-2 w-2 shrink-0" style={{ background: PARTY[i], opacity: 0.8 }} /><span className="min-w-0 flex-1 truncate">{r.party}</span><b>{Math.round(r.share)}</b></li>)}
      </ul>
    </div>
  );
}

function anger(me: string, g: GroupId): number { const pops = popsFor(me, useSimStore.getState().gameHours), c = POPS.clout[familyOf(governmentFor(me))]; let k = 0, w = 0; for (const x of GROUPS[g].classes) { k += c[x] * (pops.find((p) => p.cls === x)?.militancy ?? 0); w += c[x]; } return w ? k / w : 0; }

function WishCard({ w, me }: { w: WishView; me: string }) {
  const [said, setSaid] = useState<string | null>(null), why = promiseBlocked(w.id);
  const give = () => { let r: { ok: boolean; reason?: string } = { ok: false }; order(`Promise: ${w.short.toLowerCase()}`, () => { r = promiseWish(w.id); return r; }); setSaid(r.ok ? null : r.reason ?? null); };
  return (
    <div data-testid="wish" className={`flex gap-3 p-3 ${w.promised ? 'border border-th-action' : 'bg-th-header'}`}>
      <Face mood={moodOf(anger(me, w.group)) ?? 'calm'} size={36} />
      <div className="min-w-0 flex-1">
        <p className="text-th-row leading-tight">{w.says}.</p>{w.why && !w.promised && <p className="mt-1 text-th-label">{w.why}</p>}
        {w.need > 1 && <div className="mt-2 flex items-center gap-2" role="img" aria-label={`${w.done} of ${w.need}`}><span className="flex flex-1 gap-1">{Array.from({ length: Math.min(8, w.need) }, (_, i) => <span key={i} className={`h-2 flex-1 ${i < Math.round(w.share * Math.min(8, w.need)) ? 'bg-th-good' : 'bg-th-hair'}`} />)}</span><span className="text-th-label">{w.done} of {w.need}</span></div>}
        <p className="mt-1 text-th-label text-th-muted">{w.promised ? <b className={w.turnsLeft <= 6 ? 'text-th-war' : 'text-th-ink'}>Promised, due in {turnsText(w.turnsLeft)}</b> : `They wait ${turnsText(w.turnsLeft)}`}{` · worth ${w.points} of support`}</p>
        <div className="mt-2 flex gap-2">
          {!w.promised && <Button kind="primary" disabled={!!why} title={why ?? `Support at once, and ${turnsText(w.termTurns)} to keep our word. Break it and they turn on us.`} onClick={give}>Promise it</Button>}
          <Button data-noorder onClick={() => openTopic(w.open)}>Go there</Button>
        </div>
        {said && <p className="mt-1 text-th-label text-th-war">{said}</p>}
      </div>
    </div>
  );
}

/** What the groups ask of us, each with its answers. Nothing when nobody asks, unless `always`. */
export function Wishes({ me, always }: { me: string; always?: boolean }) {
  useSimStore((s) => Math.floor(s.gameHours / 24)); useHome();
  const list = wishViews(me), kept = list.filter((w) => w.promised).length + usePleas.getState().list.filter((p) => p.promised).length;
  if (!list.length && !always) return null;
  return (
    <div className="mb-4">
      <p className="mb-2 flex items-baseline justify-between text-th-row font-semibold"><span>What the whole country asks for</span><span className="text-th-label text-th-muted">{kept} of {promisesAllowed()} promises given</span></p>
      <div className="space-y-2">{list.map((w) => <WishCard key={w.id} w={w} me={me} />)}</div>
      {!list.length && <p className="text-th-row text-th-muted">Nobody asks for anything now.</p>}
    </div>
  );
}

export function HomeFront({ me }: { me: string }) {
  useSimStore((s) => Math.floor(s.gameHours / 24)); const s = useHome(), h = useSimStore.getState().gameHours;
  const left = s.programme ? Math.max(0, Math.ceil((s.programme.until - h) / 168)) : 0;
  return (
    <>
      <PollBar me={me} />
      {s.programme && left > 0 && <div data-testid="programme" className="mt-4 bg-th-chip-war-bg p-3 text-th-chip-war-text"><p className="text-th-row font-semibold">We govern under {s.programme.party}</p><p className="mt-1 text-th-label">Led by {holderOf(me, 'head').name}. Their programme sets some laws for {turnsText(left)} more, and we can carry one promise at a time.</p></div>}
      <Section id="home.past" title="What people remember" summary={`${s.credit > 0 ? '+' : s.credit < 0 ? '−' : ''}${Math.abs(Math.round(s.credit))}`}>
        {s.past.map((d, i) => <p key={`${d.at}:${i}`} className="flex items-baseline justify-between gap-2 border-b border-th-hair py-1 text-th-row last:border-b-0"><span>{d.says}</span><b className={d.points < 0 ? 'text-th-war' : d.points > 0 ? 'text-th-good' : ''}>{d.points > 0 ? '+' : d.points < 0 ? '−' : ''}{Math.abs(Math.round(d.points * 10) / 10) || ''}</b></p>)}
        <p className="mt-1 text-th-label text-th-muted">It fades a little every turn. A government that does nothing is forgotten.</p>
      </Section>
    </>
  );
}
