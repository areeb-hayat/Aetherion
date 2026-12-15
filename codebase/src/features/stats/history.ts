/** Monthly history for the stats page. SWAP POINT: when darth's useStatsStore
 *  (P-006, src/store/statsStore.ts) is on main, replace `useHistory` with a read
 *  of its `samples`; the page only needs the Sample shape below. Until then this
 *  records one sample per game month while the game runs (not persisted). */
import { useSyncExternalStore } from 'react';
import { useSimStore } from '@/store/simStore';
import { useSessionStore } from '@/store/sessionStore';
import { useEconomyStore } from '@/store/economyStore';
import { forcesOf } from '@/sim/military';

export interface Sample { t: number; year: number; gdp: number; revenue: number; spending: number; treasury: number; debtToGdp: number; land: number; air: number; naval: number }

const MONTH = 24 * 30;
let samples: Sample[] = [];
let lastNation: string | null = null;
const subs = new Set<() => void>();

function record() {
  const nation = useSessionStore.getState().playerNation;
  const { gameHours, treasury } = useSimStore.getState();
  const led = useEconomyStore.getState().ledger;
  if (!nation || !led) return;
  if (nation !== lastNation || (samples.length && gameHours < samples[samples.length - 1].t)) { samples = []; lastNation = nation; }
  const last = samples[samples.length - 1];
  if (last && gameHours - last.t < MONTH) return;
  const f = forcesOf(nation);
  samples = [...samples, { t: gameHours, year: gameHours / (24 * 365), gdp: led.gdp, revenue: led.revenue.total, spending: led.spending.total, treasury, debtToGdp: led.debtToGdp, land: f.land, air: f.air, naval: f.naval }].slice(-600);
  subs.forEach((f) => f());
}

useSimStore.subscribe(record);

export function useHistory(): Sample[] {
  return useSyncExternalStore((cb) => { subs.add(cb); record(); return () => { subs.delete(cb); }; }, () => samples);
}
