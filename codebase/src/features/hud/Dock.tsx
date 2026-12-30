/** The one panel (docs/SPEC_SHIP.md 5): it slides in from the right with whatever is asked for (a place, a unit, a battle, a country, a stock, one of the twelve
 *  panels) and goes with Esc or a click on the map. Nothing asked for, nothing there. */
import { useEffect } from 'react';
import { AnimatePresence, motion, PresenceContext } from 'framer-motion';
import { mapControl } from '@/map/mapControl';
import { motion as M } from '@/config/tokens';
import { useBasePanel } from '@/store/basePanel';
import { useDesk } from '@/store/desk';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { BaseCard } from '@/features/map/BaseMarkers';
import { DistrictDetailPanel } from '@/features/district/DistrictDetailPanel';
import { GroupCard } from '@/features/units/GroupCard';
import { UnitCard } from '@/features/units/UnitCard';
import { BattleCard, NationCard } from './Cards';
import { PathCard } from './PathCard';
import { BrokenCard } from '@/features/district/Broken';
import { WorksCard } from './WorksCard';
import { SubjectCard } from './SubjectCard';

type What = { key: string; wide: 'card' | 'panel' | 'table'; card: JSX.Element } | null;
/** How much of the screen the card at the right takes, 0 when nothing is open. (The table keeps clear of it.) */
export function useOpenCard(): number { const what = useWhat(); return what ? { card: 372, panel: 452, table: window.innerWidth < 1280 ? 612 : 772 }[what.wide] : 0; }
function useWhat(): What {
  const topic = useUIStore((s) => s.topic), thing = useUIStore((s) => s.thing), sel = useUIStore((s) => s.selectedProvinceId), subject = useUIStore((s) => s.subject);
  const full = useDesk((s) => s.full), job = useDesk((s) => s.job), base = useBasePanel((s) => (s.of ? null : s.pid)), id = useUnitMarkerStore((s) => s.selectedUnit), group = useUnitMarkerStore((s) => s.group);
  useUnitStore((s) => s.rev);
  if (topic) return null; // (the panels are full pages: features/pages/PanelPage)
  if (subject) return { key: 'subject', wide: 'card', card: <SubjectCard key={subject.id} subject={subject} /> };
  if (thing) return { key: `thing-${thing.kind}`, wide: 'panel', card: thing.kind === 'battle' ? <BattleCard key={thing.pid} pid={thing.pid} /> : thing.kind === 'works' ? <WorksCard key={thing.id} pid={thing.pid} id={thing.id} /> : thing.kind === 'broken' ? <BrokenCard key={thing.pid} pid={thing.pid} /> : thing.kind === 'path' ? <PathCard key={thing.id} id={thing.id} /> : <NationCard key={thing.id} id={thing.id} /> };
  // what is picked on the map lies on the table (Table); its full sheet stands here when it is asked for
  if (sel !== null && (job === 'defend' || job === 'connect') && useWorldStore.getState().provinces.has(sel)) return { key: 'place', wide: 'panel', card: <DistrictDetailPanel key={sel} /> };
  if (!full) return null;
  if (base !== null) return { key: 'base', wide: 'panel', card: <BaseCard /> };
  if (group.length > 1) return { key: 'group', wide: 'panel', card: <GroupCard ids={group} /> };
  const unit = id ? useUnitStore.getState().units.find((u) => u.id === id) : undefined;
  if (unit) return { key: 'unit', wide: 'card', card: <UnitCard key={unit.id} unit={unit} /> };
  return null; // (a province is a full page: features/pages/PlacePage)
}
const WIDTH = { card: 'w-80', panel: 'w-[400px]', table: 'w-[720px] max-xl:w-[560px]' } as const;

/** What the card is about must not lie under it: the map slides until it stands clear, with room beside it to give an order. */
function useClear(what: What): void {
  const pid = useUIStore((s) => (s.thing?.kind === 'battle' ? s.thing.pid : s.selectedProvinceId)), unit = useUnitMarkerStore((s) => s.selectedUnit), key = what?.key;
  useEffect(() => {
    if (key !== 'unit' && key !== 'group' && key !== 'place' && key !== 'thing-battle' && key !== 'thing-works') return;
    const u = key === 'unit' || key === 'group' ? useUnitStore.getState().units.find((x) => x.id === (unit ?? useUnitMarkerStore.getState().group[0])) : undefined, at = useWorldStore.getState().provinces.get(u?.location ?? pid ?? -1)?.centroid, p = { x: 0, y: 0 };
    if (!at || !mapControl.project(at[0], at[1], p)) return;
    const card = document.querySelector('[data-testid=dock]')?.getBoundingClientRect().left ?? window.innerWidth - 440, far = Math.max(card - 240, window.innerWidth / 2) - p.x;
    if (far >= 0 || p.x > window.innerWidth) return;
    let gone = 0, raf = 0; const from = performance.now();
    const step = (t: number) => { const k = Math.min(1, (t - from) / 200), to = far * (1 - (1 - k) ** 3); mapControl.pan(to - gone, 0); gone = to; if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [key, pid, unit]);
}

export function Dock() {
  const what = useWhat(); useClear(what);
  return (
    <AnimatePresence initial={false} mode="popLayout">
      {what && (
        <motion.aside key={what.key} data-hud data-testid="dock" aria-label="Panel" initial={{ x: 60, opacity: 0, rotate: 0.8 }} animate={{ x: 0, opacity: 1, rotate: 0 }} exit={{ x: 60, opacity: 0, pointerEvents: 'none', transition: { duration: M.duration.fast } }} transition={M.spring.soft}
          className={`paper dock pointer-events-auto flex max-h-full flex-col overflow-hidden ${WIDTH[what.wide]}`}>
          {/* what moves inside a card must not hold the card back when it goes: a panel's tab mark did, and the panel stayed, unseen, over the next one and took its clicks */}
          <PresenceContext.Provider value={null}><div data-testid="card" className="hud-scroll flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden">{what.card}</div></PresenceContext.Provider>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
