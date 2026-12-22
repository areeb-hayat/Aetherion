/** Slice S3: ground battles in phases, flanks, reserves, pursuit, clusters. Registered from run.ts. */
import { BATTLE, MORALE } from '@/config/combatDictionary';
import { phaseOf, flankBonus, reserveFire, decide, stalemate, pursuitLoss, retreatMorale, clusterCap, formClusters, PHASE_LABEL } from '@/sim/battle';
import { battleAt, battlePids, battleClusters } from '@/store/landWar';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { aiTick } from '@/sim/aiScheduler';

const WORDS = /\b(km|kilomet|\d+ days?|id|code)\b/i;

export function battleChecks({ run, ok, freshCampaign }: { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void }) {
  run('ground battles: phases, flanks, reserves, the decision, pursuit and the cost of a retreat (S3 rules)', () => {
    ok(phaseOf(1, 'none', false) === 'approach' && phaseOf(2, 'none', false) === 'engagement' && phaseOf(5, 'breaking', false) === 'decision' && phaseOf(6, 'broken', false) === 'pursuit' && phaseOf(7, 'none', true) === 'aftermath', 'a fight goes approach, engagement, decision, pursuit, aftermath');
    ok(Object.values(PHASE_LABEL).every((l) => !WORDS.test(l)), 'the phase names are plain words');
    ok(flankBonus(1) === 1 && flankBonus(2) > flankBonus(1) && flankBonus(3) > flankBonus(2) && flankBonus(9) === 1 + BATTLE.flankCap, 'each further direction adds fire, up to a cap');
    ok(reserveFire(90, 100, 2) === 1 && reserveFire(70, 100, 2) > 1 && reserveFire(70, 100, 0) === 1, 'reserves go in once the line has fallen to the commit point, and only if there are any');
    ok(decide({ strength: 80, start: 100, morale: 90 }, false) === 'none' && decide({ strength: 80, start: 100, morale: MORALE.rout - 1 }, false) === 'broken' && decide({ strength: 30, start: 100, morale: 80 }, false) === 'breaking' && decide({ strength: 20, start: 100, morale: 80 }, false) === 'broken', 'a line holds, then breaks on morale or on losses');
    ok(decide({ strength: 40, start: 100, morale: 60 }, true) === 'encircled' && decide({ strength: 90, start: 100, morale: 90 }, true) === 'none', 'cut off and worn, a line is encircled; cut off and fresh it is not');
    ok(stalemate(BATTLE.stalemateDays, 0.2, 0.19) && !stalemate(BATTLE.stalemateDays - 1, 0.2, 0.19) && !stalemate(6, 0.4, 0.1), 'a stalemate needs days and level losses');
    ok(pursuitLoss(1, false, true, true) > pursuitLoss(1, true, false, false) && pursuitLoss(1, true, false, false) > pursuitLoss(0, true, false, false) && pursuitLoss(0, true, false, false) > 0, 'a retreat costs more under armour, off the road, in rain and cut off');
    ok(retreatMorale(true) > retreatMorale(false), 'and more morale when pursued');
    ok(clusterCap(5) > clusterCap(200), 'a small nation may be one big cluster, a large one is capped');
    const grid = new Map<number, number[]>([[1, [2]], [2, [1, 3]], [3, [2, 4]], [4, [3]], [10, [11]], [11, [10]]]);
    const nb = (p: number) => grid.get(p) ?? [];
    const free = formClusters([4, 1, 2, 3, 10, 11], nb, () => false, () => 4);
    ok(JSON.stringify(free) === '[[1,2,3,4],[10,11]]', 'fights in touching provinces merge into one cluster; apart they stay two');
    ok(formClusters([1, 2, 3, 4], nb, (a, b) => a + b === 5, () => 4).length === 2, 'a river or range between two fights keeps them two clusters');
    ok(formClusters([1, 2, 3, 4], nb, () => false, () => 2).length === 2, 'the cap splits a very long front');
    ok(JSON.stringify(formClusters([11, 10, 3, 2, 1, 4], nb, () => false, () => 4)) === JSON.stringify(free), 'the same fights always make the same clusters');
  });

  run('ground battles: the war model records a phase, reserves and clusters (S3 engine)', () => {
    freshCampaign('IND');
    const d = useDiplomacyStore.getState();
    d.addCasusBelli('IND', 'PAK', 'testing');
    d.act('declare_war', 'PAK');
    const seen = new Set<string>();
    let fights = 0, clusterOk = true, flagged = 0;
    for (let day = 1; day <= 90; day++) {
      const h = useSimStore.getState().gameHours + 24;
      useSimStore.setState({ gameHours: h });
      aiTick(h);
      const pids = battlePids();
      fights = Math.max(fights, pids.length);
      for (const p of pids) { const b = battleAt(p)!; seen.add(b.phase); if (b.reserves > 0 || b.stalemate) flagged++; }
      const cl = battleClusters();
      const all = cl.flatMap((c) => c.pids).sort((a, b) => a - b);
      if (JSON.stringify(all) !== JSON.stringify([...pids].sort((a, b) => a - b)) || cl.some((c) => c.pids.length > BATTLE.clusterCap.small)) clusterOk = false;
    }
    ok(fights > 0, `a war on the map has fights (${fights} at the most at once)`);
    ok(seen.has('approach') || seen.has('engagement'), `fights carry a phase (${[...seen].join(', ')})`);
    ok(clusterOk, 'every fight is in exactly one cluster, within the cap');
    ok(seen.has('decision') || seen.has('pursuit'), `and some reach a decision or a pursuit (${[...seen].join(', ')}; reserves or stalemate on ${flagged} fight-days)`);
  });
}
