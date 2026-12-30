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
import { advance, askedOf, baseTurns, computingOf, goingOn, knows, labTurns, noPlace, placesOf, startResearch, stopResearch, takeApart, techTree, tickResearch, useResearchStore } from '@/store/research';
import { useSimStore } from '@/store/simStore';
import { useStockpiles } from '@/store/stockpiles';
import { useUnitStore } from '@/store/unitStore';
import { provincesOf } from '@/store/worldStore';
import { workedOn } from '@/store/plants';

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

  run('projects: nine branches, ten to forty turns, and each one opens something or helps', () => {
    ok(BRANCHES.every((b) => TECHS.some((t) => t.branch === b)), `${TECHS.length} projects in ${BRANCHES.length} branches`);
    ok(TECHS.every((t) => baseTurns(t) >= PACE.turns[0] && baseTurns(t) <= PACE.turns[1]), 'none is quicker than ten turns or slower than forty in a middling country');
    const idle = TECHS.filter((t) => !isNuclearTech(t.id) && !t.unlocks.length && !t.perk && !TECHS.some((x) => x.needs.includes(t.id)) && !Object.values(DESIGNS).some((d) => d.tech === t.id));
    ok(!idle.length, `none is there for nothing (${idle.map((t) => t.id).join() || 'all serve'})`);
    ok(Object.entries(PROJECTS).every(([id, p]) => (p.demands ?? []).every((d) => (!d.plant || !!STUDIED_AT[id]) && (d.built ?? []).every((c) => BUILDING_BY_CODE.has(c)))), 'and what they ask for exists');
    start(); const t = techTree('IND').find((x) => x.id === 'stealthFighter')!;
    ok(t.state === 'locked' && !!t.why && !/undefined|MIL-|CIV-/.test(t.why), `the stealth fighter: ${t.why}`);
    ok(askedOf('IND', 'stealthFighter').length === 3, askedOf('IND', 'stealthFighter').map((a) => `${a.says} ${a.have}/${a.need}`).join(', '));
  });

  run('projects: two places, a third and a fourth with universities; laid aside, nothing is lost', () => {
    start(); clear('IND', 'CIV-02'); ok(placesOf('IND').all === PLACES.least, 'two without a university');
    put('IND', 'CIV-02', 3); ok(placesOf('IND').all === 3, 'three with three'); put('IND', 'CIV-02', 3); ok(placesOf('IND').all === 4, 'four with six');
    const free = techTree('IND').filter((x) => x.state === 'available' && !x.at).slice(0, 5); for (const x of free.slice(0, 4)) ok(startResearch(x.id, 'IND').ok, `starts on ${x.name}`);
    const r = startResearch(free[4].id, 'IND'); ok(!r.ok && /already/.test(r.reason ?? '') && noPlace('IND') === r.reason, r.reason ?? '');
    turn(3); const x = free[0], had = goingOn('IND', x.id)!.points; ok(had > 0, 'three turns of work');
    ok(stopResearch(x.id, 'IND').ok && !goingOn('IND', x.id) && startResearch(free[4].id, 'IND').ok, 'one is laid aside for another');
    stopResearch(free[4].id, 'IND'); startResearch(x.id, 'IND'); ok(goingOn('IND', x.id)!.points === had, 'taken up again it goes on where it was');
    turn(labTurns('IND', TECHS.find((q) => q.id === x.id)!)); ok(knows('IND', x.id) && !goingOn('IND', x.id), `${x.name} is known and its place is free`);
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
