/** Goods and Power (docs/SPEC_DOMINATION.md 8.1 to 8.4): one works, several goods; a country uses what stands and lives in it; the ground is enough to live on. */
import { ALSO, GROWS, ORES, STEPS, stepOf, stepSays } from '@/config/ores';
import { FIRES, GRID, makesGw } from '@/config/grid';
import { STOCK_IDS, STOCKS, STOCK_USE, type StockId } from '@/config/stockpiles';
import { TO_TURN, REAL_KEYS, REAL_ROWS } from '@/config/realGoods';
import { gridOf, gridWork } from '@/sim/powerChannel';
import { livingFactor } from '@/sim/oldGrid';
import { baseline, givers, STOCK_AT, worksGives } from '@/sim/stockpiles';
import { oreOf, oreWorks, stepGain } from '@/sim/oreChannel';
import { maySqueeze, rankInfluence, ranking, rankPrice, squeeze, squeezed, useSqueeze } from '@/store/producers';
import { publish, useBuildingStore } from '@/store/buildings';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { fireSooner, reckon, useGrid } from '@/store/grid';
import { useSimStore } from '@/store/simStore';
import { flowsNow, stockView, touchStockpiles, useStockpiles, whoUses } from '@/store/stockpiles';
import { useUnitStore } from '@/store/unitStore';
import { askOf, useMarket } from '@/store/stockTrade';
import { depositsOf } from '@/store/deposits';
import { provincesOf, useWorldStore } from '@/store/worldStore';

type Run = (name: string, fn: () => void) => void; type Ok = (v: boolean, says: string) => void;
const near = (a: number, b: number, by = 0.01) => Math.abs(a - b) <= by * Math.max(1, Math.abs(a), Math.abs(b)), n1 = (x: number) => (Math.abs(x) >= 100 ? Math.round(x).toString() : x.toFixed(1));
export function goodsChecks(run: Run, ok: Ok, k: { freshCampaign: (id: string) => void; play: (years: number, onDay?: (day: number) => void) => unknown }): void {
  const stand = (code: string, many: number, me = playerActor()!, zone?: number) => { const pid = provincesOf(me).find((p) => !useWorldStore.getState().provinces.get(p)!.isSea)!; useBuildingStore.setState((s) => ({ sites: { ...s.sites, [pid]: [...(s.sites[pid] ?? []), ...Array.from({ length: many }, (_, i) => ({ id: `t:${code}:${i}:${Object.keys(s.sites).length}`, code, pid, nation: me, startedAt: -9e5, doneAt: -8e5, cost: 1, days: 1, zone }) as never)] } })); touchStockpiles(); gridWork.again(); touchStockpiles(); };
  run('goods: 1. no copper is left, and every deposit gives what the table says', () => {
    const w = useWorldStore.getState(); k.freshCampaign('PAK'); let copper = 0; for (const p of w.provinces.values()) if (p.data.resources?.copper) copper++;
    ok(copper === 0 && !('copper' in ORES), 'nobody has copper');
    for (const [res, also] of Object.entries(ALSO)) { const pid = [...w.provinces.values()].find((p) => (p.data.resources?.[res] ?? 0) > 0)?.id; if (pid === undefined) { ok(false, `nobody has ${res}`); continue; } const g = worksGives(pid, res); ok(Object.keys(also).every((id) => g.some(([x, v]) => x === id && v > 0)), `${res}: ${g.map(([id, v]) => `${STOCKS[id].label} ${n1(v)}`).join(', ')}`); }
    const pid = [...w.provinces.values()].find((p) => (p.data.resources?.bauxite ?? 0) > 0)!.id; ok(worksGives(pid, 'bauxite').some(([id, v]) => id === 'ALLOY' && v > 1), 'aluminium comes straight out of a bauxite mine');
    ok(givers('METAL').includes('phosphate') && givers('METAL').includes('iron') && givers('ALLOY').includes('bauxite'), `materials come out of ${givers('METAL').join(', ')}`);
  });
  run('goods: 2. who uses it adds up to the figure in the bar, for every good and for five countries', () => {
    for (const me of ['PAK', 'JPN', 'DEU', 'NGA', 'BRA']) {
      k.freshCampaign(me); useUnitStore.getState().ensureOrbat(me); stand('IND-01', 2); stand('PWR-07', 1); let bad = '';
      for (const r of stockView(me)) { const lines = whoUses(me, r.id), sum = lines.reduce((n, l) => n + l.amount, 0); if (!near(sum, r.used, 1e-6)) bad += ` ${r.id} ${n1(sum)} for ${n1(r.used)}`; for (const l of lines) if (l.of && !near(l.of.reduce((n, x) => n + x.amount, 0), l.amount, 1e-6)) bad += ` ${r.id} ${l.id}`; }
      ok(!bad, `${me}: every line is counted${bad}`);
      const row = REAL_ROWS.get(me)!, off = REAL_KEYS.map(({ key, id }, i) => [id, stockView(me).find((x) => x.id === id)!.used, row.used[i] * TO_TURN[key]] as const).filter(([, , real]) => real > 0), lies = off.filter(([, v, real]) => Math.abs(v / real - 1) > 0.25);
      ok(!lies.length, `${me} uses what it really does: ${off.map(([id, v, real]) => `${STOCKS[id].label} ${Math.round((v / real) * 100)}%`).join(', ')}`);
    }
  });
  run('goods: 3. it follows the people and how they live, not the size of the economy', () => {
    k.freshCampaign('PAK'); for (const id of ['PAK', 'JPN', 'NGA']) { const a = baseline(0), b = baseline(10), food = STOCK_AT.FOOD, oil = STOCK_AT.OIL, heads = livingFactor(id, 10, 0); ok(b.use.get(id)![food] / a.use.get(id)![food] < heads * 1.12 && near(b.old.get(id)![oil], a.old.get(id)![oil]), `${id} in ten years: ${Math.round((heads - 1) * 100)}% more people, ${Math.round((b.use.get(id)![food] / a.use.get(id)![food] - 1) * 100)}% more food, ${Math.round((b.use.get(id)![oil] / a.use.get(id)![oil] - 1) * 100)}% more oil; its old works take what they took`); }
    k.freshCampaign('PAK'); useUnitStore.getState().ensureOrbat('PAK'); useSimStore.setState({ gameHours: 24 * 8 }); const forces = () => whoUses('PAK', 'OIL').find((l) => l.id === 'forces')?.amount ?? 0;
    useStockpiles.setState((s) => ({ began: { ...s.began, PAK: useUnitStore.getState().units.filter((u) => u.nation === 'PAK').length ? 1e9 : 0 } })); const few = forces(); useStockpiles.setState((s) => ({ began: { ...s.began, PAK: 0 } })); touchStockpiles(); const all = forces(); ok(few < all * 0.2 && all > 0, `forces that no longer stand burn nothing (${n1(all)}, then ${n1(few)})`);
  });
  run('goods: 4. a station burns what its card says for the Power it gives, and the player says which run first', () => {
    k.freshCampaign('PAK'); const g0 = gridOf('PAK'), burnt = (id: StockId) => whoUses('PAK', id).find((l) => l.id === 'fires')?.amount ?? 0; ok(g0.fires.old.used > 1 && near(burnt('POWER'), g0.fires.old.used * g0.fires.old.per), `Pakistan's old stations burn ${n1(burnt('POWER'))}K t of Energy for ${n1(g0.fires.old.used)} GW`);
    stand('PWR-08', 2); let g = gridOf('PAK'); ok(near(g.fires.oil.cap, 2 * makesGw('PWR-08')), 'two oil stations stand'); ok(g.fires.oil.used < g.fires.oil.cap, `they run last: ${n1(g.fires.oil.used)} GW of ${n1(g.fires.oil.cap)}`); const was = g.fires.old.used;
    for (let i = 0; i < 3; i++) fireSooner('oil'); g = gridOf('PAK'); ok(useGrid.getState().order[0] === 'oil' && near(g.fires.oil.used, 2) && near(burnt('OIL'), 2 * GRID.fires['PWR-08'].per) && g.fires.old.used < was - 1.9, `put first, they burn ${n1(burnt('OIL'))}K barrels and the old ones rest`);
    const dry = reckon({ at: useSimStore.getState().gameHours, only: 'PAK', oil: 0 }).get('PAK')!; ok(dry.from.oil === 0 && dry.from.old > 1 && dry.still > 1.9, 'without oil only they stand still');
    ok(FIRES.length === 4 && [...new Set(Object.values(GRID.fires).map((x) => x.per))].length === 3, 'coal, gas and oil each burn their own amount');
  });
  // docs/SPEC_DOMINATION.md 8.3: works on half of the deposits cover the everyday need of Materials
  run('goods: 5. works on half of what lies in the ground cover the everyday need of materials', () => {
    for (const me of ['PAK', 'EGY', 'POL', 'BRA', 'JPN']) {
      k.freshCampaign(me); const f = flowsNow().get(me)!, more = new Float64Array(STOCK_IDS.length); let many = 0;
      for (const p of provincesOf(me)) for (const d of depositsOf(p)) { many++; for (const [id, v] of worksGives(p, d.res)) more[STOCK_AT[id]] += v / 2; }
      const s = (id: StockId) => { const i = STOCK_AT[id]; return (f.made[i] + more[i]) / Math.max(1e-9, f.base[i]); }; const line = STOCK_IDS.filter((id) => STOCK_USE[id]).map((id) => `${STOCKS[id].label} ${Math.round((f.made[STOCK_AT[id]] / f.base[STOCK_AT[id]]) * 100)}% now, ${Math.round(s(id) * 100)}% then`).join('; ');
      ok(me === 'JPN' || s('METAL') >= 1, `${me}, ${many} deposits: ${line}`);
    }
  });
  run('goods: 6. many works of one kind make a name, and each step pays', () => {
    ok(Object.keys(ORES).filter((r) => r !== 'gas' && !GROWS[r]).length === 0, 'every resource grows something');
    k.freshCampaign('PAK'); const code = ORES.nickel.code; let was = oreOf('PAK', 'nickel');
    for (const [i, s] of STEPS.entries()) { stand(code, s.at - Math.round(oreWorks('PAK', 'nickel'))); useSimStore.setState((x) => ({ gameHours: x.gameHours + 24 })); publish(useSimStore.getState().gameHours); const now = oreOf('PAK', 'nickel'), n = oreWorks('PAK', 'nickel'); ok(stepOf(n) === i + 1 && now > was + 0.05, `${n} nickel mines, ${s.name}: ${stepSays('nickel', i + 1)} (${Math.round(now * 100)}%)`); was = now; }
    const oil = whoUses('PAK', 'OIL').find((l) => l.id === 'fires'); void oil; stand(ORES.tea.code, 6); stand(ORES.maize.code, 3); useSimStore.setState((x) => ({ gameHours: x.gameHours + 24 })); publish(useSimStore.getState().gameHours); ok(stepGain('PAK', 'calm') === 2 && stepGain('PAK', 'food') > 0, 'tea calms, maize feeds');
  });
  run('goods: 7. the ranking is counted on ground really held, pays the first three, and the first can squeeze', () => {
    k.freshCampaign('PAK'); const r = ranking(); ok(r.get('oil')!.slice(0, 5).some((x) => ['USA', 'SAU', 'RUS'].includes(x.nation)), `most oil: ${r.get('oil')!.slice(0, 5).map((x) => `${x.nation} ${Math.round(x.share * 100)}%`).join(', ')}`);
    for (const [res, l] of r) if (l.length) ok(near(l.reduce((n, x) => n + x.share, 0), 1, 1e-9), `${res}: ${l.slice(0, 3).map((x) => x.nation).join(', ')}`);
    const first = r.get('oil')![0].nation; ok(rankInfluence(first) >= 2 && rankPrice(first, 'OIL') === 0.15 && !maySqueeze('PAK', 'OIL'), `${first} gains by it`);
    const was = r.get('oil')![0].amount, pid = provincesOf(first).find((p) => (useWorldStore.getState().provinces.get(p)!.data.resources?.oil ?? 0) > 0)!; useUnitStore.setState((s) => ({ control: { ...s.control, [pid]: 'PAK' } })); ok(ranking().get('oil')!.find((x) => x.nation === first)!.amount < was, 'land that is lost no longer counts');
    k.freshCampaign('PAK'); touchStockpiles(); const p0 = askOf('OIL', 0); ok(!squeeze('PAK', 'OIL', true) && squeeze(first, 'OIL', true) && squeezed('OIL') === first, 'only the first can'); useMarket.setState({ price: null }); touchStockpiles(); const p1 = askOf('OIL', 0); ok(p1 > p0 * 1.15, `oil costs ${Math.round((p1 / p0 - 1) * 100)}% more`);
    const buyer = useSqueeze.getState().on.OIL!.hit[0], before = useDiplomacyStore.getState().opinionOf(buyer, first); useSimStore.setState((s) => ({ gameHours: s.gameHours + 168 * 8 })); ok(useDiplomacyStore.getState().opinionOf(buyer, first) < before - 5, `${buyer} likes them less every turn`); squeeze(first, 'OIL', false); ok(squeezed('OIL') === null, 'and it can be ended');
  });
}
