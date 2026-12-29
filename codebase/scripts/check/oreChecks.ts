/** Every resource has its works, its three figures and one thing only it does (docs/SPEC_CLEAR_PLAY.md 3): the figures differ, the one thing is what the card says, and a country never gets more of it than its row allows. */
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DESIGNS } from '@/config/armsDictionary';
import { BUILDING_BY_CODE, BUILDING_BY_NAME, BUILDINGS } from '@/config/buildings';
import { LOOKS_LIKE, ORES, GROWS, goodOf, onlyOf } from '@/config/ores';
import { RESOURCES } from '@/config/resources';
import { STOCK_IDS, STOCKS, type StockId } from '@/config/stockpiles';
import { BuildRow } from '@/features/hud/BuildRow';
import { shotOfBuilding } from '@/features/living/Shot';
import { PLACE_ART } from '@/features/paper/mapIcons';
import { buildingCost } from '@/sim/buildings';
import { neighbours } from '@/sim/graph';
import { oreOf, publishOres } from '@/sim/oreChannel';
import { groundYield, stockFed, worksBurns, worksMakes, worksYield } from '@/sim/stockpiles';
import { lostUnder, sureOver } from '@/store/askOrder';
import { build, buildingUpkeepOf, buildOptions, cancelSite, developmentsAt, publish, useBuildingStore, zoneChoices } from '@/store/buildings';
import { work } from '@/sim/buildingChannel';
import { depositsOf, worksFor } from '@/store/deposits';
import { earningsOf } from '@/store/earnings';
import { strikeGround } from '@/store/groundHurt';
import { costOf } from '@/store/plants';
import { useSimStore } from '@/store/simStore';
import { flowsNow, maizeNear, stockView, touchStockpiles, useStockpiles } from '@/store/stockpiles';
import { useUIStore } from '@/store/uiStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };
const WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|\{|\}/;

export function oreChecks({ run, ok, freshCampaign }: Kit) {
  const P = () => useWorldStore.getState().provinces, now = () => useSimStore.getState().gameHours;
  const fill = (n: string) => useStockpiles.setState((s) => ({ stock: { ...s.stock, [n]: Object.fromEntries(STOCK_IDS.map((id) => [id, 1e6])) as never }, rev: s.rev + 1 }));
  /** A country with only this many works of one kind, wherever they stand. */
  const only = (n: string, res: string, k: number) => publishOres(new Map([[n, { [res]: k }]]));
  /** Finished works of ours on a zone, put there by the check. */
  const stand = (pid: number, res: string, nation: string) => { const zone = depositsOf(pid).find((d) => d.res === res)!.zone, id = `${pid}:${ORES[res].code}#${zone}`; useBuildingStore.setState((s) => ({ sites: { ...s.sites, [pid]: [...(s.sites[pid] ?? []).filter((x) => x.zone !== zone), { id, code: ORES[res].code, pid, nation, since: -1e5, doneAt: -1e4, zone, cost: 1e9, days: 100 }] } })); publish(now()); touchStockpiles(); return id; };

  run('ores: 1. every raw resource can be worked, by works with its own name, picture and drawing', () => {
    freshCampaign('PAK');
    ok(RESOURCES.length === 28 && RESOURCES.every((r) => ORES[r.id] && worksFor(r.id) === ORES[r.id].works && BUILDING_BY_NAME.get(ORES[r.id].works)!.needs!.join() === r.id), `${RESOURCES.filter((r) => worksFor(r.id)).length} of ${RESOURCES.length} have works of their own`);
    const names = BUILDINGS.map((b) => b.name); ok(new Set(names).size === names.length && new Set(BUILDINGS.map((b) => b.code)).size === BUILDINGS.length, 'no two buildings share a name or a code');
    for (const r of RESOURCES) { ok(!!shotOfBuilding(ORES[r.id].code), `${ORES[r.id].works} has a picture`); ok(!!PLACE_ART[LOOKS_LIKE[ORES[r.id].works] ?? ORES[r.id].works], `${ORES[r.id].works} has a drawing on the paper map`); }
  });

  run('ores: 2. no two resources give the same, and each says its one thing in plain words', () => {
    const says = Object.keys(ORES).map(onlyOf); ok(new Set(says).size === says.length && says.every((x) => x.length > 20 && x.length < 130 && !WORDS.test(x)), says.join(' / '));
    const three = Object.entries(ORES).map(([, o]) => [o.good, o.money, o.only].join('|')); ok(new Set(three).size === three.length, 'the three figures together are different for each');
    for (const [id, s] of Object.entries(STOCKS)) for (const a of s.from) ok(goodOf(a) > 0, `${a} gives ${id}`);
    ok(goodOf('coal') > goodOf('gas') && goodOf('rice') > goodOf('wheat') && goodOf('tea') < 0.2 && stockFed('phosphate') === undefined && stockFed('cotton') === undefined, 'coal over gas, rice over wheat, tea is no food to speak of, phosphate and cotton none');
  });

  run('ores: 3. a tonne of tea is not a tonne of wheat: what the ground gives follows the table, and the world still makes what it made', () => {
    freshCampaign('PAK'); const wrong: string[] = []; let seen = 0;
    P().forEach((p) => { const r = p.data.resources; if (p.isSea || !r || !(r.wheat > 0) || !(r.rice > 0)) return; seen++; const a = worksYield(p.id, 'wheat') / r.wheat, b = worksYield(p.id, 'rice') / r.rice; if (Math.abs(b / a - 1.2) > 1e-6) wrong.push(p.name); const x = groundYield(p.id, 'wheat') / r.wheat, y = groundYield(p.id, 'rice') / r.rice; if (x > 0 && Math.abs(y / x - 1.2) > 1e-6) wrong.push(p.name); });
    ok(seen > 5 && !wrong.length, `${seen} provinces with both: rice gives a fifth more a point (${wrong.slice(0, 3).join()})`);
  });

  run('ores: 4. the one thing each does is what its words say, at one works and at the most a country gets', () => {
    freshCampaign('PAK'); const n = 'PAK', base = (f: () => number) => { publishOres(new Map()); return f(); }, at = (res: string, k: number, f: () => number) => { only(n, res, k); const v = f(); publishOres(new Map()); return v; };
    const city = provincesOf(n)[0], shift = (res: string, f: () => number, up: boolean, what: string) => { const o = ORES[res], v0 = base(f), v1 = at(res, 1, f), v9 = at(res, 99, f), g = (v: number) => (up ? v / v0 - 1 : 1 - v / v0); ok(Math.abs(g(v1) - o.each!) < 1e-6 && Math.abs(g(v9) - o.most! * 2.6) < 1e-6, `${what}: ${Math.round(g(v1) * 1000) / 10}% for one ${o.works.toLowerCase()}, ${Math.round(g(v9) * 1000) / 10}% for ninety-nine`); };
    shift('iron', () => worksBurns('STEEL', 'METAL', n), false, 'materials a steelworks burns'); shift('bauxite', () => 1 + oreOf(n, 'bauxite'), true, 'aluminium a bauxite mine gives'); shift('tin', () => worksMakes('CHIPS', n), true, 'electronics a plant makes');
    shift('titanium', () => costOf(n, 'AIR-02'), false, 'a fighter'); ok(base(() => costOf(n, 'NAV-05')) === at('titanium', 9, () => costOf(n, 'NAV-05')), 'but not a frigate');
    shift('timber', () => buildingCost(BUILDING_BY_CODE.get('LIF-01')!, P().get(city)!), false, 'a school'); ok(base(() => buildingCost(BUILDING_BY_CODE.get('IND-01')!, P().get(city)!)) === at('timber', 9, () => buildingCost(BUILDING_BY_CODE.get('IND-01')!, P().get(city)!)), 'but not a steelworks');
    shift('zinc', () => buildingUpkeepOf('LIF-01', city), false, 'the upkeep of a school'); shift('gold', () => work.interest(n), false, 'the interest we pay');
    for (const [res, o] of Object.entries(ORES)) { ok(!o.each === !/\{each\}/.test(o.only), `${res}: a figure is said only where there is one`); if (o.each) { only(n, res, 1000); ok(Math.abs(oreOf(n, res) - o.most! * (GROWS[res]?.does === 'own' ? 2.6 : 1)) < 1e-9 && o.most! <= (o.each! >= 1 ? 4 : 0.25), `${o.works}: never over its limit`); } } publishOres(new Map());
  });

  run('ores: 5. in a real country: works that stand count, a struck one does not, and it is gone with the ground', () => {
    freshCampaign('IND'); const n = 'IND', find = (res: string) => provincesOf(n).find((p) => depositsOf(p).some((d) => d.res === res));
    const food0 = stockView(n).find((x) => x.id === 'FOOD')!.cap, w = find('wheat')!; const id = stand(w, 'wheat', n); ok(oreOf(n, 'wheat') === ORES.wheat.each, 'a wheat farm at work'); ok(stockView(n).find((x) => x.id === 'FOOD')!.cap > food0 * 1.039, 'and the stores hold more');
    useBuildingStore.setState((s) => ({ hurt: { ...s.hurt, [id]: { state: 'pillaged', since: now(), cause: 'strike', cost: 1e9, days: 100 } } })); publish(now()); ok(oreOf(n, 'wheat') === 0, 'struck, it does nothing');
    const ph = find('phosphate'); if (ph !== undefined) { const f0 = flowsNow().get(n)!.made[STOCK_IDS.indexOf('FOOD')]; stand(ph, 'phosphate', n); const f1 = flowsNow().get(n)!.made[STOCK_IDS.indexOf('FOOD')]; ok(Math.abs(f1 / f0 - 1 - ORES.phosphate.each!) < 0.002, `fertiliser: all its farms give ${((f1 / f0 - 1) * 100).toFixed(1)}% more`); }
    const mz = find('maize')!; stand(mz, 'maize', n); ok(maizeNear(now()).has(`${mz}|${n}`) && neighbours(mz).every((q) => maizeNear(now()).has(`${q}|${n}`)), 'ranches round a maize farm have maize to eat');
    const sea = [...P().values()].find((p) => depositsOf(p.id).some((d) => d.res === 'fish'))!; ok(!strikeGround(depositsOf(sea.id).find((d) => d.res === 'fish')!.zone, 'strike') && strikeGround(depositsOf(mz).find((d) => d.res === 'maize')!.zone, 'strike'), 'a field can be struck flat, a shoal cannot');
  });

  run('ores: 6. building over something raw is asked first, says what is lost, and the ground is back when the building goes', () => {
    freshCampaign('PAK'); useSimStore.setState({ treasury: 1e12 }); fill('PAK');
    const spot = provincesOf('PAK').flatMap((pid) => depositsOf(pid).map((d) => ({ pid, ...d }))).find((d) => ORES[d.res].each && zoneChoices('PWR-03', d.pid).some((z) => z.zone.id === d.zone && !z.reason) && !developmentsAt(d.pid).some((x) => x.zone === d.zone))!, name = 'Solar farm';
    let went = 0, back = 0; useUIStore.setState({ confirm: null }); sureOver(name, spot.pid, spot.zone, () => { went++; }, () => { back++; }); const c = useUIStore.getState().confirm!;
    ok(!went && !!c && new RegExp(`This ground holds ${RESOURCES.find((r) => r.id === spot.res)!.name.toLowerCase()}`).test(c.title) && /would earn /.test(c.detail!) && c.detail!.includes(onlyOf(spot.res)) && /cannot be worked/.test(c.detail!) && !WORDS.test(c.detail!) && c.yes === 'Build here anyway' && c.no!.label === 'Pick another zone', `${c.title}. ${c.detail}`);
    c.no!.go(); ok(back === 1 && !went, 'the other button goes back to picking'); useUIStore.setState({ confirm: null });
    sureOver(ORES[spot.res].works, spot.pid, spot.zone, () => { went++; }, () => {}); ok(went === 1 && !useUIStore.getState().confirm, 'its own works are built without a question'); sureOver('Trenches', spot.pid, spot.zone, () => { went++; }, () => {}); ok(went === 2, 'and what shares the zone too');
    const b = build('PWR-03', spot.pid, undefined, spot.zone); ok(b.ok && !!zoneChoices(ORES[spot.res].code, spot.pid).find((z) => z.zone.id === spot.zone)?.reason, 'built over, it cannot be worked'); cancelSite(b.id!); ok(lostUnder(name, spot.pid, spot.zone)?.res === spot.res && !zoneChoices(ORES[spot.res].code, spot.pid).find((z) => z.zone.id === spot.zone)?.reason, 'pulled down, the ground is there again');
  });

  run('ores: 7. the card gives the three figures before it is built, and they are what it earns', () => {
    freshCampaign('IND'); useSimStore.setState({ treasury: 1e13 }); fill('IND'); const by = new Map<string, number[]>(), text: string[] = [];
    for (const pid of provincesOf('IND')) for (const o of buildOptions(pid)) { const res = o.group === 'Resources' ? BUILDING_BY_CODE.get(o.code)!.needs![0] : ''; if (!res || !o.ok) continue; const l = by.get(res) ?? []; l.push(earningsOf(o.code, pid).net * 52); by.set(res, l); }
    const mid = (l: number[]) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)]; console.log(`ORES ${JSON.stringify(Object.fromEntries([...by].map(([r, l]) => [r, [l.length, Math.round(mid(l) / 1e6)]])))}`);
    ok([...by.values()].filter((l) => mid(l) > 0).length >= by.size - 1, `money a year in the middle province, by resource (millions): ${[...by].map(([r, l]) => `${r} ${Math.round(mid(l) / 1e6)}`).join(', ')}`);
    const pid = provincesOf('IND').find((p) => buildOptions(p).some((o) => o.ok && o.group === 'Resources' && ORES[BUILDING_BY_CODE.get(o.code)!.needs![0]].each))!, h = renderToStaticMarkup(createElement(BuildRow as unknown as ComponentType<Record<string, unknown>>, { pid, onDone: () => {} })).replace(/<[^>]+>/g, ' '); text.push(h);
    const shown = buildOptions(pid).filter((o) => o.ok && o.group === 'Resources' && earningsOf(o.code, pid).net > 0).map((o) => BUILDING_BY_CODE.get(o.code)!.needs![0]); ok(shown.length > 0 && shown.every((r) => h.includes(onlyOf(r).replace(/'/g, '&#x27;'))), `the tile says its one thing: ${shown.map((r) => ORES[r].works).join(', ')}`);
  });
  void DESIGNS; void ((x: StockId) => x);
}
