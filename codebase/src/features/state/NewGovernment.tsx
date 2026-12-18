import { useEffect } from 'react';
import { useTransition } from '@/store/transition';
import { newGovernment, useGovCard } from '@/store/newGovernment';
import { useSimStore } from '@/store/simStore';
import { useReign } from '@/store/reign';
import { playerActor } from '@/store/diplomacyStore';

/** After a coup or a lost election: a banner for 60 days and, once, a card saying who rules now, what changed and what lapsed. */
export function NewGovernment() {
  useTransition((s) => s.list);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const seen = useGovCard((s) => s.seen);
  const me = playerActor();
  const speed = useSimStore((s) => s.speed);
  const ended = useReign((s) => s.end);
  const v = me && !ended ? newGovernment(me) : null;
  const card = !!v && v.id !== seen;
  useEffect(() => { if (card && speed !== 0) useSimStore.getState().setSpeed(0); }, [card, speed]);
  if (!v) return null;
  return (
    <>
      <div className="pointer-events-none absolute left-1/2 top-14 z-30 -translate-x-1/2 border border-black bg-yellow-300 px-3 py-1 text-xs font-bold text-black" data-testid="gov-banner">
        NEW GOVERNMENT · {v.head} · day {v.daysIn}{v.poll && v.rival ? ` · polls ${v.poll.ours}% to ${v.rival.name.split(' ').pop()}'s ${v.poll.rivals}%` : ''}
      </div>
      {card && (
        <div className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-black/60">
          <div role="dialog" aria-label="New government" className="max-h-[80vh] w-[30rem] overflow-y-auto border border-white/40 bg-neutral-900 p-5 text-sm text-white">
            <h2 className="text-lg font-bold">{v.headline}</h2>
            <p className="mt-1">{v.head} leads from {v.date}: {v.from} to {v.to}.</p>
            <h3 className="mt-3 font-bold">What changed</h3>
            {v.changes.length ? <ul className="list-disc pl-5">{v.changes.map((c) => <li key={c}>{c}</li>)}</ul> : <p>Nothing yet; the new ministers are settling in.</p>}
            <h3 className="mt-3 font-bold">Treaties that lapsed</h3>
            {v.lapsed.length ? <ul className="list-disc pl-5">{v.lapsed.slice(0, 6).map((c) => <li key={c}>{c}</li>)}{v.lapsed.length > 6 && <li>and {v.lapsed.length - 6} more</li>}</ul> : <p>None.</p>}
            {v.rival && <p className="mt-3">Your rival: <b>{v.rival.name}</b>, {v.rival.role.toLowerCase()}.{v.nextVote ? ` The next vote is ${v.nextVote}.` : ''}{v.poll ? ` Polls today: us ${v.poll.ours}%, them ${v.poll.rivals}%.` : ''}</p>}
            <button type="button" className="mt-4 border border-white/60 px-3 py-1" onClick={() => useGovCard.getState().markSeen(v.id)}>Take office</button>
          </div>
        </div>
      )}
    </>
  );
}
