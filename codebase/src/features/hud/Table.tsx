/** The table at the bottom left. It is always as high; quiet, it holds the small map and the four views. What is picked on the map, an order to confirm, the week and the notices that wait are laid beside them, and
 *  the table grows only as wide as they need. Decisions are not made here: a question lies here closed and opens over the whole screen. */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { LENSES, LENS_ORDER } from '@/config/hud';
import { motion as M } from '@/config/tokens';
import { watchWarnings } from '@/features/notifications/alerts';
import { Minimap } from '@/features/map/Minimap';
import { Lesson, Welcome } from '@/features/menu/Welcome';
import { useBasePanel } from '@/store/basePanel';
import { useSettingsStore } from '@/store/settingsStore';
import { lessonNow, useFirstSteps, watchFirstSteps } from '@/store/firstSteps';
import { useHints } from '@/store/hints';
import { useNotificationStore } from '@/store/notificationStore';
import { useTurns } from '@/store/turns';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { launcherById } from '@/store/silos';
import { useUnitStore } from '@/store/unitStore';
import { openPage, usePages } from '@/store/pages';
import { useTurnReport } from '@/store/turnReport';
import { closeWeek, useWeekCard } from '@/store/weekCard';
import { BELOW_ZERO, useWorks } from '@/store/works';
import { usePaperStore } from '@/features/theatre/paperStore';
import { eventMessage } from '@/features/theatre/gameMessages';
import { WaitingSheet } from '@/features/money/Money';
import { useWorldStore } from '@/store/worldStore';
import { Painted } from '@/ui/icons/Painted';
import { useOpenCard } from './Dock';
import { MapTools } from './MapTools';
import { BaseRow, TheirBaseRow, GroupRow, Note, Pile, PlaceRow, SiloRow, UnitRow, waitingNotices, WeekSheet } from './rows';
import { OrderBar } from './Shell';
import { Edge, ReadyRow } from '@/features/factory/Recruit';
import { useFactory } from '@/store/factoryOpen';

/** The four views: each colours the map its own way and opens its panel; pressed again it puts the panel away. */
export function Views() {
  const lens = useUIStore((s) => s.lens), hints = useHints();
  return (
    <nav data-hud-name="views" className="views">
      {LENS_ORDER.map((id, i) => {
        const v = LENSES[id], hint = hints.views.get(id), on = lens === id;
        return (
          <button key={id} data-noorder data-plain data-lens={id} aria-label={`${v.label} (${i + 1})`} title={hint ?? v.says} aria-pressed={on} onClick={() => useUIStore.getState().openView(id)}>
            {on && <motion.span layoutId="view" className="paper views-on" transition={M.spring.snappy} />}
            <Painted name={v.icon} size={24} /><span>{v.label}</span>
            {hint && <span aria-hidden className="ml-auto h-2.5 w-2.5 bg-th-action" />}
          </button>
        );
      })}
    </nav>
  );
}

/** What lies beside the views; its key tells one thing from the next, so that the new sheets are dealt and the old ones cleared. */
function useLaid(width: number): { key: string; row: ReactNode } | null {
  const ask = useUIStore((s) => s.confirm !== null), attack = useUIStore((s) => !!s.confirm?.attack), pick = useUIStore((s) => s.pick), sel = useUIStore((s) => s.selectedProvinceId), base = useBasePanel(), unit = useUnitMarkerStore((s) => s.selectedUnit), group = useUnitMarkerStore((s) => s.group);
  const sheet = useWeekCard((s) => s.sheet), running = useTurns((s) => s.running), toasts = useNotificationStore((s) => s.toasts), guide = useFirstSteps((s) => s.at); useSettingsStore((s) => s.taught);
  const paused = useWorks((s) => Object.keys(s.waits).length > 0);
  useUnitStore((s) => s.rev);
  const ready = useFactory((s) => s.ready);
  if (ready && !ask && !pick) return { key: 'ready', row: <ReadyRow /> };
  if (ask || pick) return { key: attack ? 'attack' : ask ? 'ask' : 'pick', row: <OrderBar /> };
  // beside a very wide card there is room for the notices only
  const tight = width - 470 < 420;
  if (!tight && base.pid !== null) return { key: `base${base.pid}${base.kind}${base.of ?? ''}`, row: base.of ? <TheirBaseRow pid={base.pid} kind={base.kind} of={base.of} /> : <BaseRow pid={base.pid} kind={base.kind} /> };
  if (!tight && group.length > 1) return { key: 'group', row: <GroupRow ids={group} /> };
  const u = unit ? useUnitStore.getState().units.find((x) => x.id === unit) : undefined;
  if (!tight && u) return { key: `unit${u.id}`, row: <UnitRow u={u} /> };
  if (!tight && unit?.startsWith('silo:') && launcherById(unit)) return { key: unit, row: <SiloRow id={unit} /> };
  if (!tight && sel !== null && useWorldStore.getState().provinces.has(sel)) return { key: `place${sel}`, row: <PlaceRow pid={sel} /> };
  if (running) return null;
  if (!tight && guide !== null) return { key: 'steps', row: <Welcome /> };
  const lesson = tight ? null : lessonNow(); if (lesson) return { key: `lesson-${lesson}`, row: <Lesson id={lesson} /> };
  if (!tight && sheet) return { key: `week${sheet.turn}`, row: <WeekSheet /> };
  // the questions that wait lie open to see, as many as there is room for; the rest in one pile
  const all = waitingNotices(toasts), room = width - 470 - (paused ? 220 : 0), asks = all.filter((n) => n.kind === 'answer'), up = room < 590 ? [] : asks.slice(0, Math.max(1, Math.min(3, Math.floor((room - 290) / 306)))), rest = all.filter((n) => !up.includes(n));
  return all.length || paused ? { key: 'notes', row: <>{paused && <WaitingSheet />}<AnimatePresence mode="popLayout">{up.map((n, i) => <Note key={n.id} n={n} i={i} />)}</AnimatePresence>{rest.length > 0 && <Pile list={rest} most={4} />}</> } : null;
}

export function Table() {
  const world = useWorldStore((s) => s.loaded), running = useTurns((s) => s.running), card = useOpenCard(), box = useRef<HTMLDivElement>(null), [wide, setWide] = useState(0), [w, setW] = useState(() => (typeof window === 'undefined' ? 1920 : window.innerWidth));
  const asked = useUIStore((s) => s.topic !== null || s.thing !== null || s.subject !== null || s.confirm !== null || s.pick !== null || s.selectedProvinceId !== null);
  useEffect(() => (world ? watchWarnings() : undefined), [world]);
  // it listens for as long as we play: while a step is being done another sheet lies in its place
  useEffect(() => watchFirstSteps(), []);
  useEffect(() => { const on = () => setW(window.innerWidth); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on); }, []);
  // the week is read once: whatever is opened next takes its place
  useEffect(() => { if (running) closeWeek(); }, [running]);
  // below zero for the first time: the letter opens by itself when the week is over
  const hole = useWorks((s) => !!s.hole), told = useRef(hole);
  useEffect(() => { if (running) return; const e = hole && !told.current ? useNotificationStore.getState().toasts.flatMap((t) => t.items).find((x) => x.id === BELOW_ZERO) : undefined; told.current = hole; if (e) usePaperStore.getState().open(eventMessage(e)); }, [hole, running]);
  // a turn with big news: its report opens by itself
  const ran = useRef(false);
  useEffect(() => { const was = ran.current; ran.current = running; if (running || !was) return; const r = useTurnReport.getState().now; if (r?.big && useSettingsStore.getState().turnPage && useFirstSteps.getState().at === null && !usePages.getState().now) { closeWeek(); openPage({ kind: 'turn' }); } }, [running]);
  useEffect(() => { if (asked) closeWeek(); }, [asked]); // (a card that was open already does not put away the paper that comes)
  // a card at the right keeps its ground; an order that waits for our word may lie over it, or its buttons would not fit
  const waits = useUIStore((s) => s.confirm !== null || s.pick !== null), most = w - (waits ? 0 : card), laid = useLaid(most);
  useLayoutEffect(() => {
    const el = box.current; if (!el) { setWide(0); return; }
    const see = new ResizeObserver(() => setWide(el.offsetWidth)); see.observe(el); setWide(el.offsetWidth); return () => see.disconnect();
  }, [laid?.key]);
  return (
    <div data-hud data-hud-name="table" className="desk pointer-events-auto z-10">
      <div className="desk-felt felt">
        <Edge />
        <div className="brass"><Minimap /><MapTools /></div>
        <Views />
        <motion.div className="lay-room" initial={false} animate={{ width: Math.min(wide, most - 470) }} transition={M.spring.soft} data-testid="laid">
          {laid && <div key={laid.key} ref={box} className="lay" style={{ maxWidth: most - 470 }}>{laid.row}</div>}
        </motion.div>
      </div>
    </div>
  );
}
