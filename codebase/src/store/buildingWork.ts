/** What certain buildings do besides money and mood (config/buildingWork), and the room supply depots give the stores (config/stockpiles DEPOT_ROOM). */
import { poweredShare } from '@/sim/powerChannel';
import { GRID } from '@/config/grid';
import { WORK } from '@/config/buildingWork';
import { oreOf } from '@/sim/oreChannel';
import { DEPOT_ROOM, type StockId } from '@/config/stockpiles';
import { effectsOf, setBuildingWork } from '@/sim/buildingChannel';
import { neighbours } from '@/sim/graph';
import { distanceKm } from '@/sim/movement';
import { sitesCoded, useBuildingStore } from '@/store/buildings';
import { useSimStore } from '@/store/simStore';
import { controllerOf } from '@/store/unitStore';

const CODES: readonly string[] = ([WORK.hospital.code, WORK.depot.code, WORK.radar.code, WORK.bank.code, WORK.dam.code]);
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
  room: (n, id) => (DEPOT_ROOM[id as StockId] ?? 0) * workingAt(n, WORK.depot.code).length,
  heal: (n, pid) => { const at = workingAt(n, WORK.hospital.code); return at.length && (at.includes(pid) || neighbours(pid).some((q) => at.includes(q))) ? WORK.hospital.heal : 1; },
  closer: (n, pid) => (near(n, WORK.depot.code, pid, WORK.depot.near) ? WORK.depot.further : 0),
  warned: (n, pid) => poweredShare(n, WORK.radar.code) >= GRID.blind && near(n, WORK.radar.code, pid, WORK.radar.km),
  interest: (n) => (workingAt(n, WORK.bank.code).length ? 1 - WORK.bank.interest : 1) * (1 - oreOf(n, 'gold')),
  guard: (n) => Math.max(0, Math.min(WORK.guard.most, effectsOf(n).security * WORK.guard.perPoint)),
});
