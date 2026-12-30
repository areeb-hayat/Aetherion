/** Factories that work out what they will build, and units that need a home (owner, 2026-12-24; docs/SPEC_LIVING_MAP.md). Registered from run.ts. */
import { ARMS_BRANCH } from '@/config/research';
import { useFactory } from '@/store/factoryOpen';
import { stepBack } from '@/store/basePanel';
import { DESIGNS, PLANTS, STUDIED_AT } from '@/config/armsDictionary';
import { MODELS } from '@/config/models';
import { bestAgainst, PURPOSE, purposeOf } from '@/config/purpose';
import { TECHS } from '@/config/research';
import { STOCK_IDS, TURN_DAYS } from '@/config/stockpiles';
import { isRetired, SPEC_BY_CODE } from '@/config/unitSpecs';
import { domainOfType } from '@/sim/units';
import { bombFactories, stationsOf } from '@/store/atom';
import { useBuildingStore } from '@/store/buildings';
import { useNuclearStore } from '@/store/nuclearStore';
import { addMade, lineOf, madeOf, mayMake, plantBurn, plantsOf, plantView, orderMade, setDesign, setStudy, startMaking, studyBill, studyInFactory, tickPlants, usePlants, workedOn } from '@/store/plants';
import { aiRecruitMonth, landPlaces } from '@/store/recruit';
import { knows, startResearch, techTree } from '@/store/research';
import { noPlace, placeBest } from '@/store/placing';
import { useSimStore } from '@/store/simStore';
import { tickStockpiles, useStockpiles } from '@/store/stockpiles';
import { useUnitStore } from '@/store/unitStore';

type Tools = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };
const WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|\bdays?\b|\b[A-Z]{2,4}-\d\d\b/;

export function studyChecks({ run, ok, freshCampaign }: Tools) {
  const T = TURN_DAYS * 24, hours = () => useSimStore.getState().gameHours, cash = () => useSimStore.getState().treasury, U = () => useUnitStore.getState();
  const fill = (n: string) => useStockpiles.setState((s) => ({ stock: { ...s.stock, [n]: Object.fromEntries(STOCK_IDS.map((id) => [id, 5000])) }, rev: s.rev + 1 }));
  const start = (n = 'IND') => { freshCampaign(n); useSimStore.setState({ gameHours: T + 1, treasury: 2e12 }); tickStockpiles(T + 1); U().ensureOrbat(n); fill(n); };
  const work = (turns: number, n = 'IND') => { for (let i = 0; i < turns; i++) { useSimStore.setState({ gameHours: hours() + T }); fill(n); tickPlants(); } };
  const jets = () => plantsOf('IND').filter((s) => s.code === PLANTS.AIRCRAFT.code);

  run('study: every weapon has a factory that works it out, and a national programme cannot', () => {
    const arms = TECHS.filter((t) => ARMS_BRANCH.has(t.branch) && !['drones', 'directedEnergy', 'paratroops', 'specialForces'].includes(t.id));
    ok(arms.every((t) => STUDIED_AT[t.id]), `all ${arms.length} are worked out in a factory (${arms.filter((t) => !STUDIED_AT[t.id]).map((t) => t.name).join(', ') || 'none left out'})`);
    ok(Object.values(DESIGNS).every((d) => !d.tech || !STUDIED_AT[d.tech] || TECHS.some((t) => t.id === d.tech)), 'and every design points at one that exists');
    start();
    const x = techTree('IND').find((t) => t.at && t.state !== 'known')!, r = startResearch(x.id, 'IND');
    ok(!r.ok && /factory|works|shipyard/.test(r.reason ?? ''), `${x.name}: ${r.reason}`);
  });

  run('study: one factory works on it while another goes on making, and what it learns all of them know', () => {
    start();
    const [a, b] = jets(); ok(!!a && !!b, 'India has two aircraft factories');
    const tech = 'stealthFighter', jet = 'AIR-03', old = 'AIR-02';
    // what the project asks for: a factory of the third level and pilots who have flown
    usePlants.setState((s) => ({ lines: { ...s.lines, [a.id]: { ...lineOf(a.id), level: 3 } } })); useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.nation === 'IND' && domainOfType(u.type) === 'air' ? { ...u, record: { ...u.record, exercises: 3 } } : u)) }));
    ok(!knows('IND', tech) && !mayMake('IND', jet) && !setDesign(a.id, jet).ok, 'the stealth fighter cannot be made yet');
    setDesign(b.id, old); orderMade(b.id, 5000); work(PLANTS.AIRCRAFT.tool.turns + 1); addMade('IND', old, -madeOf('IND', old));
    ok(setStudy(a.id, tech).ok, 'one factory is set to it');
    const v = plantView(a.id)!, m0 = cash();
    ok(!!v.study && v.study.left >= 6 && v.study.cost > 50e6 && v.study.uses.length > 0 && v.perTurn === 0, `it says ${v.study?.left} turns, $${Math.round((v.study?.cost ?? 0) / 1e6)}M a turn, and makes nothing`);
    ok((plantBurn().get('IND')?.some((n) => n > 0)) ?? false, 'the prototypes take goods');
    work(3); ok(lineOf(b.id).part >= 1 && workedOn('IND', tech) > 2.9 && cash() < m0 - 3 * v.study!.cost * 0.9, `meanwhile the other got ${lineOf(b.id).part.toFixed(0)} of a squadron done`);
    setStudy(a.id, null); const had = workedOn('IND', tech); work(2); ok(workedOn('IND', tech) === had, 'stopped, the work done so far is kept');
    setStudy(a.id, tech); setStudy(b.id, tech); const w0 = workedOn('IND', tech); work(1); ok(Math.abs(workedOn('IND', tech) - w0 - 2 * studyBill(tech, 'IND').pace) < 0.05, 'two at it are twice as fast');
    work(Math.ceil(v.study!.left / 2) + 1);
    ok(knows('IND', tech) && !lineOf(a.id).study && !lineOf(b.id).study, 'then it is known and both are free again');
    ok(setDesign(a.id, jet).ok && setDesign(b.id, jet).ok, 'and both may make it');
    ok(!setStudy(a.id, 'battleTanks').ok && !setStudy(a.id, tech).ok, 'it works on nothing of another kind, and on nothing twice');
    const far = plantView(a.id)!.studies.filter((s) => s.why); ok([...plantView(a.id)!.studies].every((s) => !WORDS.test(`${s.name} ${s.why ?? ''} ${s.says}`)), `what it cannot start says why (${far[0]?.name}: ${far[0]?.why})`);
    useBuildingStore.setState((s) => ({ sites: Object.fromEntries(Object.entries(s.sites).map(([p, l]) => [p, l.filter((q) => q.nation !== 'IND' || q.code !== PLANTS.VEHICLE.code)])) }));
    const none = studyInFactory('newTanks', 'IND'); ok(!none.ok && /first/.test(none.reason ?? ''), `without such a factory: ${none.reason}`);
  });

  run('homes: finished units wait as long as we like; with no base for them, the button builds one', () => {
    start();
    const [a] = jets(), jet = 'AIR-02', air = U().installations;
    startMaking(a.id, jet, null); work(20); ok(madeOf('IND', jet) === 18, 'a squadron is ready');
    useUnitStore.setState({ installations: air.filter((i) => !(i.nation === 'IND' && i.kind === 'AIR_BASE')) }); work(18);
    ok(madeOf('IND', jet) === 36 && plantView(a.id)!.waiting === 2, 'without a base the factory still goes on: both wait in store');
    const none = noPlace(jet)!; ok(!!none && /full/.test(none.says) && none.build?.label === 'Build an air base' && !placeBest(jet).ok, `${none?.says}: ${none?.build?.label}`); for (let i = 0; i < 20 && stepBack(); i++); useFactory.setState({ ready: true }); ok(stepBack() && !useFactory.getState().ready && !stepBack(), 'Escape puts what is ready away, and only then comes the menu');
    useUnitStore.setState({ installations: air }); const before = U().units.length;
    ok(noPlace(jet) === null && placeBest(jet).ok && U().units.length === before + 1 && madeOf('IND', jet) === 18, 'with bases again one of them moves in');
  });

  run('homes: army bases hold only so many brigades, for the others as well', () => {
    start('PAK'); const p = landPlaces('PAK'); ok(p.all > 0 && p.used <= p.all, `Pakistan: ${p.used} of ${p.all} places used`);
    for (const n of ['IRN', 'TUR', 'EGY']) {
      U().ensureOrbat(n); const cut = landPlaces(n);
      let left = cut.used; const levels = U().installations.map((i) => { if (i.nation !== n || i.kind !== 'ACADEMY') return i; const l = Math.max(0, Math.min(i.level, Math.floor(left / 10))); left -= l * 10; return { ...i, level: l }; }).filter((i) => i.level > 0);
      useUnitStore.setState({ installations: levels });
      const had = landPlaces(n).used, all = landPlaces(n).all; aiRecruitMonth(hours(), 'PAK'); const now = landPlaces(n);
      ok(now.used <= Math.max(had, now.all), `${n}: ${now.used} brigades, ${now.all} places (were ${had} of ${all})`);
    }
  });

  run('homes: every unit says what it is for, and what it is best against is what it really does', () => {
    const live = MODELS.filter((m) => !isRetired(m.code) && SPEC_BY_CODE.has(m.code));
    ok(live.every((m) => PURPOSE[m.code]), `all ${live.length} have a purpose (${live.filter((m) => !PURPOSE[m.code]).map((m) => m.name).join(', ') || 'none missing'})`);
    ok(Object.keys(DESIGNS).every((d) => PURPOSE[d] || domainOfType(MODELS.find((m) => m.code === d)?.type ?? 'INFANTRY') === 'land' && PURPOSE[d] !== undefined), 'and so has everything a factory makes');
    ok(live.every((m) => purposeOf(m.code).length <= 130 && !WORDS.test(purposeOf(m.code))), 'in one plain line');
    ok(new Set(live.map((m) => PURPOSE[m.code])).size === live.length, 'no two the same');
    ok(bestAgainst('HEL-01').join() === 'tanks' && bestAgainst('AIR-02').join() === 'aircraft' && bestAgainst('BMB-02').join() === 'buildings', 'a helicopter hunts tanks, a fighter aircraft, a bomber buildings');
  });

  run('nuclear: the others need the same places, and build a power station when they have none', () => {
    freshCampaign('BRA');
    ok(stationsOf('IRN').length === 1 && stationsOf('FRA').length === 3 && stationsOf('SYR').length === 0, 'Iran and France have nuclear power stations at the start, Syria none');
    const n = () => useNuclearStore.getState(), run1 = (from: number, days: number) => { for (let d = 1; d <= days; d++) { useSimStore.setState({ gameHours: from + d * 24 }); n().tickNuclear(from + d * 24); } };
    useNuclearStore.setState({ programmes: { SYR: { nation: 'SYR', stage: 1, progress: 0.2, began: { 1: 0 }, warheads: 0 }, IRN: { nation: 'IRN', stage: 3, progress: 0.2, began: { 1: -9000, 2: -6000, 3: 0 }, warheads: 0 } } });
    run1(0, 40);
    ok(n().programmes.SYR.progress === 0.2, 'without one the work stands still');
    ok(bombFactories('IRN').length === 1 && n().programmes.IRN.progress > 0.2 && plantView(bombFactories('IRN')[0].id)!.perTurn === 0, 'Iran sets a missile factory to it, which makes no missiles');
    const s = stationsOf('IRN')[0]; useNuclearStore.setState({ programmes: { IRN: { nation: 'IRN', stage: 1, progress: 0.5, began: { 1: 0 }, warheads: 0 } } });
    useBuildingStore.setState((b) => ({ hurt: { ...b.hurt, [s.id]: { until: 1e9 } as never } })); run1(40 * 24, 20);
    ok(n().programmes.IRN.progress === 0.5, 'a station that was hit works on nothing');
    void usePlants;
  });
}
