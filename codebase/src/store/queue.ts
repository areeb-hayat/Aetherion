/** Queued waypoints (SPEC 3.2): Shift+click on the map adds a stop after the unit's current march; when it arrives the next stop is ordered.
 *  The ETA of each stop is the route's own hours. */
import { useUnitStore } from '@/store/unitStore';
import { create } from 'zustand';

export const useQueue = create<{ stops: Record<string, number[]> }>(() => ({ stops: {} }));
export let shiftHeld = false;
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  const set = (e: KeyboardEvent) => { shiftHeld = e.shiftKey; };
  window.addEventListener('keydown', set, true); window.addEventListener('keyup', set, true); window.addEventListener('blur', () => { shiftHeld = false; });
}
/** For checks: pretend Shift is down. */
export const holdShift = (on: boolean) => { shiftHeld = on; };

export const addStop = (id: string, pid: number) => useQueue.setState((s) => ({ stops: { ...s.stops, [id]: [...(s.stops[id] ?? []), pid] } }));
export const clearStops = (id: string) => useQueue.setState((s) => { const { [id]: _, ...rest } = s.stops; return { stops: rest }; });

/** Days from now until each queued stop, chained from the end of the current order. */
export function stopEtas(id: string, nowHours: number): { pid: number; days: number }[] {
  const st = useUnitStore.getState();
  const u = st.units.find((x) => x.id === id);
  if (!u) return [];
  let at = u.order && 'arrive' in u.order ? u.order.arrive : nowHours;
  let from = u.order?.kind === 'MOVE' ? u.order.path[u.order.path.length - 1] : u.location;
  const out: { pid: number; days: number }[] = [];
  for (const pid of useQueue.getState().stops[id] ?? []) {
    const r = st.routeTo(id, pid).route; // routed from where it stands now: good enough for a preview
    at += r ? r.hours : 0; from = pid;
    out.push({ pid: from, days: Math.max(0, (at - nowHours) / 24) });
  }
  return out;
}

/** Each time a unit with stops queued has finished its order, send it to the next stop. */
export function runQueue() {
  const stops = useQueue.getState().stops;
  const st = useUnitStore.getState();
  for (const id of Object.keys(stops)) {
    const u = st.units.find((x) => x.id === id);
    if (!u || u.strength <= 0) { clearStops(id); continue; }
    if (u.order) continue;
    const [next, ...rest] = stops[id];
    if (next === undefined) { clearStops(id); continue; }
    useQueue.setState((s) => ({ stops: { ...s.stops, [id]: rest } }));
    if (next !== u.location) st.move(id, next);
  }
}
useUnitStore.subscribe(runQueue);
