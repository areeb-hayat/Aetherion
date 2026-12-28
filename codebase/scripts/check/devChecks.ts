import { GRID } from '@/config/grid';
import { gridOf, gridWork } from '@/sim/powerChannel';
/** The checks for the development dictionary (config/developments). Registered from run.ts with its own `run`, `ok`, `freshCampaign` and `playCampaign`.
 *  First the table against its rules (structure, payback, stacking, plain words, the document), then the mechanics against the real stores (a development
 *  is built, finished, faded, bombed, closed and the province's jobs, unrest and growth move), then the world's totals against the old tree's. */
import { readFileSync } from 'node:fs';
import { BUILDINGS, BUILDING_BY_CODE, DAMAGE, BUILD_PACE } from '@/config/buildings';
import { buildTimeDays, slotTableDays } from '@/sim/infrastructure';
import { DEV_SLOTS, DEV_SLOT_ORDER } from '@/config/infrastructure';
import { INSTALLATIONS } from '@/config/installations';
import { BASES } from '@/config/overseas';
import { POLITICS } from '@/config/autonomy';
import { MACRO, devIndex as devIndexOf } from '@/config/economy';
import { STOCK_IDS } from '@/config/stockpiles';
import { DEVS, DEV_RULES as R, DEV_BY_CODE, SLOT_CODE, BASE_CODE, OVERSEAS_CODE } from '@/config/developments';
import { evaluate, payback, stackedSources, effectLines, rowOf, outputScale, stockToBuild, topUnits, turnsOf, crewOf, reachOf, workforceShare, fadeOf, sizeScale, type Source } from '@/sim/developments';
import { provinceUnrest } from '@/sim/unrest';
import { trendRateAt } from '@/sim/growth';
import { effectsOf, setDevMood } from '@/sim/buildingChannel';
import { populationNow } from '@/sim/nationLedger';
import { STOCK_AT } from '@/sim/stockpiles';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { useEconomyStore } from '@/store/economyStore';
import { useUnitStore } from '@/store/unitStore';
import { useOverseasStore } from '@/store/overseas';
import { useStockpiles, flowsNow, stockOf } from '@/store/stockpiles';
import { useBuildingStore, build, priceOfBuild, buildOptions, tickBuildings, publish, pillageAt, repair, provinceDev, previewAt, developmentIndex, developmentBurn } from '@/store/buildings';
import { worldTotals, type Totals } from './worldTotals';
import { developmentSpecsMarkdown } from './devDoc';

interface Harness {
  run: (name: string, fn: () => void) => void;
  ok: (cond: boolean, what: string) => void;
  freshCampaign: (id: string) => void;
  playCampaign: (years: number) => unknown;
}

/** The old tree's books (measured on origin/main 851574d, the tree this table merged into, with scripts/check/worldTotals.ts, a fresh campaign as India, the same code): the table must not move year zero. */
export const BEFORE: { y0: Totals; y3: Totals } = {
  y0: { nations: 228, gdp: 86130415267855, revenue: 26392486481987.52, tax: 25265625076484.938, growth: 0.018427057125514377, people: 7663274016.3, unrest: 26.390348822210782, insurgent: 0, provinces: 15259 },
  // Money taken anew on 2026-12-25 (it was 100.44, 30.86 and 29.56 trillion, of 2026-12-21; the limit of 5% stays). About 4% had gone since then in the rules on goods, unrest and war; the last 1.4% are the
  // industrial belts: a shield site beside a factory used to count as one, so 74 countries had the bonus after a year; now it takes industry, and 21 have it.
  y3: { nations: 228, gdp: 95240002547937.8, revenue: 29283696092154.023, tax: 28060104926939.3, growth: 0.016774085149358863, people: 7947081029.158495, unrest: 28.574676221219658, insurgent: 45, provinces: 15259 },
};

const HOUR = 24;
const getP = (id: number) => useWorldStore.getState().provinces.get(id)!;
const landOf = (nation: string) => [...useWorldStore.getState().provinces.values()].filter((p) => p.nationId === nation && !p.isSea);
const unrestAt = (pid: number) => usePoliticsStore.getState().unrestOf(getP(pid));
const clock = (h: number) => { useSimStore.setState({ gameHours: h }); tickBuildings(h); publish(h); };
const COLUMN_WORDS = /[a-z][A-Z]|_|\b(gdp|eff|mult|perTier|devIndex|undefined|NaN)\b|\[object/;
/** A province's unrest as the model gives it, and as it would be with every development left out: the same clock, so the seasons and the wars cancel. */
const devMoodOn = () => setDevMood((pid, n) => { const i = developmentIndex(); return (i.provinces.get(pid)?.unrest ?? 0) + (i.nation.get(n) ?? 0); });
const bare = (pid: number) => { setDevMood(() => 0); const u = unrestAt(pid); devMoodOn(); return u; };

/** A province of `nation` that can take `codes`, nearest to `pop` people. */
function provinceFor(nation: string, pop: number, codes: string[], not: number[] = []): number {
  const cand = landOf(nation).filter((p) => p.data.population >= pop * 0.1 && !not.includes(p.id) && codes.every((c) => buildOptions(p.id, nation).find((o) => o.code === c)?.ok)).sort((a, b) => Math.abs(a.data.population - pop) - Math.abs(b.data.population - pop));
  if (!cand.length) throw new Error(`no province near ${pop} people can take ${codes.join(', ')}`);
  return cand[0].id;
}

export function developmentChecks({ run, ok, freshCampaign, playCampaign }: Harness) {
  const SLOT_CODES = Object.values(SLOT_CODE) as string[];
  const live = DEVS.filter((d) => !d.pending);

  run('developments: one row for every development, and every number inside its rule', () => {
    // coverage: every building, slot, base and overseas post has a row, nothing is listed twice, nothing has no home
    ok(new Set(DEVS.map((d) => d.code)).size === DEVS.length, 'no code is listed twice');
    ok(BUILDINGS.every((b) => DEV_BY_CODE.get(b.code)?.kind === 'building') && DEVS.filter((d) => d.kind === 'building').every((d) => BUILDING_BY_CODE.has(d.code)), `every one of the ${BUILDINGS.length} buildings has a row, and every building row has a building`);
    ok(DEV_SLOT_ORDER.every((s) => DEV_BY_CODE.get(SLOT_CODE[s])?.kind === 'slot') && (Object.keys(BASE_CODE) as (keyof typeof BASE_CODE)[]).every((k) => DEV_BY_CODE.get(BASE_CODE[k])?.kind === 'base') && (Object.keys(BASES.kinds) as (keyof typeof BASES.kinds)[]).every((k) => DEV_BY_CODE.get(OVERSEAS_CODE[k])?.kind === 'overseas'), 'the six slots, the three military bases and the three overseas bases have a row each');
    const reserved = DEVS.filter((d) => d.kind === 'reserved');
    ok(reserved.every((d) => d.pending === true && d.jobs === 0) && ['MIL-04', 'MIL-07', 'MIL-08'].every((c) => DEV_BY_CODE.get(c)?.kind === 'building'), 'the air-defence development (air defence site, shield site, large shield site) has its rows; a reserved row, if there is one, has no figures and the checks skip it');
    // numbers
    const bad: string[] = [];
    for (const d of live) {
      const where = d.code;
      if (!(Number.isInteger(d.jobs) && d.jobs >= 0 && d.jobs <= 20000)) bad.push(`${where} jobs ${d.jobs}`);
      if (!(Math.abs(d.growth) <= 0.6)) bad.push(`${where} growth ${d.growth}`);
      if (!(Math.abs(d.unrest) <= 4)) bad.push(`${where} unrest ${d.unrest}`);
      if (!(d.fade[0] >= 0 && d.fade[0] <= 20 && d.fade[1] >= 0 && d.fade[1] <= 1)) bad.push(`${where} fade ${d.fade}`);
      if (!(d.anger >= 0 && d.anger <= 1)) bad.push(`${where} anger ${d.anger}`);
      if (d.anger > 0 && d.unrest >= 0) bad.push(`${where} is angry with no calm to lose`);
      for (const bag of [d.stock, d.run]) for (const [k, v] of Object.entries(bag ?? {})) if (!STOCK_IDS.includes(k as never) || !(v! >= 0)) bad.push(`${where} stock ${k}`);
      for (const [k, v] of Object.entries(d.run ?? {})) if (!(v! > 0 && v! <= (k === 'POWER' ? 50 : k === 'OIL' ? 30 : 10))) bad.push(`${where} burns ${k} ${v} a turn`);
      if (d.scope === 'nation' && d.kind !== 'building') bad.push(`${where} spreads over the nation but is not a building`);
      const r = rowOf(d.code)!;
      if (!(r.price > 0 && r.upkeep > 0 && r.upkeep <= 0.2 && (d.kind === 'overseas' || r.turns >= 2))) bad.push(`${where} price/upkeep/turns`);
      if (!(crewOf(d.code) >= 0)) bad.push(`${where} crew`);
    }
    ok(bad.length === 0, bad.length ? bad.slice(0, 8).join('; ') : `every one of the ${live.length} rows has whole jobs, growth, unrest, fade, anger, stock and price inside its bounds`);
    // the slots' calm is the one province unrest already takes off for each economic tier delivered
    ok(['infrastructure', 'industry', 'port', 'special'].every((s) => { const r = DEV_BY_CODE.get(SLOT_CODE[s as keyof typeof SLOT_CODE])!; return r.unrest === -POLITICS.unrest.devReliefPerTier && r.unrestElsewhere === true; }) && ['fortification', 'airfield'].every((s) => !DEV_BY_CODE.get(SLOT_CODE[s as keyof typeof SLOT_CODE])!.unrestElsewhere), 'an economic slot calms by the figure province unrest already uses for a tier delivered (one number, counted once); the two military slots are counted by the table');
    // military developments are the exception: they give jobs and local trade but drain growth or add unrest
    const mil = live.filter((d) => ['SLOT-FORT', 'SLOT-AIR', 'BASE-ACADEMY', 'BASE-AIR', 'BASE-NAVAL', 'OS-AIR', 'OS-NAVAL', 'OS-GARRISON', 'MIL-03', 'MIL-04', 'MIL-05', 'MIL-06', 'MIL-07', 'MIL-08', 'MIL-09', 'MIL-10', 'MIL-11', 'TRN-06', 'NXT-07'].includes(d.code));
    ok(mil.length === 19 && mil.every((d) => d.jobs > 0 && (d.growth < 0 || d.unrest > 0)) && mil.filter((d) => d.growth < 0).length >= 6, 'every military row gives jobs and either drains growth or adds unrest');
    ok(['BASE-ACADEMY', 'BASE-AIR', 'BASE-NAVAL', 'OS-AIR', 'OS-NAVAL', 'OS-GARRISON'].every((c) => (DEV_BY_CODE.get(c)!.gdp ?? 0) > 0), 'every base brings local trade (soldiers spend, contractors work)');
    ok(DEV_BY_CODE.get('BASE-NAVAL')!.growth > 0 && DEV_BY_CODE.get('BASE-ACADEMY')!.growth < 0, 'a yard grows its harbour town and an army base drains it');
    // non-military developments help: growth, jobs and calm
    const civil = live.filter((d) => d.kind === 'building' && !mil.includes(d) && BUILDING_BY_CODE.get(d.code)!.group !== 'Resources');
    ok(civil.every((d) => d.jobs > 0) && civil.filter((d) => d.growth > 0).length >= civil.length * 0.75 && civil.filter((d) => d.unrest < 0).length >= civil.length * 0.5, `the ${civil.length} civil buildings all give jobs, ${civil.filter((d) => d.growth > 0).length} lift growth and ${civil.filter((d) => d.unrest < 0).length} calm the province (the rest are neutral, or a neighbour you would rather not have: a coal plant, a refinery)`);
    // time: the table's days are realistic, and the pace says what it does
    const yr = (c: string) => BUILDING_BY_CODE.get(c)!.days / 360;
    ok(yr('LIF-01') >= 0.5 && yr('LIF-01') <= 1.2 && yr('PWR-03') >= 0.6 && yr('PWR-03') <= 1.3 && yr('PWR-05') >= 4 && yr('PWR-05') <= 6 && yr('PWR-02') >= 5 && yr('PWR-02') <= 7, `a school takes ${yr('LIF-01').toFixed(1)} years, a solar farm ${yr('PWR-03').toFixed(1)}, a dam ${yr('PWR-05').toFixed(1)}, a nuclear unit ${yr('PWR-02').toFixed(1)} in the table`);
    ok(live.every((d) => d.kind === 'overseas' || turnsOf(d.code) >= 2) && DEV_SLOT_ORDER.every((s) => turnsOf(SLOT_CODE[s], topUnits(SLOT_CODE[s])) > turnsOf(SLOT_CODE[s], 1)) && turnsOf(BASE_CODE.ACADEMY, INSTALLATIONS.maxLevel) > turnsOf(BASE_CODE.ACADEMY, 1), 'every row takes at least two turns, and a higher tier or level takes longer');
    // stock
    ok(live.every((d) => (stockToBuild(d.code).METAL ?? 0) >= 1) && (stockToBuild('PWR-02').URANIUM ?? 0) > 0 && (stockToBuild('PWR-02').METAL ?? 0) > (stockToBuild('LIF-01').METAL ?? 0) * 20, 'every row takes materials to build, a nuclear unit takes uranium and far more of them than a school');
    ok((DEV_BY_CODE.get('PWR-01')!.run?.POWER ?? 0) > 0 && (DEV_BY_CODE.get('PWR-06')!.run?.POWER ?? 0) > 0 && (DEV_BY_CODE.get('MIL-06')!.run?.METAL ?? 0) > 0 && (DEV_BY_CODE.get('SLOT-FORT')!.run?.FOOD ?? 0) > 0, 'a coal plant and a refinery burn gas and coal, an ammunition factory burns materials, a fortification must be fed');
  });

  run('developments: no row is a free lunch, and every row pays back in the years its class says', () => {
    const bad: string[] = [];
    const rows: string[] = [];
    for (const d of live) {
      const pb = payback(d.code).years;
      const [lo, hi] = R.bands[d.pays];
      if (!(pb >= lo && pb <= hi)) bad.push(`${d.code} ${d.pays} pays back in ${pb.toFixed(1)} years (${lo}–${hi})`);
      const rich = payback(d.code, { pc: R.ref.rich }).years;
      if (rich < R.floor) bad.push(`${d.code} pays back in ${rich.toFixed(2)} years in a rich nation`);
      // a money row pays back about as fast in a poor nation as in a rich one: its return follows its cost
      if (d.kind === 'building' && d.pays === 'years' && !BUILDING_BY_CODE.get(d.code)!.atSea) {
        const poor = payback(d.code, { pc: 2500 }).years;
        if (!(poor <= pb * 2 && rich >= pb / 2)) bad.push(`${d.code} pays back in ${poor.toFixed(1)}, ${pb.toFixed(1)} and ${rich.toFixed(1)} years at $2,500, $12,000 and $50,000 a head`);
      }
      if (d.pays === 'service') {
        // paid in unrest, legitimacy, security, power, research, defence or guns: it must say what in, never in money alone
        const e = BUILDING_BY_CODE.get(d.code)?.eff ?? {};
        const says = d.unrest !== 0 || d.kind !== 'building' || !!(e.legitimacy || e.security || e.power || e.research || e.defence || e.living || e.pollution) || (BUILDING_BY_CODE.get(d.code)?.group === 'Resources');
        if (!says) bad.push(`${d.code} pays in nothing`);
      }
      rows.push(`${d.code} ${pb === Infinity ? 'never' : pb.toFixed(1)}`);
    }
    ok(bad.length === 0, bad.length ? bad.slice(0, 6).join('; ') : `all ${live.length} rows pay back inside their class (years ${R.bands.years}, decades ${R.bands.decades}, service ${R.bands.service[0]}+), none faster than ${R.floor} years in a rich nation, and a building pays back in about the same years in a poor nation as in a rich one`);
    console.log('PAYBACK', rows.join(' · '));
    const pb = (c: string) => payback(c).years;
    ok(pb('TRN-03') < pb('CIV-01') && pb('SOC-04') < pb('CIV-01') && pb('LIF-02') < pb('LIF-01') && payback('GOV-03').years >= 40 && payback('LIF-04').years === Infinity, 'a road, a skyline and a market pay back in years, a hospital and a school in decades, a police station and a place of worship not in money');
    // what a building returns follows what it cost, not how rich the people around it are
    ok(Math.abs(outputScale(R.ref.pc) - 1) < 1e-9 && outputScale(2500) > outputScale(12000) && outputScale(50000) < 1, 'the return on a price is read at the reference economy and scaled by the nation\'s price level over its income');
    // limit by demand: a second one of a kind where the first serves everyone adds nothing
    const one: Source[] = [{ code: 'LIF-02', units: 1, out: 1, age: 1 }];
    const two: Source[] = [...one, { code: 'LIF-02', units: 1, out: 1, age: 1 }];
    const g = (s: Source[], pop: number) => evaluate(s, pop, 0.5, 1e8);
    ok(Math.abs(g(two, 300_000).gdp - g(one, 300_000).gdp) < 1e-12 && g(two, 3_000_000).gdp > g(one, 3_000_000).gdp * 1.5 && g(two, 300_000).jobs <= g(one, 300_000).jobs * 1.0001, 'a second market in a town of 300,000 adds no output and no staff; in a province of three million it adds most of another');
    // scale: a hospital for two million moves a small province a lot and a big one little
    const hosp: Source[] = [{ code: 'CIV-01', units: 1, out: 1, age: 0.5 }];
    ok(Math.abs(g(hosp, 300_000).rows) > 8 * Math.abs(g(hosp, 20_000_000).rows) && Math.abs(g(hosp, 300_000).rows) <= Math.abs(DEV_BY_CODE.get('CIV-01')!.unrest) + 1e-9 && g(hosp, 20_000_000).rows > -0.3, `a hospital calms a province of 300,000 by ${g(hosp, 300_000).rows.toFixed(2)} points and one of twenty million by ${g(hosp, 20_000_000).rows.toFixed(2)}`);
  });

  run('developments: nothing runs away when the most is stacked in one province', () => {
    const bad: string[] = [];
    const nationDev = 0.5;
    const kitchen: Source[] = [];
    for (const d of live) {
      const src = stackedSources(d.code, 3);
      if (!BUILDING_BY_CODE.get(d.code)?.atSea) kitchen.push(...src);
      for (const pop of [50_000, 300_000, 3_000_000, 30_000_000]) {
        const e = evaluate(src, pop, nationDev, 5e7, outputScale(12000));
        const w = pop * workforceShare(nationDev);
        if (e.jobs > R.jobsCap * w + 1e-6) bad.push(`${d.code} jobs ${e.jobs.toFixed(0)} of ${w.toFixed(0)} workers in ${pop}`);
        if (Math.abs(e.unrest) > R.unrestMax + 1e-9) bad.push(`${d.code} unrest ${e.unrest.toFixed(1)}`);
        if (e.growth > R.growthMax + 1e-9 || e.growth < -R.growthDrain - 1e-9) bad.push(`${d.code} growth ${e.growth.toFixed(2)}`);
        if (e.gdp + e.level > R.shareMax + 1e-9 && !BUILDING_BY_CODE.get(d.code)?.atSea) bad.push(`${d.code} lifts output ${(100 * (e.gdp + e.level)).toFixed(0)}%`);
        if (e.migrants > R.pullMax * pop + 1e-6) bad.push(`${d.code} draws ${e.migrants.toFixed(0)} people into ${pop}`);
        if (e.filled > e.pool + 1e-6 || e.share < 0 || e.share > 1) bad.push(`${d.code} fills ${e.filled} of a pool of ${e.pool}`);
        // the province's own mood stays real: with the worst of the world (unrest 100) and the best of it (0) the result is inside 0..100
        const p = getP(landOf('IND')[0].id);
        for (const base of [0, 100]) {
          const u = provinceUnrest({ ...p, data: { ...p.data, population: pop } }, { nationDev: base === 0 ? 1 : 0, taxShare: 0.1, devUnrest: e.unrest, gameHours: 0 });
          if (!(u >= 0 && u <= 100)) bad.push(`${d.code} unrest ${u}`);
        }
      }
    }
    ok(bad.length === 0, bad.length ? bad.slice(0, 6).join('; ') : `the limit of every one of the ${live.length} rows, in provinces of 50,000 to 30 million people: jobs stay inside ${R.jobsCap * 100}% of the workforce, unrest inside ±${R.unrestMax}, growth inside +${R.growthMax}/−${R.growthDrain} points, output lift inside ${R.shareMax * 100}%, people drawn in inside ${R.pullMax * 100}%`);
    // all of them at once in one province
    for (const pop of [200_000, 2_000_000, 20_000_000]) {
      const e = evaluate(kitchen, pop, nationDev, 5e7, outputScale(12000));
      const trend = trendRateAt('BGD', 0) * 100 + e.growth;
      ok(e.jobs <= R.jobsCap * pop * workforceShare(nationDev) + 1e-6 && Math.abs(e.unrest) <= R.unrestMax + 1e-9 && trend <= R.growthBand.max && trend >= R.growthBand.min && e.gdp + e.level <= R.shareMax * 3 + 1e-9, `every development at its limit in one province of ${pop.toLocaleString('en')}: ${e.jobs.toFixed(0)} jobs, ${e.unrest.toFixed(1)} unrest, growth ${trend.toFixed(1)}%`);
    }
    // a growth lift lasts growthYears and the level holds; a base is a worse neighbour for every level past the first
    const lift = (age: number) => evaluate([{ code: 'CIV-02', units: 1, out: 1, age }], 5e6, 0.5, 5e7, 1);
    ok(lift(1).growth > 0 && lift(R.growthYears + 1).growth === 0 && lift(R.growthYears + 5).level === lift(R.growthYears + 1).level && lift(4).level > lift(1).level, 'a growth lift runs for its years and the level it built then holds');
    const lvl = (n: number) => evaluate([{ code: BASE_CODE.ACADEMY, units: n, out: 1, age: 0 }], 1e6, 0.5, 5e7).rows;
    ok(lvl(1) > 0 && lvl(2) > 2 * lvl(1) && lvl(5) > 5 * lvl(1) * 1.4, `an army base adds ${lvl(1).toFixed(1)} unrest at one level, ${lvl(2).toFixed(1)} at two and ${lvl(5).toFixed(1)} at five: past the first, each level is a worse neighbour`);
  });

  run('developments: what the player reads is in plain words, and the document is the table', () => {
    const bad: string[] = [];
    for (const d of live) {
      const text = [...effectLines(d.code), d.note ?? '', BUILDING_BY_CODE.get(d.code)?.says ?? ''].join(' | ');
      const m = text.match(COLUMN_WORDS);
      if (m) bad.push(`${d.code}: "${m[0]}"`);
      if (d.jobs > 0 && !effectLines(d.code).some((l) => /work|jobs|employ/i.test(l))) bad.push(`${d.code} does not say who it employs`);
    }
    ok(bad.length === 0, bad.length ? bad.slice(0, 6).join('; ') : 'no line a player reads names a column; every row says whom it gives work to');
    ok(effectLines('CIV-01').some((l) => /Calms the province/.test(l)) && effectLines('SOC-03').some((l) => /Stirs up/.test(l)) && effectLines('LIF-03').some((l) => /wears down/.test(l)) && effectLines('CIV-01').some((l) => /bombed or closed/.test(l)), 'a hospital says it calms and that it angers if bombed, a settlement that it stirs the province up, a stadium that its calm wears down');
    const doc = readFileSync('../docs/DEVELOPMENT_SPECS.md', 'utf8').replace(/\r\n/g, '\n');
    ok(doc === developmentSpecsMarkdown(), 'docs/DEVELOPMENT_SPECS.md is the table as it stands (node scripts/dev-specs.mjs rewrites it)');
    ok(/No row may|obeys/.test(doc) || /rules this table obeys/.test(doc), 'and it states the rules');
  });

  run('developments: jobs, unrest and growth move when a development opens, fade as the row says, and reverse when it is bombed, looted or closed', () => {
    freshCampaign('IND');
    useSimStore.setState({ treasury: 1e15 });
    const small = provinceFor('IND', 300_000, ['CIV-01']);
    const pop = getP(small).data.population;
    const d0 = provinceDev(small);
    ok(d0.jobs === 0 && d0.unrest === 0 && d0.growth === 0 && d0.crew === 0 && unrestAt(small) === bare(small), 'a province with nothing built has no development jobs, no development unrest, no development growth');
    // being built: a crew is at work and takes on the unemployed; nothing is open yet
    const b = build('CIV-01', small, 'IND');
    ok(b.ok === true, `a hospital can be started in a province of ${Math.round(pop / 1000)}k (${b.reason ?? 'ok'})`);
    clock(useSimStore.getState().gameHours + 24);
    const building = provinceDev(small);
    ok(building.crew > 0 && building.jobs === 0 && building.filled > 0 && building.hands < 0 && building.rows === 0, `while it is built a crew of ${Math.round(building.crew)} works on it and takes ${Math.round(building.filled)} people off the dole (${building.hands.toFixed(2)} unrest): the hospital itself calms nobody yet`);
    // open: ramp over, staffed for the people it serves, unrest and growth moved
    const site = useBuildingStore.getState().sites[small].find((s) => s.code === 'CIV-01')!;
    const open = site.doneAt + 90 * HOUR;
    clock(open);
    const d1 = provinceDev(small);
    const serves = Math.min(1, pop / 2e6);
    ok(Math.abs(d1.jobs - DEV_BY_CODE.get('CIV-01')!.jobs * serves) < 2 && d1.crew === 0 && d1.share > 0 && d1.share < 0.1, `open, it employs ${Math.round(d1.jobs)} people, staffed for the ${Math.round(serves * 100)}% of its capacity the province uses (${(d1.share * 100).toFixed(2)}% of the workforce)`);
    ok(d1.rows < -1.5 && bare(small) - unrestAt(small) >= 1, `its calm lands on its own province: ${d1.rows.toFixed(2)} from the hospital, ${d1.hands.toFixed(2)} from the jobs; unrest ${bare(small)} without it, ${unrestAt(small)} with`);
    ok(d1.growth > 0 && d1.growth <= DEV_BY_CODE.get('CIV-01')!.growth + 1e-9 && d1.rate > d1.trend, `growth is ${d1.growth.toFixed(3)} points a year above the nation's trend of ${d1.trend.toFixed(2)}%`);
    ok(effectsOf('IND').jobs >= d1.jobs - 1e-6 && effectsOf('IND').stability > 0, 'the nation\'s books say so too: jobs and calm are in its totals');
    ok(developmentIndex().provinces.has(small) && developmentIndex().provinces.size < 200 && !developmentIndex().provinces.has(landOf('IND').find((p) => p.id !== small && p.data.population > 1e6)!.id), 'the index lists the provinces that have a development and no others: the scan of the rest is a lookup that finds nothing');
    // bombed: the staff go home, the calm turns to anger, the lift in growth goes
    const before = { ...provinceDev(small) };
    useBuildingStore.setState((s) => ({ hurt: { ...s.hurt, [site.id]: { state: 'pillaged', since: open, cause: 'strike', cost: site.cost, days: site.days } } }));
    clock(open + 48);
    const d2 = provinceDev(small);
    ok(d2.jobs < before.jobs * 0.2 && d2.rows > 0 && d2.rows > before.rows + 1.5 && unrestAt(small) >= bare(small), `bombed, it keeps ${Math.round((100 * d2.jobs) / before.jobs)}% of its staff and the district turns angry: ${before.rows.toFixed(2)} became ${d2.rows.toFixed(2)}`);
    ok(d2.growth < before.growth * 0.2 + 1e-9 && effectsOf('IND').jobs < before.jobs, 'and its lift in growth, and its jobs in the nation\'s books, go with it');
    // repaired: the calm comes back
    ok(repair(site.id, 'IND').ok, 'it can be put right');
    clock(open + 24 * 500);
    const d3 = provinceDev(small);
    ok(Math.abs(d3.rows - before.rows) < 0.05 && d3.jobs > before.jobs * 0.99, `put right, the calm and the staff return (${d3.rows.toFixed(2)}, ${Math.round(d3.jobs)})`);
    // the people the jobs draw in: more jobs than there are people out of work
    const town = landOf('IND').filter((p) => p.data.population >= 20_000 && p.data.population <= 60_000)[0].id;
    const people0 = populationNow('IND');
    const mk = (i: number) => ({ id: `${town}:MIL-06#t${i}`, code: 'MIL-06', pid: town, nation: 'IND', since: 0, doneAt: 24, cost: 1, days: 1 });
    useBuildingStore.setState((s) => ({ sites: { ...s.sites, [town]: [...(s.sites[town] ?? []), mk(1), mk(2), mk(3)] } }));
    clock(open + 24 * 700);
    const dc = provinceDev(town);
    ok(dc.jobs > dc.pool && dc.migrants > 0 && dc.migrants <= R.pullMax * getP(town).data.population && populationNow('IND') >= people0 + dc.migrants * 0.99, `three ammunition factories' ${Math.round(dc.jobs)} jobs more than fill the ${Math.round(dc.pool)} out of work in a town of ${getP(town).data.population} and draw ${Math.round(dc.migrants)} people in; the nation counts them`);
  });

  run('developments: a calm fades as its row says, a grievance goes with the thing, and a state building calms the whole nation', () => {
    freshCampaign('IND');
    useSimStore.setState({ treasury: 1e15 });
    const small = provinceFor('IND', 600_000, ['LIF-03']);
    build('LIF-03', small, 'IND');
    const st = useBuildingStore.getState().sites[small].find((s) => s.code === 'LIF-03')!;
    const at = (years: number) => { clock(st.doneAt + years * 360 * HOUR); return provinceDev(small).rows; };
    const [fy, keeps] = DEV_BY_CODE.get('LIF-03')!.fade;
    const r0 = at(0.4), rMid = at(fy / 2), rEnd = at(fy + 1), rLate = at(fy + 6);
    ok(r0 < -1 && Math.abs(rMid) < Math.abs(r0) && Math.abs(rEnd) < Math.abs(rMid) && Math.abs(rEnd / r0 - keeps) < 0.1 && Math.abs(rLate - rEnd) < 1e-9, `a stadium's calm goes ${r0.toFixed(2)}, ${rMid.toFixed(2)}, ${rEnd.toFixed(2)} and holds there at ${(100 * keeps).toFixed(0)}% of itself after ${fy} years`);
    ok(Math.abs(fadeOf({ fade: [4, 0.5] }, 2) - 0.75) < 1e-9 && fadeOf({ fade: [0, 1] }, 50) === 1, 'the fade is linear to its share and never below it');
    // a grievance: a settlement thrown up by need stirs the province up, and goes when it is wrecked (it was never a calm, so no anger)
    const sp = provinceFor('IND', 400_000, ['SOC-03']);
    build('SOC-03', sp, 'IND');
    const inf = useBuildingStore.getState().sites[sp].find((s) => s.code === 'SOC-03')!;
    clock(inf.doneAt + 90 * HOUR);
    const stirred = provinceDev(sp).rows;
    ok(stirred > 0.5, `an informal settlement stirs its province up (${stirred.toFixed(2)})`);
    useBuildingStore.setState((s) => ({ hurt: { ...s.hurt, [inf.id]: { state: 'pillaged', since: inf.doneAt, cause: 'raid', cost: inf.cost, days: inf.days } } }));
    clock(inf.doneAt + 110 * HOUR);
    ok(provinceDev(sp).rows < stirred * 0.2 && provinceDev(sp).rows >= 0, `wrecked, the grievance is gone with it (${provinceDev(sp).rows.toFixed(2)})`);
    // a state building spreads over every province of the nation: a small nation feels all of a parliament
    freshCampaign('EST');
    useSimStore.setState({ treasury: 1e15 });
    const seat = provinceFor('EST', 400_000, ['GOV-01']);
    const far = landOf('EST').find((p) => p.id !== seat)!.id;
    const gap = bare(far) - unrestAt(far);
    ok(gap === 0, 'before it, nothing differs');
    build('GOV-01', seat, 'EST');
    const par = useBuildingStore.getState().sites[seat].find((s) => s.code === 'GOV-01')!;
    clock(par.doneAt + 90 * HOUR);
    ok(bare(far) - unrestAt(far) >= 1 && developmentIndex().provinces.get(far) === undefined && provinceDev(far).unrest < -1, `a parliament calms a province where nothing stands (${bare(far)} without it, ${unrestAt(far)} with)`);
    // ...and in a country of a billion people it is a drop (the scale rule)
    const big = evaluate([{ code: 'GOV-01', units: 1, out: 1, age: 0.5 }], 1e6, 0.5, 1.4e9);
    ok(Math.abs(big.nation) < 0.1 * Math.abs(evaluate([{ code: 'GOV-01', units: 1, out: 1, age: 0.5 }], 1e6, 0.5, 2e6).nation), 'but in a country of a billion people the same parliament is a tenth as much, or less');
  });

  run('developments: a slot tier, a base built in the campaign and an overseas post each do their own to jobs, growth and unrest; the ones a nation starts with do nothing', () => {
    freshCampaign('IND');
    const pid = landOf('IND').find((p) => p.data.population > 2e6)!.id;
    const pop = getP(pid).data.population;
    ok(provinceDev(pid).jobs === 0 && provinceDev(pid).crew === 0, 'the starting tiers and seeded bases are not sources: nothing is counted for them');
    const t = 24 * 2000;
    useSimStore.setState({ gameHours: t });
    // a slot tier delivered: jobs and growth by the row; calm is the long-standing term
    useEconomyStore.setState({ built: { [pid]: { industry: 1 } }, builtAt: { [pid]: { industry: [t - 24 * 360 * 2] } } });
    const s1 = provinceDev(pid);
    const row = DEV_BY_CODE.get(SLOT_CODES[1])!;
    ok(Math.abs(s1.jobs - row.jobs * sizeScale(pop)) < 1 && s1.growth > 0 && s1.growth <= row.growth + 1e-9, `an industry tier gives ${Math.round(s1.jobs)} jobs and ${s1.growth.toFixed(2)} points of growth in a province of ${(pop / 1e6).toFixed(1)}M`);
    // the calm of a tier delivered is counted once: by the long-standing term in the unrest model (2 points a tier), not again by the table
    const withTier = unrestAt(pid);
    useEconomyStore.setState({ built: {}, builtAt: {} });
    const withoutTier = unrestAt(pid);
    useEconomyStore.setState({ built: { [pid]: { industry: 1 } }, builtAt: { [pid]: { industry: [t - 24 * 360 * 2] } } });
    ok(s1.rows === 0 && Math.abs(withTier - withoutTier + POLITICS.unrest.devReliefPerTier) <= 1, `a delivered tier takes ${withoutTier - withTier} points off the province's unrest (the model's own ${POLITICS.unrest.devReliefPerTier}), and the table adds nothing on top (${s1.rows})`);
    // ...and a tier that war has knocked out calms nobody and gives no work: the unrest term follows the hurt output
    const u1 = unrestAt(pid);
    useBuildingStore.setState((s) => ({ hurt: { ...s.hurt, [`${pid}:Industry`]: { state: 'pillaged', since: t, cause: 'strike', cost: 1e9, days: 100 } } }));
    publish(t);
    const u2 = unrestAt(pid);
    ok(provinceDev(pid).jobs < s1.jobs * 0.2 && u2 > u1, `bombed, the tier gives ${Math.round(provinceDev(pid).jobs)} jobs and no calm: unrest ${u1} to ${u2}`);
    useBuildingStore.setState({ hurt: {} });
    useEconomyStore.setState({ built: {}, builtAt: {} });
    // a base built in the campaign
    const inst = useUnitStore.getState().installations.find((i) => i.nation === 'IND' && i.kind === 'ACADEMY')!;
    const bp = inst.province;
    const bpop = getP(bp).data.population;
    const dBase0 = provinceDev(bp);
    useUnitStore.setState((s) => ({ installations: s.installations.map((i) => (i.id === inst.id ? { ...i, level: inst.level + 2, added: 2, since: t - 24 * 360, paid: 1e9 } : i)) }));
    const dBase = provinceDev(bp);
    const academy = DEV_BY_CODE.get(BASE_CODE.ACADEMY)!;
    ok(dBase.jobs >= academy.jobs * 2 - 1 && dBase.rows > dBase0.rows + 0.8 && dBase.growth < 0 && dBase.gdp > 0, `two army base levels give ${Math.round(dBase.jobs)} jobs and local trade (${(dBase.gdp * 100).toFixed(2)}% of output) but add ${(dBase.rows - dBase0.rows).toFixed(2)} unrest and drain growth ${dBase.growth.toFixed(2)} in a province of ${(bpop / 1e6).toFixed(1)}M`);
    useUnitStore.setState((s) => ({ installations: s.installations.map((i) => (i.id === inst.id ? { ...i, level: inst.level, added: undefined, since: undefined, paid: undefined } : i)) }));
    const dClosed = provinceDev(bp);
    ok(dClosed.jobs === 0 && dClosed.rows === dBase0.rows, `a base that is closed takes its jobs and its grievance with it (${dClosed.jobs} jobs, ${dClosed.rows.toFixed(2)} unrest)`);
    // an overseas post: the host feels it
    const host = 'DEU';
    const cap = landOf(host).sort((a, b) => b.data.population - a.data.population)[0];
    const hu0 = provinceDev(cap.id);
    useOverseasStore.setState((s) => ({ bases: [...s.bases, { id: 'B:IND>DEU:AIR', owner: 'IND', host, province: cap.id, kind: 'AIR', tier: 2, since: t }] }));
    const hu1 = provinceDev(cap.id);
    ok(hu1.jobs > 0 && hu1.rows > hu0.rows && hu1.gdp > 0, `a foreign air base of two tiers gives ${Math.round(hu1.jobs)} jobs and trade in the host's capital province and adds ${(hu1.rows - hu0.rows).toFixed(2)} unrest there`);
    useOverseasStore.setState((s) => ({ bases: s.bases.filter((b) => b.id !== 'B:IND>DEU:AIR') }));
    ok(provinceDev(cap.id).jobs === 0, 'and ordered closed it takes them away');
    // the seeded postings are not sources
    useOverseasStore.setState((s) => ({ bases: [...s.bases, { id: 'B:USA>DEU:AIR', owner: 'USA', host, province: cap.id, kind: 'AIR', tier: 3, since: 0, seed: true }] }));
    ok(provinceDev(cap.id).jobs === 0, 'a posting the world opened with counts for nothing: it is already in the host\'s figures');
    useOverseasStore.setState((s) => ({ bases: s.bases.filter((b) => b.id !== 'B:USA>DEU:AIR') }));
    useSimStore.setState({ gameHours: 0 });
  });

  run('developments: a development costs stock to build and burns it to run, and a nation short of materials is refused with the reason', () => {
    freshCampaign('IND');
    useSimStore.setState({ treasury: 1e15 });
    const pid = provinceFor('IND', 400_000, ['CIV-01', 'PWR-01']);
    const need = stockToBuild('CIV-01');
    const m0 = stockOf('IND', 'METAL');
    useStockpiles.setState((s) => ({ stock: { ...s.stock, IND: { ...s.stock.IND, METAL: 0 } }, rev: s.rev + 1 }));
    const refused = build('CIV-01', pid, 'IND');
    const opt = buildOptions(pid, 'IND').find((o) => o.code === 'CIV-01')!;
    ok(!refused.ok && /materials/.test(refused.reason ?? '') && !opt.ok && /materials/.test(opt.reason ?? ''), `with no materials a hospital is refused, in the build menu too: "${refused.reason}"`);
    useStockpiles.setState((s) => ({ stock: { ...s.stock, IND: { ...s.stock.IND, METAL: m0 } }, rev: s.rev + 1 }));
    const before = stockOf('IND', 'METAL');
    const b = build('CIV-01', pid, 'IND');
    ok(b.ok && Math.abs(before - stockOf('IND', 'METAL') - priceOfBuild('CIV-01', pid)!.bag.METAL!) < 1e-6 && Math.abs(priceOfBuild('CIV-01', pid)!.whole.METAL! - need.METAL!) < 1e-6, `built, it takes the first turn of its ${need.METAL} materials out of the depot (${before.toFixed(0)} to ${stockOf('IND', 'METAL').toFixed(0)})`);
    // uranium: a nation with none cannot raise a reactor
    useStockpiles.setState((s) => ({ stock: { ...s.stock, IND: { ...s.stock.IND, URANIUM: 0 } }, rev: s.rev + 1 }));
    const rp = provinceFor('IND', 3_000_000, ['PWR-02'].filter(() => false));
    const nuke = buildOptions(landOf('IND').filter((p) => p.data.population > 1e6).map((p) => p.id).find((id) => { const o = buildOptions(id, 'IND').find((q) => q.code === 'PWR-02'); return !!o && /uranium|materials/.test(o.reason ?? ''); }) ?? rp, 'IND').find((o) => o.code === 'PWR-02')!;
    ok(!nuke.ok && /uranium/.test(nuke.reason ?? ''), `a reactor needs uranium: "${nuke.reason}"`);
    // running: a finished coal plant burns gas and coal, a turn
    useStockpiles.setState((s) => ({ rev: s.rev + 1 }));
    const k = STOCK_AT.POWER;
    const extra0 = flowsNow().get('IND')!.extra[k];
    ok(build('PWR-01', pid, 'IND').ok, 'a coal plant can be started');
    const c = useBuildingStore.getState().sites[pid].find((s) => s.code === 'PWR-01')!;
    clock(c.doneAt + 90 * HOUR);
    useStockpiles.setState((s) => ({ rev: s.rev + 1 }));
    // its Energy goes with the Power that is used of it: five more wind farms' worth of need stands behind it here (scripts/check/gridChecks counts the grid)
    const g = gridOf('IND'), burn = g.from.fuel * GRID.burn['PWR-01'], grew = flowsNow().get('IND')!.extra[k] - extra0;
    ok(g.from.fuel >= 1 && (developmentBurn().get('IND')?.[k] ?? 0) < 1e-6 && grew <= burn + 1, `a coal plant gives ${g.from.fuel} GW and burns at most ${burn.toFixed(0)} Energy a turn (${grew.toFixed(2)} more used now: Power nobody needs burns nothing)`);
    useBuildingStore.setState((s) => ({ hurt: { ...s.hurt, [c.id]: { state: 'pillaged', since: c.doneAt, cause: 'strike', cost: c.cost, days: c.days } } }));
    clock(c.doneAt + 110 * HOUR); gridWork.again();
    ok(gridOf('IND').from.fuel < 0.5, `a coal plant that has been bombed gives ${gridOf('IND').from.fuel} GW`);
  });

  run('developments: the world\'s books at year zero are the same with the table as without it, and three years later they are close', () => {
    freshCampaign('IND');
    // soldiers calm the place they stand in since 2026-12-27 (spec 5): the table is measured without them, as when these books were taken
    const units = useUnitStore.getState().units; useUnitStore.setState((s) => ({ units: [], rev: s.rev + 1 })); const quiet = worldTotals().unrest; useUnitStore.setState((s) => ({ units, rev: s.rev + 1 }));
    const y0 = { ...worldTotals(), unrest: quiet };
    const near = (a: number, b: number, tol: number) => Math.abs(a / b - 1) <= tol;
    const tol = R.calibration;
    ok(near(y0.gdp, BEFORE.y0.gdp, tol) && near(y0.revenue, BEFORE.y0.revenue, tol) && near(y0.tax, BEFORE.y0.tax, tol) && near(y0.people, BEFORE.y0.people, tol) && Math.abs(y0.growth - BEFORE.y0.growth) < 0.0005 && Math.abs(y0.unrest - BEFORE.y0.unrest) < 0.5 && y0.insurgent === BEFORE.y0.insurgent, `year zero: output $${(y0.gdp / 1e12).toFixed(2)}T (was ${(BEFORE.y0.gdp / 1e12).toFixed(2)}), tax $${(y0.tax / 1e12).toFixed(2)}T (was ${(BEFORE.y0.tax / 1e12).toFixed(2)}), growth ${(y0.growth * 100).toFixed(2)}% (was ${(BEFORE.y0.growth * 100).toFixed(2)}), people ${(y0.people / 1e9).toFixed(3)}B (was ${(BEFORE.y0.people / 1e9).toFixed(3)}), unrest ${y0.unrest.toFixed(2)} (was ${BEFORE.y0.unrest.toFixed(2)}), insurgent provinces ${y0.insurgent} (was ${BEFORE.y0.insurgent})`);
    console.log('TOTALS y0', JSON.stringify(y0));
    playCampaign(3);
    const y3 = worldTotals();
    console.log('TOTALS y3', JSON.stringify(y3));
    ok(near(y3.gdp, BEFORE.y3.gdp, 0.05) && near(y3.revenue, BEFORE.y3.revenue, 0.05) && near(y3.people, BEFORE.y3.people, 0.02) && Math.abs(y3.peace! - BEFORE.y3.unrest) < 3, `three years on: output $${(y3.gdp / 1e12).toFixed(2)}T (was ${(BEFORE.y3.gdp / 1e12).toFixed(2)}), tax $${(y3.tax / 1e12).toFixed(2)}T (was ${(BEFORE.y3.tax / 1e12).toFixed(2)}), unrest where there is no war ${y3.peace!.toFixed(2)} (the whole world ${y3.unrest.toFixed(2)}; was ${BEFORE.y3.unrest.toFixed(2)}), insurgent provinces ${y3.insurgent} (was ${BEFORE.y3.insurgent})`);
    // the day's cost: only the provinces with a development are ever listed, and the scan over every province is one lookup each
    const idx = developmentIndex();
    ok(idx.provinces.size < 800, `after three years the index lists ${idx.provinces.size} provinces, not the ${BEFORE.y0.provinces} on the map`);
    const t0 = performance.now();
    const pol = usePoliticsStore.getState();
    let n = 0;
    for (const p of useWorldStore.getState().provinces.values()) if (!p.isSea && p.nationId) { pol.unrestOf(p); n++; }
    const ms = performance.now() - t0;
    console.log('INDEX', idx.provinces.size, 'developed provinces;', n, 'provinces asked in', ms.toFixed(1), 'ms');
    ok(ms < 2500, `asking the mood of every province (${n}) costs ${ms.toFixed(0)}ms, the index one lookup each`);
  });

  /* -- E2: one pace, slots on the money footing of buildings, the special economic zone's tax ---------------------------------------- */
  run('developments: E2 one build pace for buildings, slots and bases; a slot returns money by what it cost; a special economic zone lifts the tax', () => {
    freshCampaign('IND');
    const p = landOf('IND').sort((a, b) => b.data.population - a.data.population)[0];
    // 1. the pace: a tier takes BUILD_PACE of its table days, in whole turns, two at least (a base is built as a slot, so it follows)
    for (const id of DEV_SLOT_ORDER) {
      const def = DEV_SLOTS[id];
      const table = slotTableDays(p, id, 1), days = buildTimeDays(p, id, 1);
      ok(days % 7 === 0 && days === Math.max(14, Math.ceil((table * BUILD_PACE) / 7) * 7) && days < table, `${def.name}: a tier takes ${days / 7} turns of the table's ${Math.round(table / 7)} at the one pace`);
    }
    ok(turnsOf('SLOT-IND', 1) < Math.ceil(DEV_SLOTS.industry.buildDays / 7) * 0.6, 'the dictionary reads the same pace for a slot');
    // 2. the footing: a slot pays back inside its class (years) in a poor nation and a rich one as at the reference economy; before E2 a poor nation's slot returned a tenth of its price
    for (const code of ['SLOT-INF', 'SLOT-IND', 'SLOT-SEZ']) {
      const ref = payback(code, { pc: R.ref.pc }).years, poor = payback(code, { pc: 2500 }).years, rich = payback(code, { pc: 50000 }).years;
      const [lo, hi] = R.bands.years;
      ok(Number.isFinite(ref) && [ref, poor, rich].every((y) => y >= lo && y <= hi), `${code} pays back in ${ref.toFixed(1)} years at the reference economy, ${poor.toFixed(1)} in a poor one and ${rich.toFixed(1)} in a rich one`);
    }
    // 3. the zone's tax is treasury money, on top of the tax on the output it adds
    const pid = p.id;
    useEconomyStore.setState({ built: {}, builtAt: {} }); useEconomyStore.getState().recompute();
    const a = useEconomyStore.getState().ledger!;
    useEconomyStore.setState({ built: { [pid]: { special: 1 } }, builtAt: { [pid]: { special: [-1e9] } } }); useEconomyStore.getState().recompute();
    const b = useEconomyStore.getState().ledger!;
    const rate = a.revenue.tax / a.gdp;
    ok(b.gdp > a.gdp && b.revenue.tax - a.revenue.tax > rate * (b.gdp - a.gdp) * 1.001, `one zone tier adds $${((b.revenue.tax - a.revenue.tax) / 1e6).toFixed(0)}M of tax, more than the $${(rate * (b.gdp - a.gdp) / 1e6).toFixed(0)}M its output alone is taxed`);
    useEconomyStore.setState({ built: {}, builtAt: {} }); useEconomyStore.getState().recompute();
  });

}
