/** The guided first hour: a short list that ticks itself off from what the
 *  player actually does. Closed with ✕, gone once everything is done. */
import { useEffect } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useUIStore } from '@/store/uiStore';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { useBuildingStore } from '@/store/buildings';
import { useResearchStore } from '@/store/research';
import { useStateUi } from '@/features/state/StateScreen';
import { playerActor } from '@/store/diplomacyStore';

const STEPS = [
  { id: 'province', do: 'Click one of your provinces', why: 'See who lives there and what it makes.' },
  { id: 'build', do: 'Build something there', why: 'Buildings > pick one > pick its zone. They pay back for years.' },
  { id: 'unit', do: 'Give a brigade an order', why: 'Click a unit marker, then march it or stand it on a zone.' },
  { id: 'research', do: 'Start a research', why: 'Build (left edge) > Research. New units and buildings unlock.' },
  { id: 'briefing', do: 'Read the briefing', why: 'Inbox (bottom left) > Briefing, or press B.' },
  { id: 'time', do: 'Let time run', why: 'Space, or the arrows at the top. Pause whenever you like.' },
] as const;
type StepId = (typeof STEPS)[number]['id'];

export const useFirstHour = create<{ done: StepId[]; off: boolean }>()(
  persist((): { done: StepId[]; off: boolean } => ({ done: [], off: false }), { name: 'aetherion-firsthour', version: 1 }),
);

function check() {
  const me = playerActor();
  if (!me) return;
  const ui = useUIStore.getState();
  const has: Record<StepId, boolean> = {
    province: ui.selectedProvinceId != null && useWorldStore.getState().provinces.get(ui.selectedProvinceId)?.nationId === me,
    build: Object.values(useBuildingStore.getState().sites).some((l) => l.some((s) => s.nation === me)),
    unit: useUnitStore.getState().units.some((u) => u.nation === me && (u.zone !== undefined || u.order?.kind === 'MOVE')),
    research: !!useResearchStore.getState().current[me],
    briefing: ui.briefingOpen,
    time: useSimStore.getState().speed > 0,
  };
  const { done } = useFirstHour.getState();
  const fresh = STEPS.filter((s) => has[s.id] && !done.includes(s.id)).map((s) => s.id);
  if (fresh.length) useFirstHour.setState({ done: [...done, ...fresh] });
}

export function FirstHour() {
  const { done, off } = useFirstHour();
  const hidden = useUIStore((s) => s.selectedProvinceId != null || s.tutorialOpen);
  const stateOpen = useStateUi((s) => s.open);
  useEffect(() => {
    if (off) return;
    const id = setInterval(check, 500);
    return () => clearInterval(id);
  }, [off]);
  const next = STEPS.find((s) => !done.includes(s.id));
  if (off || !next || hidden || stateOpen) return null;
  return (
    <div data-hud className="pointer-events-auto absolute right-3 top-20 w-64 border-th border-th-ink bg-th-panel p-2 font-sans text-th-label text-th-ink shadow-th-card">
      <div className="flex items-center justify-between font-bold">
        <span>First hour · {done.length}/{STEPS.length}</span>
        <button aria-label="Close the first-hour list" onClick={() => useFirstHour.setState({ off: true })}>✕</button>
      </div>
      {STEPS.map((s) => (
        <div key={s.id} className={done.includes(s.id) ? 'text-th-muted line-through' : s.id === next.id ? 'mt-1 font-bold' : 'mt-1'}>
          {done.includes(s.id) ? '✓' : '·'} {s.do}
          {s.id === next.id && <div className="font-normal text-th-muted">{s.why}</div>}
        </div>
      ))}
    </div>
  );
}
