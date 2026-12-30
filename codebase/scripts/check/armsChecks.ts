/** The arms track (docs/SPEC_ARMS.md). A1: the four made stocks, the works that make them, and what they go into. */
import { ENRICH, WARHEAD_PLANT } from '@/config/nuclear';
import { ARMS_BRANCH } from '@/config/research';
import { goOn } from '@/store/works';
import { HOP_KM, MADE, MADE_DEPOT, MISSILE_IDS, MISSILES, PLANTS, SILO, START_WORKS, STEEL_IN, WORKS, type MissileId } from '@/config/armsDictionary';
import { TECHS } from '@/config/research';
import { MISSILE } from '@/config/air';
import { distanceKm } from '@/sim/movement';
import { missileKm, reachKm } from '@/sim/reach';
import { isKnockedOut } from '@/sim/damageChannel';
import { knows, techTree, useResearchStore } from '@/store/research';
import { addLine, keepOf, lineOf, mayMake, orderMade, plantBurn, plantsOf, plantView, setDesign, tickPlants, usePlants } from '@/store/plants';
import { callOff, launch, launcherById, loadable, loads, loadSilo, missileFor, readySilos, reloadTurns, siloUnits } from '@/store/silos';
import { addMissiles, openingRounds, roundsOf, spendStock, stockOf as roundsByClass, useWarfare } from '@/store/warfare';
import { airWarDay } from '@/store/airWar';
import { clickStrike } from '@/store/clickStrike';
import { useAiTreasury } from '@/store/aiTreasury';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useStrikeStore } from '@/store/strikeStore';
import { BUILD_RULES_OF, BUILDING_BY_CODE } from '@/config/buildings';
import { REAL } from '@/config/realGoods';
import { BAR_STOCKS, STOCK_IDS, STOCK_USE, STOCKS, type StockId } from '@/config/stockpiles';
import { SECTORS } from '@/config/tradeRules';
import { DEV_BY_CODE } from '@/config/developments';
import { stockToBuild } from '@/sim/developments';
import { nationStatsMap } from '@/features/menu/nationStats';
import { baseline, STOCK_AT } from '@/sim/stockpiles';
import { publishUnmet } from '@/sim/stockChannel';
import { ensureWorks, workingMakers, worksShare } from '@/store/arsenals';
import { priceOfBuild, build, developmentIndex, useBuildingStore } from '@/store/buildings';
import { earningsOf } from '@/store/earnings';
import { bagShort, buyATurn, sellersOf, flowsNow, listingsFor, buy, marketView, stockOf, stockView, tickStockpiles, touchStockpiles, useStockpiles } from '@/store/stockpiles';
import { placeBest } from '@/store/placing';
import { useUIStore } from '@/store/uiStore';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { captureCampaign } from '@/lib/saveSlots';
import { flushDeferred } from '@/lib/deferredStorage';

import { AIRCRAFT, SALVO, UNIT_OF } from '@/config/armsDictionary';
import { MODELS } from '@/config/models';
import { isRetired } from '@/config/unitSpecs';
import { domainOfType } from '@/sim/units';
import { addMade, homeFor, MADE_NOTICE, madeOf, readyMade, tellMade } from '@/store/plants';
import { aiRecruitMonth, modelWhyNot, notMade } from '@/store/recruit';
import { setDeals } from '@/store/dealState';
import { useNotificationStore } from '@/store/notificationStore';
import { noticeChoices } from '@/features/notifications/noticeChoices';
import { readFileSync } from 'node:fs';
import { armsDictionaryMarkdown } from './armsDoc';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (d: number) => void) => void };
const WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|\bdays?\b|\bkm\b|\b[A-Z]{2,4}-\d\d\b/;

export function armsChecks({ run, ok, freshCampaign }: Kit) {
  const hold = (n: string, bag: Partial<Record<StockId, number>>) => useStockpiles.setState((s) => ({ stock: { ...s.stock, [n]: { ...Object.fromEntries(STOCK_IDS.map((id) => [id, stockOf(n, id)])), ...bag } }, rev: s.rev + 1 }));
  const sitesOf = (n: string) => Object.values(useBuildingStore.getState().sites).flat().filter((s) => s.nation === n);
  const worksOf = (n: string) => sitesOf(n).filter((s) => MADE.some((id) => WORKS[id].code === s.code));
  const start = (n: string) => { freshCampaign(n); publishUnmet({}); useUnitStore.getState().ensureOrbat(n); useBuildingStore.setState((s) => ({ sites: Object.fromEntries(Object.entries(s.sites).map(([p, l]) => [p, l.filter((x) => ![ENRICH.code, WARHEAD_PLANT, SILO.code].includes(x.code))])) })); touchStockpiles(); }; // the bomb has checks of its own
  const turn = (t: number) => { const h = t * 168 + 1; useSimStore.setState({ gameHours: h }); tickStockpiles(h); };

  run('arms: 1. four made stocks, each from its own works, out of something dug up and something burnt', () => {
    ok(STOCK_IDS.length === 11 && BAR_STOCKS.length === 7 && !BAR_STOCKS.some((id) => MADE.includes(id as never)), 'eleven stocks, the seven old ones on the top bar');
    for (const id of MADE) {
      const w = WORKS[id], b = BUILDING_BY_CODE.get(w.code)!, d = DEV_BY_CODE.get(w.code)!;
      ok(STOCKS[id].from.every((x) => id === 'ALLOY' && x === 'bauxite') && STOCK_USE[id] === null, `${STOCKS[id].label} is made, and no household burns it`);
      ok(Object.keys(w.burns).length >= 1 && (w.burns.POWER ?? 0) > 0 && JSON.stringify(d.run) === JSON.stringify(w.burns), `a ${b.name.toLowerCase()} burns power and raw goods, the same in both tables`);
      ok(b.says.includes((w.makes * REAL[id].per).toLocaleString('en-US')) && d.jobs > 500 && !WORDS.test(b.says + d.note), `${b.name}: ${b.says}`);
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
    for (const id of MADE) ok(id === 'ALLOY' ? flow().made[STOCK_AT[id]] >= WORKS[id].makes * each : Math.abs(flow().made[STOCK_AT[id]] - WORKS[id].makes * each) < 1e-6, `India makes ${flow().made[STOCK_AT[id]]} ${STOCKS[id].label.toLowerCase()} a turn`);
    publishUnmet({ IND: { METAL: 0.4 } });
    ok(Math.abs(worksShare('STEEL', 'IND') - 0.6) < 1e-9 && Math.abs(flow().made[STOCK_AT.STEEL] - WORKS.STEEL.makes * each * 0.6) < 1e-6 && flow().made[STOCK_AT.CHIPS] === WORKS.CHIPS.makes * each, 'short of two fifths of its materials, steel falls by two fifths and electronics do not');
    publishUnmet({});
    const s = worksOf('IND').find((x) => x.code === 'IND-01')!;
    useBuildingStore.setState((b) => ({ hurt: { ...b.hurt, [s.id]: { at: 0, until: null, cause: 'strike' } as never } }));
    ok(workingMakers(0).filter((m) => m.id === 'STEEL' && provincesOf('IND').includes(m.pid)).length === each - 1, 'a steelworks that has been hit makes nothing until it is mended');
    useBuildingStore.setState({ hurt: {}, sites: {} });
    ok(MADE.every((id) => id === 'ALLOY' || flow().made[STOCK_AT[id]] === 0) && flow().made[STOCK_AT.METAL] > 0, 'with ore and no works, none of the four is made');
  });

  run('arms: 4. we build works of our own: they burn, they make, they employ', () => {
    start('IND'); useSimStore.setState({ treasury: 1e13 }); hold('IND', Object.fromEntries(STOCK_IDS.map((id) => [id, MADE.includes(id as never) ? 100 : 300]))); // (a full store rests its works)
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
    ok(!!lack && /600 t of steel/.test(lack) && /hold 200 t/.test(lack), `a silo with two steel in the depot: ${lack}`);
    hold('IND', { STEEL: 50, METAL: 500 });
    const p = provincesOf('IND').find((x) => build('MIL-03', x, 'IND').ok);
    ok(p !== undefined && Math.abs(stockOf('IND', 'STEEL') - 50 + (priceOfBuild('MIL-03', p)!.bag.STEEL ?? 0)) < 1e-6, 'with steel it goes up, and the first turn of steel is gone from the depot');
  });

  run('arms: 6. the four are priced off what goes into them, bought and sold, and a country with no works is not locked out', () => {
    start('IND'); turn(1);
    const row = (id: StockId) => marketView('IND')[STOCK_IDS.indexOf(id)];
    for (const id of MADE) ok((row(id).price ?? 0) > 0 && row(id).sellers > 0, `${STOCKS[id].label} sells at ${((row(id).price ?? 0) / 1e6).toFixed(1)}M a unit, ${row(id).sellers} sellers`);
    const tonne = (id: StockId) => row(id).price! / REAL[id].per;
    ok(tonne('CHIPS') > tonne('STEEL') && tonne('STEEL') > tonne('METAL'), `a tonne of electronics is dearer than one of steel, and that than the materials in it (${(['METAL', 'RARE', 'POWER', 'OIL', ...MADE] as StockId[]).map((x) => `${x} ${((row(x).price ?? 0) / 1e6).toFixed(1)}M`).join(', ')})`);
    start('NZL'); hold('NZL', { STEEL: 0 }); useSimStore.setState({ treasury: 1e12 });
    const mills = sellersOf('STEEL').find((s) => s.ok && s.turn >= 2)!; ok(buyATurn('STEEL', mills.seller, 2, 13).ok, 'New Zealand has no steelworks and an empty depot: it signs for some');
    for (let t = 1; t <= 6; t++) turn(t);
    ok(stockOf('NZL', 'STEEL') >= MADE_DEPOT.opening * 0.5, `and in six turns it has ${stockOf('NZL', 'STEEL').toFixed(1)} steel`);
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
    const over = [...nationStatsMap().keys()].flatMap((n) => stockView(n).filter((r) => !(r.stock >= 0 && r.stock <= r.cap * 1.001)).map((r) => `${n} ${r.id}`));
    ok(over.length === 0, `every depot is inside its cap after two years ${over.slice(0, 4).join(', ')}`);
    const v = stockView('IND').filter((r) => MADE.includes(r.id as never));
    ok(v.every((r) => r.stock > MADE_DEPOT.opening), `India holds ${v.map((r) => `${Math.round(r.stock)} ${STOCKS[r.id].label.toLowerCase()}`).join(', ')}`);
  });

  /* ---- A2: missile types, plants, the stockpile by type, silos ------------------------------------------------------- */
  const rounds = (n: string, r: Partial<Record<MissileId, number>>) => useWarfare.setState((s) => ({ stocks: { ...s.stocks, [n]: { ...(Object.fromEntries([...MISSILE_IDS, 'interceptor'].map((k) => [k, 0])) as never), ...r } } }));
  const plant = (n: string) => plantsOf(n).find((s) => s.code === PLANTS.MISSILE.code)!;
  const rich = (n: string) => { useSimStore.setState({ treasury: 1e13 }); hold(n, Object.fromEntries(STOCK_IDS.map((id) => [id, 400]))); };
  /** Only the missile plants work. */
  const noJets = (n: string) => { for (const s of plantsOf(n)) if (s.code === PLANTS.AIRCRAFT.code) orderMade(s.id, 0); };
  /** India at war with Pakistan, with a silo in the Indian province nearest to it. */
  const war = () => {
    start('IND'); useUnitStore.getState().ensureOrbat('PAK');
    useDiplomacyStore.getState().addCasusBelli('IND', 'PAK', 'testing'); useDiplomacyStore.getState().act('declare_war', 'PAK');
    const foes = provincesOf('PAK'), near = provincesOf('IND').map((p) => ({ p, km: Math.min(...foes.map((q) => distanceKm(p, q))) })).sort((a, b) => a.km - b.km)[0].p;
    const target = [...foes].sort((a, b) => distanceKm(near, a) - distanceKm(near, b))[0];
    useBuildingStore.setState((s) => ({ sites: { ...s.sites, [near]: [...(s.sites[near] ?? []), { id: 'test-silo', code: SILO.code, pid: near, nation: 'IND', since: 0, doneAt: 0, cost: 5e8, days: 1 }] } }));
    return { near, target, foes, silo: 'silo:test-silo' };
  };

  run('arms: 0. the page is the table', () => {
    ok(readFileSync('../docs/ARMS_DICTIONARY.md', 'utf8').replace(/\r\n/g, '\n') === armsDictionaryMarkdown(), 'docs/ARMS_DICTIONARY.md is the table in words (node scripts/combat-dict.mjs)');
  });

  run('arms: 8. seven types of missile, each with its own reach, research and price', () => {
    ok(MISSILE_IDS.map((id) => MISSILES[id].reach).join() === [2, 5, 2, 7, 4, 15, 10].join(), 'reaches of 2, 5, 2, 7, 4, 15 and 10 provinces');
    const year = (id: MissileId) => TECHS.find((t) => t.id === MISSILES[id].tech)?.year, needs = (id: MissileId) => TECHS.find((t) => t.id === MISSILES[id].tech)?.needs.join();
    ok(year('SRBM') === 2026 && year('CRUISE') === 2026 && year('ANTI_SHIP') === 2026 && year('MRBM') === 2028 && year('FAST_CRUISE') === 2029 && year('IRBM') === 2032 && year('GLIDER') === 2034, 'the first three open at once, the rest in 2028, 2029, 2032 and 2034');
    ok(needs('IRBM') === 'mediumMissiles' && needs('GLIDER') === 'mediumMissiles,fastCruise', 'the long one needs the medium one; the glider needs that and the fast cruise missile');
    for (const id of MISSILE_IDS) { const m = MISSILES[id]; ok(m.cost > 0 && m.perTurn > 0 && Object.keys(m.needs).filter((k) => MADE.includes(k as never)).length === 4 && !WORDS.test(m.name + ' ' + m.short), `${m.name}: ${m.cost / 1e6} million, ${m.perTurn} a turn on a line`); }
    ok(TECHS.filter((t) => ARMS_BRANCH.has(t.branch)).every((t) => !WORDS.test(`${t.name} ${t.says}`) && t.says.length <= 120), 'the research says what it gives in plain words');
    ok(MISSILES.FAST_CRUISE.dodge > 0.4 && MISSILES.GLIDER.dodge > MISSILES.MRBM.dodge, 'the fast ones are hard to stop');
  });

  run('arms: 9. a country starts with what its forces imply, and learns the rest', () => {
    start('IND');
    ok(knows('USA', 'longMissiles') && !knows('USA', 'gliders') && knows('IND', 'mediumMissiles') && !knows('EGY', 'mediumMissiles') && knows('IND', 'antiShip') && !knows('NGA', 'antiShip'), 'the United States opens with the long missiles and nobody with gliders; India with the anti-ship missile, Nigeria without');
    const before = ['USA', 'CHN', 'IND', 'PAK'].map((n) => roundsByClass(n));
    ok(before.every((s, i) => { const bn = openingRounds(['USA', 'CHN', 'IND', 'PAK'][i]); return s.cruise === bn.CRUISE + bn.ANTI_SHIP + bn.FAST_CRUISE && s.ballistic > 0; }), 'the stock by class is the sum of its types');
    ok(openingRounds('USA').IRBM > 0 && openingRounds('IND').MRBM > 0 && openingRounds('IND').GLIDER === 0 && openingRounds('IND').ANTI_SHIP > 0, 'and only of types it knows');
    ok(techTree('IND').find((t) => t.id === 'gliders')!.state !== 'known' && techTree('USA').find((t) => t.id === 'mediumMissiles')!.state === 'known', 'the research screen says the same');
    ok(!mayMake('IND', 'GLIDER') && mayMake('IND', 'CRUISE'), 'India cannot make a glider yet');
    useResearchStore.setState((s) => ({ done: { ...s.done, IND: ['gliders'] } }));
    ok(mayMake('IND', 'GLIDER'), 'with the research it can');
    const owners = new Set(plantsOf().filter((s) => s.code === PLANTS.MISSILE.code).map((s) => s.nation));
    ok(['USA', 'CHN', 'RUS', 'IND', 'PAK', 'IRN', 'PRK', 'ISR', 'KOR'].every((n) => owners.has(n)) && !owners.has('CHE') && plantsOf('USA').filter((s) => s.code === PLANTS.MISSILE.code).length === PLANTS.MISSILE.most, `${owners.size} countries open with a missile factory`);
    ok(plantsOf().every((s) => s.seed), 'and they are part of what those countries already had');
  });

  run('arms: 10. a plant turns money and goods into missiles, none when short, and rests when there are enough', () => {
    start('IND'); rich('IND'); noJets('IND'); rounds('IND', { CRUISE: 0 });
    const s = plant('IND'), m = MISSILES.CRUISE, v = () => plantView(s.id)!;
    ok(v().perTurn === 0 && /has no order/.test(v().says), 'a missile factory of ours makes nothing until we order'); orderMade(s.id, null);
    const money = useSimStore.getState().treasury;
    ok(v().design === 'CRUISE' && v().perTurn === 6, `India's plant makes ${v().perTurn} cruise missiles a turn`);
    ok(Math.abs(plantBurn().get('IND')![STOCK_AT.ALLOY] - m.needs.ALLOY! * 6) < 1e-9 && flowsNow().get('IND')!.extra[STOCK_AT.ALLOY] >= m.needs.ALLOY! * 6 - 1e-9, 'its goods are in what the country burns');
    tickPlants();
    ok(roundsOf('IND').CRUISE === 0 && v().bar!.left === 1 && Math.abs(money - useSimStore.getState().treasury - 6 * m.cost) < 1, 'six are half made and paid for, and none has left: they come ten at a time');
    tickPlants(); ok(roundsOf('IND').CRUISE === SALVO && Math.abs(money - useSimStore.getState().treasury - 12 * m.cost) < 1, 'then ten at once, and the two begun for the next are paid too');
    const chips = (n: number) => useStockpiles.setState((x) => ({ stock: { ...x.stock, IND: { ...x.stock.IND, CHIPS: n } }, rev: x.rev + 1 })), line = `line:${s.id}`;
    chips(0); const m1 = useSimStore.getState().treasury, part = lineOf(s.id).part; tickPlants();
    ok(lineOf(s.id).part === part && useSimStore.getState().treasury === m1 && /electronics/.test(v().says) && !WORDS.test(v().says), `short of electronics it stands still, costs nothing and keeps what it began: ${v().says}`);
    chips(1e6); tickPlants(); ok(lineOf(s.id).part === part, 'they are there again, and it waits for our word'); goOn(line);
    useSimStore.setState({ treasury: m.cost * 2.5 }); tickPlants();
    ok(lineOf(s.id).part === part && useSimStore.getState().treasury === m.cost * 2.5 && /no money/.test(v().says), `with money for two of six it makes none: ${v().says}`);
    useSimStore.setState({ treasury: 1e13 }); goOn(line); tickPlants(); tickPlants(); ok(roundsOf('IND').CRUISE === 2 * SALVO, 'told to go on, it does'); orderMade(s.id, 0); orderMade(s.id, 1); for (let i = 0; i < 4; i++) tickPlants();
    ok(roundsOf('IND').CRUISE === 3 * SALVO && /rests/.test(v().says) && !plantBurn().has('IND') && lineOf(s.id).part < 1e-6, 'one more salvo is asked for, whole: then it rests, burns nothing and has nothing half made');
    useBuildingStore.setState((b) => ({ hurt: { ...b.hurt, [s.id]: { at: 0, until: null, cause: 'strike' } as never } })); orderMade(s.id, 500); tickPlants();
    ok(roundsOf('IND').CRUISE === 3 * SALVO && /hit/.test(v().says), 'a plant that was hit makes nothing');
    useBuildingStore.setState({ hurt: {} });
  });

  run('arms: 11. another design takes turns and money; so does another line; a plant makes only missiles', () => {
    start('IND'); rich('IND'); noJets('IND'); rounds('IND', {});
    const s = plant('IND'), t = PLANTS.MISSILE;
    ok(!setDesign(s.id, 'GLIDER').ok && /research/i.test(setDesign(s.id, 'GLIDER').reason!) && !setDesign(s.id, 'TANK').ok, `refused: ${setDesign(s.id, 'GLIDER').reason}`);
    const m0 = useSimStore.getState().treasury;
    ok(setDesign(s.id, 'SRBM').ok && Math.abs(m0 - useSimStore.getState().treasury - t.tool.cost / t.tool.turns) < 1, 'turned over to the short ballistic missile, the first turn of it paid'); const go = (n: number) => { for (let i = 0; i < n; i++) { useSimStore.setState((x) => ({ gameHours: x.gameHours + 168 })); tickPlants(); } }, had = () => roundsOf('IND').SRBM + lineOf(s.id).part; let last = 0; orderMade(s.id, null);
    tickPlants();
    ok(roundsOf('IND').SRBM === 0 && /new design/.test(plantView(s.id)!.says), plantView(s.id)!.says);
    go(t.tool.turns);
    ok(had() === 6, 'after three turns it starts');
    ok(addLine(s.id).ok && !addLine(s.id).ok, 'a new line is ordered, one at a time');
    go(t.grow.turns); last = had(); go(1);
    ok(lineOf(s.id).level === 2 && had() - last === 12, 'and two lines make twice as many');
    addLine(s.id); go(t.grow.turns);
    ok(!addLine(s.id).ok && lineOf(s.id).level === t.most, `never more than ${t.most} lines`);
    useSimStore.setState({ treasury: 1 });
    ok(!setDesign(s.id, 'CRUISE').ok, 'no money, no new design');
  });

  run('arms: 12. a launcher fires the type we load, from the stock, as far as that type goes', () => {
    start('IND'); useUnitStore.getState().ensureOrbat('PAK');
    const get = (type: string) => useUnitStore.getState().units.find((u) => u.nation === 'IND' && u.type === type)!;
    const bat = get('CRUISE'), ship = get('DESTROYER') ?? get('FRIGATE');
    rounds('IND', { CRUISE: 100, FAST_CRUISE: 12, ANTI_SHIP: 20 });
    ok(!loadable(bat).includes('SRBM') && loadable(bat).includes('FAST_CRUISE') && !loadable(ship).includes('MRBM'), 'a cruise launcher and a ship take cruise missiles, not ballistic ones');
    ok(reachKm(bat) === MISSILES.CRUISE.reach * HOP_KM, 'loaded with the plain one it reaches five provinces');
    ok(useUnitStore.getState().load(bat.id, 'FAST_CRUISE').ok && reachKm(get('CRUISE')) === MISSILES.FAST_CRUISE.reach * HOP_KM, 'with the supersonic one, four');
    ok(!useUnitStore.getState().load(bat.id, 'SRBM').ok, 'the wrong type is refused');
    ok(missileFor(bat, 900, 'UNITS') === 'CRUISE' && missileFor(bat, 300, 'SHIPS') === 'ANTI_SHIP' && missileFor(bat, 2000, 'UNITS') === undefined, 'left to itself it takes the cheapest that gets there');
    ok(loads(ship).every((x) => x.km === missileKm(ship, x.id)), 'and the list says how far each goes');
    ok(spendStock('IND', 'cruise', 110) === 110 && roundsOf('IND').CRUISE === 0 && roundsOf('IND').ANTI_SHIP === 10, 'aircraft that draw on the class use the plain ones first');
    addMissiles('IND', 'GLIDER', 3); ok(roundsOf('IND').GLIDER === 3 && roundsByClass('IND').ballistic === 3, 'what is bought or made goes into the stock by type');
  });

  run('arms: 13. a silo fires the type picked, once, out of the stock; then it reloads', () => {
    const w = war(); rounds('IND', { SRBM: 30, CRUISE: 5, ANTI_SHIP: 9 });
    const u = () => launcherById(w.silo)!;
    ok(siloUnits('IND').length === 1 && loadable(u()).length === MISSILE_IDS.length, 'the silo stands and takes every type');
    ok(!launch(w.silo, provincesOf('IND').find((p) => p !== w.near)!, 'AUTO').ok, 'it will not fire on our own ground');
    loadSilo(w.silo, 'ANTI_SHIP'); ok(/ships/.test(launch(w.silo, w.target, 'AUTO').reason ?? ''), 'nor an anti-ship missile at a town');
    loadSilo(w.silo, 'IRBM'); ok(/none left/.test(launch(w.silo, w.target, 'AUTO').reason ?? ''), 'nor a type we do not hold');
    loadSilo(w.silo, 'SRBM');
    const far = [...w.foes].sort((a, b) => distanceKm(w.near, b) - distanceKm(w.near, a))[0];
    ok(/range/i.test(launch(w.silo, far, 'AUTO').reason ?? ''), 'nor past the reach of the type');
    // the player's click fires at once, at a zone; aiming it for the week (and calling that off) stays for the ships at sea and the old saves
    launch(w.silo, w.target, 'AUTO'); ok(u().order?.kind === 'MISSION', 'it can be aimed'); callOff(w.silo); ok(!u().order, 'and called off');
    for (const b of useUnitStore.getState().units.filter((x) => x.nation === 'IND' && x.order?.kind === 'MISSION')) useUnitStore.getState().ground(b.id);
    useSimStore.setState({ gameHours: 24 }); ok(clickStrike(w.silo, w.target).ok === true && !u().order, 'one click on an enemy province fires it at once');
    ok(roundsOf('IND').SRBM === 30 - 2 * MISSILE.salvo && u().loaded === MISSILE.salvo && !u().order && reloadTurns(w.silo) === SILO.reload, `it fired ${MISSILE.salvo}, as many again stand in it, and it needs ${SILO.reload} turn to reload`);
    ok(useStrikeStore.getState().events.some((e) => e.kind === 'missile' && e.targetPid === w.target && e.side === 'IND'), 'the strike is on record and on the map');
    ok(!launch(w.silo, w.target, 'AUTO').ok && readySilos('IND').length === 0, 'not twice in a turn');
    useSimStore.setState({ gameHours: 24 + 168 }); ok(readySilos('IND').length === 1, 'and a turn later it is ready');
    loadSilo(w.silo, 'SRBM', 0); rounds('IND', { SRBM: 5 }); loadSilo(w.silo, 'SRBM'); ok(u().loaded === 5 && roundsOf('IND').SRBM === 0, 'five in the depot: five go in'); loadSilo(w.silo, 'IRBM'); ok(roundsOf('IND').SRBM === 5 && u().loaded === 0, 'another type goes in, these go back to the depot'); loadSilo(w.silo, 'SRBM'); launch(w.silo, w.target, 'AUTO'); useSimStore.setState({ gameHours: 216 }); airWarDay(216);
    ok(roundsOf('IND').SRBM === 0, 'with five left it fires five, never more than there are');
    useSimStore.setState({ gameHours: 500 }); useBuildingStore.setState({ hurt: { 'test-silo': { at: 0, until: null, cause: 'strike' } as never } });
    ok(!launcherById(w.silo) && !launch(w.silo, w.target, 'AUTO').ok, 'a silo that was hit is out of action');
    useBuildingStore.setState({ hurt: {} }); void isKnockedOut;
  });

  run('arms: 14. the AI makes and fires by the same rules; nothing is free; it all survives a reload', () => {
    start('IND');
    const n = 'PAK', full = openingRounds(n); useUnitStore.getState().ensureOrbat(n);
    rounds(n, { CRUISE: 0, SRBM: 0 });
    const cash = useAiTreasury.getState().money[n]?.m;
    for (let t = 1; t <= 30; t++) turn(t);
    const got = roundsOf(n);
    ok(got.CRUISE > 0 && got.CRUISE + got.SRBM <= 30 * 6 + 1, `Pakistan made ${got.CRUISE} cruise and ${got.SRBM} ballistic missiles in thirty turns (it opened with ${full.CRUISE} and ${full.SRBM})`);
    ok(cash === undefined || useAiTreasury.getState().money[n].m !== cash, 'out of its own treasury');
    for (let t = 31; t <= 80; t++) turn(t);
    ok(roundsOf(n).SRBM > 0, 'and turns the plant over when it has enough of one type');
    const none = [...useWorldStore.getState().nations.keys()].find((x) => !plant(x) && openingRounds(x).CRUISE > 5)!;
    rounds(none, {}); for (let t = 81; t <= 90; t++) turn(t);
    ok(roundsByClass(none).cruise === 0, 'a country with no plant gets no missiles');
    flushDeferred();
    const kept = localStorage.getItem('aetherion-plants')!, war1 = localStorage.getItem('aetherion-warfare')!;
    ok(kept.includes('part') && war1.includes('silos') && JSON.stringify(captureCampaign(localStorage)).includes('aetherion-plants'), 'the lines, the types and the silos are in the save');
    ok(plantsOf().filter((s) => s.code === PLANTS.MISSILE.code).every((s) => lineOf(s.id).level <= PLANTS.MISSILE.most && roundsOf(s.nation)[lineOf(s.id).design as MissileId] < SALVO * plantsOf(s.nation).filter((x) => x.code === s.code).length + Math.max(keepOf(s.nation, lineOf(s.id)), openingRounds(s.nation)[lineOf(s.id).design as MissileId])), 'and no plant runs past what it was told to keep');
    void usePlants;
  });

  /* ---- A3: aircraft ------------------------------------------------------------------------------------------------- */
  const hangar = (n: string) => plantsOf(n).find((s) => s.code === PLANTS.AIRCRAFT.code)!;
  const airBases = (n: string) => useUnitStore.getState().installations.filter((i) => i.nation === n && i.kind === 'AIR_BASE');
  const notices = () => useNotificationStore.getState();

  run('arms: 15. every aircraft we can still field is a design with its research, its price and its goods', () => {
    const air = MODELS.filter((m) => !isRetired(m.code) && (domainOfType(m.type) === 'air' || m.type === 'DRONE_STRIKE'));
    ok(air.length === 13 && air.every((m) => AIRCRAFT[m.code]?.name === m.name && AIRCRAFT[m.code].tech === m.tech), `${air.length} aircraft, each a design under the same name and the same research`);
    ok(Object.keys(AIRCRAFT).length === air.length, 'and none that is not in the game');
    ok(Object.values(AIRCRAFT).every((d) => d.cost > 0 && (d.needs.ALLOY ?? 0) > 0 && (d.needs.CHIPS ?? 0) > 0 && (d.needs.STEEL ?? 0) > 0), 'each takes steel, aluminium and electronics');
    ok(AIRCRAFT['AIR-02'].perTurn === 1 && AIRCRAFT['BMB-02'].perTurn === 0.4 && UNIT_OF.AIRCRAFT.size === 18, 'a line makes a fighter a turn, two bombers in five; eighteen make a squadron');
    for (const t of TECHS.filter((x) => x.unlocks.some((u) => AIRCRAFT[u]))) ok(ARMS_BRANCH.has(t.branch) && t.unlocks.every((u) => AIRCRAFT[u].tech === t.id && MODELS.find((m) => m.code === u)!.year <= Math.max(t.year, 2026)) && !WORDS.test(`${t.name} ${t.says}`), `${t.name}: ${t.says}`);
    start('IND');
    ok(!knows('IND', 'multirole') && mayMake('IND', 'AIR-02') && knows('FRA', 'multirole') && !knows('IND', 'stealthFighter') && knows('USA', 'stealthFighter') && knows('CHN', 'stealthFighter') && !knows('NGA', 'multirole') && !knows('USA', 'sixthGen'), 'who starts with what follows what it knows');
    const x = MODELS.find((m) => m.code === 'AIR-03')!;
    ok(/research/i.test(modelWhyNot('IND', x) ?? ''), `India: ${modelWhyNot('IND', x)}`);
    useResearchStore.setState((s) => ({ done: { ...s.done, IND: ['stealthFighter'] } }));
    ok(modelWhyNot('IND', x) === null && mayMake('IND', 'AIR-03'), 'the research alone opens it');
    useResearchStore.setState({ done: {} }); setDeals({ designs: { IND: ['AIR-03'] } });
    ok(mayMake('IND', 'AIR-03'), 'and so does a licence to build it'); setDeals({ designs: {} });
  });

  run('arms: 16. an aircraft factory makes them one by one; eighteen wait for one button', () => {
    start('IND'); rich('IND');
    ok(plantsOf('USA').filter((s) => s.code === PLANTS.AIRCRAFT.code).length === 3 && plantsOf('IND').filter((s) => s.code === PLANTS.AIRCRAFT.code).length === 2 && !!hangar('FRA') && !hangar('NGA') && !hangar('CHE'), 'the big air forces open with aircraft plants, the small ones without');
    const s = hangar('IND'), v = () => plantView(s.id)!; useBuildingStore.setState((b) => ({ sites: Object.fromEntries(Object.entries(b.sites).map(([p, l]) => [p, l.filter((q) => q.nation !== 'IND' || q.id === s.id)])) }));
    ok(v().design === 'AIR-02' && v().designs.length === 13 && v().designs.some((d) => /research/i.test(d.why ?? '')) && v().unit?.size === 18, 'India starts on the multirole fighter; the newer ones need research');
    ok(!setDesign(s.id, 'CRUISE').ok, 'an aircraft factory makes no missiles');
    ok(/has no order/.test(v().says) && !plantBurn().has('IND') && v().bar === null, `the plant a country opens with burns nothing until it is asked: ${v().says}`); orderMade(s.id, 18);
    const base0 = airBases('IND').find((i) => useUnitStore.getState().occupancy(i) >= useUnitStore.getState().capacity(i)) ?? airBases('IND')[0];
    ok(/made|Takes 18/.test(useUnitStore.getState().raise('FIGHTER', base0.province).reason ?? '') && !WORDS.test(notMade('IND', 'AIR-02')), `none in store: ${notMade('IND', 'AIR-02')}`);
    const m0 = useSimStore.getState().treasury;
    tickPlants(); ok(madeOf('IND', 'AIR-02') === 0 && v().bar!.done === 1 && v().bar!.all === 18 && Math.abs(m0 - useSimStore.getState().treasury - AIRCRAFT['AIR-02'].cost) < 1, `one of eighteen turns done and paid for (${m0 - useSimStore.getState().treasury})`);
    ok(plantBurn().get('IND')![STOCK_AT.CHIPS] === AIRCRAFT['AIR-02'].needs.CHIPS, 'and its goods are burnt');
    for (let i = 0; i < 16; i++) tickPlants();
    ok(!notices().toasts.some((t) => t.id === MADE_NOTICE + 'AIR-02') && !readyMade('IND').length && madeOf('IND', 'AIR-02') === 0, 'a squadron that is not finished is nowhere in store');
    for (let i = 0; i < 5; i++) tickPlants();
    const card = notices().toasts.find((t) => t.id === MADE_NOTICE + 'AIR-02')!;
    ok(madeOf('IND', 'AIR-02') === 18 && !!card && !WORDS.test(card.headline + card.detail), `eighteen, then it rests: ${card?.headline}. ${card?.detail}`);
    ok(/what we ordered is made/.test(v().says) && !plantBurn().has('IND'), v().says);
  });

  run('arms: 17. the one button: recruited at a base with room, or a base is built', () => {
    start('IND'); rich('IND'); addMade('IND', 'AIR-02', 40); tellMade('AIR-02');
    const card = () => notices().toasts.find((t) => t.id === MADE_NOTICE + 'AIR-02'), units = () => useUnitStore.getState().units.filter((u) => u.nation === 'IND');
    const all = airBases('IND'), crowd = useUnitStore.getState().units, room = homeFor('AIR-02').base;
    if (room === undefined) useUnitStore.setState({ units: crowd.filter((u) => !(u.nation === 'IND' && u.location === all[0].province && domainOfType(u.type) === 'air')) });
    const m0 = useSimStore.getState().treasury, n0 = units().length, choices = noticeChoices(card()!);
    ok(choices.map((x) => x.id).join() === 'recruit,sell' && choices[0].label === 'Recruit a squadron' && !WORDS.test(choices[0].hint ?? ''), `one button: ${choices[0].label}, ${choices[0].hint}`);
    choices[0].run(); ok(useUIStore.getState().pick?.placing === 'AIR-02', 'it lights the bases on the map'); useUIStore.setState({ pick: null }); ok(placeBest('AIR-02').ok, 'and it stands at one of them');
    const u = units().find((x) => x.order?.kind === 'FORMING')!;
    ok(units().length === n0 + 1 && u.type === 'FIGHTER' && madeOf('IND', 'AIR-02') === 22 && useSimStore.getState().treasury === m0, 'a squadron forms out of eighteen, and costs nothing twice');
    ok((u.order as { until: number }).until - useSimStore.getState().gameHours === UNIT_OF.AIRCRAFT.turns * 168 && (u.upkeep ?? 0) > 0, 'a turn for the crews, then it must be kept');
    ok(!!card() && /a squadron/.test(card()!.headline), `and one more can be: ${card()!.headline}`);
    // every base full
    const full = airBases('IND').flatMap((i) => Array.from({ length: 3 }, (_, k) => ({ ...u, id: `x${i.id}${k}`, location: i.province, order: undefined })));
    useUnitStore.setState((s) => ({ units: [...s.units, ...full] }));
    const other = noticeChoices(card()!), at = homeFor('AIR-02');
    ok(at.base === undefined && other.map((x) => x.id).join() === 'recruit,sell' && other[0].label === 'Build an air base' && !WORDS.test(other[0].hint ?? ''), `no room: ${other[0].label}. ${other[0].hint}`);
    other[0].run(); ok(useUnitStore.getState().building[at.build!] !== undefined, 'and the button orders it');
    ok(homeFor('AIR-02').build !== at.build, 'the next one would stand elsewhere');
  });

  run('arms: 18. the other countries make what they lose, out of the same plants; it all survives a reload', () => {
    start('IND'); const n = 'PAK'; useUnitStore.getState().ensureOrbat(n);
    const jets = () => useUnitStore.getState().units.filter((u) => u.nation === n && u.type === 'FIGHTER'), lose = (who: string, k: number) => { const gone = new Set(useUnitStore.getState().units.filter((u) => u.nation === who && u.type === 'FIGHTER').slice(0, k).map((u) => u.id)); useUnitStore.setState((s) => ({ units: s.units.filter((u) => !gone.has(u.id)) })); };
    lose(n, 4); const left = jets().length;
    aiRecruitMonth(0, 'IND'); ok(jets().length === left && !!hangar(n), 'with none made, none is raised');
    let got = 0; for (let t = 1; t <= 60; t++) { turn(t); if (t % 4 === 0) { aiRecruitMonth(t * 168, 'IND'); got = Math.max(got, jets().length - left); } }
    ok(got >= 1 && got <= 4, `Pakistan put ${got} new fighter squadrons into service in sixty turns`);
    const none = [...useWorldStore.getState().nations.keys()].find((x) => !hangar(x) && (useUnitStore.getState().ensureOrbat(x), useUnitStore.getState().units.some((u) => u.nation === x && u.type === 'FIGHTER')))!;
    lose(none, 1); const few = useUnitStore.getState().units.filter((u) => u.nation === none && u.type === 'FIGHTER').length; for (let t = 61; t <= 90; t++) { turn(t); if (t % 4 === 0) aiRecruitMonth(t * 168, 'IND'); }
    ok(useUnitStore.getState().units.filter((u) => u.nation === none && u.type === 'FIGHTER').length === few, 'a country with no plant cannot replace a squadron by itself');
    ok(plantsOf().filter((s) => s.code === PLANTS.AIRCRAFT.code).every((s) => AIRCRAFT[lineOf(s.id).design]), 'aircraft plants make aircraft');
    orderMade(hangar('IND').id, 54); addMade('IND', 'HEL-01', 7); flushDeferred();
    const kept = localStorage.getItem('aetherion-plants')!;
    ok(/HEL-01/.test(kept) && kept.includes('"n":54'), 'what is made and what is wanted are in the save');
    usePlants.getState().reset(); ok(madeOf('IND', 'HEL-01') === 0, 'and gone in a new campaign');
  });
}
