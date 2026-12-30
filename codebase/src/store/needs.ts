/** What needs us, on the map (S13, SPEC_HUD 6.2): the pulses, and where Tab goes next. Each says why in a few words. */
import { TURN_DAYS } from '@/config/stockpiles';
import { useBuildingStore } from '@/store/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { ourBattles } from '@/store/hudFacts';
import { idleUnits } from '@/store/idle';
import { compact } from '@/lib/format';
import { peopleName } from '@/sim/peoples';
import { useAsks } from '@/store/peoplesTurn';
import { peopleOf } from '@/store/provinceLife';
import { missing, waitingList } from '@/store/works';
import { whereUnit } from '@/store/pings';
import { groupsOf } from '@/store/camps';
import type { Page } from '@/store/pages';
import { openOnes, titleOf } from '@/store/disasters';
import { useOccupation } from '@/store/occupation';
import { usePoliticsStore } from '@/store/politicsStore';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { siegeAt, useSieges } from '@/store/siegeWar';
import { unitName } from '@/sim/units';

export interface Need { id: string; pid: number; why: string; bad: boolean; unit?: string; battle?: true; /** The page that settles it. */ page?: Page }
whereUnit.of = (text) => { const me = playerActor(); return useUnitStore.getState().units.find((u) => u.nation === me && u.strength > 0 && text.includes(unitName(u)))?.location; };
const MOST = 3; // of one kind: the map points, it does not glitter

export function needs(): Need[] {
  const me = playerActor();
  if (!me) return [];
  const h = useSimStore.getState().gameHours, w = useWorldStore.getState().provinces, out: Need[] = [], name = (pid: number) => w.get(pid)?.name ?? 'A province';
  for (const b of ourBattles(me)) out.push({ id: `battle${b.pids[0]}`, pid: b.pids[0], why: `Battle at ${name(b.pids[0])}`, bad: true, battle: true });
  for (const s of Object.values(useSieges.getState().sieges)) if (s.holder === me && siegeAt(s.pid)) out.push({ id: `siege${s.pid}`, pid: s.pid, why: `${s.city} is surrounded`, bad: true });
  for (const d of openOnes().slice(0, MOST)) out.push({ id: d.id, pid: d.pid, why: titleOf(d), bad: true, page: { kind: 'disaster', id: d.id } });
  for (const g of groupsOf(me).slice(0, MOST)) { const left = Math.ceil((g.due - h) / 168); out.push({ id: g.id, pid: g.pid, why: g.border ? `${compact(g.n)} people ask to come in` : `${compact(g.n)} people without a roof${left > 0 ? `, ${left} turn${left === 1 ? '' : 's'} left` : ': they are dying'}`, bad: true, page: { kind: 'camps', at: g.id } }); }
  for (const p of Object.keys(usePoliticsStore.getState().breakaways).map(Number).filter((x) => w.get(x)?.nationId === me).slice(0, MOST)) out.push({ id: `lost${p}`, pid: p, why: `${name(p)} has broken away`, bad: true });
  for (const a of Object.values(useAsks.getState().asks).filter((x) => x.nation === me && x.stage !== 'wish').slice(0, MOST)) { const p = [...a.pids].sort((x, y) => peopleOf(y) - peopleOf(x))[0]; if (p !== undefined) out.push({ id: `ask${a.c}`, pid: p, why: a.stage === 'rose' ? `The ${peopleName(a.c)} people have risen` : a.stage === 'vote' ? `The ${peopleName(a.c)} people vote on leaving us` : `The ${peopleName(a.c)} people ask to leave us`, bad: true }); }
  const still = new Map<number, string[]>(); for (const x of waitingList()) if (x.pid !== undefined && w.get(x.pid)) still.set(x.pid, [...(still.get(x.pid) ?? []), `${x.name}: ${missing(x.why)}`]);
  for (const [p, l] of [...still].slice(0, MOST * 2)) out.push({ id: `still${p}`, pid: p, why: l.length === 1 ? `Stands still. ${l[0]}` : `${l.length} works stand still. ${l[0]}`, bad: false });
  for (const [p, x] of Object.entries(useOccupation.getState().land).filter(([, y]) => y.by === me && y.anger >= 60).slice(0, MOST)) out.push({ id: `angry${p}`, pid: Number(p), why: `${name(Number(p))} is close to rising (anger ${Math.round(x.anger)} of 100)`, bad: true });
  const done = Object.values(useBuildingStore.getState().sites).flat().filter((s) => s.nation === me && !s.seed && s.doneAt <= h && s.doneAt > h - TURN_DAYS * 24).slice(0, MOST);
  for (const s of done) out.push({ id: `built${s.id}`, pid: s.pid, why: `Finished: ${BUILDING_BY_CODE.get(s.code)?.name ?? 'a building'}`, bad: false });
  for (const u of idleUnits(useUnitStore.getState().units, me).filter((x) => x.born !== undefined && x.born > 0 && x.born > h - 4 * TURN_DAYS * 24).slice(0, MOST)) out.push({ id: `new${u.id}`, pid: u.location, why: `${unitName(u)} is ready and has no orders`, bad: false, unit: u.id });
  return out;
}
