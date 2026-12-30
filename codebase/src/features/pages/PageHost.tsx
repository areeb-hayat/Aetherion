/** The full pages over the dimmed map, in the look of the contract: one paper, a title, and what belongs to it. */
import { CampsPage } from './CampsPage';
import { DisasterPage } from './DisasterPage';
import { FoundPage } from './FoundPage';
import { RazePage } from './RazePage';
import { useRef, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { motion as M } from '@/config/tokens';
import { closePage, usePages } from '@/store/pages';
import { useSheet } from '@/ui/sheet';
import { BuildPage } from './BuildPage';
import { DAM } from '@/config/dams';
import { CarrierPage } from './CarrierPage';
import { DamPage } from './DamPage';
import { LetGoPage } from './LetGoPage';
import { ReleasePage } from './ReleasePage';
import { SiloPage } from './SiloPage';
import { PillagePage } from './PillagePage';
import { TearPage } from './TearPage';
import { TurnPage } from './TurnPage';
import { WarPage } from './WarPage';
import '@/features/meeting/meeting.css';
import './pages.css';

export function Sheet({ title, sub, children, foot }: { title: ReactNode; sub?: ReactNode; children: ReactNode; foot?: ReactNode }) {
  return (
    <section className="paper page">
      <button data-plain type="button" className="meet-leave" aria-label="Close" title="Close (Esc)" onClick={closePage}>×</button>
      <header className="page-head"><h1>{title}</h1>{sub && <p>{sub}</p>}</header>
      <div className="page-body">{children}</div>
      {foot && <footer className="page-foot">{foot}</footer>}
    </section>
  );
}

export function PageHost() {
  const now = usePages((s) => s.now), box = useRef<HTMLDivElement>(null);
  useSheet(!!now, box, closePage);
  return (
    <AnimatePresence>
      {now && (
        <motion.div ref={box} tabIndex={-1} data-hud data-testid={`page-${now.kind}`} className="meet pointer-events-auto fixed inset-0 z-[54]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: M.duration.fast }}
          onPointerDown={(e) => { if (e.target === e.currentTarget) closePage(); }}>
          {now.kind === 'turn' && <TurnPage />}{now.kind === 'war' && <WarPage pk={now.pk} />}{now.kind === 'pillage' && <PillagePage zone={now.zone} />}{now.kind === 'disaster' && <DisasterPage id={now.id} />}{now.kind === 'camps' && <CampsPage key={now.at ?? ''} at={now.at} said={now.said} />}{now.kind === 'release' && <ReleasePage key={now.pids.join()} pids={now.pids} />}{now.kind === 'raze' && <RazePage pid={now.pid} target={now.target} />}{now.kind === 'found' && <FoundPage pid={now.pid} zone={now.zone} />}{now.kind === 'tear' && <TearPage id={now.id} />}{now.kind === 'silo' && <SiloPage site={now.site} />}{now.kind === 'carrier' && <CarrierPage id={now.id} />}{now.kind === 'build' && now.code === DAM.code && <DamPage key={`${now.pid}${now.zone}`} pid={now.pid} zone={now.zone} after={now.after} />}{now.kind === 'build' && now.code !== DAM.code && <BuildPage key={`${now.pid}${now.code ?? now.base}${now.zone}`} {...now} />}{now.kind === 'letgo' && <LetGoPage key={now.ids.join()} ids={now.ids} />}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
