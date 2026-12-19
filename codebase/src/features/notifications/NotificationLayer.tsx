/** Top-right notice stack (TDD Ch.09). A notice waits NOTICE_TURNS turns unless it is dismissed. The card only says who and what;
 *  click it to open it (and again to fold it): the facts and what can be done about them. Only Dismiss takes it away. Urgent ones sit on top, newest first; past three they
 *  tuck under each other and fade, and "show all" pulls the whole drawer out. When a panel is open on the right the stack slides inward. */
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useNotificationStore, type Notice } from '@/store/notificationStore';
import { namedEntry, watchWarnings } from './alerts';
import { NoticeActions } from './NoticeActions';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { motion as M, tc } from '@/config/tokens';
import { useSettingsStore } from '@/store/settingsStore';
import { CharacterRenderer } from '@/features/theatre/CharacterRenderer';
import { departmentOf } from '@/features/theatre/DepartmentRegistry';
import { eventMessage, speakerOfEvent } from '@/features/theatre/gameMessages';
import { toneOfEvent } from '@/features/theatre/MessageThemeResolver';
import { usePaperStore } from '@/features/theatre/paperStore';
import { locate } from '@/store/nav';
import { toastLine } from '@/store/pings';
import type { Severity } from '@/types';

const severityColor: Record<Severity, string> = {
  CRITICAL: tc.war,
  HIGH: tc.war,
  MEDIUM: tc.actionText,
  LOW: tc.muted,
  INFO: tc.actionText,
};
const RANK: Record<Severity, number> = { CRITICAL: 2, HIGH: 1, MEDIUM: 0, LOW: 0, INFO: 0 };

const FULL = 3; // cards shown whole
const TUCKED = 3; // then this many peeking out, fading

export function NotificationLayer() {
  const toasts = useNotificationStore((s) => s.toasts);
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  // The province panel and the post share the right column; dialogs take the whole screen.
  const unitOpen = useUnitMarkerStore((s) => s.selectedUnit != null);
  const districtOpen = useUIStore((s) => s.selectedProvinceId != null || s.postOpen) || unitOpen;
  const dialog = useUIStore((s) => !!s.saveLoad || s.gameMenuOpen || s.settingsOpen || s.statsOpen || s.tutorialOpen);
  useEffect(() => watchWarnings(), []);
  // any open dialog (chronicle, people screens, flag maker, the war confirm, the stage) hides the stack
  useEffect(() => {
    const st = document.createElement('style');
    st.textContent = 'body:has([role="dialog"]) [data-toasts], body:has([data-stage]) [data-toasts] { visibility: hidden; }';
    document.head.appendChild(st);
    return () => st.remove();
  }, []);

  // urgent first, then newest
  const order = [...toasts].reverse().sort((a, b) => RANK[b.severity] - RANK[a.severity]);
  const shown = all ? order : order.slice(0, FULL);
  const tucked = all ? [] : order.slice(FULL, FULL + TUCKED);
  const rest = order.length - FULL;
  /** Only Dismiss removes it; folding it or opening another leaves it waiting its turns. */
  const done = (id: string) => { useNotificationStore.getState().dismiss(id); if (open === id) setOpen(null); };

  return (
    <div data-toasts
      className={`pointer-events-none fixed top-28 z-50 flex w-80 flex-col text-th-ink transition-[right] duration-300 ease-expo-out ${
        districtOpen ? 'right-[19.5rem]' : 'right-4'
      } ${dialog ? 'invisible' : ''}`}
    >
      <div data-hud={all || undefined} className={`flex flex-col gap-2 ${all ? 'hud-scroll pointer-events-auto max-h-[62vh] overflow-y-auto pb-1 pr-1' : ''}`}>
        <AnimatePresence initial={false} mode="popLayout">
          {shown.map((t) => (
            <Card key={t.id} event={t} open={open === t.id} onToggle={() => setOpen(open === t.id ? null : t.id)} onDone={() => done(t.id)} />
          ))}
        </AnimatePresence>
      </div>
      <AnimatePresence initial={false}>
        {tucked.map((t, i) => (
          <motion.button
            layout
            data-hud
            key={t.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.8 - i * 0.25, scale: 1 - (i + 1) * 0.04, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: M.duration.base, ease: M.ease.out }}
            onClick={() => setAll(true)}
            className="pointer-events-auto -mt-px block h-6 w-full truncate border-th border-t-0 border-th-ink bg-th-panel px-2.5 text-left text-th-label text-th-muted shadow-th-card"
            style={{ zIndex: TUCKED - i }}
          >
            {toastLine(t.headline)}
          </motion.button>
        ))}
      </AnimatePresence>
      {(rest > 0 || all) && (
        <button data-hud data-testid="notice-all" onClick={() => setAll(!all)} className="pointer-events-auto mt-2 self-end border-th border-th-ink bg-th-header px-2 py-0.5 text-th-label font-bold shadow-th-card">
          {all ? 'Tuck away' : `Show all ${order.length}`}
        </button>
      )}
    </div>
  );
}

function Card({ event, open, onToggle, onDone }: { event: Notice; open: boolean; onToggle: () => void; onDone: () => void }) {
  const theme = useSettingsStore((s) => s.theme);
  const speaker = speakerOfEvent(event);
  const named = namedEntry(event);
  const tone = toneOfEvent(event);

  return (
    <motion.div
      layout
      data-hud
      data-testid="notice"
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 40 }}
      transition={{ duration: M.duration.base, ease: M.ease.out }}
      className="pointer-events-auto relative flex w-full shrink-0 overflow-hidden rounded-th border-th border-th-ink bg-th-panel shadow-th-card"
    >
      <div
        className="relative w-16 shrink-0 self-stretch border-r-th border-th-ink"
        style={{ background: departmentOf(speaker.department).sheetA[theme === 'night' ? 1 : 0] }}
      >
        <CharacterRenderer person={speaker} expression={tone.expression} bust className="absolute bottom-0 left-0 h-[72px] w-full" />
      </div>
      <div className="min-w-0 flex-1" style={{ borderTop: `3px solid ${severityColor[event.severity]}` }}>
        <button onClick={onToggle} aria-expanded={open} title={open ? 'Fold' : 'Open'} className="block min-h-[64px] w-full py-1.5 pl-2.5 pr-2.5 text-left hover:bg-th-header">
          <span className="flex items-center justify-between gap-2 text-th-label text-th-muted">
            <span className="truncate">{speaker.name}</span>
            <span className="shrink-0 font-mono">{event.gameDate}</span>
          </span>
          <span className="mt-0.5 block text-th-row leading-snug text-th-ink">{open ? event.headline : toastLine(event.headline)}</span>
          {!open && event.left <= 1 && <span className="block text-th-micro font-bold text-th-war">Gone after this turn</span>}
        </button>
        {!open && (
          <div className="flex justify-end px-1.5 pb-1.5">
            <button data-testid="notice-dismiss" onClick={onDone} className="border-th border-th-ink bg-th-header px-2 text-th-label font-bold hover:bg-th-action">Dismiss</button>
          </div>
        )}
        {open && (
          <div className="hud-scroll max-h-[40vh] overflow-y-auto px-2.5 pb-2">
            {event.detail && <p className="whitespace-pre-line text-th-label leading-snug text-th-muted">{event.detail}</p>}
            {named && <p className="text-th-label font-bold text-th-muted">{named.name}</p>}
            <NoticeActions event={event} />
            <div className="mt-1.5 flex items-center gap-3">
              {event.pid !== undefined && <button onClick={() => locate(event.pid!)} className="border-th border-th-ink bg-th-header px-2 text-th-label font-bold">Show on map</button>}
              <button onClick={() => usePaperStore.getState().open(eventMessage(event))} className="text-th-label font-semibold underline underline-offset-2">Hear them</button>
              <button data-testid="notice-dismiss" onClick={onDone} className="ml-auto border-th border-th-ink bg-th-header px-2 text-th-label font-bold hover:bg-th-action">Dismiss</button>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}
