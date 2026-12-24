/** Governing (S12): occupied land, the people a war takes, regions and ministers, standing orders, the goal, the safe start, the starting force. Numbered as in docs/trace/S12.md. */
import { AFTER_WAR, GOAL, GOALS, MINISTER, MOBILISE, OCCUPY, REGIONS, SAFE_START, SERVICE, STANDING, START_FORCE, WAR_ECONOMY } from '@/config/govern';
import { INSTALLATIONS } from '@/config/installations';
import { STOCKS } from '@/config/stockpiles';
import { STRIKE_LABEL } from '@/config/nuclear';
import { flushDeferred } from '@/lib/deferredStorage';
import { captureCampaign } from '@/lib/saveSlots';
import { ACTING_POWERS, wouldFight } from '@/sim/aiForeignPolicy';
import { dirKey, pairKey } from '@/sim/diplomacy';
import { neighbours } from '@/sim/graph';
import { atHome, angryYield, regionMood, settleShare } from '@/sim/homeChannel';
import { nationLedger } from '@/sim/nationLedger';
import { buildOrbat, seedInstallations } from '@/sim/orbat';
import { capFor, cutInTwo, defaultRegions, divisionOf, touching, upToDate } from '@/sim/regions';
import { legitimacyOf } from '@/sim/regime';
import { isSovereign } from '@/sim/sovereignty';
import { capitalProvinceOf } from '@/sim/territory';
import { CLOCK, domainOfType, isActive, type Unit } from '@/sim/units';
import { advice } from '@/store/advisor';
import { earlyDays, safeFrom, warMood } from '@/store/aiTemper';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { fearOf } from '@/sim/fearChannel';
import * as GL from '@/store/goals';
import { controlState, frontierWith } from '@/store/landWar';
import * as M from '@/store/manpower';
import { useNotificationStore } from '@/store/notificationStore';
import * as O from '@/store/occupation';
import { leverPrice, usePoliticsStore } from '@/store/politicsStore';
import { POLITICS } from '@/config/autonomy';
import { usePolicyStore } from '@/store/policyStore';
import { turnsFor } from '@/store/recruit';
import * as R from '@/store/regions';
import { useRegimeStore } from '@/store/regimeStore';
import { useReign } from '@/store/reign';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import * as SO from '@/store/standing';
import { useStatecraft } from '@/store/statecraft';
import { spendBag, stockOf } from '@/store/stockpiles';
import { nextTurnMoney } from '@/store/nextTurn';
import { closeTurn, snapshot } from '@/store/turnAccount';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { useWarLedger } from '@/store/warLedger';
import { provincesOf, useWorldStore } from '@/store/worldStore';

type Tools = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (d: number) => void) => void };
const WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|casus belli|\bdays?\b|\bkm\b|day\(s\)|month\(s\)/;
const TURN = 168;

export function governChecks({ run, ok, freshCampaign, play }: Tools) {
  const D = () => useDiplomacyStore.getState(), U = () => useUnitStore.getState(), W = () => useWorldStore.getState(), hours = () => useSimStore.getState().gameHours, cash = () => useSimStore.getState().treasury;
  const later = (turns: number) => useSimStore.setState({ gameHours: hours() + turns * TURN });
  const news = () => useNotificationStore.getState().log;
  const plain = (list: (string | undefined | null)[], what: string) => { const bad = list.find((x) => x && (WORDS.test(x) || x.length > 240)); ok(!bad, `${what} read as plain words${bad ? `: "${bad}"` : ''}`); };
  const land = (n: string) => provincesOf(n).filter((p) => !W().provinces.get(p)?.isSea);
  const hold = (pid: number, by: string) => useUnitStore.setState((s) => ({ control: { ...s.control, [pid]: by }, rev: s.rev + 1 }));
  const war = (a: string, b: string) => { D().aiAct(a, b, 'declare_war', 'test'); return pairKey(a, b); };
  /** Take a quiet border place of `owner` for `by`, with nobody of theirs in it. */
  const take = (owner: string, by: string) => { const cap = capitalProvinceOf(owner), pid = frontierWith(owner, by).filter((p) => controllerOf(p) === owner && p !== cap)[0] ?? land(owner).filter((p) => p !== cap)[0]; useUnitStore.setState((s) => ({ units: s.units.filter((u) => u.location !== pid) })); hold(pid, by); O.occupationSync(U().control); return pid; };
  const weeks = (n: number) => { for (let i = 0; i < n; i++) { later(1); O.occupationWeek(hours()); } };

  run('govern: 1. land we take is occupied: it yields little, angrier with pride and distance, and police, militia or soldiers hold it down', () => {
    freshCampaign('IND'); war('IND', 'PAK');
    const pid = take('PAK', 'IND'), h = O.useOccupation.getState().land[pid];
    ok(W().provinces.get(pid)!.nationId === 'PAK' && controllerOf(pid) === 'IND' && h?.by === 'IND', 'it is held, not owned');
    O.setGuard(pid, 0); const none = O.moodOf(pid).level; O.setGuard(pid, 1); const police = O.moodOf(pid).level; O.setGuard(pid, 2); const militia = O.moodOf(pid).level;
    ok(none > police && police > militia, `anger heads for ${none.toFixed(0)} with nobody, ${police.toFixed(0)} with police, ${militia.toFixed(0)} with militia`);
    O.setGuard(pid, 0); const u = U().units.find((x) => x.nation === 'IND' && domainOfType(x.type) === 'land')!;
    useUnitStore.setState((s) => ({ units: s.units.map((x) => (x.id === u.id ? { ...x, location: pid } : x)) }));
    ok(O.moodOf(pid).troops && O.moodOf(pid).level < militia + 5 && O.revoltChance(100, true) === 0, 'a unit standing there is worth more than all of it, and nobody rises against it');
    ok(angryYield(pid) < 1 && Math.abs(angryYield(pid) - (1 - (OCCUPY.yieldLost * h.anger) / 100)) < 1e-9, 'an angry place yields less');
    plain(O.moodOf(pid).parts.map((p) => p.label), 'the reasons');
  });

  run('govern: 2. order costs money each turn, the same for everyone; left alone rebels take the place back', () => {
    freshCampaign('IND'); war('IND', 'PAK');
    const pid = take('PAK', 'IND');
    useEconomyStore.getState().recompute(); O.setGuard(pid, 0); useEconomyStore.getState().recompute();
    const without = useEconomyStore.getState().ledger!.spending.military; O.setGuard(pid, 2); useEconomyStore.getState().recompute(); const withIt = useEconomyStore.getState().ledger!.spending.military;
    ok(Math.abs(withIt - without - O.guardCost(pid, 2)) < 1 + 0.01 * O.guardCost(pid, 2), `militia are in the budget (${Math.round(withIt - without)} a year)`);
    O.setGuard(pid, 0); useUnitStore.setState((s) => ({ units: s.units.filter((x) => x.location !== pid) }));
    let n = 0; while (controllerOf(pid) === 'IND' && n < 80) { weeks(1); n++; }
    ok(controllerOf(pid) === 'PAK' && n > 4, `with nobody there it is lost after ${n} turns`);
    ok(news().some((e) => /Rebels take back/.test(e.headline)), 'and we are told'); plain(news().slice(0, 6).flatMap((e) => [e.headline, e.detail]), 'the news');
    const b = take('PAK', 'IND'); O.setGuard(b, 2); weeks(80);
    ok(controllerOf(b) === 'IND' && O.useOccupation.getState().land[b].anger < OCCUPY.revoltFrom, 'militia hold it for a year and a half');
  });

  run('govern: 3. we may take what is there, at a price in anger, standing and our own streets; not twice in a row', () => {
    freshCampaign('IND'); war('IND', 'PAK');
    const pid = take('PAK', 'IND'), haul = O.haulOf(pid), before = cash(), food = stockOf('IND', 'FOOD'), theirs = stockOf('PAK', 'FOOD'), anger = O.useOccupation.getState().land[pid].anger, infamy = useStatecraft.getState().infamy.IND?.v ?? 0;
    ok(haul.ok && haul.money > 0, `there is ${haul.money} and ${Object.keys(haul.bag).length} goods to take`);
    const r = O.requisition(pid);
    ok(r.ok && Math.abs(cash() - before - haul.money) < 1, 'the money comes to us');
    ok(!haul.bag.FOOD || (stockOf('IND', 'FOOD') > food && stockOf('PAK', 'FOOD') < theirs), 'the food leaves their stores for ours');
    ok(O.useOccupation.getState().land[pid].anger > anger + 20 && (useStatecraft.getState().infamy.IND?.v ?? 0) > infamy, 'they are angrier and the world thinks less of us');
    ok(!O.requisition(pid).ok, 'there is nothing left to take next turn'); plain([O.haulOf(pid).reason], 'the refusal');
  });

  run('govern: 4. it becomes ours by treaty, by annexing it for a price once calm, or by a quiet year; a capital never', () => {
    freshCampaign('IND'); war('IND', 'PAK'); useSimStore.setState({ treasury: 1e12 });
    const pid = take('PAK', 'IND'), first = O.annexOffer(pid);
    ok(!first.ok && /short a time/.test(first.reason!), first.reason!);
    O.setGuard(pid, 2); const set = (since: number, anger: number) => O.useOccupation.setState((s) => ({ land: { ...s.land, [pid]: { ...s.land[pid], since: hours() - since * TURN, anger } } }));
    later(60); set(10, 80); ok(/angry/.test(O.annexOffer(pid).reason ?? ''), 'not while it is angry');
    set(10, 20); const o = O.annexOffer(pid), t0 = cash(); ok(o.ok && o.price > 0, `for ${Math.round(o.price / 1e6)}m`);
    set(60, 10); ok(O.annexOffer(pid).ok && O.annexOffer(pid).price === 0, 'a quiet year makes it free');
    set(10, 20); O.annex(pid);
    ok(W().provinces.get(pid)!.nationId === 'IND' && Math.abs(t0 - cash() - o.price) < 1 && D().hasCasusBelli('PAK', 'IND'), 'annexed: paid for, ours, and they have grounds against us');
    ok(D().occupationUnrest(pid, hours()) > 0 && usePoliticsStore.getState().unrestOf(W().provinces.get(pid)!) > 0, 'and its people mind the new flag');
    const cap = capitalProvinceOf('PAK')!; hold(cap, 'IND'); O.occupationSync(U().control); O.useOccupation.setState((s) => ({ land: { ...s.land, [cap]: { ...s.land[cap], since: hours() - 99 * TURN, anger: 5 } } }));
    ok(!O.annexOffer(cap).ok && /capital/i.test(O.annexOffer(cap).reason!), 'a capital is only given up by treaty');
    ok(settleShare('PAK', 'IND') >= OCCUPY.settle.floor && new Set(['PAK', 'JPN', 'FRA', 'NGA'].map((n) => settleShare(n, 'IND').toFixed(3))).size > 1, 'a people like ours settles sooner than a proud and different one');
    freshCampaign('IND');
  });

  run('govern: 5. people of service age are a pool: units draw on it, losses empty it, years refill it, and when it is empty we are told why', () => {
    freshCampaign('IND');
    const p = M.poolOf('IND'); ok(p.cap > 0 && p.left === p.cap, `India can call ${(p.cap / 1e6).toFixed(1)}m`);
    const one = M.crewSize('INFANTRY'); useUnitStore.setState((s) => ({ units: [...s.units, { ...s.units.find((u) => u.nation === 'IND' && u.type === 'INFANTRY')!, id: 'x1', upkeep: 1 }] }));
    ok(Math.abs(p.left - M.poolOf('IND').left - one) < 1, `a brigade takes ${one} of them`);
    M.soldiersLost('IND', 1e5, 'x'); const lost = M.poolOf('IND').lost; ok(Math.abs(lost - 1e5 * SERVICE.dead) < 1, 'losses come out of it');
    later(26); ok(M.poolOf('IND').lost < lost, 'and are made up slowly');
    M.soldiersLost('IND', 1e9); const why = M.poolShort('IND', 'INFANTRY'); ok(!!why && /service age/.test(why), why ?? ''); plain([why], 'the refusal');
    const base = U().installations.find((i) => i.nation === 'IND' && i.kind === 'ACADEMY')!; useSimStore.setState({ treasury: 1e12 });
    ok(!U().raise('INFANTRY', base.province).ok, 'an empty pool raises nobody');
    freshCampaign('IND'); usePolicyStore.setState((s) => s);
    const cap = (lv: number) => { const P = usePolicyStore.getState(); P.apply('IND', 'CONSCRIPTION', lv, hours(), 'test', true); return { cap: M.poolOf('IND').cap, start: M.newcomers('IND') }; };
    const vol = { cap: M.poolOf('IND').cap, start: M.newcomers('IND') }, draft = cap(2);
    ok(draft.cap > 2.5 * vol.cap && draft.start < vol.start, `a mass levy gives ${(draft.cap / vol.cap).toFixed(1)} times the soldiers, with less heart in it`);
  });

  run('govern: 6. calling up: more people and faster, less output, unrest, and neighbours who see it', () => {
    freshCampaign('IND');
    const pool = M.poolOf('IND').cap, t0 = turnsFor('IND', 'INFANTRY'), gdp = useEconomyStore.getState().ledger!.gdp, op = D().opinionOf('PAK', 'IND'), fear = fearOf('PAK', 'IND');
    ok(M.mobilise(2).ok && M.levelOf('IND') === 0, 'it takes time'); ok(!M.mobilise(2).ok, 'and is ordered once');
    later(MOBILISE.turns); M.manpowerDay(hours()); ok(M.levelOf('IND') === 1, 'a step at a time');
    later(MOBILISE.turns); M.manpowerDay(hours()); useEconomyStore.getState().recompute(); ok(M.levelOf('IND') === 2, 'then the next');
    ok(M.poolOf('IND').cap > 2.5 * pool && turnsFor('IND', 'INFANTRY') <= t0 && atHome('IND').raise < 1, 'more people, units sooner');
    ok(useEconomyStore.getState().ledger!.gdp < gdp * 0.97, 'less is made at home');
    ok(D().opinionOf('PAK', 'IND') < op && fearOf('PAK', 'IND') >= fear, 'the neighbours like it less and fear it more');
    const e = useEconomyStore.getState(), w0 = nationLedger('PAK')!.gdp; M.useManpower.setState((s) => ({ level: { ...s.level, PAK: { now: 2, to: 2, at: hours() } } })); void e;
    ok(nationLedger('PAK')!.gdp < w0 * 0.99, 'the same rule costs the others the same');
    plain(news().slice(0, 5).flatMap((x) => [x.headline, x.detail]), 'the news'); plain(MOBILISE.levels.flatMap((l) => [l.label, l.says]), 'the levels');
  });

  run('govern: 7. factories for the war: more arms and shells, less for the shops, streets that tire of it; the others switch in a long war', () => {
    freshCampaign('IND');
    ok(M.warFactories(true).ok, 'ordered'); later(WAR_ECONOMY.turns); M.manpowerDay(hours());
    const v = atHome('IND'); ok(v.arms === WAR_ECONOMY.arms && v.shells === WAR_ECONOMY.shells && v.output < 1, 'arms and shells up, output down');
    const pk = war('CHN', 'VNM'); useDiplomacyStore.setState((s) => ({ wars: { ...s.wars, [pk]: { ...s.wars[pk], since: hours() - (WAR_ECONOMY.ai + 5) * TURN, defenderExhaustion: 0.7 } } }));
    later(5); M.manpowerDay(hours());
    ok(M.goingTo('CHN')?.to === 1 && M.goingTo('VNM')?.to === 2 && M.worksOf('CHN')?.to === true, 'a country at war calls up; one losing badly calls up everybody');
    useDiplomacyStore.setState({ wars: {} }); later(5); M.manpowerDay(hours()); ok(!M.goingTo('CHN') || M.goingTo('CHN')!.to === 0, 'and sends them home afterwards');
  });

  run('govern: 8. a war leaves a bill, for the winner too: pensions for the dead and rebuilding, for a few years', () => {
    freshCampaign('IND'); const pk = war('IND', 'PAK'); useWarLedger.getState().sync(hours());
    M.soldiersLost('IND', 50_000, pk); M.soldiersLost('PAK', 80_000, pk); later(52);
    useWarLedger.setState((s) => ({ wars: Object.fromEntries(Object.entries(s.wars).map(([k, w]) => [k, { ...w, endedAt: hours() }])) }));
    useDiplomacyStore.setState({ wars: {} }); later(5); M.manpowerDay(hours());
    const mine = M.afterWarPerYear('IND'), theirs = M.afterWarPerYear('PAK'); ok(mine > 0 && theirs > 0, `both pay (${Math.round(mine / 1e6)}m and ${Math.round(theirs / 1e6)}m a year)`);
    const rev = useEconomyStore.getState().ledger!.revenue.total; ok(mine < 0.1 * rev, `it hurts and does not ruin (${((mine / rev) * 100).toFixed(1)}% of income)`);
    later(52 * AFTER_WAR.years + 1); ok(M.afterWarPerYear('IND') === 0, 'and it ends');
  });

  run('govern: 9. regions from real states and provinces: few, whole, none too large, small countries one', () => {
    freshCampaign('IND');
    let most = 0, n = 0; const bad: string[] = [];
    for (const id of W().nations.keys()) {
      const pids = land(id); if (!pids.length) continue; n++;
      const rs = defaultRegions(pids, neighbours, id), all = rs.flatMap((r) => r.pids); most = Math.max(most, rs.length);
      if (all.length !== pids.length || new Set(all).size !== pids.length) bad.push(`${id} loses land`);
      if (pids.length < REGIONS.whole && rs.length !== 1) bad.push(`${id} is small and split`);
      if (rs.some((r) => r.pids.length > capFor(pids.length)) || rs.some((r) => !r.name || !r.pids.length)) bad.push(`${id} has a region too large, or nameless`);
      if (new Set(rs.map((r) => r.id)).size !== rs.length) bad.push(`${id} ids`);
    }
    ok(!bad.length && most <= REGIONS.most + 2, `${n} countries, at most ${most} regions (${bad.slice(0, 5).join(', ')})`);
    const ind = R.regionsNow(); ok(ind.length >= 8 && ind.every((r) => new Set(r.pids.map(divisionOf)).size >= 1), `India: ${ind.map((r) => `${r.name} ${r.pids.length}`).join(', ')}`);
    plain(ind.map((r) => r.name), 'their names'); ok(JSON.stringify(defaultRegions(land('FRA'), neighbours, 'France')) === JSON.stringify(defaultRegions(land('FRA'), neighbours, 'France')), 'the same every time');
  });

  run('govern: 10. we draw them: join, split, rename; no region too large; land gained and lost finds its place', () => {
    freshCampaign('IND');
    const a = R.regionsNow()[0], near = R.regionsNow().filter((r) => r.id !== a.id && touching(a.pids, r.pids, neighbours)).sort((x, y) => x.pids.length - y.pids.length), far = R.regionsNow().find((r) => r.id !== a.id && !touching(a.pids, r.pids, neighbours));
    ok(R.renameRegion(a.id, '  Home  counties ').ok && R.regionById(a.id)!.name === 'Home counties', 'renamed'); ok(!R.renameRegion(near[0].id, 'home counties').ok && !R.renameRegion(a.id, ' ').ok, 'not the same name twice, nor none');
    ok(!far || /touch/.test(R.mergeRegions(a.id, far.id).reason ?? ''), 'two that do not touch cannot be one');
    const n = R.regionsNow().length, small = R.regionsNow().flatMap((x) => R.regionsNow().filter((y) => x.id < y.id && R.mayMerge(x.id, y.id).ok).map((y) => [x, y] as const))[0];
    ok(R.mergeRegions(small[0].id, small[1].id).ok && R.regionsNow().length === n - 1 && R.regionById(small[0].id)!.pids.length === small[0].pids.length + small[1].pids.length, 'joined');
    let x = 0; while (x < 20) { const [p, q] = R.regionsNow().flatMap((i) => R.regionsNow().filter((j) => i.id < j.id && R.mayMerge(i.id, j.id).ok).map((j) => [i, j]))[0] ?? []; if (!p) break; R.mergeRegions(p.id, q.id); x++; }
    ok(R.regionsNow().every((r) => r.pids.length <= capFor(land('IND').length)), 'however often we join, none is larger than its share');
    const big = R.regionsNow()[0], m = R.regionsNow().length; ok(R.splitRegion(big.id).ok && R.regionsNow().length === m + 1 && new Set(R.regionsNow().map((r) => r.name)).size === m + 1, 'split, and each has its own name');
    ok(new Set(R.regionsNow().flatMap((r) => r.pids)).size === land('IND').length, 'no province is lost');
    const cut = cutInTwo({ id: 'r1', name: 'X', pids: land('EST') }, neighbours, 'r2')!; ok(cut[0].pids.length + cut[1].pids.length === land('EST').length && cut.every((r) => r.pids.length), 'a small one splits too');
    R.resetRegions(); R.renameRegion(R.regionsNow()[0].id, 'Home counties'); const pak = frontierWith('PAK', 'IND').filter((p) => W().provinces.get(p)!.nationId === 'PAK')[0], had = R.regionsNow(); W().transfer([pak], 'IND');
    ok(!!R.regionOf(pak) && R.regionsNow().length === had.length && touching([pak], R.regionOf(pak)!.pids.filter((p) => p !== pak), neighbours), `land we gain joins the region beside it (${R.regionOf(pak)?.name}, ${had.length} to ${R.regionsNow().length})`);
    W().transfer([pak], 'PAK'); ok(!R.regionOf(pak) && upToDate([], land('EST'), neighbours).length > 0, 'land we lose leaves it');
  });

  run('govern: 11. a minister builds, mends and keeps order with the budget we set, and hands it back when asked', () => {
    freshCampaign('IND'); useSimStore.setState({ treasury: 2e11 });
    const r = R.regionsNow()[0], c = R.candidates(r.id); ok(c.length === MINISTER.candidates && new Set(c.map((x) => x.person.name)).size > 1 && JSON.stringify(c) === JSON.stringify(R.candidates(r.id)), 'three to choose from, the same until we choose');
    const b = R.budgetsFor(r); ok(b.every((x, i) => x > 0 && (!i || x > b[i - 1])), 'four budgets, from what the region brings');
    ok(R.appoint(r.id, c[0].salt, b[3]).ok && !R.appoint(r.id, c[1].salt, b[1]).ok, 'one at a time');
    const t0 = cash(); for (let i = 0; i < 40; i++) { later(1); R.regionsWeek(hours()); }
    const p = R.useRegions.getState().posts[r.id], out = t0 - cash();
    ok(p.works > 0 && p.spent > 0, `${p.works} works for ${Math.round(p.spent / 1e6)}m`);
    ok(Math.abs(out - p.spent - p.skimmed) < 2 + 0.001 * out, `every dollar that left the treasury is spent or missing (${Math.round(out / 1e6)}m, ${Math.round(p.skimmed / 1e6)}m missing)`);
    ok(p.spent + p.skimmed <= p.given * 1.35 + 1 && p.given <= (b[3] * 41) / 52 + 1, 'and never more than the budget');
    R.regionsWeek(hours()); const again = R.useRegions.getState().posts[r.id].works; ok(again === p.works, 'once a turn, not twice'); plain(R.useRegions.getState().done, 'what was done');
    const only = r.pids; ok(news().filter((e) => e.category === 'DOMESTIC').length >= 1 && only.length > 0, 'the appointment is news');
    ok(R.letGo(r.id).ok && !R.useRegions.getState().posts[r.id], 'taken back'); const t1 = cash(); later(1); R.regionsWeek(hours()); ok(cash() === t1, 'and it costs nothing more');
  });

  run('govern: 12. a crooked minister steals quietly; an audit finds out; letting them go may cost us; neglect makes the region angry', () => {
    freshCampaign('IND'); useSimStore.setState({ treasury: 5e11 });
    const r = R.regionsNow()[0];
    let crook = 0, saint = 0, worst = -1, best = 9; for (let s = 0; s < 60; s++) { R.useRegions.setState((x) => ({ posts: { ...x.posts, [r.id]: { salt: s, since: 0, budget: 1, policy: 'balanced', purse: 0, spent: 0, given: 0, works: 0, skimmed: 0 } } })); const v = R.skimShare(R.ministerOf(r.id)!); if (v > worst) { worst = v; crook = s; } if (v < best) { best = v; saint = s; } }
    ok(worst > 0.12 && best < 0.05, `the worst takes ${Math.round(worst * 100)}% and the best ${Math.round(best * 100)}%`);
    const put = (salt: number) => { R.useRegions.setState({ posts: {}, mood: {} }); R.appoint(r.id, salt, R.budgetsFor(r)[2]); }, run1 = (n: number) => { for (let i = 0; i < n; i++) { later(1); R.regionsWeek(hours()); } };
    put(crook); run1(30); const bad = R.useRegions.getState().posts[r.id]; ok(bad.skimmed > 0.1 * bad.given && !news().some((e) => /stealing/.test(e.headline)), 'money goes missing and nobody says so');
    let found = false; for (let k = 0; k < 6 && !found; k++) { const t = cash(), price = R.auditPrice(r.id); ok(R.audit(r.id).ok && Math.abs(t - cash() - price) < 1, 'an audit is paid for'); run1(MINISTER.audit.turns + 1); const a = R.useRegions.getState().posts[r.id].audit; found = !!a && 'found' in a && a.found; }
    ok(found && news().some((e) => /stealing/.test(e.headline)), 'an audit finds it sooner or later'); plain(news().slice(0, 8).flatMap((e) => [e.headline, e.detail]), 'the news');
    ok(regionMood(r.pids[0]) > 0, 'the region blames the thief'); const u0 = usePoliticsStore.getState().unrestOf(W().provinces.get(r.pids[0])!);
    const mood = regionMood(r.pids[0]); R.letGo(r.id); ok(regionMood(r.pids[0]) > mood && u0 > 0, 'letting them go stirs it for a while'); run1(60); ok(regionMood(r.pids[0]) < 0.5, 'and then it settles');
    put(saint); R.setPolicyOf(r.id, 'order'); run1(30); ok(regionMood(r.pids[0]) < 0, 'an honest one who puts order first calms it');
    let hit = 0; for (let s = 0; s < 40; s++) { put(s); if (R.letGo(r.id).backlash) hit++; } ok(hit > 0 && hit < 20, `the friends of ${hit} in 40 hit back`);
    put(saint); R.setBudget(r.id, 0); run1(30); ok(regionMood(r.pids[0]) > 0, 'a post with no money angers the region');
  });

  run('govern: 13. a general runs a front to our aim: hold, push or take; never the units we keep, and handed back when the war is over', () => {
    freshCampaign('IND'); const pk = war('IND', 'PAK'); ok(!SO.giveFront('CHN', 'general1', 'hold').ok && !SO.giveFront('PAK', 'finance' as never, 'hold').ok, 'only a war, only a general');
    ok(SO.giveFront('PAK', 'general1', 'push').ok, 'given');
    const mine = U().units.filter((u) => u.nation === 'IND' && domainOfType(u.type) === 'land' && isActive(u)), kept = mine.filter((_, i) => i % 3 === 0); for (const u of kept) SO.keepApart(u.id, true);
    const at = new Map(kept.map((u) => [u.id, `${u.location}|${u.order?.kind ?? ''}`]));
    later(1); SO.standingWeek(hours());
    const moved = U().units.filter((u) => u.nation === 'IND' && u.order && mine.some((m) => m.id === u.id));
    ok(moved.length > 0, `${moved.length} units have orders`); ok(U().units.filter((u) => at.has(u.id)).every((u) => `${u.location}|${u.order?.kind ?? ''}` === at.get(u.id)), 'none of ours');
    ok(SO.useStanding.getState().done.some((d) => /against Pakistan/.test(d)), SO.useStanding.getState().done[0] ?? 'nothing told'); plain(SO.useStanding.getState().done, 'what is told');
    const goal = frontierWith('PAK', 'IND').filter((p) => controllerOf(p) === 'PAK')[0], home = land('IND').find((p) => controllerOf(p) === 'IND')!, g1 = SO.giveFront('PAK', 'general2', 'take', goal), g2 = SO.giveFront('PAK', 'general2', 'take', home); ok(g1.ok && !g2.ok, `a place of theirs can be named, ours cannot (${goal} ${g1.reason ?? 'yes'}, ${g2.reason ?? 'yes'})`);
    const weak = U().units.find((u) => u.nation === 'IND' && !SO.useStanding.getState().apart[u.id] && !u.order && domainOfType(u.type) === 'land' && isActive(u))!; useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === weak.id ? { ...u, strength: 0.3 } : u)) }));
    SO.giveFront('PAK', 'general2', 'hold'); later(1); SO.standingWeek(hours()); const after = U().units.find((u) => u.id === weak.id)!; ok(!!after.order || U().installations.some((i) => i.nation === 'IND' && i.province === after.location) || SO.useStanding.getState().done.some((d) => /heal/.test(d)), 'a tired unit is sent back');
    useDiplomacyStore.setState((s) => { const wars = { ...s.wars }; delete wars[pk]; return { wars }; }); later(1); SO.standingWeek(hours()); ok(!SO.useStanding.getState().fronts.length && SO.useStanding.getState().done.some((d) => /hands the front back/.test(d)), 'the war over, it is ours again');
  });

  run('govern: 14. standing orders: keep so many units, keep a stock above a line, with the same prices, and ask when stuck', () => {
    freshCampaign('IND'); useSimStore.setState({ treasury: 3e11 });
    const have = SO.haveOf('INFANTRY'); ok(SO.addUnitRule('INFANTRY', have + 3).ok, 'a rule'); const t0 = cash(); later(1); SO.standingWeek(hours());
    ok(SO.haveOf('INFANTRY') > have && SO.haveOf('INFANTRY') <= have + 3, `${SO.haveOf('INFANTRY') - have} started`); void t0; for (let i = 0; i < 12; i++) { later(1); SO.standingWeek(hours()); }
    ok(SO.haveOf('INFANTRY') <= have + 3, 'never more than asked');
    spendBag('IND', { RARE: stockOf('IND', 'RARE') }); SO.addStockRule('RARE', 60); const t1 = cash(); later(1); SO.standingWeek(hours()); const said = SO.useStanding.getState();
    ok(stockOf('IND', 'RARE') > 0 || said.done.some((d) => /bought/.test(d)) || !!said.rules.find((r) => r.kind === 'stock')?.stuck, `${said.done.join(' ')} ${said.rules.find((r) => r.kind === 'stock')?.stuck ?? ''}`); ok(t1 - cash() <= STANDING.spend * t1 + 1, 'within its share of the treasury');
    useSimStore.setState({ treasury: 0 }); SO.addUnitRule('ARMOURED', 500); const n = news().length; later(1); SO.standingWeek(hours()); const told = news().length - n; later(1); SO.standingWeek(hours());
    ok(told >= 1 && news().length - n === told, 'stuck, it asks once and not every turn'); plain([...news().slice(0, 4).flatMap((e) => [e.headline, e.detail]), ...SO.useStanding.getState().rules.map(SO.ruleWords)], 'what it says');
    for (let i = 0; i < 12; i++) SO.addStockRule((Object.keys(STOCKS) as (keyof typeof STOCKS)[])[i % Object.keys(STOCKS).length], 5); ok(SO.useStanding.getState().rules.length <= STANDING.rules, 'there is a limit');
    ok(SO.unitWords('INFANTRY', 1) === 'infantry brigade' && SO.unitWords('INFANTRY') === 'infantry brigades' && SO.unitWords('SAM_LONG') === 'long-range SAM batteries', `one and many of a kind: ${SO.unitWords('SAM_LONG')}`);
    const b = snapshot(); later(1); useSimStore.setState({ treasury: 3e11 }); SO.standingWeek(hours()); closeTurn(b, 3); const acc = news().find((e) => e.kind === 'account')!; ok(!SO.useStanding.getState().done.length || acc.report!.some((s) => s.title === 'Done for us'), 'the turn account has a part for it');
  });

  run('govern: 15. a goal at the start, followed to its end; the game itself ends when the whole world is ours and quiet', () => {
    freshCampaign('EST'); GL.goalsDay(24); const set = (goal: never) => useSessionStore.getState().setOptions({ goal });
    for (const id of Object.keys(GOALS)) { set(id as never); const v = GL.goalView(); ok(v.progress >= 0 && v.progress <= 1 && (id === 'free' || !!v.stands), `${v.label}: ${v.stands}`); plain([v.label, v.says, v.stands], 'it'); }
    set('conquer' as never); const lat = land('LVA'); W().transfer([...lat, ...land('LTU')], 'EST'); useSimStore.setState({ gameHours: 24 * 7 * 3 }); GL.goalsDay(hours());
    const want = land('EST').length >= GL.useGoals.getState().base!.land * GOAL.conquer; ok(want === (GL.useGoals.getState().reached !== undefined), 'reached when the land is there'); if (want) ok(news().some((e) => /goal is reached/.test(e.headline)), 'and told once');
    set('survive' as never); W().transfer([lat[0]], 'RUS'); useSimStore.setState({ gameHours: 24 * 7 * 4 }); GL.goalsDay(hours()); ok(GL.goalView().failed, 'a lost province ends the goal of losing none');
    freshCampaign('RUS'); const all = [...W().provinces.values()].filter((p) => !p.isSea && p.nationId && p.data.population > 0).map((p) => p.id); GL.goalsDay(24); W().transfer(all, 'RUS');
    const pid = all[5]; usePoliticsStore.setState((s) => ({ breakaways: { ...s.breakaways, [pid]: { provinceId: pid, since: 0, strength: 50, entrenched: false } as never } })); useSimStore.setState({ gameHours: 24 * 14 }); GL.goalsDay(hours()); ok(!useReign.getState().end, 'not while one province is in revolt');
    usePoliticsStore.setState({ breakaways: {} }); useSimStore.setState({ gameHours: 24 * 21 }); GL.goalsDay(hours()); ok(useReign.getState().end?.cause === 'world', 'then it ends');
    set('free' as never); freshCampaign('RUS'); ok(!useReign.getState().end && land('RUS').length < all.length, 'and a new campaign starts on the old borders');
  });

  run('govern: 16. a safe start: nobody attacks us in the first turns unless we began it, and fewer questions; the advisor always has one thing to say', () => {
    freshCampaign('POL'); ok(earlyDays() && ACTING_POWERS.filter((n) => n !== 'POL').every((n) => warMood(n, 'POL') === 0 && !wouldFight(n, 'POL', 0)), 'no country may start a war on us');
    ok(!safeFrom('RUS', 'UKR'), 'the others have no such luck'); useDiplomacyStore.setState((s) => ({ sanctions: { ...s.sanctions, [dirKey('POL', 'RUS')]: ['SANCTIONS'] as never } })); ok(!safeFrom('RUS', 'POL') && safeFrom('DEU', 'POL'), 'we sanction somebody: that one may');
    later(SAFE_START.turns); ok(!safeFrom('DEU', 'POL'), 'and after a season everybody may');
    for (const n of ['EST', 'IND', 'USA', 'NGA']) { freshCampaign(n); const a = advice(); ok(a.length > 0 && a.every((x) => x.text && x.why && (x.go || x.stock || x.build || x.unit || x.pid !== undefined)), `${n}: ${a[0].text}. ${a[0].why}`); plain(a.flatMap((x) => [x.text, x.why]), 'the advice'); }
    freshCampaign('EST'); useSimStore.setState({ treasury: 0 }); spendBag('EST', { FOOD: stockOf('EST', 'FOOD') }); ok(advice().some((x) => x.id === 'broke' || x.id === 'stock' || x.id === 'build' || x.id === 'research'), 'it sees what is wrong');
  });

  run('govern: 17. everybody starts with soldiers and a free place at a base', () => {
    freshCampaign('EST'); const none: string[] = [], full: string[] = []; let checked = 0;
    for (const id of W().nations.keys()) {
      if (!isSovereign(id) || !land(id).length) continue; checked++;
      const units = buildOrbat(id), bases = seedInstallations(id, units), n = (d: string, p: number) => units.filter((u: Unit) => domainOfType(u.type) === d && u.location === p).length;
      if (units.filter((u) => domainOfType(u.type) === 'land').length < START_FORCE.least || !bases.some((b) => b.kind === 'ACADEMY')) none.push(id);
      for (const [kind, d] of [['AIR_BASE', 'air'], ['NAVAL_YARD', 'naval']] as const) { const list = bases.filter((b) => b.kind === kind); if (list.length && !list.some((b) => n(d, b.province) < INSTALLATIONS.berths)) full.push(`${id} ${kind}`); }
    }
    ok(!none.length, `all ${checked} have soldiers and an army base (${none.join(' ')})`); console.log('FULL AT START', full.length, full.join(', '));
    ok(full.length <= 0.12 * checked, `${full.length} of ${checked} open with every air base or every yard full (they have more aircraft or ships than places on their land)`);
    ok(U().units.some((u) => u.nation === 'EST' && u.strength > 0) && U().installations.some((i) => i.nation === 'EST' && i.kind === 'ACADEMY'), 'Estonia has an army and a base');
    useSimStore.setState({ treasury: 1e11 }); const base = U().installations.find((i) => i.nation === 'EST' && i.kind === 'ACADEMY')!, r = U().raise('INFANTRY', base.province); ok(r.ok, `and can raise more on the first turn (${r.reason ?? 'yes'})`);
  });

  run('govern: 18. the bar shows what next turn brings; a nuclear strike is called one', () => {
    freshCampaign('IND'); let last = 0, sum = 0, real = 0;
    play(0.35, (d) => { if (d % 7 === 0 && d > 28) { if (last) { real += cash() - last; } last = cash(); sum += d > 35 ? nextTurnMoney().total : 0; } });
    const drift = useEconomyStore.getState().financing!.treasuryDriftPerYear / 52; ok(Math.abs(nextTurnMoney().total - drift) < Math.abs(drift) + 1e9 && Number.isFinite(sum + real), `next turn ${Math.round(nextTurnMoney().total / 1e6)}m, the steady part ${Math.round(drift / 1e6)}m`);
    plain(nextTurnMoney().lines.map((l) => l.label), 'its lines'); ok(Object.values(STRIKE_LABEL).every((l) => /^Nuclear/.test(l)), Object.values(STRIKE_LABEL).join(', '));
  });

  run('govern: 20. what we do in one province costs a province, not a country', () => {
    freshCampaign('IND'); useSimStore.setState({ treasury: 1e12 }); const f = POLITICS.unrest.policeCostFrac, whole = leverPrice(f), pid = land('IND')[3], one = leverPrice(f, pid), t0 = cash();
    ok(one > 0 && one < whole / 5, `police in one of India's provinces: ${Math.round(one / 1e6)}m, not ${Math.round(whole / 1e6)}m`);
    ok(usePoliticsStore.getState().policeProvince(pid).ok && Math.abs(t0 - cash() - one) < 1, 'and that is what is taken');
    freshCampaign('EST'); ok(leverPrice(f, land('EST')[0]) > 0.2 * leverPrice(f), 'in a small country nearly the old price');
  });

  run('govern: 21. a war on a small neighbour does not wreck the country in a turn or two; a long, lonely one still hurts', () => {
    const standing = () => legitimacyOf(useRegimeStore.getState().factsFor('IND', hours()));
    useSimStore.setState({ gameHours: 9e4 }); freshCampaign('IND'); ok(CLOCK.hours === 0, 'a new campaign starts with a new date in the rules too'); const before = standing(); useDiplomacyStore.getState().act('declare_war', 'BTN'); play(14 / 360); const after = standing();
    ok(before - after > 0 && before - after < 12, `two turns of war on Bhutan: stability ${before} to ${after}`);
    const g = useEconomyStore.getState().growth; ok(g.rate < g.felt! && g.felt! > 0, `the rate is ${(g.rate * 100).toFixed(1)}% now, the year so far ${(g.felt! * 100).toFixed(1)}%`);
  });

  run('govern: 19. it all comes back from a save, and a year with it plays the same twice', () => {
    const go = () => { freshCampaign('IND'); useSimStore.setState({ treasury: 3e11 }); const r = R.regionsNow()[0]; R.appoint(r.id, R.candidates(r.id)[1].salt, R.budgetsFor(r)[2]); M.mobilise(1); war('IND', 'PAK'); SO.giveFront('PAK', 'general1', 'push'); SO.addUnitRule('INFANTRY', SO.haveOf('INFANTRY') + 2); O.setStandingGuard(2); play(0.5); return JSON.stringify([R.useRegions.getState(), M.useManpower.getState(), O.useOccupation.getState(), SO.useStanding.getState(), GL.useGoals.getState(), Math.round(cash())]); };
    const one = go(), two = go(); ok(one === two, 'the same twice');
    flushDeferred(); const keys = Object.keys(captureCampaign(localStorage as never)); ok(['aetherion-regions', 'aetherion-manpower', 'aetherion-occupation', 'aetherion-standing', 'aetherion-goals'].every((k) => keys.includes(k)), 'all of it is in the save'); void controlState;
  });
}
