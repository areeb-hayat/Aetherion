/** The clock does not run behind a dialog: when one opens the game pauses, and when the last closes it goes back to the speed it had. */
import { useEffect } from 'react';
import { useSimStore } from '@/store/simStore';
import { setSimSpeed } from '@/engine/engineSingleton';
import type { SimSpeed } from '@/types';

/** Anything that says it is a dialog (the Modal kit, the new-government card); the build menu is a popover and does not count. */
export const dialogOpen = (): boolean => !!document.querySelector('[role="dialog"]:not([data-work-menu])');

export function DialogPause() {
  useEffect(() => {
    let was: SimSpeed | null = null;
    const check = () => {
      const open = dialogOpen();
      const speed = useSimStore.getState().speed;
      if (open && was === null && speed !== 0) { was = speed; setSimSpeed(0); }
      else if (!open && was !== null) { if (useSimStore.getState().speed === 0) setSimSpeed(was); was = null; }
    };
    const mo = new MutationObserver(check);
    mo.observe(document.body, { childList: true, subtree: true });
    check();
    return () => mo.disconnect();
  }, []);
  return null;
}
