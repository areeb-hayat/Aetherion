/** Mounted once by App: hears what happens and asks the engine for its sound. Renders nothing. */
import { useEffect } from 'react';
import { ORDER_FX, SOUND, type Fx } from '@/config/sound';
import { shell } from '@/lib/saveFiles';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { ourBattles } from '@/store/hudFacts';
import { isOurs } from '@/store/noticeRules';
import { useNotificationStore } from '@/store/notificationStore';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { useTurns } from '@/store/turns';
import { useOrders } from '@/store/undo';
import { useUIStore } from '@/store/uiStore';
import { useUnitStore } from '@/store/unitStore';
import { hush, openSound, playFx, setMood } from './engine';
import { forgetFights, moodNow, ourWars } from './mood';
import type { GameEvent } from '@/types';

/** The one sound a week's news makes: the gravest of it. */
export function newsSound(fresh: readonly Pick<GameEvent, 'severity' | 'kind'>[]): Fx | null {
  if (fresh.some((e) => e.severity === 'CRITICAL')) return 'alert-high';
  if (fresh.some((e) => e.severity === 'HIGH')) return 'alert-mid';
  if (fresh.some((e) => e.kind === 'works')) return 'built';
  return fresh.some((e) => e.severity === 'MEDIUM' || e.kind === 'answer') ? 'alert-low' : null;
}
/** How big a fight sounds, by the units in it. */
export const battleSound = (units: number): Fx => (units >= SOUND.battles.big ? 'battle-big' : units >= SOUND.battles.mid ? 'battle-mid' : 'battle-small');

export function AudioHost() {
  useEffect(() => {
    const open = () => openSound(), away = () => hush(document.hidden);
    if (shell()) open(); // the desktop app may play before the first click
    document.addEventListener('visibilitychange', away);
    let given = useOrders.getState().next, listed = 0, opened = 0;
    const click = (e: MouseEvent) => {
      const b = (e.target as Element | null)?.closest?.('button,[role="button"],select,input') as HTMLButtonElement | null;
      if (!b || b.disabled || b.hasAttribute('data-sound')) return;
      const before = useOrders.getState().next, was = opened;
      // an order or a panel has a sound of its own, so its click makes none
      setTimeout(() => { if (useOrders.getState().next === before && opened === was) playFx('click'); }, 20);
    };
    window.addEventListener('pointerdown', open, true); window.addEventListener('keydown', open, true); document.addEventListener('click', click, true);
    const off = [
      useOrders.subscribe((s) => {
        if (s.next > given) playFx(ORDER_FX[s.list.at(-1)?.about ?? 'deal']); else if (s.list.length < listed && !useTurns.getState().running && s.list.length === listed - 1) playFx('undo');
        given = s.next; listed = s.list.length;
      }),
      useUIStore.subscribe((s, p) => { if ((s.topic && s.topic !== p.topic) || (s.thing && s.thing !== p.thing) || (s.subject && s.subject !== p.subject)) { opened++; playFx('open'); } }),
    ];
    // a week: its fights while it runs, then its news in one sound, or the bell of a quiet week
    let last = useNotificationStore.getState().log[0]?.id, wars = -1, day = -1, fights = 0, at = -Infinity;
    const count = () => ourWars(playerActor() ?? '').length;
    off.push(useTurns.subscribe((s, p) => {
      if (s.running === p.running) return;
      if (s.running) { last = useNotificationStore.getState().log[0]?.id; wars = count(); fights = 0; return; }
      const log = useNotificationStore.getState().log, k = log.findIndex((e) => e.id === last), fresh = (k < 0 ? log.slice(0, 12) : log.slice(0, k)).filter(isOurs), now = count();
      playFx(now > wars ? 'war' : now < wars ? 'peace' : newsSound(fresh) ?? 'week'); wars = now;
    }));
    off.push(useSimStore.subscribe((s) => {
      const d = Math.floor(s.gameHours / 24); if (d === day) return; day = d;
      if (!useTurns.getState().running || fights >= SOUND.battles.most) return;
      const t = performance.now() / 1000; if (t - at < SOUND.battles.apart) return;
      const list = ourBattles(playerActor() ?? ''); if (!list.length) return;
      const where = new Set(list.flatMap((b) => b.pids)), n = useUnitStore.getState().units.filter((u) => where.has(u.location)).length;
      playFx(battleSound(n / list.length), 0, 1 - fights * 0.2); fights++; at = t;
    }));
    // war by our own order sounds at once, not at the end of the week
    off.push(useDiplomacyStore.subscribe((s, p) => { if (s.wars === p.wars || useTurns.getState().running || useSessionStore.getState().screen !== 'playing') return; const now = count(); if (wars >= 0 && now > wars) playFx('war', 0.25); wars = now; }));
    off.push(useSessionStore.subscribe((s, p) => { if (s.screen !== p.screen || s.startedISO !== p.startedISO) { forgetFights(); wars = -1; setMood(moodNow()); } }));
    const look = () => { if (!useTurns.getState().running) setMood(moodNow()); };
    look(); const every = window.setInterval(look, 1500);
    return () => { window.clearInterval(every); off.forEach((f) => f()); document.removeEventListener('visibilitychange', away); window.removeEventListener('pointerdown', open, true); window.removeEventListener('keydown', open, true); document.removeEventListener('click', click, true); };
  }, []);
  return null;
}
