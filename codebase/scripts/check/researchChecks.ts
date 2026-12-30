/** Research (docs/SPEC_DOMINATION.md 10): demands, places, goods and Computing every turn, theft, captured machines, the academy. */
import { isNuclearTech } from '@/config/nuclear';
import { BRANCHES, PACE, PLACES, PROJECTS, SPOILS, TECHS } from '@/config/research';
import { DESIGNS, STUDIED_AT } from '@/config/armsDictionary';
import { STOCK_IDS } from '@/config/stockpiles';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { useBuildingStore } from '@/store/buildings';
import { dutyOf } from '@/store/buildingWork';
import { formingUnit, modelWhyNot } from '@/store/recruit';
import { modelByCode } from '@/config/models';
import { CLOCK, experienceOf } from '@/sim/units';
import { advance, askedOf, baseTurns, computingOf, goingOn, knows, labTurns, fameFor, foundOut, knewAtStart, labBill, nameFor, placesOf, wayTo, startResearch, stopResearch, takeApart, techTree, tickResearch, useResearchStore } from '@/store/research';
import { useSimStore } from '@/store/simStore';
import { useStockpiles } from '@/store/stockpiles';
import { useUnitStore } from '@/store/unitStore';
import { provincesOf } from '@/store/worldStore';
import { mayMake, workedOn } from '@/store/plants';
import { MODELS } from '@/config/models';
import { isRetired } from '@/config/unitSpecs';
import { gainPrestige, losePrestige, prestigeOf } from '@/store/prestige';
import { nextBills } from '@/store/works';
import { useWorldStore } from '@/store/worldStore';
import { ResearchPage } from '@/features/pages/ResearchPage';
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';

/** It has all that goes before these, as if it had found it out. */
export const learnWay = (n: string, ...ids: string[]): void => { const all = new Set(ids.flatMap((id) => [...deep(id)].filter((x) => x !== id))); useResearchStore.setState((s) => ({ done: { ...s.done, [n]: [...new Set([...(s.done[n] ?? []), ...all])] } })); };
const deep = (id: string, out = new Set<string>()): Set<string> => { if (!out.has(id)) { out.add(id); for (const n of TECHS.find((x) => x.id === id)!.needs) deep(n, out); } return out; };
const buildable = (n: string, code: string): boolean => { const t = BUILDING_BY_CODE.get(code)!.tech; return !t || knows(n, t); };

type Tools = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };

/** Everything in plenty. */
export const addStock = (n: string, v = 5000): void => useStockpiles.setState((s) => ({ stock: { ...s.stock, [n]: Object.fromEntries(STOCK_IDS.map((id) => [id, v])) }, rev: s.rev + 1 }));
let seq = 0;
export const put = (n: string, code: string, k = 1) => { for (let i = 0; i < k; i++) { const pid = provincesOf(n)[i % provincesOf(n).length], d = BUILDING_BY_CODE.get(code)!; useBuildingStore.setState((s) => ({ sites: { ...s.sites, [pid]: [...(s.sites[pid] ?? []), { id: `${pid}:${code}#r${++seq}`, code, pid, nation: n, since: 0, doneAt: 0, cost: d.cost, days: d.days }] } })); } };
const clear = (n: string, code: string) => useBuildingStore.setState((s) => ({ sites: Object.fromEntries(Object.entries(s.sites).map(([p, l]) => [p, l.filter((x) => x.nation !== n || x.code !== code)])) }));

export function researchChecks({ run, ok, freshCampaign }: Tools) {
  const W = 168, hours = () => useSimStore.getState().gameHours;
  const start = (n = 'IND') => { freshCampaign(n); useUnitStore.getState().ensureOrbat(n); useSimStore.setState({ gameHours: W, treasury: 2e12 }); addStock(n); };
  const turn = (k = 1, fill: string | null = 'IND') => { for (let i = 0; i < k; i++) { useSimStore.setState({ gameHours: hours() + W }); if (fill) addStock(fill); tickResearch(hours()); } };

  run('projects: the base technologies and nine branches, ten to forty turns, and each one opens something or helps', () => {
    ok(BRANCHES.every((b) => TECHS.some((t) => t.branch === b)), `${TECHS.length} projects in ${BRANCHES.length} branches`);
    ok(TECHS.every((t) => baseTurns(t) >= PACE.turns[0] && baseTurns(t) <= PACE.turns[1]), 'none is quicker than ten turns or slower than forty in a middling country');
    const idle = TECHS.filter((t) => !isNuclearTech(t.id) && !t.unlocks.length && !t.perk && !TECHS.some((x) => x.needs.includes(t.id)) && !Object.values(DESIGNS).some((d) => d.tech === t.id));
    ok(!idle.length, `none is there for nothing (${idle.map((t) => t.id).join() || 'all serve'})`);
    ok(Object.entries(PROJECTS).every(([id, p]) => (p.demands ?? []).every((d) => (!d.plant || !!STUDIED_AT[id]) && (d.built ?? []).every((c) => BUILDING_BY_CODE.has(c)))), 'and what they ask for exists');
    start(); const t = techTree('IND').find((x) => x.id === 'stealthFighter')!;
    ok(t.state === 'locked' && !!t.why && !/undefined|MIL-|CIV-/.test(t.why), `the stealth fighter: ${t.why}`);
    ok(askedOf('IND', 'stealthFighter').length === 3, askedOf('IND', 'stealthFighter').map((a) => `${a.says} ${a.have}/${a.need}`).join(', '));
  });

  run('projects: any number at once; beyond what the universities carry all of them go slower; laid aside, nothing is lost', () => {
    start(); clear('IND', 'CIV-02'); ok(placesOf('IND').all === PLACES.least, 'two at full speed without a university'); put('IND', 'CIV-02', 4); ok(placesOf('IND').all === PLACES.least + 2, 'four with four');
    const free = techTree('IND').filter((x) => x.state === 'available' && !x.at).slice(0, 8); ok(free.length === 8, free.map((x) => x.name).join(', ')); const x = free[0]; ok(startResearch(x.id, 'IND').ok, x.name); turn(1); const alone = goingOn('IND', x.id)!.points;
    for (const y of free.slice(1)) ok(startResearch(y.id, 'IND').ok, `and ${y.name}`); ok(placesOf('IND').pace === 0.5, 'eight go at half speed'); turn(1); ok(Math.abs(goingOn('IND', x.id)!.points - alone * 1.5) < 0.1, `and do half the work: ${alone}, then ${goingOn('IND', x.id)!.points} ${goingOn('IND', x.id)!.waits ?? ''}`); const had = goingOn('IND', x.id)!.points;
    ok(stopResearch(x.id, 'IND').ok && !goingOn('IND', x.id), 'one is laid aside'); const name = prestigeOf(); ok(startResearch(x.id, 'IND').ok && goingOn('IND', x.id)!.points === had && prestigeOf() === name, 'taken up again it goes on where it was, and asks for no name twice');
    for (const y of free.slice(1)) stopResearch(y.id, 'IND'); turn(labTurns('IND', TECHS.find((q) => q.id === x.id)!)); ok(knows('IND', x.id) && !goingOn('IND', x.id), `${x.name} is known`);
  });

  run('chain: 1. a technology first, then the design, then the factory, then the unit; who knows what is as in the world', () => {
    freshCampaign('IND'); const k = (n: string, ...t: string[]) => t.every((x) => knewAtStart(n, x)), no = (n: string, ...t: string[]) => t.every((x) => !knewAtStart(n, x));
    ok(k('USA', 'jetEngines', 'turbofans', 'stealthFighter', 'superCarriers') && k('CHN', 'stealthFighter') && k('FRA', 'multirole', 'turbofans') && no('FRA', 'stealthFighter') && k('SWE', 'multirole', 'submarines') && no('SWE', 'jetEngines'), 'the great makers');
    ok(k('IND', 'engines', 'airframes', 'rocketry', 'radar', 'datacentres', 'cruiseMissiles', 'destroyers') && no('IND', 'jetEngines', 'multirole', 'newRadar', 'stealthShaping'), 'India'); ok(no('KEN', 'electronics', 'engines', 'airframes', 'castTanks', 'airDefence') && no('SAU', 'multirole', 'jetEngines', 'battleTanks'), 'Kenya and Saudi Arabia');
    const lands = [...useWorldStore.getState().nations.keys()], base = TECHS.filter((x) => x.branch === 'Basics'), bad = base.flatMap((x) => lands.filter((n) => knewAtStart(n, x.id) && !x.needs.every((q) => knewAtStart(n, q))).map((n) => `${n} ${x.id}`)); ok(!bad.length, `${base.length} base technologies; whoever knows one knows what it stands on ${bad.slice(0, 5)}`);
    const units = MODELS.filter((m) => !isRetired(m.code) && !['INF-01', 'INF-05', 'INF-04', 'FIR-01', 'VEH-02'].includes(m.code)); ok(units.every((m) => m.tech && deep(m.tech).size > (STUDIED_AT[m.tech] ? 1 : 0)), `${units.length} units have a design and what goes into it; ${units.filter((m) => !m.tech || (STUDIED_AT[m.tech] && deep(m.tech).size < 2)).map((m) => m.name)}`);
    ok(mayMake('IND', 'AIR-02') && !knows('IND', 'multirole') && mayMake('SAU', 'AIR-02') && !mayMake('SAU', 'AIR-03'), 'who has the arms and not the knowledge builds one kind under licence'); ok(!mayMake('KEN', 'ARM-01') && !buildable('KEN', 'IND-06') && buildable('KEN', 'CIV-02') && buildable('KEN', 'PWR-01'), 'Kenya can build a university and a coal power station, not an aircraft factory');
  });

  run('chain: 2. from nothing to a jet fighter of our own takes a middling country about a hundred turns; it costs a name, money and goods', () => {
    const ways = ['EGY', 'MEX', 'IDN', 'BRA'].map((n) => { freshCampaign(n); put(n, 'CIV-02', 3); const w = wayTo(new Map(techTree(n).map((x) => [x.id, x])), 'multirole'); return { n, w }; }); ok(ways.some((x) => x.w.turns >= 70 && x.w.turns <= 120) && ways.every((x) => x.w.turns >= 35 && x.w.turns <= 130), ways.map((x) => `${x.n} ${x.w.steps.length} steps, ${x.w.turns} turns`).join('; ') + ', then the factory and its first eighteen');
    start(); put('IND', 'CIV-02', 6); const jet = TECHS.find((x) => x.id === 'jetEngines')!, name = prestigeOf(), cash = useSimStore.getState().treasury; ok(startResearch('jetEngines', 'IND').ok, 'jet engines'); ok(Math.abs(name - prestigeOf() - nameFor(jet)) < 1e-6 && nameFor(jet) >= 3, `${nameFor(jet)} prestige`);
    const steel = useStockpiles.getState().stock.IND!.STEEL!, ask = labBill('IND'); ok(ask > 1e6 && nextBills().money.study === ask, `${(ask / 1e6).toFixed(0)}M a turn, and the coming turn says so`); turn(1, null); ok(steel - useStockpiles.getState().stock.IND!.STEEL! > 20 && Math.abs(cash - useSimStore.getState().treasury - ask) < ask * 0.01, `money and steel are taken: ${cash - useSimStore.getState().treasury} of ${ask}, steel ${steel - useStockpiles.getState().stock.IND!.STEEL!}`);
    useSimStore.setState({ treasury: 0 }); const p = goingOn('IND', 'jetEngines')!.points; turn(1); ok(goingOn('IND', 'jetEngines')!.points === p && goingOn('IND', 'jetEngines')!.waits === 'money', 'without money it waits'); useSimStore.setState({ treasury: 1e12 });
    const poor = prestigeOf(); losePrestige(poor, 'test'); const r = startResearch('turbofans', 'IND'); ok(!r.ok, r.reason ?? ''); const q = startResearch('newRadar', 'IND'); ok(!q.ok && /prestige/.test(q.reason ?? ''), q.reason ?? ''); gainPrestige(poor, 'test');
  });

  run('chain: 3. among the first with something great brings more prestige than it took; the way there can be begun in one go', () => {
    start(); const x = TECHS.find((t) => t.id === 'stealthShaping')!; ok(fameFor('IND', x) === 2 * nameFor(x), `stealth materials: ${nameFor(x)} to begin, ${fameFor('IND', x)} back`); ok(fameFor('IND', TECHS.find((t) => t.id === 'jetEngines')!) === 0, 'jet engines: too many know them'); const had = prestigeOf(); foundOut('IND', x.id); ok(prestigeOf() > had, 'it is spoken of');
    const w = wayTo(new Map(techTree('IND').map((t) => [t.id, t])), 'stealthFighter'); ok(w.steps.includes('jetEngines') && w.steps.indexOf('jetEngines') < w.steps.indexOf('turbofans') && w.steps.includes('multirole') && !w.steps.includes('stealthFighter') && w.turns > 80, `the way to a stealth fighter: ${w.steps.join(', ')}, ${w.turns} turns`);
    const html = renderToString(createElement(ResearchPage, { me: 'IND' })); ok(/data-branch="Basics"/.test(html) && /at full speed/.test(html), 'and the page shows it');
  });

  run('projects: goods are taken every turn, and without them the work waits', () => {
    start(); put('IND', 'CIV-02', 2); const id = 'batteries'; ok(startResearch(id, 'IND').ok, 'great batteries');
    const rare = () => useStockpiles.getState().stock.IND!.RARE!, b = rare(); turn(1, null); ok(Math.abs(b - rare() - 4) < 1e-6, `${(b - rare()).toFixed(1)} t of rare materials a turn`);
    const p = goingOn('IND', id)!.points; addStock('IND', 0); turn(2, null); const g = goingOn('IND', id)!; ok(g.points === p && !!g.waits, `without them it waits for ${g.waits} and loses nothing`);
    turn(1); ok(goingOn('IND', id)!.points > p && !goingOn('IND', id)!.waits, 'and goes on when they are there');
  });

  run('projects: Computing comes from data centres, is used the same turn, and is not stored', () => {
    start(); clear('IND', 'NXT-06'); useResearchStore.setState((s) => ({ done: { ...s.done, IND: [...(s.done.IND ?? []), 'massProduction', 'datacentres'] } })); put('IND', 'CIV-02', 2); put('IND', 'NXT-06');
    const c = computingOf('IND'); ok(c.made === 2 && c.used === 0, `one data centre makes ${c.made}`);
    ok(startResearch('robots', 'IND').ok && computingOf('IND').used === 1, 'factory robots take 1 of it'); turn(1); const p = goingOn('IND', 'robots')!.points; ok(p > 0, 'and the work goes on');
    clear('IND', 'NXT-06'); turn(1); ok(goingOn('IND', 'robots')!.waits === 'Computing' && goingOn('IND', 'robots')!.points === p, 'without the data centre it waits');
  });

  run('projects: a part of the work can be stolen, or learnt from a captured machine, and never the whole', () => {
    start(); const x = techTree('IND').find((t) => t.state !== 'known' && !t.at)!; advance('IND', x.id, SPOILS.theft); ok(Math.abs(techTree('IND').find((t) => t.id === x.id)!.progress - SPOILS.theft) < 1e-6, `${SPOILS.theft * 100}% of ${x.name} from spies`);
    const jet = 'AIR-03', tech = modelByCode.get(jet)!.tech!; useResearchStore.setState((s) => ({ done: { ...s.done, IND: (s.done.IND ?? []).filter((t) => t !== tech) } }));
    if (!knows('IND', tech)) { ok(takeApart('IND', jet) === tech && workedOn('IND', tech) > 0, 'a stealth fighter taken apart gives a part of the study'); for (let i = 0; i < 20; i++) takeApart('IND', jet); ok(techTree('IND').find((t) => t.id === tech)!.progress <= SPOILS.most + 0.01, `twenty give half of it at most (${techTree('IND').find((t) => t.id === tech)!.progress.toFixed(2)})`); }
  });

  run('academy: paratroopers and special forces are worked out there, and its officers make new units better', () => {
    start('KEN'); clear('KEN', 'MIL-17'); const para = modelByCode.get('INF-03')!; useResearchStore.setState((s) => ({ done: { ...s.done, KEN: (s.done.KEN ?? []).filter((t) => t !== 'paratroops') } }));
    if (!knows('KEN', 'paratroops')) { ok(/Paratroopers/.test(modelWhyNot('KEN', para) ?? ''), `Kenya: ${modelWhyNot('KEN', para)}`); const r = startResearch('paratroops', 'KEN'); ok(!r.ok && /academy/.test(r.reason ?? ''), r.reason ?? ''); put('KEN', 'MIL-17'); ok(startResearch('paratroops', 'KEN').ok, 'with an academy the work begins'); turn(60, 'KEN'); ok(knows('KEN', 'paratroops') && !modelWhyNot('KEN', para), 'and then they can be raised'); }
    else put('KEN', 'MIL-17');
    const at = provincesOf('KEN')[0], u = () => formingUnit('KEN', 'INFANTRY', 'INF-01', at, 4, hours(), useUnitStore.getState().units); CLOCK.hours = hours(); const good = experienceOf(u().record);
    put('KEN', 'MIL-17', 2); const better = experienceOf(u().record); clear('KEN', 'MIL-17'); const none = experienceOf(u().record);
    ok(none === 0 && good > 0.03 && better > good && dutyOf('KEN', 'officers') === 0, `experience of a new brigade: ${none.toFixed(2)} without, ${good.toFixed(2)} with one, ${better.toFixed(2)} with three`);
  });
}
