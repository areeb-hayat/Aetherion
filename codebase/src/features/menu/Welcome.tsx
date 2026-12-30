/** The first steps as one short line at the bottom, and the few lines "How to play" shows in the menus. What is lit wears its own ring (store/hints). */
import { useEffect } from 'react';
import { KEYS, keyFace } from '@/config/keybindings';
import { FIRST_STEPS } from '@/config/start';
import { mapControl } from '@/map/mapControl';
import { learned, lessonSays, litNow, showLesson, skipFirstSteps, useFirstSteps } from '@/store/firstSteps';
import type { LessonId } from '@/config/start';
import { useSimStore } from '@/store/simStore';
import { useTurns } from '@/store/turns';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { Modal } from '@/ui/kit';

export const steps = () => [
  { t: 'Our country', b: 'We lead the country we pick. Click any place, unit or country on the map: its card says what it is and what we can do there.' },
  { t: 'Turns', b: `One turn is one week. Nothing happens until End turn, or ${keyFace(KEYS.endTurn)}. Until then the last order can be taken back.` },
  { t: 'Money and goods', b: 'Everything we build is paid turn by turn. When money or a good runs out, the work stops and says so. Get more, then let it go on.' },
  { t: 'Weapons', b: 'First the technology, then the design, then the factory, then the unit. Or buy it on the arms market. A unit is recruited at its own kind of base.' },
  { t: 'Peoples', b: 'Each province has its own peoples and faiths. Give them what they lack and they stand by us. Neglect them and they ask to leave, then rise.' },
  { t: 'Attacks', b: 'Click a zone the enemy holds. Choose land, air or naval, pick who goes, read the odds, confirm. Repair what was hit from its card.' },
  { t: 'Other countries', b: 'Click one, then Interact. Trade, treaties, threats and agents are all at that table, and each says what it costs in Influence.' },
  { t: 'Winning', b: 'One way: we and our vassals hold half of the world, its land and its people. Others want the same. Country, Winning shows who is how far.' },
];
export function StepList() {
  return (
    <ol className="flex flex-col gap-3">
      {steps().map((s, i) => (
        <li key={s.t} className="grid grid-cols-[2rem_1fr] gap-3">
          <span className="grid h-8 w-8 place-items-center bg-th-header text-th-row font-semibold">{i + 1}</span>
          <div><div className="text-th-row font-semibold">{s.t}</div><div className="text-th-row text-th-muted">{s.b}</div></div>
        </li>
      ))}
    </ol>
  );
}
export function HowToPlay() {
  const open = useUIStore((s) => s.welcomeOpen), close = () => useUIStore.getState().setFrontOverlay({ welcomeOpen: false });
  return open ? <Modal esc title="How to play" onClose={close} width="32rem"><StepList /></Modal> : null;
}

export function Welcome() {
  const at = useFirstSteps((s) => s.at), running = useTurns((s) => s.running); useSimStore((s) => s.gameHours);
  const lit = at === null || running ? null : litNow();
  useEffect(() => { const pid = lit?.chance?.pid ?? lit?.mark?.pid, c = pid !== undefined && useWorldStore.getState().provinces.get(pid)?.centroid; if (c) mapControl.focus(c[0], c[1]); }, [lit?.step]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!lit) return null;
  return (
    <div role="status" data-testid="welcome" data-step={lit.step} className="paper order steps">
      <div className="order-says"><p>First steps, {lit.step + 1} of {FIRST_STEPS.length}</p><h2>{lit.text}</h2></div>
      <div className="order-do"><span aria-hidden className="flex gap-1">{FIRST_STEPS.map((s, i) => <span key={s.id} className={`h-2 w-8 ${i < lit.step ? 'bg-th-good' : i === lit.step ? 'bg-th-action' : 'bg-th-hair'}`} />)}</span><button data-noorder data-plain data-testid="welcome-close" className="plain" onClick={skipFirstSteps}>Skip these</button></div>
    </div>
  );
}

/** Something new, said once when it first matters. */
export function Lesson({ id }: { id: LessonId }) {
  const l = lessonSays(id);
  return (
    <div role="status" data-testid="lesson" className="paper order steps">
      <div className="order-says"><p>New for us</p><h2>{l.says}</h2></div>
      <div className="order-do"><button data-noorder data-plain className="gold" onClick={() => showLesson(id)}>{l.button}</button><button data-noorder data-plain className="plain" onClick={() => learned(id)}>Got it</button></div>
    </div>
  );
}
