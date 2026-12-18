/** Browser glue for save slots: the live localStorage + engine + reload. */
import { SAVES } from '@/config/ui';
import { autoId, deleteSlot, listSlots, nextAutoSlot, restoreSlot, saveToSlot, type SlotMeta } from '@/lib/saveSlots';
import { flushCampaign, haltForReload } from '@/engine/engineSingleton';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';

export { listSlots, deleteSlot };

/** Save the running campaign into `id` (flushes pending store writes first). */
export function saveGame(id: string, label?: string): SlotMeta | null {
  const s = useSessionStore.getState();
  if (s.screen !== 'playing' || !s.playerNation) return null;
  flushCampaign();
  return saveToSlot(localStorage, id, {
    nation: s.playerNation,
    gameHours: useSimStore.getState().gameHours,
    label,
    campaign: s.startedISO,
  });
}

export function autosaveNow(): SlotMeta | null {
  return saveGame(nextAutoSlot(localStorage, useSessionStore.getState().startedISO), 'Autosave');
}

/** Restore a slot and reload so every store rehydrates exactly as on a refresh. */
export function loadGame(id: string): boolean {
  const had = localStorage.getItem(SAVES.slotKeyPrefix + id);
  if (!had) return false;
  haltForReload();
  if (!restoreSlot(localStorage, id)) return false;
  location.reload();
  return true;
}

export { autoId };
