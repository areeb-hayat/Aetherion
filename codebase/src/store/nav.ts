/** Navigation (SPEC 4.7, 10): camera bookmarks, minimap on/off, edge pan (`edge`), alert jumping. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { mapControl } from '@/map/mapControl';
import { useWorldStore } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';
import { showBattle, showPlace } from '@/store/askOrder';
import { battleView } from '@/store/battles';

type View = { lng: number; lat: number; dist: number };
export const useNav = create<{ bookmarks: Record<number, View>; minimap: boolean; edge: boolean }>()(persist((): { bookmarks: Record<number, View>; minimap: boolean; edge: boolean } => ({ bookmarks: {}, minimap: true, edge: true }), { name: 'aetherion-nav', storage: deferredStorage() }));

export const toggleMinimap = () => useNav.setState((s) => ({ minimap: !s.minimap }));
export function saveBookmark(n: number): boolean {
  const v = mapControl.view();
  if (!v) return false;
  useNav.setState((s) => ({ bookmarks: { ...s.bookmarks, [n]: v } }));
  return true;
}
export function jumpBookmark(n: number): boolean {
  const v = useNav.getState().bookmarks[n];
  if (!v) return false;
  mapControl.setView(v);
  return true;
}

let alertAt = -1;
/** `,` : centre on the next alert that has a place; the picked province is the alert's. */
export function nextAlert(): boolean {
  const log = useNotificationStore.getState().log.filter((e) => e.pid !== undefined && (e.severity === 'CRITICAL' || e.severity === 'HIGH'));
  if (!log.length) return false;
  alertAt = (alertAt + 1) % log.length;
  return locate(log[alertAt].pid!);
}
export function locate(pid: number): boolean {
  if (!useWorldStore.getState().provinces.get(pid)?.centroid) return false;
  useNotificationStore.getState().see([pid]);
  if (battleView(pid)) showBattle(pid); else showPlace(pid);
  return true;
}
export const resetAlerts = () => { alertAt = -1; };
