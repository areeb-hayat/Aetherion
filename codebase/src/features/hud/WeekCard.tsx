/** The paper after a week (store/weekCard): five lines at most, worst first. A line opens the thing itself. End turn, Esc, or the cross puts it away. */
import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { motion as M } from '@/config/tokens';
import { openTopic, showPlace } from '@/store/askOrder';
import { useNotificationStore } from '@/store/notificationStore';
import { useTurns } from '@/store/turns';
import { useUIStore } from '@/store/uiStore';
import { closeWeek, useWeekCard, type WeekLine } from '@/store/weekCard';
import { eventMessage } from '@/features/theatre/gameMessages';
import { usePaperStore } from '@/features/theatre/paperStore';
import { Icon } from '@/ui/icons';
import { Painted } from '@/ui/icons/Painted';

const TONE = { 1: 'text-th-good', 0: 'text-th-ink', [-1]: 'text-th-war' } as const;
function go(l: WeekLine): void {
  const o = l.open; closeWeek(); if (!o) return;
  if ('topic' in o) openTopic(o.topic); else if ('stock' in o) useUIStore.getState().openSubject({ kind: 'stock', id: o.stock }); else if ('pid' in o) showPlace(o.pid);
  else if ('support' in o) useUIStore.getState().openSubject({ kind: 'value', id: 'support' });
  else { const e = useNotificationStore.getState().log.find((x) => x.id === o.event); if (e) usePaperStore.getState().open(eventMessage(e)); }
}

export function WeekCard() {
  const sheet = useWeekCard((s) => s.sheet), running = useTurns((s) => s.running), asked = useUIStore((s) => s.topic !== null || s.thing !== null || s.subject !== null || s.confirm !== null || s.pick !== null || s.selectedProvinceId !== null);
  // it is read once: whatever is opened next takes its place
  useEffect(() => { if (running || asked) closeWeek(); }, [running, asked]);
  useEffect(() => {
    if (!sheet) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); closeWeek(); } };
    window.addEventListener('keydown', key, true); return () => window.removeEventListener('keydown', key, true);
  }, [sheet]);
  return (
    <AnimatePresence>
      {sheet && !running && (
        <motion.section key={sheet.turn} data-hud data-testid="week-card" aria-label={`Turn ${sheet.turn}`} initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 12, opacity: 0 }} transition={{ duration: M.duration.base, ease: M.ease.out }}
          className="on-paper pointer-events-auto w-[400px] rounded-card bg-th-panel text-th-ink shadow-th-card">
          <header className="flex min-h-12 items-center gap-2 border-b border-th-hair px-4"><h2 className="min-w-0 flex-1 font-title text-th-title">The week</h2><span className="text-th-row text-th-muted">{sheet.date}</span>
            <button data-noorder aria-label="Close" title="Close (Esc)" onClick={closeWeek} className="-mr-2 grid h-8 w-8 place-items-center rounded-th bg-transparent hover:bg-th-header"><Icon name="close" size={16} /></button></header>
          <ul className="p-2">
            {sheet.lines.map((l, i) => (
              <li key={i}><button data-noorder data-testid="week-line" onClick={() => go(l)} className="flex min-h-11 w-full items-center gap-3 rounded-th bg-transparent px-2 py-1 text-left hover:bg-th-header">
                <Painted name={l.icon} size={32} /><span className="line-clamp-2 min-w-0 flex-1 text-th-row leading-tight">{l.says}</span>
                {l.value && <b className={`shrink-0 text-right text-th-row ${TONE[l.tone]}`}>{l.value}</b>}
                {l.ask && <span className="shrink-0 rounded-th bg-th-action px-3 py-1 text-th-row font-semibold text-th-onAction">{l.ask}</span>}
              </button></li>
            ))}
          </ul>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
