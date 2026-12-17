/** The guided first hour: a short list that ticks itself off from what the
 *  player actually does. Closed with ✕, gone once everything is done. */
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useUIStore } from '@/store/uiStore';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { useBuildingStore } from '@/store/buildings';
import { useResearchStore } from '@/store/research';
import { playerActor } from '@/store/diplomacyStore';

/** `at`: what the arrow points to, the first of these that is on screen. */
const STEPS = [
  { id: 'province', do: 'Click one of your provinces', why: 'On the map. See who lives there and what it makes.', at: [] },
  { id: 'build', do: 'Build something there', why: 'Press Build, pick a picture, then a zone.', at: ['[data-tour="build"]'] },
  { id: 'unit', do: 'Give a brigade an order', why: 'Click a unit on the map, press Move, then click where it goes. Army lists your units.', at: ['button[aria-label="Army"]'] },
  { id: 'research', do: 'Start a research', why: 'Build > Research. New units and buildings unlock.', at: ['button[aria-label="Build"]'] },
  { id: 'briefing', do: 'Read the briefing', why: 'Inbox > Briefing, or press B. It says what needs you.', at: ['button[aria-label="Inbox"]'] },
  { id: 'time', do: 'Let time run', why: 'Press Space or play. Pause whenever you like.', at: ['button[aria-label="Normal speed (1)"]'] },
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

const W = 256;

/** Where to put the hint: beside its target with an arrow, else top right. */
function beside(sel: readonly string[]) {
  const el = sel.map((q) => document.querySelector(q)).find(Boolean);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  // left edge: to the right of it; top: under it; bottom left: above and right
  if (r.right < 120) return { left: r.right + 14, top: Math.min(r.top, innerHeight - 130), arrow: 'left' as const };
  if (r.bottom < 120) return { left: Math.min(Math.max(8, r.left - 40), innerWidth - W - 8), top: r.bottom + 14, arrow: 'up' as const };
  return { left: Math.max(8, r.left - W - 14), top: Math.min(r.top, innerHeight - 130), arrow: 'right' as const };
}
const ARROW = {
  left: '-left-[7px] top-3 border-b-th border-l-th',
  right: '-right-[7px] top-3 border-r-th border-t-th',
  up: '-top-[7px] left-12 border-l-th border-t-th',
};

/** One next step at a time, pointing at the button, dismissible. */
export function FirstHour() {
  const { done, off } = useFirstHour();
  const hidden = useUIStore((s) => s.tutorialOpen || s.drawer !== null || s.briefingOpen || s.postOpen || s.eventLogOpen);
  const [at, setAt] = useState<ReturnType<typeof beside>>(null);
  const next = STEPS.find((s) => !done.includes(s.id));
  useEffect(() => {
    if (off) return;
    const tick = () => {
      check();
      const n = STEPS.find((s) => !useFirstHour.getState().done.includes(s.id));
      const to = n ? beside(n.at) : null;
      setAt((was) => (JSON.stringify(was) === JSON.stringify(to) ? was : to));
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [off]);
  const covered = useUIStore((s) => s.selectedProvinceId != null);
  // the province card sits top right, where an unpointed hint would go
  if (off || !next || hidden || (!at && covered)) return null;
  return (
    <div data-hud data-hud-name="next step" className={`pointer-events-auto absolute border-th border-th-ink bg-th-panel p-2 font-sans text-th-label text-th-ink shadow-th-card ${at ? '' : 'right-3 top-20'}`} style={{ width: W, ...(at ? { left: at.left, top: at.top } : null) }}>
      {at && <span aria-hidden className={`absolute h-3 w-3 rotate-45 border-th-ink bg-th-panel ${ARROW[at.arrow]}`} />}
      <div className="flex items-start justify-between gap-2">
        <span className="text-th-row font-bold">{next.do}</span>
        <button aria-label="Stop showing hints" title="Stop showing hints" className="-mr-1 -mt-1 grid h-9 w-9 shrink-0 place-items-center" onClick={() => useFirstHour.setState({ off: true })}>✕</button>
      </div>
      <p className="text-th-muted">{next.why}</p>
      <p className="mt-1 font-mono text-th-micro text-th-muted">Step {done.length + 1} of {STEPS.length}</p>
    </div>
  );
}
