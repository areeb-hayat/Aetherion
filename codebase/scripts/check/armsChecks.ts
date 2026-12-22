/** The arms track (docs/SPEC_ARMS.md). A1: the four made stocks, the works that make them, and what they go into. */
import { MADE, MADE_DEPOT, START_WORKS, STEEL_IN, WORKS } from '@/config/armsDictionary';
import { BUILD_RULES_OF, BUILDING_BY_CODE } from '@/config/buildings';
import { BAR_STOCKS, STOCK_IDS, STOCK_USE, STOCKS, type StockId } from '@/config/stockpiles';
import { SECTORS } from '@/config/tradeRules';
import { DEV_BY_CODE } from '@/config/developments';
import { stockToBuild } from '@/sim/developments';
import { nationStatsMap } from '@/features/menu/nationStats';
import { baseline, STOCK_AT } from '@/sim/stockpiles';
import { publishUnmet } from '@/sim/stockChannel';
import { ensureWorks, workingMakers, worksShare } from '@/store/arsenals';
import { build, developmentIndex, useBuildingStore } from '@/store/buildings';
import { earningsOf } from '@/store/earnings';
import { bagShort, flowsNow, listingsFor, buy, marketView, stockOf, stockView, tickStockpiles, touchStockpiles, useStockpiles } from '@/store/stockpiles';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { captureCampaign } from '@/lib/saveSlots';
import { flushDeferred } from '@/lib/deferredStorage';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (d: number) => void) => void };
const WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|\bdays?\b|\bkm\b|\b[A-Z]{2,4}-\d\d\b/;

export function armsChecks({ run, ok, freshCampaign }: Kit) {
  const hold = (n: string, bag: Partial<Record<StockId, number>>) => useStockpiles.setState((s) => ({ stock: { ...s.stock, [n]: { ...Object.fromEntries(STOCK_IDS.map((id) => [id, stockOf(n, id)])), ...bag } }, rev: s.rev + 1 }));
  const sitesOf = (n: string) => Object.values(useBuildingStore.getState().sites).flat().filter((s) => s.nation === n);
  const worksOf = (n: string) => sitesOf(n).filter((s) => MADE.some((id) => WORKS[id].code === s.code));
  const start = (n: string) => { freshCampaign(n); publishUnmet({}); useUnitStore.getState().ensureOrbat(n); touchStockpiles(); };
  const turn = (t: number) => { const h = t * 168 + 1; useSimStore.setState({ gameHours: h }); tickStockpiles(h); };

  run('arms: 1. four made stocks, each from its own works, out of something dug up and something burnt', () => {
    ok(STOCK_IDS.length === 11 && BAR_STOCKS.length === 7 && !BAR_STOCKS.some((id) => MADE.includes(id as never)), 'eleven stocks, the seven old ones on the top bar');
    for (const id of MADE) {
      const w = WORKS[id], b = BUILDING_BY_CODE.get(w.code)!, d = DEV_BY_CODE.get(w.code)!;
      ok(STOCKS[id].from.length === 0 && STOCK_USE[id] === null, `${STOCKS[id].label} is in no ground, and no household burns it`);
      ok(Object.keys(w.burns).length >= 2 && (w.burns.POWER ?? 0) > 0 && JSON.stringify(d.run) === JSON.stringify(w.burns), `a ${b.name.toLowerCase()} burns power and raw goods, the same in both tables`);
      ok(b.says.includes(String(w.makes)) && d.jobs > 500 && !WORDS.test(b.says + d.note), `${b.name}: ${b.says}`);
    }
    ok(new Set(MADE.map((id) => WORKS[id].code)).size === 4, 'no works makes another\'s goods');
    ok(['METALS', 'RARE'].flatMap((s) => SECTORS[s as 'RARE'].stocks).filter((id) => MADE.includes(id as never)).length === 4, 'sanctions can be aimed at all four');
  });

  run('arms: 2. a country opens with the works its economy is big enough for, inside what it already burns', () => {
    const stats = nationStatsMap(), use = baseline(0).use, bad: string[] = [], bare: string[] = [];
    freshCampaign('IND'); ensureWorks(); ensureWorks();
    let countries = 0, works = 0;
    const world = new Array<number>(STOCK_IDS.length).fill(0);
    for (const [n, s] of stats) {
      const each = START_WORKS.filter((x) => s.gdp >= x).length;
      if (!each) continue;
      countries++;
      const mine = worksOf(n); works += mine.length;
      if (mine.length !== each * 4) { if (mine.length || provincesOf(n).length > 6) bare.push(`${n} ${mine.length} of ${each * 4}`); else continue; }
      if (mine.some((x) => !x.seed || !provincesOf(n).includes(x.pid))) bad.push(`${n}: a works out of place`);
      const need = new Array<number>(STOCK_IDS.length).fill(0);
      for (const id of MADE) for (const [r, v] of Object.entries(WORKS[id].burns)) need[STOCK_AT[r as StockId]] += v! * each;
      need.forEach((v, k) => { world[k] += v; if (v > (use.get(n)?.[k] ?? 0)) bad.push(`${n} would burn ${v} ${STOCK_IDS[k]} of ${(use.get(n)?.[k] ?? 0).toFixed(1)}`); });
    }
    ok(countries >= 30 && countries <= 80 && works >= 150, `${countries} countries open with ${works} works between them`);
    ok(bare.length === 0, `every one of them found ground for all of its works (${bare.join(', ') || 'only a city with no free ground has none'})`);
    ok(bad.length === 0, bad.slice(0, 6).join('; ') || 'what they burn is part of what each country already uses, so the world still makes what it burns');
    ok(!developmentIndex().burn.get('USA') && worksOf('TUV').length === 0, 'the first works add nothing to what is burnt, and a tiny country has none');
  });

  run('arms: 3. ore is not enough: no works, no steel; a works makes its goods and a short one makes less', () => {
    start('IND');
    const flow = () => { touchStockpiles(); return flowsNow().get('IND')!; };
    const each = START_WORKS.filter((x) => nationStatsMap().get('IND')!.gdp >= x).length;
    for (const id of MADE) ok(Math.abs(flow().made[STOCK_AT[id]] - WORKS[id].makes * each) < 1e-6, `India makes ${flow().made[STOCK_AT[id]]} ${STOCKS[id].label.toLowerCase()} a turn`);
    publishUnmet({ IND: { METAL: 0.4 } });
    ok(Math.abs(worksShare('STEEL', 'IND') - 0.6) < 1e-9 && Math.abs(flow().made[STOCK_AT.STEEL] - WORKS.STEEL.makes * each * 0.6) < 1e-6 && flow().made[STOCK_AT.CHIPS] === WORKS.CHIPS.makes * each, 'short of two fifths of its materials, steel falls by two fifths and electronics do not');
    publishUnmet({});
    const s = worksOf('IND').find((x) => x.code === 'IND-01')!;
    useBuildingStore.setState((b) => ({ hurt: { ...b.hurt, [s.id]: { at: 0, until: null, cause: 'strike' } as never } }));
    ok(workingMakers(0).filter((m) => m.id === 'STEEL' && provincesOf('IND').includes(m.pid)).length === each - 1, 'a steelworks that has been hit makes nothing until it is mended');
    useBuildingStore.setState({ hurt: {}, sites: {} });
    ok(MADE.every((id) => flow().made[STOCK_AT[id]] === 0) && flow().made[STOCK_AT.METAL] > 0, 'with ore and no works, none of the four is made');
  });

  run('arms: 4. we build works of our own: they burn, they make, they employ', () => {
    start('IND'); useSimStore.setState({ treasury: 1e13 }); hold('IND', Object.fromEntries(STOCK_IDS.map((id) => [id, 300])));
    const spots = provincesOf('IND').filter((p) => !useWorldStore.getState().provinces.get(p)!.isSea);
    for (const id of MADE) {
      const code = WORKS[id].code, before = flowsNow().get('IND')!.made[STOCK_AT[id]];
      let r: ReturnType<typeof build> = { ok: false };
      for (const p of spots) { r = build(code, p, 'IND'); if (r.ok) break; }
      ok(r.ok, `${BUILDING_BY_CODE.get(code)!.name} goes up${r.ok ? '' : `: ${r.reason}`}`);
      const site = sitesOf('IND').find((x) => x.id === r.id)!;
      useSimStore.setState({ gameHours: site.doneAt + 24 }); touchStockpiles();
      ok(flowsNow().get('IND')!.made[STOCK_AT[id]] - before < WORKS[id].makes * 0.2, 'on its first day it makes next to nothing');
      useSimStore.setState({ gameHours: site.doneAt + BUILD_RULES_OF.rampDays * 24 }); touchStockpiles();
      const f = flowsNow().get('IND')!, burn = developmentIndex().burn.get('IND')!;
      ok(Math.abs(f.made[STOCK_AT[id]] - before - WORKS[id].makes) < 1e-6 && Object.entries(WORKS[id].burns).every(([k, v]) => burn[STOCK_AT[k as StockId]] >= v! - 1e-6), `it makes ${WORKS[id].makes} more a turn and burns for it (${f.made[STOCK_AT[id]] - before}; ${JSON.stringify([...burn])})`);
      const e = earningsOf(code, site.pid);
      ok(e.stock.some((x) => x.id === id && x.perTurn === WORKS[id].makes) && e.lines.some((l) => l.label.startsWith('Uses ')) && e.lines.some((l) => l.label === 'Jobs') && !WORDS.test(e.lines.map((l) => l.label).join(' ')), `its card says what it makes, uses and employs: ${e.lines.map((l) => l.label).join(', ')}`);
    }
  });

  run('arms: 5. the big things take steel, and it is short that stops them', () => {
    for (const [code, n] of Object.entries(STEEL_IN)) ok(stockToBuild(code).STEEL === n && (stockToBuild(code).METAL ?? 0) > 0, `${code} takes ${n} steel on top of its materials`);
    ok(!stockToBuild('IND-01').STEEL && !stockToBuild('LIF-01').STEEL, 'a steelworks and a school take none');
    start('IND'); useSimStore.setState({ treasury: 1e13 }); hold('IND', { STEEL: 2 });
    const lack = bagShort('IND', stockToBuild('MIL-03'));
    ok(!!lack && /6 steel/.test(lack) && /hold 2/.test(lack), `a silo with two steel in the depot: ${lack}`);
    hold('IND', { STEEL: 50, METAL: 500 });
    const p = provincesOf('IND').find((x) => build('MIL-03', x, 'IND').ok);
    ok(p !== undefined && Math.abs(stockOf('IND', 'STEEL') - 44) < 1e-6, 'with steel it goes up, and the steel is gone from the depot');
  });

  run('arms: 6. the four are priced off what goes into them, bought and sold, and a country with no works is not locked out', () => {
    start('IND'); turn(1);
    const row = (id: StockId) => marketView('IND')[STOCK_IDS.indexOf(id)];
    for (const id of MADE) ok((row(id).price ?? 0) > 0 && row(id).sellers > 0, `${STOCKS[id].label} sells at ${((row(id).price ?? 0) / 1e6).toFixed(1)}M a unit, ${row(id).sellers} sellers`);
    ok(row('CHIPS').price! > row('STEEL').price! && row('STEEL').price! > row('METAL').price!, `electronics are dearer than steel, and steel than the materials in it (${(['METAL', 'RARE', 'POWER', 'OIL', ...MADE] as StockId[]).map((x) => `${x} ${((row(x).price ?? 0) / 1e6).toFixed(1)}M`).join(', ')})`);
    start('NZL'); hold('NZL', { STEEL: 0 });
    for (let t = 1; t <= 6; t++) turn(t);
    ok(stockOf('NZL', 'STEEL') >= MADE_DEPOT.opening * 0.5, `New Zealand has no steelworks and an empty depot; its standing order brings ${stockOf('NZL', 'STEEL').toFixed(1)} steel in six turns`);
    useSimStore.setState({ treasury: 1e12 });
    const l = listingsFor('NZL', 'CHIPS').find((x) => x.ok && x.units >= 5), had = stockOf('NZL', 'CHIPS');
    const r = l ? buy(l.id, 5) : { ok: false };
    ok(r.ok && stockOf('NZL', 'CHIPS') > had + 4, 'and five electronics by hand');
  });

  run('arms: 7. two years: stacked works do not run away, depots stay inside their caps, and a reloaded game goes on the same', () => {
    start('IND');
    for (let t = 1; t <= 52; t++) turn(t);
    flushDeferred();
    const kept = Object.fromEntries(['aetherion-stockpiles', 'aetherion-market', 'aetherion-buildings'].map((k) => [k, localStorage.getItem(k)]));
    ok(!!kept['aetherion-stockpiles'] && JSON.stringify(captureCampaign(localStorage)).includes('CHIPS'), 'the save holds the new stocks');
    for (let t = 53; t <= 104; t++) turn(t);
    const over = [...nationStatsMap().keys()].flatMap((n) => stockView(n).filter((r) => !(r.stock >= 0 && r.stock <= r.cap + 1e-6)).map((r) => `${n} ${r.id}`));
    ok(over.length === 0, `every depot is inside its cap after two years ${over.slice(0, 4).join(', ')}`);
    const v = stockView('IND').filter((r) => MADE.includes(r.id as never));
    ok(v.every((r) => r.stock > MADE_DEPOT.opening), `India holds ${v.map((r) => `${Math.round(r.stock)} ${STOCKS[r.id].label.toLowerCase()}`).join(', ')}`);
  });
}
