/** Governing (S12): occupied land, the people a war takes, regions and ministers, standing orders, the goal, the safe start, the starting force. Numbered as in docs/trace/S12.md. */
import { AFTER_WAR, MOBILISE, OCCUPY, SAFE_START, SERVICE, STANDING, START_FORCE, WAR_ECONOMY } from '@/config/govern';
import { INSTALLATIONS } from '@/config/installations';
import { STOCKS } from '@/config/stockpiles';
import { STRIKE_LABEL } from '@/config/nuclear';
import { flushDeferred } from '@/lib/deferredStorage';
import { captureCampaign } from '@/lib/saveSlots';
import { ACTING_POWERS, wouldFight } from '@/sim/aiForeignPolicy';
import { dirKey, pairKey } from '@/sim/diplomacy';
import { neighbours } from '@/sim/graph';
import { zoneById, zoneProvince } from '@/sim/zones';
import { order } from '@/store/undo';
import { mainZone } from '@/store/zonePlace';
import { atHome, angryYield, settleShare } from '@/sim/homeChannel';
import { nationLedger } from '@/sim/nationLedger';
import { buildOrbat, seedInstallations } from '@/sim/orbat';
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

  run('govern: 13. an army group: a front and one order; it spreads along its line, attacks only above the odds we set, falls back a province, and leaves alone what we took by hand', () => {
    freshCampaign('IND'); const G = () => SO.useStanding.getState().groups[0], units = (ids: readonly string[]) => U().units.filter((u) => ids.includes(u.id)), goes = (u: Unit) => (u.order?.kind === 'MOVE' ? u.order.path[u.order.path.length - 1] : u.location);
    ok(!SO.groupOnFront('CHN').ok || G().aim === 'hold', 'on a quiet border it holds'); SO.useStanding.setState({ groups: [], apart: {} }); const pk = war('IND', 'PAK');
    const made = order('A group', () => SO.groupOnFront('PAK')); ok(made.ok && G().aim === 'hold' && G().ids.length > 4 && !!G().slot, made.reason ?? `${G().ids.length} brigades hold ${G().line!.length} zones, led by a general`);
    ok(G().line!.every((z) => !!zoneById(z) && controllerOf(zoneProvince(z)) === 'IND') && new Set(G().line).size === G().line!.length, 'its line lies on our ground, each zone once');
    const on = new Set(G().line!.map(zoneProvince)), there = units(G().ids).filter((u) => on.has(goes(u))), at = new Set(there.map(goes)); ok(there.length >= G().ids.length * 0.6 && at.size >= Math.min(on.size, G().ids.length) * 0.4, `${there.length} of ${G().ids.length} are on it or on the way, over ${at.size} of its ${on.size} provinces`);
    // by hand
    const u0 = units(G().ids).find((u) => u.order?.kind === 'MOVE')!; order('Halt', () => U().halt(u0.id)); ok(!!SO.useStanding.getState().apart[u0.id] && Object.keys(SO.useStanding.getState().apart).length === 1, 'a unit we stopped ourselves has left its order, and only that one');
    later(1); SO.standingWeek(hours()); ok(!units([u0.id])[0].order, 'the group leaves it where it stands'); SO.giveBack([u0.id]); ok(!SO.useStanding.getState().apart[u0.id], 'until it is given back');
    // the odds
    const tryAt = (mark: number) => { SO.setMark(G().name, mark); SO.useStanding.setState((s) => ({ groups: s.groups.map((g) => ({ ...g, tried: {} })) })); const r = SO.orderGroup(G().name, 'push'); ok(r.ok, r.reason ?? 'it advances'); return units(G().ids).filter((u) => controllerOf(goes(u)) === 'PAK').length; };
    const back = () => U().units.map((u) => ({ ...u })), was = back(), bold = tryAt(0.4); useUnitStore.setState((s) => ({ units: was, rev: s.rev + 1 })); const shy = tryAt(1.01); ok(bold > 0 && shy === 0, `with 4 in 10 asked, ${bold} attack; with the impossible asked, ${shy}`);
    ok(SO.useStanding.getState().done.some((d) => /army: .*no attack: nowhere better/.test(d)), SO.useStanding.getState().done.slice(-1)[0] ?? 'nothing told'); plain(SO.useStanding.getState().done, 'what is told');
    // back a province
    const line = G().line!, near = (l: readonly number[]) => l.map(zoneProvince).filter((p) => [...neighbours(p)].some((q) => controllerOf(q) === 'PAK')).length / l.length, fell = SO.orderGroup(G().name, 'back'); ok(fell.ok && G().aim === 'hold' && near(G().line!) < near(line), fell.reason ?? `it stands farther back: ${Math.round(near(G().line!) * 100)}% of its line at the border, ${Math.round(near(line) * 100)}% before`);
    // a goal on their ground
    const goal = frontierWith('PAK', 'IND').filter((p) => controllerOf(p) === 'PAK')[0]; ok(SO.setFront(G().name, [mainZone(goal)]).ok && G().aim === 'push' && !!G().goal, 'a line on their ground is where it goes');
    useUnitStore.setState((s) => ({ control: { ...s.control, [goal]: 'IND' }, rev: s.rev + 1 })); later(1); SO.standingWeek(hours()); ok(G().aim === 'hold' && !G().goal, 'and once it is ours, it holds it');
    const weak = units(G().ids).find((u) => !SO.useStanding.getState().apart[u.id])!; useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === weak.id ? { ...u, strength: 0.3, order: undefined } : u)) })); later(1); SO.standingWeek(hours());
    const after = units([weak.id])[0]; ok(!!after.order || U().installations.some((b) => b.nation === 'IND' && b.province === after.location) || SO.useStanding.getState().done.some((d) => /heal/.test(d)), 'a tired unit is sent back');
    useDiplomacyStore.setState((s) => { const wars = { ...s.wars }; delete wars[pk]; return { wars }; }); ok(!SO.orderGroup(G().name, 'push').ok, 'in peace it does not advance'); SO.dropGroup(G().name); ok(!SO.useStanding.getState().groups.length, 'and it can be let go');
  });

  run('govern: 14. standing orders: keep so many units, keep a stock above a line, with the same prices, and ask when stuck', () => {
    freshCampaign('IND'); useSimStore.setState({ treasury: 3e11 });
    const have = SO.haveOf('INFANTRY'); ok(SO.addUnitRule('INFANTRY', have + 3).ok, 'a rule'); const t0 = cash(); later(1); SO.standingWeek(hours());
    ok(SO.haveOf('INFANTRY') > have && SO.haveOf('INFANTRY') <= have + 3, `${SO.haveOf('INFANTRY') - have} started`); void t0; for (let i = 0; i < 12; i++) { later(1); SO.standingWeek(hours()); }
    ok(SO.haveOf('INFANTRY') <= have + 3, 'never more than asked');
    spendBag('IND', { RARE: stockOf('IND', 'RARE') }, 'Used'); SO.addStockRule('RARE', 60); const t1 = cash(); later(1); SO.standingWeek(hours()); const said = SO.useStanding.getState();
    ok(stockOf('IND', 'RARE') > 0 || said.done.some((d) => /bought/.test(d)) || !!said.rules.find((r) => r.kind === 'stock')?.stuck, `${said.done.join(' ')} ${said.rules.find((r) => r.kind === 'stock')?.stuck ?? ''}`); ok(t1 - cash() <= STANDING.spend * t1 + 1, 'within its share of the treasury');
    useSimStore.setState({ treasury: 0 }); SO.addUnitRule('ARMOURED', 500); const n = news().length; later(1); SO.standingWeek(hours()); const told = news().length - n; later(1); SO.standingWeek(hours());
    ok(told >= 1 && news().length - n === told, 'stuck, it asks once and not every turn'); plain([...news().slice(0, 4).flatMap((e) => [e.headline, e.detail]), ...SO.useStanding.getState().rules.map(SO.ruleWords)], 'what it says');
    for (let i = 0; i < 12; i++) SO.addStockRule((Object.keys(STOCKS) as (keyof typeof STOCKS)[])[i % Object.keys(STOCKS).length], 5); ok(SO.useStanding.getState().rules.length <= STANDING.rules, 'there is a limit');
    ok(SO.unitWords('INFANTRY', 1) === 'infantry brigade' && SO.unitWords('INFANTRY') === 'infantry brigades' && SO.unitWords('SAM_LONG') === 'long-range air defence batteries', `one and many of a kind: ${SO.unitWords('SAM_LONG')}`);
    const b = snapshot(); later(1); useSimStore.setState({ treasury: 3e11 }); SO.standingWeek(hours()); closeTurn(b, 3); const acc = news().find((e) => e.kind === 'account')!; ok(!SO.useStanding.getState().done.length || acc.report!.some((s) => s.title === 'Done for us'), 'the turn account has a part for it');
  });

  run('govern: 15. the game itself ends when the whole world is ours and quiet', () => {
    freshCampaign('RUS'); const all = [...W().provinces.values()].filter((p) => !p.isSea && p.nationId && p.data.population > 0).map((p) => p.id); GL.goalsDay(24); W().transfer(all, 'RUS');
    const pid = all[5]; usePoliticsStore.setState((s) => ({ breakaways: { ...s.breakaways, [pid]: { provinceId: pid, since: 0, strength: 50, entrenched: false } as never } })); useSimStore.setState({ gameHours: 24 * 14 }); GL.goalsDay(hours()); ok(!useReign.getState().end, 'not while one province is in revolt');
    usePoliticsStore.setState({ breakaways: {} }); useSimStore.setState({ gameHours: 24 * 21 }); GL.goalsDay(hours()); ok(useReign.getState().end?.cause === 'world', 'then it ends');
    freshCampaign('RUS'); ok(!useReign.getState().end && land('RUS').length < all.length, 'and a new campaign starts on the old borders');
  });

  run('govern: 16. a safe start: nobody attacks us in the first turns unless we began it, and fewer questions; the advisor always has one thing to say', () => {
    freshCampaign('POL'); ok(earlyDays() && ACTING_POWERS.filter((n) => n !== 'POL').every((n) => warMood(n, 'POL') === 0 && !wouldFight(n, 'POL', 0)), 'no country may start a war on us');
    ok(!safeFrom('RUS', 'UKR'), 'the others have no such luck'); useDiplomacyStore.setState((s) => ({ sanctions: { ...s.sanctions, [dirKey('POL', 'RUS')]: ['SANCTIONS'] as never } })); ok(!safeFrom('RUS', 'POL') && safeFrom('DEU', 'POL'), 'we sanction somebody: that one may');
    later(SAFE_START.turns); ok(!safeFrom('DEU', 'POL'), 'and after a season everybody may');
    for (const n of ['EST', 'IND', 'USA', 'NGA']) { freshCampaign(n); const a = advice(); ok(a.length > 0 && a.every((x) => x.text && x.why && (x.go || x.stock || x.build || x.unit || x.pid !== undefined)), `${n}: ${a[0].text}. ${a[0].why}`); plain(a.flatMap((x) => [x.text, x.why]), 'the advice'); }
    freshCampaign('EST'); useSimStore.setState({ treasury: 0 }); spendBag('EST', { FOOD: stockOf('EST', 'FOOD') }, 'Used'); ok(advice().some((x) => x.id === 'broke' || x.id === 'stock' || x.id === 'build' || x.id === 'research'), 'it sees what is wrong');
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
    plain(nextTurnMoney().lines.map((l) => l.label), 'its lines'); ok(Object.values(STRIKE_LABEL).every((l) => /weapon|bomb/.test(l)), Object.values(STRIKE_LABEL).join(', '));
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
    const go = () => { freshCampaign('IND'); useSimStore.setState({ treasury: 3e11 }); M.mobilise(1); war('IND', 'PAK'); SO.groupOnFront('PAK'); SO.orderGroup('First army', 'push'); SO.addUnitRule('INFANTRY', SO.haveOf('INFANTRY') + 2); O.setStandingGuard(2); play(0.5); return JSON.stringify([M.useManpower.getState(), O.useOccupation.getState(), SO.useStanding.getState(), GL.useGoals.getState(), Math.round(cash())]); };
    const one = go(), two = go(); ok(one === two, 'the same twice');
    flushDeferred(); const keys = Object.keys(captureCampaign(localStorage as never)); ok(['aetherion-manpower', 'aetherion-occupation', 'aetherion-standing', 'aetherion-goals'].every((k) => keys.includes(k)), 'all of it is in the save'); void controlState;
  });
}
