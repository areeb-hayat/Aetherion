/** What every full page over the map does: time stands still, the keys are kept from the map, Tab goes round inside, Esc goes one step back, and focus returns to where it was. */
import { useEffect, type RefObject } from 'react';
import { setSimSpeed } from '@/engine/engineSingleton';
import { useUIStore } from '@/store/uiStore';
import { usePaperStore } from '@/features/theatre/paperStore';
import { useSimStore } from '@/store/simStore';

export function useSheet(up: boolean, box: RefObject<HTMLElement>, esc: () => void, gone?: () => void): void {
  useEffect(() => {
    if (!up) return;
    const before = useSimStore.getState().speed, focusBack = document.activeElement as HTMLElement | null;
    if (before > 0) setSimSpeed(0);
    box.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (usePaperStore.getState().message || useUIStore.getState().confirm) return; // a letter or a question lies over it
      e.stopPropagation();
      if (e.code === 'Escape') { e.preventDefault(); esc(); return; }
      if (e.code !== 'Tab') return;
      const all = [...(box.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input, select') ?? [])]; if (!all.length) return;
      e.preventDefault(); const i = all.indexOf(document.activeElement as HTMLElement); all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
    };
    window.addEventListener('keydown', onKey, true);
    return () => { window.removeEventListener('keydown', onKey, true); if (before > 0 && useSimStore.getState().speed === 0) setSimSpeed(before); focusBack?.focus?.({ preventScroll: true }); gone?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [up]);
}
