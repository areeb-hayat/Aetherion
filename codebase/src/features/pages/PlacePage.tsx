/** A province on one full page (docs/SPEC_DOMINATION.md 11.2): five tabs over the dimmed map, opened from its sheet on the table. A click on a unit there picks it on the map. */
import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { motion as M } from '@/config/tokens';
import { DistrictDetailPanel } from '@/features/district/DistrictDetailPanel';
import { PlaceFigures } from '@/features/hud/rows';
import { seenIn } from '@/features/hud/seen';
import { developmentsAt } from '@/store/buildings';
import { openPlace, PLACE_TABS, useDesk, type PlaceTab } from '@/store/desk';
import { usePages } from '@/store/pages';
import { heldWords } from '@/store/heldWords';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { waterZone } from '@/sim/waterZones';
import { Flag } from '@/ui/Flag';
import { useSheet } from '@/ui/sheet';
import '@/features/meeting/meeting.css';
import './pages.css';

const close = () => openPlace(null);

function Place({ pid, tab }: { pid: number; tab: PlaceTab }) {
  const p = useWorldStore((s) => s.provinces.get(pid)), nation = useWorldStore((s) => (p ? s.nations.get(p.nationId) : undefined)), body = useRef<HTMLDivElement>(null);
  useEffect(() => { body.current?.scrollTo(0, 0); }, [tab]);
  if (!p) return null;
  const held = heldWords(pid);
  const water = p.isSea || !!waterZone(pid), tabs = PLACE_TABS.filter(([id]) => !water || id === 'overview' || id === 'units'), at = tabs.some(([id]) => id === tab) ? tab : 'overview';
  const many = { units: seenIn(pid).length, buildings: developmentsAt(pid).filter((d) => d.code !== null).length } as Partial<Record<PlaceTab, number>>;
  return (
    <section data-card-title={p.name} aria-label={p.name} className="paper page" data-testid="place-page">
      <button data-plain data-noorder type="button" className="meet-leave" aria-label="Close" title="Close (Esc)" onClick={close}>×</button>
      <header className="page-head">{nation && <Flag iso2={nation.flag ?? null} className="h-6 shrink-0 self-center" />}<h1>{p.name}</h1><p>{nation?.name ?? (waterZone(pid) ? 'A river ships can use' : 'International waters')}</p>{held && <p className={held.lost ? 'text-th-war' : ''}>{held.text}</p>}</header>
      {!water && <div className="place-figures"><PlaceFigures pid={pid} full /></div>}
      <div role="tablist" className="panel-tabs">{tabs.map(([id, label]) => <button key={id} role="tab" data-noorder data-plain data-place-tab={id} aria-selected={id === at} onClick={() => openPlace(id)}>{label}{many[id] ? ` (${many[id]})` : ''}</button>)}</div>
      <div ref={body} className="page-body hud-scroll"><DistrictDetailPanel key={pid} tab={at} /></div>
    </section>
  );
}

export function PlacePage() {
  const pid = useUIStore((s) => (s.pick || s.confirm ? null : s.selectedProvinceId)), tab = useDesk((s) => s.place), over = usePages((s) => !!s.now), up = pid !== null && tab !== null, box = useRef<HTMLDivElement>(null);
  useSheet(up && !over, box, close);
  return (
    <AnimatePresence>
      {up && (
        <motion.div ref={box} tabIndex={-1} data-hud data-testid="page-place" className="meet pointer-events-auto fixed inset-0 z-[53]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, pointerEvents: 'none' }} transition={{ duration: M.duration.fast }}
          onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
          <Place pid={pid} tab={tab} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
