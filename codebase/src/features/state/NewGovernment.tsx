import { useTransition } from '@/store/transition';
import { newGovernment, useGovCard } from '@/store/newGovernment';
import { useSimStore } from '@/store/simStore';
import { useReign } from '@/store/reign';
import { playerActor } from '@/store/diplomacyStore';
import { turnsText, turnWord } from '@/lib/turnText';
import { Button, Modal } from '@/ui/kit';

/** After a coup or a lost election: a banner for a season and, once, a card saying who rules now, what changed and what lapsed. */
export function NewGovernment() {
  useTransition((s) => s.list);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const seen = useGovCard((s) => s.seen), me = playerActor(), ended = useReign((s) => s.end);
  const v = me && !ended ? newGovernment(me) : null;
  if (!v) return null;
  const take = () => useGovCard.getState().markSeen(v.id), list = (of: string[], none: string) => (of.length ? <ul className="list-disc pl-4">{of.map((c) => <li key={c}>{c}</li>)}</ul> : <p>{none}</p>);
  return (
    <>
      <div className="pointer-events-none absolute left-1/2 top-36 z-30 -translate-x-1/2 rounded-th border border-th-hair bg-th-action px-3 py-1 text-th-label font-semibold text-th-onAction" data-testid="gov-banner">
        New government: {v.head}, {turnWord(v.daysIn)} in office{v.poll && v.rival ? `. Polls: ${v.poll.ours}% for us, ${v.poll.rivals}% for ${v.rival.name.split(' ').pop()}` : ''}
      </div>
      {v.id !== seen && (
        <Modal title={v.headline} onClose={take} footer={<Button kind="primary" className="min-h-10" onClick={take}>Take office</Button>}>
          <div className="space-y-2 text-th-row text-th-ink">
            <p>{v.head} leads from {v.date}.{v.from !== v.to ? ` ${v.from} becomes ${v.to}.` : ''} The game goes on, and we govern under them.</p>
            {v.bound.length > 0 && <div className="rounded-th bg-th-chip-war-bg p-3 text-th-chip-war-text"><b className="block">Set by {v.party} for {turnsText(v.boundTurns)}</b>{v.bound.join(', ')}. We may give one promise at a time.{v.promise ? ` Theirs is ours to keep: ${v.promise}.` : ''}</div>}
            <b className="block">What changed</b>{list(v.changes, 'Nothing yet. The new ministers are settling in.')}
            <b className="block">Treaties that ended</b>{list([...v.lapsed.slice(0, 6), ...(v.lapsed.length > 6 ? [`and ${v.lapsed.length - 6} more`] : [])], 'None.')}
            {v.rival && <p>Our rival: <b>{v.rival.name}</b>, {v.rival.role.toLowerCase()}.{v.nextVote ? ` The next vote is ${v.nextVote}.` : ''}{v.poll ? ` Polls today: us ${v.poll.ours}%, them ${v.poll.rivals}%.` : ''}</p>}
          </div>
        </Modal>
      )}
    </>
  );
}
