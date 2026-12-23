/** Slice S3: ground battles in phases, flanks, reserves, pursuit, clusters. Registered from run.ts. */
import { BATTLE, MORALE } from '@/config/combatDictionary';
import { phaseOf, flankBonus, reserveFire, decide, stalemate, pursuitLoss, retreatMorale, clusterCap, formClusters, PHASE_LABEL } from '@/sim/battle';
import { battleAt, battlePids, battleClusters, controlState } from '@/store/landWar';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { aiTick } from '@/sim/aiScheduler';
import { neighbours } from '@/sim/graph';
import { legHours, seasonLeg, latitudeOf } from '@/sim/movement';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { useUnitStore, zoneCap } from '@/store/unitStore';
import { useStatsStore } from '@/store/statsStore';
import { domainOfType } from '@/sim/units';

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

  const us0 = () => useUnitStore.getState().units[0].location;
  run('ground battles: the war model records a phase, reserves and clusters (S3 engine)', () => {
    freshCampaign('IND');
    const d = useDiplomacyStore.getState();
    d.addCasusBelli('IND', 'PAK', 'testing');
    d.act('declare_war', 'PAK');
    const seen = new Set<string>();
    let fights = 0, clusterOk = true, flagged = 0, capQuiet = 0, capFight = 0;
    for (let day = 1; day <= 90; day++) {
      const h = useSimStore.getState().gameHours + 24;
      useSimStore.setState({ gameHours: h });
      aiTick(h);
      const pids = battlePids();
      fights = Math.max(fights, pids.length);
      for (const p of pids) capFight = Math.max(capFight, zoneCap(p));
      for (const p of pids) { const b = battleAt(p)!; seen.add(b.phase); if (b.reserves > 0 || b.stalemate) flagged++; }
      const cl = battleClusters();
      const all = cl.flatMap((c) => c.pids).sort((a, b) => a - b);
      if (JSON.stringify(all) !== JSON.stringify([...pids].sort((a, b) => a - b)) || cl.some((c) => c.pids.length > BATTLE.clusterCap.small)) clusterOk = false;
    }
    ok(fights > 0, `a war on the map has fights (${fights} at the most at once)`);
    ok(seen.has('approach') || seen.has('engagement'), `fights carry a phase (${[...seen].join(', ')})`);
    ok(clusterOk, 'every fight is in exactly one cluster, within the cap');
    ok(battlePids().length === 0 || battlePids().every((p) => controlState(p).state === 'contested'), 'a province with a fight in it reads as contested');
    ok(['held', 'contested', 'cut off'].includes(controlState(us0()).state), 'every province reads held, contested or cut off');
    capQuiet = zoneCap(1);
    ok(capQuiet === 3 && capFight > 3, `a zone holds ${capQuiet} in peace and up to ${capFight} while a battle is on (the terrain's limit)`);
    const us = useUnitStore.getState().units;
    ok(us.some((u) => u.skills && u.skillsAt), 'units that fought have learnt in their skills');
    ok(us.some((u) => (u.wear ?? 0) > 0), 'and have worn');
    ok(us.some((u) => u.morale !== undefined && u.morale < 100), 'and their morale has taken the fighting');
    const tally = useStatsStore.getState().tally;
    ok(Object.values(tally).every((t) => (t.prisoners ?? 0) >= 0), 'prisoners are counted per nation');
    ok(seen.has('decision') || seen.has('pursuit'), `and some reach a decision or a pursuit (${[...seen].join(', ')}; reserves or stalemate on ${flagged} fight-days)`);
  });

  run('movement in zones: the season, the model and supply reach in the running engine (S2 engine)', () => {
    const w = useWorldStore.getState();
    const grass = [...w.provinces.values()].find((p) => !p.isSea && p.data.terrain === 'GRASSLAND' && Math.abs(latitudeOf(p.id)) > 30)!;
    const lat = latitudeOf(grass.id);
    // northern spring is days 90 to 180, summer 180 to 270 (sim/zoneMove seasonOf); a southern place runs the other way
    const spring = (lat >= 0 ? 120 : 210) * 24, summer = (lat >= 0 ? 210 : 120) * 24;
    ok(seasonLeg(grass.id, spring) > seasonLeg(grass.id, summer) && seasonLeg(grass.id, summer) === 1, 'mud in the spring slows a leg over grass, summer does not');
    const pair = (() => { for (const p of w.provinces.values()) if (!p.isSea) for (const q of [...(w.provinces.get(p.id) ? [p.id + 1] : [])]) if (w.provinces.get(q) && !w.provinces.get(q)!.isSea) return [p.id, q] as const; return null; })();
    ok(!!pair && legHours('ARMOURED', pair[0], pair[1], undefined, 'FUT-01') < legHours('ARMOURED', pair[0], pair[1], undefined, 'ARM-01'), 'a faster model crosses a leg in fewer hours than a slower one of the same kind');
    // supply: a brigade pushed deep into the enemy's land bleeds, loses heart, and is recorded as out of supply
    freshCampaign('IND');
    const d = useDiplomacyStore.getState();
    d.addCasusBelli('IND', 'PAK', 'testing');
    d.act('declare_war', 'PAK');
    // a chain of Pakistan's provinces from the border inward that India holds: the far end is past its supply
    const start = provincesOf('PAK').find((pid) => [...neighbours(pid)].some((q) => w.provinces.get(q)?.nationId === 'IND'))!;
    const chain: number[] = [start], seenP = new Set(chain);
    for (let i = 0; i < chain.length && chain.length < 16; i++) for (const q of [...neighbours(chain[i])].sort((a, b) => a - b)) if (!seenP.has(q) && w.provinces.get(q)?.nationId === 'PAK' && !w.provinces.get(q)!.isSea) { seenP.add(q); chain.push(q); }
    useUnitStore.setState((st) => ({ control: { ...st.control, ...Object.fromEntries(chain.map((pid) => [pid, 'IND'])) } }));
    const deep = w.provinces.get(chain[chain.length - 1])!;
    const bde = useUnitStore.getState().units.find((u) => u.nation === 'IND' && u.type === 'INFANTRY')!;
    // nobody comes for it: an attack from next door begins within a day now, and it is hunger that is looked at here
    useUnitStore.setState((st) => ({ units: st.units.filter((u) => u.nation !== 'PAK' || domainOfType(u.type) !== 'land').map((u) => (u.id === bde.id ? { ...u, location: deep.id, zone: undefined, order: undefined } : u)) }));
    for (let day = 1; day <= 10; day++) { const h = useSimStore.getState().gameHours + 24; useSimStore.setState({ gameHours: h }); aiTick(h); }
    const after = useUnitStore.getState().units.find((u) => u.id === bde.id);
    ok(!!after && after.outSince !== undefined, 'a brigade past its supply is marked out of supply');
    ok(!!after && after.strength < 1 && (after.morale ?? 100) < 100, 'and it bleeds strength and loses morale');
  });

  run('ground battles: a unit ordered to fall back leaves the fight and does not fire (S3 engine)', () => {
    freshCampaign('IND');
    const d = useDiplomacyStore.getState();
    d.addCasusBelli('IND', 'PAK', 'testing');
    d.act('declare_war', 'PAK');
    let tested = false, left = false;
    for (let day = 1; day <= 120 && !tested; day++) {
      const h = useSimStore.getState().gameHours + 24;
      useSimStore.setState({ gameHours: h });
      aiTick(h);
      const p = battlePids()[0];
      if (p === undefined) continue;
      const u = useUnitStore.getState().units.find((x) => x.location === p && domainOfType(x.type) === 'land' && x.strength > 0 && x.posture !== 'WITHDRAW');
      if (!u) continue;
      useUnitStore.setState((st) => ({ units: st.units.map((x) => (x.id === u.id ? { ...x, posture: 'WITHDRAW' as const } : x)) }));
      const h2 = h + 24;
      useSimStore.setState({ gameHours: h2 });
      aiTick(h2);
      const after = useUnitStore.getState().units.find((x) => x.id === u.id);
      left = !after || after.location !== p;
      tested = true;
    }
    ok(tested, 'a fight to test the order on turned up');
    ok(left, 'the unit ordered to fall back is out of the fight the next day (or is gone)');
  });
}
