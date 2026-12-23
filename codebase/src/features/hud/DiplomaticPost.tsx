/**
 * THE DIPLOMATIC POST — what the world is asking you (GDD Ch.06).
 *
 * Until this existed, diplomacy was entirely one-way: a menu of things the
 * player did TO the world, and nothing ever came back. This is where an offer
 * lands and waits for an answer.
 *
 * Three things it insists on, and each is a decision rather than a style:
 *
 *   THE DEADLINE IS SHOWN. A proposal with a hidden clock is a trap. The days
 *   remaining are on the card, counting down, because they are part of the
 *   offer.
 *
 *   THE COST OF REFUSING IS SHOWN, BEFORE THE CHOICE. Every card states what
 *   saying no will mean. A player should never learn the stakes from the
 *   consequence.
 *
 *   SILENCE IS AN ANSWER, AND IT SAYS SO. Letting an offer lapse is refusing
 *   it, at the same price, and the card says as much rather than letting a
 *   player discover it by walking away.
 */
import { turnWord } from '@/lib/turnText';
import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '@/ui/Button';
import { useDialogueStore, type Proposal } from '@/store/dialogueStore';
import { waysToAnswer } from '@/store/answers';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { Flag } from '@/ui/Flag';
import { proposalMessage } from '@/features/theatre/gameMessages';
import { usePaperStore } from '@/features/theatre/paperStore';
import { color, motion as M, tc } from '@/config/tokens';

const KIND_TINT: Record<Proposal['kind'], string> = {
  TREATY: tc.actionText,
  CEASEFIRE: color.codeBlue,
  ULTIMATUM: tc.war,
  MEDIATION: tc.good,
  CALL: tc.war,
  PEACE: tc.good,
  COUNTER: tc.actionText,
  GESTURE: tc.good,
  DEMAND: tc.actionText,
  LEASE: tc.actionText,
};
const KIND_WORD: Record<Proposal['kind'], string> = {
  TREATY: 'Proposal',
  CEASEFIRE: 'Ceasefire',
  ULTIMATUM: 'Ultimatum',
  MEDIATION: 'Offer to host talks',
  CALL: 'Call for help',
  PEACE: 'Terms of peace',
  COUNTER: 'Their answer',
  GESTURE: 'A friendly offer',
  DEMAND: 'A quiet request',
  LEASE: 'Request for a base',
};

export function DiplomaticPost() {
  const pending = useDialogueStore((s) => s.pending);
  const markSeen = useDialogueStore((s) => s.markSeen);
  const now = useSimStore((s) => s.gameHours);
  const nations = useWorldStore((s) => s.nations);

  useEffect(() => {
    markSeen();
  }, [pending.length, markSeen]);


  return (
    <div>
          {pending.length === 0 ? (
            <p className="py-1 font-serif text-th-micro italic leading-relaxed text-th-muted">
              Nobody waits for an answer.
            </p>
          ) : (
            <div className="  space-y-2">
              <AnimatePresence initial={false}>
                {pending.map((p) => (
                  <motion.div
                    key={p.id}
                    layout
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: 24 }}
                    transition={{ duration: M.duration.base, ease: M.ease.out }}
                    className="rounded-sm border border-th-hair bg-th-header p-2"
                    style={{ borderLeft: `2px solid ${KIND_TINT[p.kind]}` }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Flag iso2={nations.get(p.from)?.flag ?? null} className="h-3" />
                        <span
                          className="font-mono text-th-micro"
                          style={{ color: KIND_TINT[p.kind] }}
                        >
                          {KIND_WORD[p.kind]}
                        </span>
                      </div>
                      <Deadline expires={p.expires} now={now} />
                    </div>

                    <div className="mt-1 font-sans text-th-label leading-snug text-th-ink">
                      {p.headline}
                    </div>
                    <p className="mt-0.5 font-serif text-th-micro leading-snug text-th-muted">{p.detail}</p>
                    <p className="mt-1 text-th-label leading-snug text-th-war">
                      {p.consequence}
                    </p>

                    <div className="mt-2 flex gap-1.5">
                      {waysToAnswer(p).map((w) => <Button key={w.id} variant={w.id === 'yes' ? undefined : 'ghost'} title={w.hint} onClick={() => { w.run(); }}>{w.label}</Button>)}
                      <Button variant="ghost" onClick={() => usePaperStore.getState().open(proposalMessage(p, now))}>
                        Hear their envoy
                      </Button>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
              <p className="pt-1 font-serif text-th-micro italic leading-snug text-th-muted">
                No answer counts as a no.
              </p>
            </div>
          )}
    </div>
  );
}

/** Days left, and it turns urgent as it runs out — the clock IS the offer. */
function Deadline({ expires, now }: { expires: number; now: number }) {
  const days = Math.max(0, Math.ceil((expires - now) / 24));
  const urgent = days <= 10;
  return (
    <span
      className="font-mono text-th-micro tabular-nums"
      style={{ color: urgent ? tc.war : tc.muted }}
      title="Turns left to answer. No answer counts as a no."
    >
      {turnWord(days)}
    </span>
  );
}
