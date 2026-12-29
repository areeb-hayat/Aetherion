/** What can be done about our Power: a station of our own, and where; or a neighbour who has some to spare (docs/SPEC_CLEAR_PLAY.md 4). It reads and changes nothing. */
import { amountOf } from '@/lib/amount';
import { GRID, makesGw } from '@/config/grid';
import { mapEnemies } from '@/store/unitStore';
import { gridOf } from '@/sim/powerChannel';
import { neighbours } from '@/sim/graph';
import { sovereignOf } from '@/sim/sovereignty';
import { pairKey } from '@/sim/diplomacy';
import { buildOptions, useBuildingStore } from '@/store/buildings';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { T } from '@/store/tradeState';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { earnerOf } from '@/store/zoneHold';

export const STATIONS = ['PWR-07', 'PWR-08', 'PWR-04', 'PWR-03', 'SEA-02', 'PWR-01', 'PWR-05', 'PWR-02'];
export interface StationWay { code: string; name: string; pid: number; gw: number; cost: number; turns: number; /** What it burns a turn at full work, in words: "28K t". */ burns: string | null }
/** Each kind of station that could be begun today, at one good place for it: the most peopled that will have it. */
export function stationWays(me = playerActor() ?? ''): StationWay[] {
  const w = useWorldStore.getState().provinces, own = provincesOf(me).filter((p) => w.get(p)).sort((a, b) => (w.get(b)!.data.population ?? 0) - (w.get(a)!.data.population ?? 0)), out = new Map<string, StationWay>();
  for (const pid of [...own.filter((p) => !w.get(p)!.isSea).slice(0, 30), ...own.filter((p) => w.get(p)!.isSea).slice(0, 6)]) {
    if (out.size === STATIONS.length) break;
    for (const o of buildOptions(pid)) if (o.ok && STATIONS.includes(o.code) && !out.has(o.code)) out.set(o.code, { code: o.code, name: o.name, pid, gw: makesGw(o.code), cost: o.cost, turns: Math.max(1, Math.ceil(o.days / 7)), burns: GRID.fires[o.code] ? amountOf(GRID.fires[o.code].id, GRID.fires[o.code].per) : null });
  }
  return STATIONS.flatMap((c) => out.get(c) ?? []);
}
/** Our own stations that stand, and those on their way. */
export function ourStations(me = playerActor() ?? ''): { pid: number; code: string; gw: number; soon: boolean }[] {
  const t = useSimStore.getState().gameHours, out: { pid: number; code: string; gw: number; soon: boolean }[] = [];
  for (const l of Object.values(useBuildingStore.getState().sites)) for (const x of l) if (makesGw(x.code) > 0 && (earnerOf(x.pid, x.zone) || x.nation) === me) out.push({ pid: x.pid, code: x.code, gw: makesGw(x.code), soon: x.doneAt > t });
  return out;
}

/** The countries whose land touches ours. */
export function landNeighbours(nation: string): string[] {
  const w = useWorldStore.getState().provinces, out = new Set<string>();
  for (const p of provincesOf(nation)) if (!w.get(p)?.isSea) for (const q of neighbours(p)) { const o = w.get(q); if (o && !o.isSea && o.nationId && o.nationId !== nation) out.add(sovereignOf(o.nationId)); }
  out.delete(nation); return [...out].sort();
}
/** Why no Power can cross between the two, or null. */
export function wireWhyNot(a: string, b: string): string | null {
  if (!landNeighbours(a).includes(b)) return 'Our lands do not touch: no line can reach them';
  if (mapEnemies(a, b)) return 'We are at war';
  const br = T().borders; if (br[`${a}>${b}`] || br[`${b}>${a}`]) return 'The border between us is closed';
  return (useDiplomacyStore.getState().treaties[pairKey(a, b)] ?? []).includes('TRADE') ? null : 'It takes a trade treaty between us';
}
/** GW a country has to spare, with a little kept for itself. */
export const spareGw = (nation: string): number => { const g = gridOf(nation); return Math.max(0, Math.floor((g.can - g.asked * (1 + GRID.aiSlack / 2)) * 10) / 10); };
/** The neighbours who could sell us some, the most first. */
export const sellersOfPower = (me = playerActor() ?? ''): { nation: string; gw: number; why: string | null }[] => landNeighbours(me).map((n) => ({ nation: n, gw: spareGw(n), why: wireWhyNot(me, n) })).filter((x) => x.gw >= 0.1).sort((a, b) => Number(!!a.why) - Number(!!b.why) || b.gw - a.gw);
