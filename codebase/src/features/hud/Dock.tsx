/** The one panel (docs/SPEC_SHIP.md 5): it slides in from the right with whatever is asked for (a place, a unit, a battle, a country, a stock, one of the twelve
 *  panels) and goes with Esc or a click on the map. Nothing asked for, nothing there. */
import { useEffect } from 'react';
import { AnimatePresence, motion, PresenceContext } from 'framer-motion';
import { mapControl } from '@/map/mapControl';
import { PANELS, panelOf, topicOf, viewPanels, type PanelId, type TopicId } from '@/config/hud';
import { motion as M } from '@/config/tokens';
import { openTopic } from '@/store/askOrder';
import { useBasePanel } from '@/store/basePanel';
import { useDesk } from '@/store/desk';
import { useHints } from '@/store/hints';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { Icon } from '@/ui/icons';
import { Painted } from '@/ui/icons/Painted';
import { Tooltip } from '@/ui/kit';
import { BaseCard } from '@/features/map/BaseMarkers';
import { DistrictDetailPanel } from '@/features/district/DistrictDetailPanel';
import { GroupCard } from '@/features/units/GroupCard';
import { UnitCard } from '@/features/units/UnitCard';
import { BattleCard, NationCard } from './Cards';
import { PathCard } from './PathCard';
import { BrokenCard } from '@/features/district/Broken';
import { WorksCard } from './WorksCard';
import { SubjectCard } from './SubjectCard';
import { TopicBody } from './Topics';

/** A panel: its sisters in the same view along the top, then its own parts, then what it holds. */
export function PanelCard({ topic }: { topic: TopicId }) {
  const id = panelOf(topic), p = PANELS[id], hints = useHints(), close = () => useUIStore.getState().openTopic(null);
  const go = (x: PanelId) => openTopic(PANELS[x].topics[0]);
  return (
    <section data-card-title={p.title} aria-label={p.title} className="flex min-h-0 flex-col text-th-ink">
      <header className="shrink-0 sheet-top px-4 pb-1 pt-2">
        <div className="-ml-2 flex items-center gap-1">
          {viewPanels(p.view).map((x) => (
            <Tooltip key={x} tip={PANELS[x].title}>
              <button data-noorder data-panel={x} aria-label={PANELS[x].title} aria-pressed={x === id} onClick={() => go(x)}
                className={`flex h-10 items-center gap-2 px-2 ${x === id ? 'bg-transparent' : `bg-transparent opacity-60 hover:opacity-100 ${PANELS[x].topics.some((t) => hints.topics.has(t)) ? 'opacity-100 ring-2 ring-th-action' : ''}`}`}>
                <Painted name={PANELS[x].icon} size={24} />{x === id && <h2 className="font-title text-th-title">{p.title}</h2>}
              </button>
            </Tooltip>
          ))}
          <button data-noorder aria-label="Close" title="Close (Esc)" onClick={close} className="-mr-2 ml-auto grid h-8 w-8 place-items-center bg-transparent hover:bg-th-header"><Icon name="close" size={16} /></button>
        </div>
        {p.topics.length > 1 && (
          <div role="tablist" className="sheet-tabs">
            {p.topics.map((t) => (
              <button key={t} role="tab" data-noorder data-topic={t} aria-selected={t === topic} title={hints.topics.get(t) ?? topicOf(t).says} onClick={() => openTopic(t)} data-plain>{t === topic && <motion.i layoutId="topic" aria-hidden transition={M.spring.snappy} />}{hints.topics.has(t) && <span aria-hidden className="mr-1 inline-block h-2 w-2 bg-th-action" />}{topicOf(t).tab ?? topicOf(t).title}</button>
            ))}
          </div>
        )}
      </header>
      <div className="hud-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-4"><div key={topic} className="laid"><TopicBody id={topic} /></div></div>
    </section>
  );
}

type What = { key: string; wide: 'card' | 'panel' | 'table'; card: JSX.Element } | null;
/** How much of the screen the card at the right takes, 0 when nothing is open. (The table keeps clear of it.) */
export function useOpenCard(): number { const what = useWhat(); return what ? { card: 372, panel: 452, table: window.innerWidth < 1280 ? 612 : 772 }[what.wide] : 0; }
function useWhat(): What {
  const topic = useUIStore((s) => s.topic), thing = useUIStore((s) => s.thing), sel = useUIStore((s) => s.selectedProvinceId), subject = useUIStore((s) => s.subject);
  const full = useDesk((s) => s.full), base = useBasePanel((s) => (s.of ? null : s.pid)), id = useUnitMarkerStore((s) => s.selectedUnit), group = useUnitMarkerStore((s) => s.group);
  useUnitStore((s) => s.rev);
  if (topic) return { key: 'panel', wide: PANELS[panelOf(topic)].wide ?? 'panel', card: <PanelCard topic={topic} /> };
  if (subject) return { key: 'subject', wide: 'card', card: <SubjectCard key={subject.id} subject={subject} /> };
  if (thing) return { key: `thing-${thing.kind}`, wide: 'panel', card: thing.kind === 'battle' ? <BattleCard key={thing.pid} pid={thing.pid} /> : thing.kind === 'works' ? <WorksCard key={thing.id} pid={thing.pid} id={thing.id} choose={thing.choose} /> : thing.kind === 'broken' ? <BrokenCard key={thing.pid} pid={thing.pid} /> : thing.kind === 'path' ? <PathCard key={thing.id} id={thing.id} /> : <NationCard key={thing.id} id={thing.id} /> };
  // what is picked on the map lies on the table (Table); its full sheet stands here when it is asked for
  if (!full) return null;
  if (base !== null) return { key: 'base', wide: 'panel', card: <BaseCard /> };
  if (group.length > 1) return { key: 'group', wide: 'panel', card: <GroupCard ids={group} /> };
  const unit = id ? useUnitStore.getState().units.find((u) => u.id === id) : undefined;
  if (unit) return { key: 'unit', wide: 'card', card: <UnitCard key={unit.id} unit={unit} /> };
  if (sel !== null && useWorldStore.getState().provinces.has(sel)) return { key: 'place', wide: 'panel', card: <DistrictDetailPanel key={sel} /> };
  return null;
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
