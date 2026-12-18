/** Top-right toast stack (TDD Ch.09): a compact paper notice from the office it
 *  concerns. Click dismisses; "Hear them" brings the speaker to the stage.
 *  When a province or unit card is open on the right, the stack slides inward so
 *  toasts never land on top of it. */
import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useNotificationStore } from '@/store/notificationStore';
import { actionFor, namedEntry, watchWarnings } from './alerts';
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
import type { GameEvent, Severity } from '@/types';

const severityColor: Record<Severity, string> = {
  CRITICAL: tc.war,
  HIGH: tc.war,
  MEDIUM: tc.actionText,
  LOW: tc.muted,
  INFO: tc.actionText,
};

export function NotificationLayer() {
  const toasts = useNotificationStore((s) => s.toasts);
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
  return (
    <div data-toasts
      className={`pointer-events-none fixed top-16 z-50 flex w-80 flex-col gap-2 transition-[right] duration-300 ease-expo-out ${
        districtOpen ? 'right-[19.5rem]' : 'right-4'
      } ${dialog ? 'invisible' : ''}`}
    >
      <AnimatePresence>
        {toasts.map((t) => (
          <Toast key={t.id} event={t} />
        ))}
      </AnimatePresence>
    </div>
  );
}

function Toast({ event }: { event: GameEvent }) {
  const dismiss = useNotificationStore((s) => s.dismiss);
  const theme = useSettingsStore((s) => s.theme);
  useEffect(() => {
    const id = setTimeout(() => dismiss(event.id), /^(Victory|Defeat) at /.test(event.headline) ? 20000 : 8000);
    return () => clearTimeout(id);
  }, [event.id, dismiss]);
  const speaker = speakerOfEvent(event);
  const action = actionFor(event);
  const named = namedEntry(event);
  const tone = toneOfEvent(event);

  return (
    <motion.div
      layout
      data-hud
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 24 }}
      transition={{ duration: M.duration.base, ease: M.ease.out }}
      onClick={() => dismiss(event.id)}
      className="pointer-events-auto flex cursor-pointer overflow-hidden rounded-th border-th border-th-ink bg-th-panel shadow-th-card"
    >
      <div
        className="relative w-16 shrink-0 self-stretch border-r-th border-th-ink"
        style={{ background: departmentOf(speaker.department).sheetA[theme === 'night' ? 1 : 0] }}
      >
        <CharacterRenderer person={speaker} expression={tone.expression} bust className="absolute bottom-0 left-0 h-[72px] w-full" />
      </div>
      <div className="min-w-0 flex-1 px-2.5 py-1.5" style={{ borderTop: `3px solid ${severityColor[event.severity]}` }}>
        <div className="flex items-center justify-between gap-2 text-th-label text-th-muted">
          <span className="truncate">{speaker.name}</span>
          <span className="shrink-0 font-mono">{event.gameDate}</span>
        </div>
        <div className="mt-0.5 text-th-row leading-snug text-th-ink" title={event.headline}>{toastLine(event.headline)}</div>
        {/* a battle report is the one notice that carries its facts: who fought, what it cost, who won */}
        {/^(Victory|Defeat) at /.test(event.headline) && event.detail && <div className="mt-1 whitespace-pre-line text-th-label leading-snug text-th-muted">{event.detail}</div>}
        {event.pid !== undefined && <button onClick={(e) => { e.stopPropagation(); locate(event.pid!); }} className="mr-2 mt-1 border-th border-th-ink bg-th-header px-2 text-th-label font-bold" title="Show on the map">Locate</button>}
        {named && <div className="text-th-label font-bold text-th-muted">{named.name}</div>}
        {action && (
          <button
            onClick={(e) => { e.stopPropagation(); dismiss(event.id); action.run(); }}
            className="mr-2 mt-1 border-th border-th-ink bg-th-action px-2 text-th-label font-bold text-th-onAction"
          >
            {action.label}
          </button>
        )}
        <button
          onClick={(e) => {
            e.stopPropagation();
            dismiss(event.id);
            usePaperStore.getState().open(eventMessage(event));
          }}
          className="mt-1 text-th-label font-semibold text-th-ink underline underline-offset-2"
        >
          Hear them
        </button>
      </div>
    </motion.div>
  );
}
