/** Choosing what a war is for (docs/SPEC_DOMINATION.md 12.1): the player before it begins, everybody else by the reason they have. */
import { create } from 'zustand';
import { GOAL, GOALS, type GoalId, type WarGoal } from '@/config/warGoals';
import type { GroundId } from '@/config/diplomacyDictionary';
import { getNationStat } from '@/features/menu/nationStats';
import { neighbours } from '@/sim/graph';
import { capitalProvinceOf } from '@/sim/territory';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { valueOf } from '@/store/landWar';
import { folkOf, topOf } from '@/store/peoples';
import { goals } from '@/store/statecraft';
import { provincesOf, useWorldStore } from '@/store/worldStore';

const P = () => useWorldStore.getState().provinces;
/** Land of theirs a war can be about: all of it but the capital. */
export const landFor = (them: string): number[] => { const cap = capitalProvinceOf(them); return provincesOf(them).filter((p) => p !== cap && !P().get(p)?.isSea); };
/** What they took from us and still have. */
export const takenBy = (a: string, b: string): number[] => Object.entries(useDiplomacyStore.getState().annexations).filter(([p, x]) => x.from === a && x.to === b && P().get(Number(p))?.nationId === b).map(([p]) => Number(p));
/** Land of theirs beside ours, the dearest first. */
export const besideUs = (a: string, b: string): number[] => landFor(b).filter((p) => neighbours(p).some((q) => P().get(q)?.nationId === a)).sort((x, y) => valueOf(y) - valueOf(x) || x - y);
/** Land of theirs where our own people are the greater part. */
export const kinLand = (a: string, b: string): number[] => { const c = folkOf(a)?.c; return c ? landFor(b).filter((p) => topOf(p)?.c === c) : []; };

const LAND: ReadonlySet<GroundId> = new Set<GroundId>(['border', 'claim', 'closedBorder', 'theirTroops', 'secession', 'none', 'hostility']), SEAT: ReadonlySet<GroundId> = new Set<GroundId>(['nuclear', 'harbouring', 'coalition', 'authorised']);
export function chooseGoal(a: string, b: string, ground: GroundId): WarGoal {
  const back = takenBy(a, b); if (back.length) return { id: 'land', pids: back.sort((x, y) => valueOf(y) - valueOf(x) || x - y).slice(0, GOAL.most) };
  if (ground === 'persecution') { const kin = kinLand(a, b); return kin.length ? { id: 'free', pids: kin.slice(0, GOAL.most) } : { id: 'revenge' }; }
  if (SEAT.has(ground)) return { id: 'regime' };
  if (LAND.has(ground)) {
    const big = (getNationStat(a)?.gdp ?? 0) / Math.max(1, getNationStat(b)?.gdp ?? 1);
    if ((ground === 'none' || ground === 'hostility') && big >= GOAL.vassalAt) return { id: 'vassal' };
    const near = besideUs(a, b); if (near.length) return { id: 'land', pids: near.slice(0, GOAL.aiLand) };
  }
  return { id: 'revenge' };
}
goals.choose = chooseGoal;

/** What we have in mind, before the war begins: it stays while we look at the map. */
export const usePlan = create<{ on: string | null; goal: WarGoal }>(() => ({ on: null, goal: { id: 'revenge' } }));
/** The goal laid before the player first: what we lost, land beside us, or their defeat. */
export const firstGoal = (a: string, b: string): WarGoal => { const back = takenBy(a, b), near = besideUs(a, b); return back.length ? { id: 'land', pids: back.slice(0, GOAL.most) } : near.length ? { id: 'land', pids: near.slice(0, 1) } : { id: 'revenge' }; };
export const planFor = (a: string, b: string): WarGoal => { const s = usePlan.getState(); return s.on === b ? s.goal : firstGoal(a, b); };
export const planGoal = (on: string, id: GoalId, pids?: number[]): void => usePlan.setState({ on, goal: { id, ...(pids?.length ? { pids: pids.slice(0, GOAL.most) } : {}) } });
export const goalWhyNot = (b: string, g: WarGoal): string | null => {
  if (!GOALS[g.id].picks) return null; if (!g.pids?.length) return 'Choose the land on the map'; if (g.pids.length > GOAL.most) return `At most ${GOAL.most} provinces`;
  const can = new Set(landFor(b)); return g.pids.every((p) => can.has(p)) ? null : 'Part of that land is not theirs';
};
