/** The paper being read, over the whole screen: time stands still, the keys are kept
 *  from the map. Esc or the cross puts it away; a report then counts as read, a question still waits. */
import { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { motion as M } from '@/config/tokens';
import { setSimSpeed } from '@/engine/engineSingleton';
import { useSimStore } from '@/store/simStore';
import { MessageStage } from './MessageRenderer';
import { NOTICES } from '@/config/notices';
import { useNotificationStore } from '@/store/notificationStore';
import { eventMessage } from './gameMessages';
import { usePaperStore } from './paperStore';

const WHOLE = 'inset(0px 0px 0px 0px)';
/** The letter that was clicked, as a window in the screen: the room opens out of it and closes back into it. */
function windowOf(): string | null {
  const el = document.activeElement?.closest('button'), r = el?.closest('[data-hud]') ? el.getBoundingClientRect() : null;
  return r && r.width ? `inset(${r.top.toFixed()}px ${(window.innerWidth - r.right).toFixed()}px ${(window.innerHeight - r.bottom).toFixed()}px ${r.left.toFixed()}px)` : null;
}

export function TheatreHost() {
  const message = usePaperStore((s) => s.message);
  const close = () => { const m = usePaperStore.getState().message; usePaperStore.getState().close(); m?.read?.(); };
  const waiting = useNotificationStore((s) => s.toasts).filter((t) => t.kind === 'answer' && `event:${t.id}` !== message?.id).sort((a, b) => NOTICES[a.kind].order - NOTICES[b.kind].order);
  const box = useRef<HTMLDivElement>(null);
  const up = message !== null, still = useReducedMotion(), from = useRef<string | null>(null), was = useRef(false), time = useRef(0);
  if (up !== was.current) { was.current = up; if (up) { time.current++; from.current = still ? null : windowOf(); } }
  const shut = from.current ? { clipPath: from.current, opacity: 1 } : { opacity: 0 };

  useEffect(() => {
    if (!up) return;
    const before = useSimStore.getState().speed;
    const focusBack = document.activeElement as HTMLElement | null;
    if (before > 0) setSimSpeed(0);
    // capture phase: runs before the game's own shortcut handler
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.code === 'Escape') {
        e.preventDefault();
        close();
      } else if (e.code === 'Tab') {
        const all = [...(box.current?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? [])];
        if (all.length === 0) return;
        e.preventDefault();
        const i = all.indexOf(document.activeElement as HTMLElement);
        all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      if (before > 0 && useSimStore.getState().speed === 0) setSimSpeed(before);
      focusBack?.focus?.({ preventScroll: true });
      usePaperStore.getState().close(); // leaving the campaign clears the stage
    };
  }, [up]); // eslint-disable-line react-hooks/exhaustive-deps

  const next = waiting.length ? { says: waiting[0].headline, go: () => { if (usePaperStore.getState().message) usePaperStore.getState().open(eventMessage(waiting[0].items[0])); } } : undefined;
  return (
    <AnimatePresence>
      {message && (
        <motion.div key={time.current /* one that is still closing is never opened again: it would stay half shut */} ref={box} data-hud data-stage className="pointer-events-auto fixed inset-0 z-[60] overflow-hidden" initial={shut} animate={from.current ? { clipPath: WHOLE, opacity: 1 } : { opacity: 1 }} exit={{ ...shut, opacity: 0, transition: { duration: M.duration.base, ease: M.ease.out, opacity: { duration: M.duration.fast, delay: from.current ? 0.12 : 0 } } }} transition={{ duration: M.duration.slow, ease: M.ease.out }}>
          <MessageStage message={message} onClose={close} next={next} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
