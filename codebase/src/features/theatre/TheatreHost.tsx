/** The stage as a game modal: scrim, time stopped while it is up, keys kept
 *  from the map. Esc or ✕ leaves everything exactly as it was. */
import { useEffect, useRef } from 'react';
import { setSimSpeed } from '@/engine/engineSingleton';
import { useSimStore } from '@/store/simStore';
import { MessageStage } from './MessageRenderer';
import { usePaperStore } from './paperStore';

export function TheatreHost() {
  const message = usePaperStore((s) => s.message);
  const close = usePaperStore((s) => s.close);
  const box = useRef<HTMLDivElement>(null);
  const up = message !== null;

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
  }, [up, close]);

  if (!message) return null;
  return (
    <div ref={box} data-hud data-stage className="pointer-events-auto fixed inset-0 z-[60] grid place-items-center bg-black/55">
      <MessageStage message={message} onClose={close} />
    </div>
  );
}
