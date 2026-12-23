/**
 * Saving the running campaign: after every turn, on request, and quietly a few seconds after an order. A save that fails says so at once and goes on
 * saying so until one succeeds. Loading marks the save and starts the page again (lib/boot reads it).
 */
import { create } from 'zustand';
import { SAVES } from '@/config/ui';
import { flushDeferred, flushSliced, isFrozen, onStoreChange } from '@/lib/deferredStorage';
import { listSaves, pack, saveDisk } from '@/lib/saveFiles';
import { captureCampaign, isStale, metaFor, namedId, nowId, spare, weekId, type SaveMeta } from '@/lib/saveSlots';
import { vault } from '@/lib/vault';
import { engineRuns, haltForReload, noteClock } from '@/engine/engineSingleton';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { turnAt, useTurns } from '@/store/turns';
import { mapControl } from '@/map/mapControl';

/** What the save screens show. `failed`: why the last save did not succeed, in words. `closed`: the game did not close properly last time. */
export const useSaves = create<{ list: SaveMeta[]; failed: string | null; closed: boolean }>(() => ({ list: [], failed: null, closed: false }));
export const refreshSaves = async (): Promise<SaveMeta[]> => { const list = await listSaves().catch(() => []); useSaves.setState({ list }); return list; };

const words = (e: unknown): string => {
  const t = String((e as Error)?.message ?? e);
  return /space|full|quota|112/i.test(t) ? 'The disk is full. Free some space, then save again.' : /denied|permission|os error 5\b/i.test(t) ? 'Windows did not let the game write to its folder. Another program may be holding the file.' : 'The game could not write the file. Try again.';
};

let packer: Worker | null = null, n = 0;
/** Pack in the background; without a worker (the checks) pack here. */
function packed(meta: SaveMeta): Promise<Uint8Array> {
  const blob = captureCampaign(vault);
  if (typeof Worker === 'undefined') return pack(meta, blob);
  packer ??= new Worker(new URL('../engine/workers/pack.worker.ts', import.meta.url), { type: 'module' });
  const mine = ++n, w = packer;
  return new Promise((yes, no) => {
    const hear = (e: MessageEvent) => { if (e.data.n !== mine) return; w.removeEventListener('message', hear); if (e.data.bytes) yes(e.data.bytes); else no(new Error(e.data.error)); };
    w.addEventListener('message', hear);
    w.postMessage({ n: mine, meta, blob });
  });
}

const frame = () => new Promise<void>((r) => setTimeout(r, 0));
let line: Promise<unknown> = Promise.resolve(); // one save at a time, in the order they were asked for
let dirty = false, quiet: ReturnType<typeof setTimeout> | null = null;

function write(id: string, extra: { label?: string; picture?: string } = {}, pause: () => Promise<void> = frame): Promise<SaveMeta | null> {
  const s = useSessionStore.getState();
  // never while it is still opening, nor after its screen broke: that would put a half-made state over a good save
  if (s.screen !== 'playing' || !s.playerNation || isFrozen() || !engineRuns()) return Promise.resolve(null);
  noteClock();
  const hours = useSimStore.getState().gameHours, meta = metaFor(id, { nation: s.playerNation, gameHours: hours, turn: turnAt(hours), campaign: s.startedISO, ...extra });
  dirty = false;
  const job = line.then(async () => {
    try {
      await flushSliced(pause);
      if (isFrozen()) return null;
      await saveDisk().write(id, await packed(meta));
      useSaves.setState({ failed: null });
      return meta;
    } catch (e) { dirty = true; useSaves.setState({ failed: words(e) }); return null; }
  });
  line = job;
  return job;
}

/** After a turn: this week's save, and the oldest goes. */
export async function saveWeek(): Promise<SaveMeta | null> {
  const m = await write(weekId(useSessionStore.getState().startedISO, turnAt(useSimStore.getState().gameHours)));
  if (m) { const old = spare(await refreshSaves()); for (const id of old) await saveDisk().remove(id).catch(() => {}); if (old.length) await refreshSaves(); }
  return m;
}
/** The player's own save, with a name and a picture of the map. */
export async function saveNamed(label: string, over?: string): Promise<SaveMeta | null> {
  const m = await write(over ?? namedId(), { label: label.trim() || 'Save', picture: mapControl.picture(320, 180) ?? undefined });
  await refreshSaves();
  return m;
}
export async function deleteSave(id: string): Promise<void> {
  try { await saveDisk().remove(id); } catch (e) { useSaves.setState({ failed: words(e) }); }
  await refreshSaves();
}

/** Orders given since the last save are written once the player has been quiet for a moment. */
function soon(): void {
  dirty = true;
  if (quiet) clearTimeout(quiet);
  quiet = setTimeout(() => { quiet = null; if (dirty && !useTurns.getState().running) void write(nowId(useSessionStore.getState().startedISO)); }, SAVES.quietMs);
}
export function startSaving(): void {
  onStoreChange(soon);
  // the desktop window asks before it closes (src-tauri/src/lib.rs), and waits for the answer
  (globalThis as { __closing?: () => Promise<void> }).__closing = async () => { await saveBeforeLeaving(); };
}
export async function saveBeforeLeaving(): Promise<void> {
  await writeOrders();
  localStorage.removeItem(SAVES.openKey);
}
/** Write what was ordered since the last save, now: before the campaign is left for the menu or for another one. */
export async function writeOrders(): Promise<void> {
  if (dirty && !useTurns.getState().running) { flushDeferred(); await write(nowId(useSessionStore.getState().startedISO), {}, () => Promise.resolve()); }
  await line;
}

/** Open a save: mark it and start again, so every store wakes from it. */
export async function loadSave(m: SaveMeta): Promise<boolean> {
  if (isStale(m)) return false;
  await writeOrders();
  haltForReload();
  localStorage.setItem(SAVES.bootKey, m.id);
  location.reload();
  return true;
}
