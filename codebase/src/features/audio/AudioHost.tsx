/** Mounted once by App: unlocks audio on the first gesture, plays a soft click on
 *  button presses, turns notifications into effects, and runs the day/night
 *  ambience while a campaign is on screen. Renders nothing. */
import { useEffect } from 'react';
import { isOurs } from '@/store/noticeRules';
import { useNotificationStore } from '@/store/notificationStore';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { ensureAudio, playSfx, setAmbience } from './engine';
import { classifyEvent, dayFactor } from './events';

export function AudioHost() {
  useEffect(() => {
    const unlock = () => { ensureAudio(); };
    const onPointer = () => unlock();
    const onKey = () => unlock();
    const onClick = (ev: MouseEvent) => {
      const target = ev.target as Element | null;
      const btn = target?.closest?.('button') as HTMLButtonElement | null;
      if (btn && !btn.disabled && !btn.hasAttribute('data-sound-test')) playSfx('click');
    };
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('click', onClick, true);

    // Events → sound. The log is newest-first; only entries above the last seen id are new.
    let lastLogId: string | undefined = useNotificationStore.getState().log[0]?.id;
    const unsubNotes = useNotificationStore.subscribe((s) => {
      const log = s.log;
      if (!log.length || log[0].id === lastLogId) return;
      const idx = lastLogId ? log.findIndex((e) => e.id === lastLogId) : -1;
      const fresh = idx >= 0 ? log.slice(0, idx) : lastLogId === undefined ? log.slice(0, 1) : log.slice(0, 3);
      lastLogId = log[0].id;
      for (const e of fresh.reverse().slice(-3)) {
        const kind = isOurs(e) ? classifyEvent(e) : null;
        if (kind) playSfx(kind);
      }
    });

    // Ambience follows the screen and the campaign hour.
    const update = () => {
      const playing = useSessionStore.getState().screen === 'playing';
      setAmbience(playing, dayFactor(useSimStore.getState().gameHours));
    };
    update();
    const unsubSim = useSimStore.subscribe((s, prev) => {
      if (s.gameHours !== prev.gameHours) update();
    });
    const unsubSession = useSessionStore.subscribe(() => update());

    return () => {
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('keydown', onKey, true);
      document.removeEventListener('click', onClick, true);
      unsubNotes();
      unsubSim();
      unsubSession();
    };
  }, []);
  return null;
}
