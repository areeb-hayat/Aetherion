/** The meeting on the screen: two people at one table and a paper between them, the map dimmed behind. Time stands still, the keys are kept from the map; Esc puts the act away, then leaves (docs/SPEC_CLEAR_PLAY.md 5c, 9). */
import { levelOf } from '@/store/agentState';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { motion as M } from '@/config/tokens';
import { setSimSpeed } from '@/engine/engineSingleton';
import { pairKey, stance } from '@/sim/diplomacy';
import { effectiveForeignPolicyNation } from '@/sim/sovereignty';
import { money } from '@/lib/format';
import { TREATY_LABEL, SANCTION_LABEL } from '@/config/diplomacy';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { closeMeeting, useMeeting } from '@/store/meeting';
import { influenceOf, useInfluence } from '@/store/influence';
import { influenceIncome } from '@/store/influenceIncome';
import { prestigeOf, usePrestige } from '@/store/prestige';
import { characterOf, whyRegard } from '@/store/regard';
import { trustOf } from '@/store/reputation';
import { coalitionAgainst, infamyOf, worldOpinionOf, worldWord } from '@/store/statecraft';
import { FlagRow } from '@/ui/Country';
import { useSimStore } from '@/store/simStore';
import { speakerFor } from '@/features/theatre/people';
import { usePaperStore } from '@/features/theatre/paperStore';
import { Painted } from '@/ui/icons/Painted';
import { Acts, type Heard } from './Acts';
import { Chips } from './Chips';
import { Contract, useAnswer } from './Contract';
import { Side } from './Side';
import { answers, greets, reacts, type Said } from './words';
import './meeting.css';

const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(Math.round(n))}`;

function Regard({ value }: { value: number }) {
  const band = stance(value);
  return <div className="py-2"><p className="flex items-baseline justify-between text-th-row"><span>They see us as</span><b className="tabular-nums">{band.label} ({signed(value)})</b></p>
    <div className="meet-beam mt-1"><span style={{ background: band.color, left: `${Math.min(50, (value + 100) / 2)}%`, width: `${Math.abs(value) / 2}%` }} /><i /></div></div>;
}

/** What the rest of the world thinks of a country. */
function Named({ of, says }: { of: string; says: string }) {
  const v = worldOpinionOf(of), bad = infamyOf(of);
  return <p className="meet-fact text-th-row" title={`${Math.round(v)} of 100${bad >= 1 ? `. Bad name: ${Math.round(bad)}` : ''}`}><span>{says}</span><b>{worldWord(v)}</b></p>;
}

function Meeting({ target }: { target: string }) {
  const me = playerActor()!, them = effectiveForeignPolicyNation(target), page = useMeeting((s) => s.page), deal = useMeeting((s) => s.deal), act = useMeeting((s) => s.act), group = useMeeting((s) => s.group);
  useDiplomacyStore((s) => s.rev); const cash = useSimStore((s) => s.treasury), standing = (usePrestige((s) => s.points), prestigeOf()), voice = (useInfluence((s) => s.points), influenceOf(me));
  const [heard, setHeard] = useState<Heard | null>(null), answer = useAnswer();
  // what was just said stands until something else is picked up
  useEffect(() => { setHeard(null); }, [page, group, target]);
  const lastDeal = useRef(deal), lastAct = useRef(act);
  useEffect(() => { if (lastDeal.current !== deal) { const first = lastDeal.current; lastDeal.current = deal; if (first && heardFor.current !== deal) setHeard(null); } }, [deal]);
  useEffect(() => { if (lastAct.current !== act) { lastAct.current = act; if (act) setHeard(null); } }, [act]);
  const heardFor = useRef<typeof deal | null>(null);
  const say = (h: Heard) => { heardFor.current = useMeeting.getState().deal; setHeard(h); };
  const d = useDiplomacyStore.getState(), theirs = d.opinionOf(them, me), m = d.pairMods(me, them), war = !!d.wars[pairKey(me, them)];
  const now: Said = page === 'table' ? answers(answer.deal, answer.a, answer.gift) : greets(theirs, war, m.severed);
  const back: Said | null = heard ? (heard.by !== undefined && !heard.text ? reacts(heard.by) : { text: heard.text, face: heard.by !== undefined && Math.abs(heard.by) >= 0.5 ? reacts(heard.by).face : now.face }) : null, said = back ?? now;
  const against = coalitionAgainst(them), table = page === 'table', ours = speakerFor('diplomacy', me), other = speakerFor(table ? 'diplomacy' : 'headOfState', them), why = table ? [] : whyRegard(them, me).slice(0, 3);
  const between = [...(war ? ['At war'] : []), ...m.treaties.map((t) => TREATY_LABEL[t]), ...m.sanctions.map((s) => SANCTION_LABEL[s]), ...(m.severed ? ['Ties cut'] : [])];
  return (
    <div className="meet-table">
      <Side testid="meet-us" who={ours} face={said.face === 'angry' ? 'worried' : 'neutral'} line={null}>
        {table ? <Chips key={`us${them}`} who="us" them={them} /> : (
          <div className="flex flex-col text-th-row">
            <p className="meet-fact"><span><Painted name="prestige" size={20} />Our standing</span><b>{Math.round(standing)} of 100</b></p>
            <p className="meet-fact" data-testid="meet-influence" title="What acts towards others are paid with"><span><Painted name="influence" size={20} />Our Influence</span><b>{Math.floor(voice)} <span className="text-th-good">+{Math.round(influenceIncome(me) * 10) / 10}</span></b></p>
            <p className="meet-fact"><span><Painted name="money" size={20} />Our money</span><b>{money(cash)}</b></p>
            <Named of={me} says="The world finds us" />
            <p className="pt-3 font-semibold">Between us</p>
            {between.length ? <p className="pt-1">{between.join(', ')}</p> : <p className="pt-1 text-th-muted">Nothing is signed.</p>}
          </div>
        )}
      </Side>
      <section className="paper meet-paper" aria-label={table ? 'The agreement' : 'The talks'}>
        <button type="button" className="meet-leave" aria-label="Leave the table" title="Leave" onClick={closeMeeting}>×</button>
        {table ? <Contract key={them} them={them} says={said.text} answer={answer} onSay={say} back={() => useMeeting.setState({ page: 'acts', group: 'trade' })} /> : <Acts key={them} them={them} says={said.text} onSay={say} />}
      </section>
      <Side testid="meet-them" who={other} face={said.face} line={<p className="pt-1 text-th-muted">{table ? `${stance(theirs).label} (${signed(theirs)})` : characterOf(them)}</p>}>
        {table ? <Chips key={`them${them}`} who="them" them={them} /> : (<>
          <Regard value={theirs} />
          <p className="pt-1 text-th-row font-semibold">Why</p>
          {why.map((w) => <p key={w.says} className="meet-fact text-th-row"><span>{w.says}</span><b className={w.v > 0 ? 'text-th-good' : 'text-th-war'}>{signed(w.v)}</b></p>)}
          <p className="meet-fact text-th-row"><span>Trust in us</span><b>{Math.round(trustOf(them, me))} of 100</b></p>
          <Named of={them} says="The world finds them" />
          {against && <p className="flex flex-wrap items-center gap-2 pt-2 text-th-row">Allied against them: <FlagRow ids={against.members} /></p>}
          <button type="button" data-group="spies" className="meet-chip mt-4" aria-pressed={group === 'spies'} onClick={() => useMeeting.setState({ group: group === 'spies' ? 'friendship' : 'spies', act: null })}><Painted name="spy" size={20} />Our agents there: level {levelOf(me, them)}</button>
        </>)}
      </Side>
    </div>
  );
}

export function MeetingHost() {
  const target = useMeeting((s) => s.them), me = playerActor(), up = target !== null && !!me && effectiveForeignPolicyNation(target) !== me, box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!up) return;
    const before = useSimStore.getState().speed, focusBack = document.activeElement as HTMLElement | null;
    if (before > 0) setSimSpeed(0);
    box.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (usePaperStore.getState().message) return; // a letter lies over it
      e.stopPropagation();
      if (e.code === 'Escape') { e.preventDefault(); if (useMeeting.getState().act) useMeeting.setState({ act: null }); else closeMeeting(); return; }
      if (e.code !== 'Tab') return;
      const all = [...(box.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input, select') ?? [])]; if (!all.length) return;
      e.preventDefault(); const i = all.indexOf(document.activeElement as HTMLElement); all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
    };
    window.addEventListener('keydown', onKey, true);
    return () => { window.removeEventListener('keydown', onKey, true); if (before > 0 && useSimStore.getState().speed === 0) setSimSpeed(before); focusBack?.focus?.({ preventScroll: true }); closeMeeting(); };
  }, [up]);
  return (
    <AnimatePresence>
      {up && (
        <motion.div ref={box} tabIndex={-1} data-hud data-testid="meeting" className="meet pointer-events-auto fixed inset-0 z-[55]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: M.duration.fast }}>
          <Meeting target={target} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
