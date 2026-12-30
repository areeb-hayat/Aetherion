/** A5 (docs/SPEC_ARMS.md 3, 4, 9.5): ships, tanks and guns, and what the infantry carries, out of plants. Registered from run.ts. */
import { mayBuild } from '@/store/dealState';
import { ENRICH, WARHEAD_PLANT } from '@/config/nuclear';
import { enrichers, setResting } from '@/store/warheads';
import { ARMS_BRANCH } from '@/config/research';
import { batchOf, CARRIES_KIT, DESIGNS, GEAR, isKit, kitOf, KITS, pieces, PLANTS, SHIPS, VEHICLES } from '@/config/armsDictionary';
import { MODELS, PLAIN } from '@/config/models';
import { TECHS } from '@/config/research';
import { STOCK_IDS, TURN_DAYS } from '@/config/stockpiles';
import { isRetired } from '@/config/unitSpecs';
import { noticeChoices } from '@/features/notifications/noticeChoices';
import { flushDeferred } from '@/lib/deferredStorage';
import { dayOfBattle, type Fighter } from '@/sim/combat';
import { domainOfType, isActive } from '@/sim/units';
import { useAiTreasury } from '@/store/aiTreasury';
import { aiMarket, armsSellers, hasUseFor, lotOf, placeOrder } from '@/store/armsOrders';
import { workingArsenals } from '@/store/arsenals';
import { buildOptions, useBuildingStore } from '@/store/buildings';
import { dealsTurn } from '@/store/dealDesk';
import { ourPrice as usedPriceOf } from '@/store/usedMarket';
import { newPrice } from '@/store/dealItems';
import { dealsNow } from '@/store/dealState';
import { useNotificationStore } from '@/store/notificationStore';
import { addLine, addMade, giveKit, kitsFor, kitWhyNot, lineOf, MADE_NOTICE, madeOf, mayMake, plantBurn, plantsOf, plantView, orderMade, setDesign, tellMade, tickPlants } from '@/store/plants';
import { aiRecruitMonth, crewOf, modelWhyNot, notMade, wanted } from '@/store/recruit';
import { knows } from '@/store/research';
import { placeBest } from '@/store/placing';
import { useSimStore } from '@/store/simStore';
import { tickStockpiles, useStockpiles } from '@/store/stockpiles';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';

type Tools = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };
const WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|\bdays?\b|\bkm\b|\b[A-Z]{2,4}-\d\d\b/;

export function armsFleetChecks({ run, ok, freshCampaign }: Tools) {
  const T = TURN_DAYS * 24, hours = () => useSimStore.getState().gameHours, cash = () => useSimStore.getState().treasury, U = () => useUnitStore.getState();
  const fill = (n: string, units = 5000) => useStockpiles.setState((s) => ({ stock: { ...s.stock, [n]: Object.fromEntries(STOCK_IDS.map((id) => [id, units])) }, rev: s.rev + 1 }));
  const rich = (n: string, m = 2e12) => { if (n === 'IND') useSimStore.setState({ treasury: m }); else useAiTreasury.setState((s) => ({ money: { ...s.money, [n]: { ...s.money[n], m, at: hours() } as never } })); };
  const start = () => { freshCampaign('IND'); useSimStore.setState({ gameHours: T + 1 }); tickStockpiles(T + 1); for (const n of ['IND', 'FRA', 'USA', 'PAK']) { U().ensureOrbat(n); fill(n); rich(n); } };
  const plant = (n: string, kind: keyof typeof PLANTS) => plantsOf(n).find((s) => s.code === PLANTS[kind].code)!;
  /** Turns of the plants alone, with the depots kept full. */
  const work = (turns: number, n = 'IND') => { for (let i = 0; i < turns; i++) { useSimStore.setState({ gameHours: hours() + T }); fill(n); tickPlants(); } };
  const card = (d: string) => useNotificationStore.getState().toasts.find((t) => t.id === MADE_NOTICE + d);
  const mine = (n = 'IND') => U().units.filter((u) => u.nation === n);

  run('arms: 25. every warship and every tank, gun and carrier we can field is a design', () => {
    const naval = MODELS.filter((m) => !isRetired(m.code) && domainOfType(m.type) === 'naval'), rides = MODELS.filter((m) => !isRetired(m.code) && ['ARMOURED', 'MECHANISED'].includes(m.type));
    for (const m of [...naval, ...rides]) { const d = SHIPS[m.code] ?? VEHICLES[m.code]; ok(!!d && d.name === m.name && d.tech === m.tech && d.cost > 0 && (d.needs.STEEL ?? 0) > 0, `${m.name}: the same name and research, a price and steel`); }
    ok(Object.keys(SHIPS).length === naval.length && !!VEHICLES['FIR-02'] && !!VEHICLES['ADA-01'], `${naval.length} ships, ${Object.keys(VEHICLES).length} vehicles, heavy guns with them`);
    const turns = (d: string) => Math.round(1 / SHIPS[d].perTurn);
    ok(turns('NAV-05') === 6 && turns('NAV-02') === 10 && turns('NAV-03') === 40 && turns('SUB-01') === 12 && VEHICLES['ARM-02'].perTurn === 4 && VEHICLES['FIR-02'].perTurn === 5, 'a line takes as long over each as the spec says');
    ok(batchOf('ARM-02')!.size === 90 && batchOf('FIR-02')!.size === 54 && batchOf('NAV-02')!.size === 1 && batchOf('RIFLES')!.size === 40, 'ninety tanks or fifty-four guns are a brigade, one hull is a ship');
    const needs = (id: string): string[] => { const t = TECHS.find((x) => x.id === id)!; return [...t.needs, ...t.needs.flatMap(needs)]; };
    ok(['carriers', 'submarines', 'missileSubs'].every((t) => needs(t).includes('navalReactors')), 'carriers and submarines come after the reactor');
    for (const t of TECHS.filter((x) => ARMS_BRANCH.has(x.branch))) ok(!WORDS.test(`${t.name} ${t.says}`) && t.says.length <= 120, `${t.name}: ${t.says}`);
    start();
    const old = [...useWorldStore.getState().nations.keys()].sort().find((n) => !knows(n, 'destroyers'))!;
    ok(mayMake('IND', 'NAV-03') && mayMake('IND', 'SUB-02') && mayMake('IND', 'ARM-02') && !mayMake('IND', 'ARM-03') && !!old && !mayMake(old, 'NAV-02') && !mayMake(old, 'ARM-01') && mayMake(old, 'VEH-02'), `who starts with what follows what it knows; lorries and carriers are open to all (not ${useWorldStore.getState().nations.get(old)?.name})`);
    ok(MODELS.filter((m) => !isRetired(m.code) && m.tech && (SHIPS[m.code] || VEHICLES[m.code])).every((m) => (modelWhyNot('NGA', m) === null) === (knows('NGA', m.tech!) || mayBuild('NGA', m.code))), 'and nothing but the research or a licence decides it');
  });

  run('arms: 26. a naval shipyard grows out of a naval base and builds a hull over many turns', () => {
    start();
    const yard = plant('IND', 'SHIP'), n = (c: string) => plantsOf(c).filter((s) => s.code === PLANTS.SHIP.code).length;
    ok(n('USA') === 3 && n('IND') >= 1 && n('NPL') === 0 && n('CHE') === 0, `shipyards at the start follow the fleet: the United States ${n('USA')}, India ${n('IND')}`);
    const ports = new Set(U().installations.filter((i) => i.nation === 'IND' && i.kind === 'NAVAL_YARD').map((i) => i.province));
    ok(plantsOf('IND').filter((s) => s.code === PLANTS.SHIP.code).every((s) => ports.has(s.pid)), 'each stands where a naval base does');
    const w = useWorldStore.getState().provinces, coast = [...w.values()].filter((p) => p.nationId === 'IND' && !p.isSea).map((p) => ({ p, o: buildOptions(p.id, 'IND').find((x) => x.code === PLANTS.SHIP.code) }));
    ok(coast.filter((x) => x.o?.ok).every((x) => ports.has(x.p.id)) && coast.some((x) => /naval base/.test(x.o?.reason ?? '')), 'and a new one can be built nowhere else');
    setDesign(yard.id, 'NAV-04'); orderMade(yard.id, 1); work(PLANTS.SHIP.tool.turns - 1);
    useBuildingStore.setState((b) => ({ sites: Object.fromEntries(Object.entries(b.sites).map(([p, l]) => [p, l.filter((s) => s.nation !== 'IND' || !['IND-05', 'IND-06', 'IND-08', ENRICH.code, WARHEAD_PLANT].includes(s.code) && (s.code !== 'IND-07' || s.id === yard.id))])) }));
    const has = madeOf('IND', 'NAV-04'), m0 = cash(); ok(lineOf(yard.id).part < 1e-6, 'nothing is on the slip yet');
    work(2); const paid = m0 - cash(), price = SHIPS['NAV-04'].cost;
    ok(madeOf('IND', 'NAV-04') === has && Math.abs(paid - price / 2) < price * 0.02, 'half way through a corvette half of it is paid for, and none is there');
    work(2);
    ok(madeOf('IND', 'NAV-04') === has + 1 && Math.abs(m0 - cash() - price) < price * 0.02, 'after four turns it is there, and paid for once');
    work(3); ok(madeOf('IND', 'NAV-04') === has + 1 && /what we ordered is made/.test(plantView(yard.id)!.says) && !plantBurn().has('IND'), plantView(yard.id)!.says);
    const c = card('NAV-04')!; ok(/Corvette built: a /.test(c?.headline ?? '') && !WORDS.test(c.headline + c.detail), `${c?.headline}. ${c?.detail}`);
    const b = noticeChoices(c)[0], n0 = mine().length;
    ok(!!b && (b.label === 'Recruit a crew' || b.label === 'Build a naval base') && !WORDS.test(b.hint ?? ''), `${b?.label}: ${b?.hint}`);
    if (b.label === 'Recruit a crew') { ok(placeBest('NAV-04').ok && mine().length === n0 + 1 && madeOf('IND', 'NAV-04') === has, 'and it joins the fleet'); }
    // short of money it stands still, and pays nothing
    orderMade(yard.id, 5); useSimStore.setState({ treasury: price / 8 }); const m1 = cash(); tickPlants();
    ok(cash() === m1 && /no money/.test(plantView(yard.id)!.says), `it costs nothing while it waits: ${plantView(yard.id)!.says}`);
  });

  run('arms: 27. tanks and guns leave a tank and gun factory one by one and are raised by the brigade', () => {
    start();
    const p = plant('IND', 'VEHICLE'), at = U().installations.find((i) => i.nation === 'IND' && i.kind === 'ACADEMY')!.province;
    ok(!!p && !!plant('PAK', 'VEHICLE') && !plant('CHE', 'VEHICLE') && lineOf(p.id).design === 'ARM-02' && /has no order/.test(plantView(p.id)!.says), 'the big armies open with vehicle plants, at rest');
    ok(MODELS.filter((m) => !isRetired(m.code) && !batchOf(m.code)).map((m) => m.code).sort().join() === 'INF-01,INF-05', 'only militia and rifle brigades are raised for money alone; everything else is made or bought');
    ok(/Takes 90/.test(U().raise('ARMOURED', at).reason ?? '') && !WORDS.test(`${notMade('IND', 'ARM-02')} ${notMade('IND', 'NAV-05')}`), `none in store (${U().raise('ARMOURED', at).reason}): ${notMade('IND', 'ARM-02')}. ${notMade('IND', 'NAV-05')}`);
    ok(U().raise('INFANTRY', at).ok, 'infantry needs no plant');
    for (const s of enrichers('IND')) setResting(s.id, true); orderMade(p.id, 90); const m0 = cash(); work(1);
    ok(lineOf(p.id).part === 4 && madeOf('IND', 'ARM-02') === 0 && Math.abs(m0 - cash() - 4 * VEHICLES['ARM-02'].cost) < 1e5, `four tanks a turn, paid for (${lineOf(p.id).part}, ${madeOf('IND', 'ARM-02')}, ${Math.round(m0 - cash())} for ${4 * VEHICLES['ARM-02'].cost})`);
    work(22); ok(madeOf('IND', 'ARM-02') === 90 && /a brigade can be recruited/.test(card('ARM-02')?.headline ?? ''), `after twenty-three turns: ${card('ARM-02')?.headline}. ${card('ARM-02')?.detail}`);
    const busy = U().units.filter((u) => u.nation === 'IND' && !isActive(u)); useUnitStore.setState((s) => ({ units: s.units.filter((u) => !busy.includes(u)) }));
    fill('IND'); const crew = crewOf('IND', 'ARM-02'), m1 = cash(), r = U().raise('ARMOURED', at); ok(r.ok && madeOf('IND', 'ARM-02') === 0 && Math.abs(m1 - cash() - crew.money) < 1 && crew.money > 0 && (crew.bag.FOOD ?? 0) > 0, `a brigade forms out of them; its soldiers and trucks cost what infantry does ($${(crew.money / 1e9).toFixed(2)}B), and the tanks are not paid for twice`);
    ok(crewOf('IND', 'NAV-02').money === 0 && crewOf('IND', 'AIR-02').money === 0, 'a ship or a squadron needs nothing more');
    ok(!setDesign(p.id, 'NAV-05').ok && setDesign(p.id, 'FIR-02').ok && !setDesign(plant('IND', 'SHIP').id, 'ARM-02').ok, 'a tank and gun factory makes no ships, and a naval shipyard no tanks');
    for (const d of [...Object.keys(SHIPS), ...Object.keys(VEHICLES), ...Object.keys(KITS), ...Object.keys(GEAR)]) { addMade('IND', d, batchOf(d)!.size * 2); tellMade(d); const c = card(d)!; ok(!WORDS.test(`${c.headline} ${c.detail} ${pieces(1, d)} ${pieces(3, d)}`), `${c.headline}. ${c.detail}`); }
  });

  run('arms: 28. the ammunition factory grows into a weapons factory; its weapons go to the infantry', () => {
    start();
    const site = Object.values(useBuildingStore.getState().sites).flat().find((s) => s.nation === 'IND' && s.code === PLANTS.ARMS.code)!, v = () => plantView(site.id)!, ammo = workingArsenals(hours()).length;
    ok(!!site && v().level === 0 && /ammunition only/.test(v().says) && !plantsOf('IND').some((s) => s.id === site.id), `before: ${v().says}`);
    const m0 = cash(); ok(addLine(site.id).ok && cash() < m0 && v().growing !== null, `it is ordered for ${v().growCost}`);
    work(PLANTS.ARMS.grow.turns + 1); ok(v().level === 1 && workingArsenals(hours()).length === ammo, 'it has a line for weapons, and makes its ammunition as before');
    ok(v().design === 'ANTI_TANK' && v().designs.length === Object.keys(GEAR).length + Object.keys(KITS).length && v().designs.some((d) => /research/i.test(d.why ?? '')), 'it starts on anti-tank weapons; the newest things need research');
    orderMade(site.id, 40); work(5); ok(madeOf('IND', 'ANTI_TANK') === 40 && /enough for a brigade/.test(card('ANTI_TANK')?.headline ?? ''), `forty sets: ${card('ANTI_TANK')?.headline}. ${card('ANTI_TANK')?.detail}`);
    const b = noticeChoices(card('ANTI_TANK')!)[0]; ok(b?.label === 'Give them to a brigade' && !WORDS.test(b.hint ?? ''), `${b?.label}: ${b?.hint}`); ok(giveKit('ANTI_TANK').ok, 'they are given');
    const with1 = mine().filter((u) => u.kit?.includes('ANTI_TANK')); ok(with1.length === 1 && CARRIES_KIT.includes(with1[0].type) && madeOf('IND', 'ANTI_TANK') === 0, 'one infantry brigade carries them');
    ok(!giveKit('ANTI_TANK').ok && !!kitWhyNot(with1[0], 'ANTI_TANK') && !!kitWhyNot(mine().find((u) => u.type === 'ARMOURED')!, 'ANTI_TANK'), 'nobody gets them twice, and tanks do not take them');
    addMade('IND', 'RIFLES', 40); addMade('IND', 'SMART_RIFLES', 40); ok(kitsFor(with1[0]).length === 2 && giveKit('RIFLES', with1[0].id).ok && giveKit('SMART_RIFLES', with1[0].id).ok, 'a brigade can be named for them');
    const now = mine().find((u) => u.id === with1[0].id)!; ok(now.kit!.includes('SMART_RIFLES') && !now.kit!.includes('RIFLES') && !!kitWhyNot(now, 'RIFLES'), 'the better rifle takes the place of the old one');
  });

  run('arms: 29. what the infantry carries tells in a battle', () => {
    const f = (id: string, type: Fighter['type'], kit?: string[]): Fighter => ({ id, type, power: 1, kit });
    const day = (kit: string[] | undefined, foe: Fighter['type']) => dayOfBattle([f('a', foe)], [f('d', 'INFANTRY', kit)], 'OPEN', 0), plain = day(undefined, 'INFANTRY'), tanks = day(undefined, 'ARMOURED');
    ok(day(['RIFLES'], 'INFANTRY').attackerLoss > plain.attackerLoss && day(['SMART_RIFLES'], 'INFANTRY').attackerLoss > day(['RIFLES'], 'INFANTRY').attackerLoss, 'better rifles, heavier losses for the other side');
    const gain = day(['ANTI_TANK'], 'ARMOURED').attackerLoss / tanks.attackerLoss;
    ok(Math.abs(gain - (1 + KITS.ANTI_TANK.armour)) < 1e-6 && Math.abs(day(['ANTI_TANK'], 'INFANTRY').attackerLoss - plain.attackerLoss) < 1e-9, `anti-tank weapons do ${Math.round((gain - 1) * 100)}% more to tanks and nothing more to infantry`);
    ok(Math.abs(day(['BODY_ARMOUR'], 'INFANTRY').lossBy.get('d')! / plain.lossBy.get('d')! - (1 - KITS.BODY_ARMOUR.guard)) < 1e-6, 'body armour brings more of them home');
    const all = kitOf(['SMART_RIFLES', 'ANTI_TANK', 'BODY_ARMOUR', 'SQUAD_DRONES']); ok(all.fire <= 0.3 && all.armour <= 0.6 && all.guard <= 0.15, 'all of it together makes a good brigade better, not another army');
    ok(day([], 'INFANTRY').attackerLoss === plain.attackerLoss, 'and nothing changes for those without');
  });

  run('arms: 30. the other countries fill their ranks out of the same plants, buy what they cannot make, and it all survives a reload', () => {
    start();
    const lose = (n: string, type: string, k: number) => { const gone = new Set(mine(n).filter((u) => u.type === type).slice(0, k).map((u) => u.id)); useUnitStore.setState((s) => ({ units: s.units.filter((u) => !gone.has(u.id)) })); };
    const stand = () => useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.order?.kind === 'FORMING' ? { ...u, order: undefined, strength: 1 } : u)) }));
    const have = (n: string, type: string) => mine(n).filter((u) => u.type === type).length;
    lose('PAK', 'ARMOURED', 6); lose('PAK', 'FRIGATE', 2); lose('PAK', 'AIRBORNE', 99); lose('PAK', 'SPECIAL_FORCES', 99); const tanks = have('PAK', 'ARMOURED'), hulls = have('PAK', 'FRIGATE');
    aiRecruitMonth(hours(), 'IND'); ok(have('PAK', 'ARMOURED') === tanks && have('PAK', 'FRIGATE') === hulls, 'with none made, none is raised');
    for (let t = 1; t <= 80; t++) { rich('PAK'); work(1, 'PAK'); if (t % 4 === 0) { aiRecruitMonth(hours(), 'IND'); stand(); } }
    ok(have('PAK', 'ARMOURED') > tanks && have('PAK', 'FRIGATE') > hulls, `in eighty turns Pakistan has ${have('PAK', 'ARMOURED') - tanks} new tank brigades and ${have('PAK', 'FRIGATE') - hulls} new frigates`);
    ok(have('PAK', 'AIRBORNE') + have('PAK', 'SPECIAL_FORCES') > 0 && plantsOf('PAK').some((s) => s.code === PLANTS.ARMS.code), 'its ammunition factory grew into a weapons factory for its picked troops');
    addMade('PAK', 'BODY_ARMOUR', 40); aiRecruitMonth(hours(), 'IND'); ok(mine('PAK').some((u) => u.kit?.includes('BODY_ARMOUR')), 'and gives its infantry what it has for them');
    ok(armsSellers('ARM-02').length > 3 && armsSellers('NAV-05').length > 2 && armsSellers('NAV-03').every((x) => !!x.why), `${armsSellers('ARM-02').length} countries make tanks, ${armsSellers('NAV-05').length} frigates; nobody sells a carrier`);
    ok(hasUseFor('EGY', 'ANTI_TANK', lotOf('ANTI_TANK'), mine('EGY')), 'infantry weapons find a buyer');
    // ships and tanks change hands on the market
    placeOrder('FRA', 'IND', 'NAV-05', 1, 1e9); fill('FRA'); const m0 = cash(), f0 = madeOf('IND', 'NAV-05');
    for (let t = 0; t < 40 && dealsNow().arms.some((o) => o.buyer === 'IND'); t++) { rich('FRA'); work(1, 'FRA'); dealsTurn(hours()); }
    ok(madeOf('IND', 'NAV-05') === f0 + 1 && cash() < m0 && /Frigate from France/.test(card('NAV-05')?.headline ?? ''), `a frigate comes from abroad: ${card('NAV-05')?.headline}`);
    let orders = 0; const seen = new Set(dealsNow().arms.map((o) => o.id));
    for (let t = 0; t < 104; t += 4) { useSimStore.setState({ gameHours: hours() + 4 * T }); aiMarket(new Set()); for (const o of dealsNow().arms) if (!seen.has(o.id)) { seen.add(o.id); orders += Number(!!SHIPS[o.design] || !!VEHICLES[o.design]); } }
    ok(orders >= 1 && orders <= 80, `${orders} orders for ships, tanks and guns between the others in two years`);
    const old = mine().find((u) => u.type === 'ARMOURED' && isActive(u))!, asks = usedPriceOf(old), fresh = newPrice('IND', 'ARMOURED', old.model ?? PLAIN.ARMOURED!);
    ok(asks > fresh * 0.2 && asks < fresh, 'a used tank brigade goes for less than a new one costs');
    ok(wanted('IND', mine()).length >= 0 && Object.keys(DESIGNS).filter(isKit).length === 5, 'five kinds of infantry weapons');
    giveKit('BODY_ARMOUR'); addMade('IND', 'BODY_ARMOUR', 40); giveKit('BODY_ARMOUR'); addMade('IND', 'VEH-02', 33); flushDeferred();
    ok(/VEH-02/.test(localStorage.getItem('aetherion-plants')!) && /"kit":\["BODY_ARMOUR"/.test(localStorage.getItem('aetherion-units') ?? ''), 'what is made and what is carried are in the save');
  });
}
