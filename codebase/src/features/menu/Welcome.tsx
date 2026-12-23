/** The three first steps as one short line at the bottom, and the few lines "How to play" shows in the menus. What is lit wears its own ring (store/hints). */
import { useEffect } from 'react';
import { KEYS, keyFace } from '@/config/keybindings';
import { FIRST_STEPS } from '@/config/start';
import { mapControl } from '@/map/mapControl';
import { litNow, skipFirstSteps, useFirstSteps, watchFirstSteps } from '@/store/firstSteps';
import { useSimStore } from '@/store/simStore';
import { useTurns } from '@/store/turns';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { Button, Modal } from '@/ui/kit';

export const steps = () => [
  { t: 'Our country', b: 'We lead the country we pick. Click any place, unit or country on the map: its card says what it is and what we can do there.' },
  { t: 'Orders', b: 'Pick the thing, pick a lit place, read what will happen, confirm. The last order can be taken back until the turn ends.' },
  { t: 'Turns', b: `One turn is one week. Nothing happens until End turn, or ${keyFace(KEYS.endTurn)}. The button says what will finish.` },
  { t: 'Four views', b: 'Map, Build, War and World at the bottom left change the colours of the map and open their panels. Search finds the rest.' },
  { t: 'Stocks and rings', b: 'Click a figure in the top bars: the map shows where it comes from and where there could be more. A yellow ring marks what wants a look.' },
  { t: 'Winning', b: 'Five ways: by conquest, by wealth, by friendship, by knowledge, or by the best name when the end year comes. The world view shows how far we and our rivals are.' },
];
export function StepList() {
  return (
    <ol className="flex flex-col gap-3">
      {steps().map((s, i) => (
        <li key={s.t} className="grid grid-cols-[2rem_1fr] gap-3">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-th-header text-th-row font-semibold">{i + 1}</span>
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
  useEffect(() => watchFirstSteps(), []);
  useEffect(() => { const c = lit?.chance && useWorldStore.getState().provinces.get(lit.chance.pid)?.centroid; if (c) mapControl.focus(c[0], c[1]); }, [lit?.step]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!lit) return null;
  return (
    <div data-hud role="status" data-testid="welcome" data-step={lit.step} className="on-bar pointer-events-auto flex max-w-full items-center gap-4 rounded-card bg-th-panel px-4 py-2 text-th-ink shadow-th-card">
      <span aria-hidden className="flex shrink-0 gap-1">{FIRST_STEPS.map((s, i) => <span key={s.id} className={`h-2 w-2 rounded-full ${i < lit.step ? 'bg-th-good' : i === lit.step ? 'bg-th-action' : 'bg-th-hair'}`} />)}</span>
      <span className="text-th-row font-semibold">{lit.text}</span>
      <Button data-testid="welcome-close" data-noorder className="shrink-0" onClick={skipFirstSteps}>Skip</Button>
    </div>
  );
}
