/**
 * Before the game itself is loaded: find the save to open and put its campaign in memory, so every store wakes from it. A save picked in the load list
 * opens straight into the campaign; otherwise the newest one waits behind "Continue". One that is damaged is passed over for the one before it.
 */
import { SAVES } from '@/config/ui';
import { listSaves, saveDisk, unpack } from '@/lib/saveFiles';
import { isStale, newest, restoreCampaign, type SaveMeta, type StorageLike } from '@/lib/saveSlots';

export interface Booted { list: SaveMeta[]; opened: SaveMeta | null; damaged: string[]; failed: string | null }

export async function openCampaign(st: StorageLike, wanted: string | null): Promise<Booted> {
  let list: SaveMeta[] = [], failed: string | null = null;
  try { list = await listSaves(); } catch { failed = 'The game could not read its folder of saves.'; }
  const damaged: string[] = [];
  const order = newest(list).filter((m) => !isStale(m)).sort((a, b) => Number(b.id === wanted) - Number(a.id === wanted));
  for (const m of order) {
    const got = await saveDisk().read(m.id).then(unpack).catch(() => null);
    if (got && restoreCampaign(st, got.meta, got.blob)) {
      const session = JSON.parse(st.getItem('aetherion.session.v1')!) as { state: { screen: string } };
      session.state.screen = m.id === wanted ? 'playing' : 'menu';
      st.setItem('aetherion.session.v1', JSON.stringify(session));
      if (wanted && m.id !== wanted) failed = 'That save is damaged and could not be opened. The one before it is ready.';
      return { list, opened: m, damaged, failed };
    }
    damaged.push(m.id);
  }
  return { list, opened: null, damaged, failed };
}

export async function boot(st: StorageLike): Promise<Booted & { closed: boolean }> {
  const wanted = localStorage.getItem(SAVES.bootKey), closed = localStorage.getItem(SAVES.openKey) !== null && !wanted;
  localStorage.removeItem(SAVES.bootKey);
  localStorage.setItem(SAVES.openKey, '1');
  return { ...(await openCampaign(st, wanted)), closed };
}
