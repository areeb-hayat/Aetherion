/** Slice 9 (docs/SPEC_DOMINATION.md 5, 5.1): what troops in enemy land take from home, the way home on the map, and the river that costs a turn. */
import { SUPPLY } from '@/config/combatDictionary';
import { FORD } from '@/config/roads';
import { neighbours } from '@/sim/graph';
import { needsFuel } from '@/sim/marchFuel';
import type { Unit } from '@/sim/units';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { landWarDay } from '@/store/landWar';
import { useSimStore } from '@/store/simStore';
import { shellsOf } from '@/store/shellsHook';
import { shellsBag, stockOf, useStockpiles } from '@/store/stockpiles';
import { fedWords, supplyWays } from '@/store/supplyLines';
import { fordAhead, stageHours, turnsAway, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';

export function supplyChecks({ run, ok, freshCampaign }: { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void }) {
  const U = () => useUnitStore.getState(), W = () => useWorldStore.getState().provinces, hours = () => useSimStore.getState().gameHours, set = (id: string, x: Partial<Unit>) => useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === id ? { ...u, ...x } : u)), rev: s.rev + 1 }));
  const day = () => { const h = hours() + 24; useSimStore.setState({ gameHours: h }); landWarDay(h); }, clear = (n: string) => useUnitStore.setState((s) => ({ units: s.units.filter((u) => u.nation !== n) }));
  const war = () => { freshCampaign('PAK'); useUnitStore.getState().ensureOrbat('IND'); useDiplomacyStore.getState().addCasusBelli('PAK', 'IND', 'testing'); useDiplomacyStore.getState().act('declare_war', 'IND'); clear('IND'); };
  const inland = (from: number, n: number): number[] => { const out = [from]; while (out.length < n) { const q = [...neighbours(out[out.length - 1])].filter((p) => W().get(p)?.nationId === 'IND' && !W().get(p)!.isSea && !out.includes(p)).sort((a, b) => W().get(b)!.centroid[0] - W().get(a)!.centroid[0])[0]; if (q === undefined) break; out.push(q); } return out; };
  const start = () => [...W().values()].filter((p) => p.nationId === 'IND' && !p.isSea && [...neighbours(p.id)].some((q) => W().get(q)?.nationId === 'PAK' && !W().get(q)!.isSea)).map((p) => p.id).find((p) => inland(p, 5).length === 5)!;

  const fill = (x: Record<string, number>) => useStockpiles.setState((s) => ({ rev: s.rev + 1, stock: { ...s.stock, PAK: { ...s.stock.PAK, OIL: 1e5, FOOD: 1e5, AMMO: 1e5, ...x } } } as never));
  run('supplies: 1. behind the enemy\'s border a brigade is fed from home and the bill is paid; cut off it lives four turns on what it carries, then starves', () => {
    war(); const way = inland(start(), 5), tank = U().units.find((u) => u.nation === 'PAK' && u.type === 'ARMOURED')!;
    useUnitStore.setState((s) => ({ control: { ...s.control, ...Object.fromEntries(way.slice(0, 3).map((p) => [p, 'PAK'])) }, rev: s.rev + 1 })); set(tank.id, { location: way[2], zone: undefined, order: undefined });
    fill({}); const oil = stockOf('PAK', 'OIL'), food = stockOf('PAK', 'FOOD'); day(); const u = U().units.find((x) => x.id === tank.id)!;
    ok((u.away ?? 0) > 0 && u.food === undefined && stockOf('PAK', 'OIL') < oil && stockOf('PAK', 'FOOD') < food, `${u.away} stages from home, fed: ${fedWords(u)?.text}`); ok(!fedWords(u)!.bad, 'and its sheet says so in calm words');
    const w = supplyWays('PAK').find((x) => x.pid === way[2])!; ok(!!w && !w.cut && w.pts.length >= 3, 'its line home runs over the ground we hold');
    set(tank.id, { location: way[4] }); day(); const c = () => U().units.find((x) => x.id === tank.id)!; ok(c().supply === 0 && !!fedWords(c())?.bad && supplyWays('PAK').some((x) => x.cut && /Cut off/.test(x.says)), `cut off: ${fedWords(c())?.text}`);
    for (let d = 0; d < SUPPLY.carries * 7 + 2; d++) day(); ok(!!c() && (c().cutDays ?? 0) > 0 && c().fuel === 0 && /Nothing to eat/.test(fedWords(c())!.text), `after ${SUPPLY.carries} turns: ${fedWords(c())?.text}`);
    ok(/no oil/i.test(U().move(c().id, way[3]).reason ?? ''), 'and without oil it cannot drive away');
  });

  run('supplies: 2. ammunition is paid for every turn a battle goes on; with none an attack stops and a defender hardly fires', () => {
    war(); const p = start(), foot = U().units.filter((u) => u.nation === 'PAK' && u.type === 'INFANTRY').slice(0, 2), bag = shellsBag(foot[0]); ok((bag.AMMO ?? 0) > 0, `a brigade fires ${bag.AMMO} a turn`);
    ok(shellsOf('PAK') === stockOf('PAK', 'AMMO') > 0, 'the battle asks the store'); fill({ AMMO: 0 }); ok(!shellsOf('PAK'), 'and hears when it is empty');
    ok(/ammunition/i.test(U().move(foot[0].id, p).reason ?? ''), `no attack without it: ${U().move(foot[0].id, p).reason}`);
  });

  run('supplies: 3. a river with no bridge takes the turn, and special forces cross at once', () => {
    war(); const pair = [...W().values()].filter((x) => x.nationId === 'PAK' && !x.isSea).flatMap((x) => [...neighbours(x.id)].map((q) => [x.id, q] as const)), foot = U().units.find((u) => u.nation === 'PAK' && u.type === 'INFANTRY')!, quick = U().units.find((u) => FORD.quick.includes(u.type as never));
    const wet = pair.filter(([a, b]) => W().get(b)?.nationId === 'IND' && fordAhead(foot, a, b)); ok(wet.length > 0, `${wet.length} borders with India lie on a river nobody has bridged`);
    if (quick) ok(!fordAhead(quick, wet[0][0], wet[0][1]), 'special forces do not wait at it');
    set(foot.id, { location: wet[0][0], zone: undefined, order: undefined }); fill({}); const r = U().move(foot.id, wet[0][1]), o = U().units.find((u) => u.id === foot.id)!.order; ok(r.ok && o?.kind === 'MOVE' && turnsAway(foot, stageHours(foot, wet[0][0], wet[0][1], hours())) === 1, r.reason ?? 'it is across when the next turn begins');
    ok(needsFuel('ARMOURED') && !needsFuel('INFANTRY'), 'soldiers on foot need no oil');
  });
}
