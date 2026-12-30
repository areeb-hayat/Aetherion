/** What certain buildings do besides money and mood (config/buildingWork), and the room supply depots give the stores (config/stockpiles DEPOT_ROOM). */
import { poweredShare } from '@/sim/powerChannel';
import { GRID } from '@/config/grid';
import { ACADEMY, ASKED_FOR, COMPUTING } from '@/config/research';
import { DUTIES, MONUMENT, monumentNow, WORK, type MonumentGift, type Duty, type DutyRow } from '@/config/buildingWork';
import { oreOf } from '@/sim/oreChannel';
import { DEPOT_ROOM, type StockId } from '@/config/stockpiles';
import { effectsOf, setBuildingWork } from '@/sim/buildingChannel';
import { neighbours } from '@/sim/graph';
import { distanceKm } from '@/sim/movement';
import { sitesCoded, useBuildingStore } from '@/store/buildings';
import { useSimStore } from '@/store/simStore';
import { controllerOf } from '@/store/unitStore';

const CODES: readonly string[] = [...new Set([WORK.hospital.code, WORK.depot.code, WORK.radar.code, WORK.bank.code, WORK.dam.code, WORK.reserve.code, MONUMENT.code, ACADEMY.code, COMPUTING.code, COMPUTING.ground.code, ...ASKED_FOR, ...Object.keys(DUTIES)])];
const ROWS = new Map<Duty, [string, DutyRow][]>();
for (const [code, rows] of Object.entries(DUTIES)) for (const r of rows) (ROWS.get(r.key) ?? ROWS.set(r.key, []).get(r.key)!).push([code, r]);
/** What the buildings of `nation` do of one kind: in the province asked about, or in the whole country. The kinds of building add up; each has its own most. */
export function dutyOf(nation: string, key: Duty, pid?: number): number {
  let sum = 0;
  for (const [code, r] of ROWS.get(key) ?? []) {
    const at = workingAt(nation, code); if (!at.length) continue;
    const n = r.wide === 'land' ? at.length : pid === undefined ? 0 : at.reduce((k, p) => k + (p === pid || (r.wide === 'near' && neighbours(pid).includes(p)) ? 1 : 0), 0);
    sum += Math.min(r.most, n * r.by);
  }
  return sum;
}
const monuments = (nation: string, gift: MonumentGift): number => {
  let best = 0; const t = useSimStore.getState().gameHours;
  for (const pid of new Set(workingAt(nation, MONUMENT.code))) for (const s of useBuildingStore.getState().sites[pid] ?? []) if (s.code === MONUMENT.code && s.own?.gift === gift && t >= s.doneAt) best = Math.max(best, monumentNow(gift, s, t));
  return best;
};
/** What our own monuments give of one kind: the oldest counts, not the sum. */
export const monumentGives = monuments;
let memo: { sites: unknown; hurt: unknown; t: number; by: Map<string, number[]> } | null = null;
/** The provinces where `nation` has a working one of these (one entry to a building). */
export function workingAt(nation: string, code: string): readonly number[] {
  const { sites, hurt } = useBuildingStore.getState(), t = useSimStore.getState().gameHours;
  if (!memo || memo.sites !== sites || memo.hurt !== hurt || memo.t !== t) {
    const by = new Map<string, number[]>();
    for (const code of CODES) for (const s of sitesCoded(code)) {
      if (t < s.doneAt || hurt[s.id]) continue;
      const { pid } = s, k = `${controllerOf(pid) ?? s.nation}|${s.code}`;
      (by.get(k) ?? by.set(k, []).get(k)!).push(pid);
    }
    memo = { sites, hurt, t, by };
  }
  return memo.by.get(`${nation}|${code}`) ?? NONE;
}
const NONE: readonly number[] = [];
const near = (nation: string, code: string, pid: number, km: number) => workingAt(nation, code).some((p) => p === pid || distanceKm(p, pid) <= km);

setBuildingWork({
  duty: (n, key, pid) => dutyOf(n, key, pid) + (key === 'weary' ? monuments(n, 'morale') : key === 'influence' ? monuments(n, 'influence') : 0),
  room: (n, id) => (DEPOT_ROOM[id as StockId] ?? 0) * (workingAt(n, WORK.depot.code).length + WORK.reserve.depots * workingAt(n, WORK.reserve.code).length),
  heal: (n, pid) => { const at = workingAt(n, WORK.hospital.code); return (at.length && (at.includes(pid) || neighbours(pid).some((q) => at.includes(q))) ? WORK.hospital.heal : 1) * (1 + dutyOf(n, 'healAll') + dutyOf(n, 'mend', pid)); },
  closer: (n, pid) => (near(n, WORK.depot.code, pid, WORK.depot.near) ? WORK.depot.further : 0) + dutyOf(n, 'closer', pid),
  warned: (n, pid) => poweredShare(n, WORK.radar.code) >= GRID.blind && near(n, WORK.radar.code, pid, WORK.radar.km),
  interest: (n) => (workingAt(n, WORK.bank.code).length ? 1 - WORK.bank.interest : 1) * (1 - oreOf(n, 'gold')),
  guard: (n) => Math.max(0, Math.min(WORK.guard.most, effectsOf(n).security * WORK.guard.perPoint)) + dutyOf(n, 'guard'),
});
