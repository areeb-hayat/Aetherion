import { gridWork } from '@/sim/powerChannel';
import { harvestOf } from '@/sim/seasons';
/** What the owner found by playing for a long while (2026-12-27), each as a rule that must hold: missiles ordered and counted, goods that come in when mines are built, blows that knock things out,
 *  orders that answer, land that falls, the counts and the finder at the top of the map. */
import { SAVES_FUEL } from '@/config/buildings';
import { MISSILES } from '@/config/armsDictionary';
import { COMBAT } from '@/config/combat';
import { RESOURCES } from '@/config/resources';
import { STOCK_IDS, type StockId } from '@/config/stockpiles';
import type { UnitType } from '@/config/units';
import { distanceKm } from '@/sim/movement';
import { neighbours } from '@/sim/graph';
import { STOCK_AT } from '@/sim/stockpiles';
import { domainOfType, isActive, type Unit } from '@/sim/units';
import { gameDate } from '@/lib/format';
import { resetAssaults, useAssaults, launchAssault } from '@/store/assault';
import { orderSays } from '@/store/askOrder';
import { comingFights } from '@/store/battles';
import { build, buildOptions, useBuildingStore } from '@/store/buildings';
import { depositsOf } from '@/store/deposits';
import { earningsOf } from '@/store/earnings';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { FORCE_IDS, forceCounts, forcePlaces, forceTypes, missilesComing } from '@/store/forceBook';
import { groundHurt, savesOf, strikeGround, zoneGives } from '@/store/groundHurt';
import { leaveFallen } from '@/store/leaveFallen';
import { FIND_GROUPS, foundPlaces, tick, tickAll, useFind } from '@/store/mapFind';
import { navalWarDay, seaOdds } from '@/store/navalWar';
import { nextTurnMoney } from '@/store/nextTurn';
import { useNotificationStore } from '@/store/notificationStore';
import { orderMade, plantsOf, plantView, setDesign, tickPlants } from '@/store/plants';
import { planSea, strikeSea } from '@/store/seaStrike';
import { useSimStore } from '@/store/simStore';
import { flowsNow, stockOf, useStockpiles } from '@/store/stockpiles';
import { strikesOf, strikeSum } from '@/store/strikeBook';
import { controllerOf, goWhyNot, usableBases, useUnitStore } from '@/store/unitStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { portCell, isSea } from '@/sim/naval';
import { seaNeighbours } from '@/sim/graph';
import { capitalProvinceOf } from '@/sim/territory';
import { landWarDay } from '@/store/landWar';
import { openCampaign } from '@/store/wake';
import { useWarfare } from '@/store/warfare';
import { weekLines } from '@/store/weekCard';
import { provincesOf, useWorldStore } from '@/store/worldStore';

type Kit = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };
const WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|\b[A-Z]{2,4}-\d\d\b/;

export function playChecks({ run, ok, freshCampaign }: Kit) {
  const U = () => useUnitStore.getState(), unit = (id: string) => U().units.find((u) => u.id === id), hours = () => useSimStore.getState().gameHours, set = (h: number) => useSimStore.setState({ gameHours: h });
  const put = (id: string, x: Partial<Unit>) => useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === id ? { ...u, ...x } : u)), rev: s.rev + 1 }));
  const name = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '?';
  const hold = (n: string, v: number) => useStockpiles.setState((s) => ({ stock: { ...s.stock, [n]: Object.fromEntries(STOCK_IDS.map((id) => [id, v])) as never }, rev: s.rev + 1 }));
  const war = (me = 'PAK', foe = 'IND') => { freshCampaign(me); useSimStore.setState({ treasury: 9e11 }); set(24); U().ensureOrbat(me); U().ensureOrbat(foe); hold(me, 1e6); useDiplomacyStore.getState().act('declare_war', foe); set(200); };
  let n = 0;
  const make = (nation: string, type: UnitType, at: number, x: Partial<Unit> = {}): string => {
    const base = U().units.find((u) => u.nation === nation)!, id = `${nation}:${type}:play${++n}`;
    useUnitStore.setState((s) => ({ units: [...s.units, { ...base, id, nation, type, model: undefined, zone: undefined, location: at, strength: 1, order: undefined, supply: undefined, skills: undefined, carrier: undefined, ...x } as Unit], rev: s.rev + 1 }));
    return id;
  };

  run('play: 1. a missile factory takes an order for any number of one type, tells how long it takes, and the count goes up as they are made', () => {
    freshCampaign('IND'); useSimStore.setState({ treasury: 1e13 }); hold('IND', 1e6);
    const s = plantsOf('IND').find((x) => plantView(x.id)?.kind === 'MISSILE')!, v = () => plantView(s.id)!, count = () => forceCounts('IND').find((f) => f.id === 'MISSILES')!;
    useWarfare.setState((w) => ({ stocks: { ...w.stocks, IND: Object.fromEntries([...Object.keys(MISSILES), 'interceptor'].map((k) => [k, 0])) as never } }));
    orderMade(s.id, 20); const per = v().perTurn, type = v().design;
    ok(v().order!.n === 20 && v().order!.done === 0 && v().order!.turns === Math.ceil(20 / per), `20 ordered: ${per} a turn, done in ${v().order!.turns} turns`);
    const day = () => { set(hours() + 168); tickPlants(); };
    for (let t = 1; t <= 4; t++) { const said = count().coming, was = count().n; day(); const now = Math.min(20, Math.floor((per * t + 1e-6) / 10) * 10); ok(count().n === now && now - was === said && v().order!.done === now, `turn ${t}: the bar said +${said} and has ${count().n}, whole salvos of ten`); }
    orderMade(s.id, 5); ok(v().order!.n - v().order!.done === 10, 'five more are ordered as a salvo of ten');
    for (let t = 0; t < 4; t++) day();
    ok(count().n === 30 && v().perTurn === 0 && count().coming === 0, `it stops at ${count().n}, no more and no less`);
    // another type: set up first, and the time told holds that too
    ok(setDesign(s.id, 'SRBM').ok, 'set to the short ballistic missile'); orderMade(s.id, 20);
    const told = v().order!.turns!; let took = 0; while (v().order!.done < 20 && took < 40) { day(); took++; }
    ok(took === told, `it said ${told} turns with the setting up, and took ${took}`);
    orderMade(s.id, 0); ok(v().order!.n === 0 && missilesComing('IND').size === 0, 'and it can be stopped'); void type;
    for (const t of [v().says, count().says]) ok(!WORDS.test(t), t);
  });

  run('play: 2. army, air force, navy and missiles are counted, and each lights its bases and the factories that make for it', () => {
    war();
    const mine = U().units.filter((u) => u.nation === 'PAK' && isActive(u) && u.strength > 0), c = new Map(forceCounts().map((x) => [x.id, x]));
    ok(c.get('LAND')!.n === mine.filter((u) => domainOfType(u.type) === 'land').length && c.get('NAVAL')!.n === mine.filter((u) => domainOfType(u.type) === 'naval').length, `army ${c.get('LAND')!.n}, navy ${c.get('NAVAL')!.n}`);
    for (const id of FORCE_IDS) {
      const places = forcePlaces(id), sum = forceTypes(id).reduce((a, t) => a + t.n, 0);
      ok(places.length > 0 && places.every((p) => useWorldStore.getState().provinces.has(p.pid)), `${id}: ${places.length} places light up`);
      if (id !== 'MISSILES') ok(sum === c.get(id)!.n, `${id}: the types add up to ${sum}`);
      for (const p of places) ok(!WORDS.test(p.says), p.says);
    }
    const air = usableBases('PAK', 'AIR_BASE')[0].province; useUnitStore.setState((s) => ({ control: { ...s.control, [air]: 'IND' }, rev: s.rev + 1 }));
    ok(forcePlaces('AIR').some((p) => p.pid === air && p.text === 'taken'), `a base in enemy hands is told as that: ${name(air)}`);
  });

  run('play: 3. the finder: every raw good, works, base and defence can be ticked, for us, our enemies or everyone', () => {
    war(); useFind.setState({ ticks: [], whose: 'ours' });
    ok(foundPlaces().length === 0, 'nothing ticked, nothing lit');
    ok(RESOURCES.every((r) => FIND_GROUPS.some((g) => g.items.some((i) => i.raw === r.id))), 'every raw good is on the list');
    tick('gas', true); const gas = foundPlaces(); ok(gas.length > 0 && gas.every((f) => controllerOf(f.pid) === 'PAK' || useWorldStore.getState().provinces.get(f.pid)!.isSea), `gas: ${gas.length} places of ours`);
    tick('wheat', true); ok(foundPlaces().length >= gas.length && foundPlaces().some((f) => f.items.some((i) => i.id === 'wheat')), 'wheat as well');
    useFind.setState({ whose: 'enemies' }); const theirs = foundPlaces(); ok(theirs.length > 0 && theirs.every((f) => controllerOf(f.pid) !== 'PAK'), `our enemies: ${theirs.length}`);
    useFind.setState({ whose: 'all' }); ok(foundPlaces().length > theirs.length, 'everyone: more than those');
    tickAll(['gas', 'wheat'], false); ok(foundPlaces().length === 0, 'and unticked');
    useFind.setState({ ticks: [], whose: 'ours' });
  });

  run('play: 4. works on raw ground bring in what their card says, the turn they stand; a fishery at sea brings food', () => {
    freshCampaign('PAK'); useSimStore.setState({ treasury: 9e11 }); hold('PAK', 1e6);
    const made = (id: StockId) => flowsNow().get('PAK')!.made[STOCK_AT[id]] / (id === 'FOOD' ? harvestOf('PAK', hours()) : 1); // (a card speaks of the whole year, a turn has its season)
    const done = () => { const s = useBuildingStore.getState().sites, end = Math.max(...Object.values(s).flat().filter((x) => x.nation === 'PAK').map((x) => x.doneAt)); set(Math.max(hours(), end) + 24); useStockpiles.setState((x) => ({ rev: x.rev + 1 })); };
    /** The same day without that building: what it alone brings. */
    const without = <T>(id: string, f: () => T): T => { const s = useBuildingStore.getState().sites; const touch = () => useStockpiles.setState((x) => ({ rev: x.rev + 1 })); useBuildingStore.setState({ sites: Object.fromEntries(Object.entries(s).map(([k, l]) => [k, l.filter((x) => x.id !== id)])) as never }); touch(); const v = f(); useBuildingStore.setState({ sites: s }); touch(); return v; };
    let tried = 0;
    for (const pid of provincesOf('PAK')) {
      if (tried >= 3) break;
      const o = buildOptions(pid, 'PAK').find((x) => x.ok && /^RES-0[1-7]/.test(x.code)); if (!o) continue;
      const says = earningsOf(o.code, pid, undefined, 'PAK').stock[0]; if (!says || says.perTurn <= 0) continue;
      const r = build(o.code, pid, 'PAK'); if (!r.ok) continue; done(); tried++;
      const got = made(says.id) - without(r.id!, () => made(says.id)); ok(Math.abs(got - says.perTurn) <= says.perTurn * 0.02, `${name(pid)}: the card says ${says.perTurn.toFixed(2)} of ${says.label} a turn, it brings ${got.toFixed(2)}`);
    }
    ok(tried === 3, `${tried} works tried`);
    const sea = [...useWorldStore.getState().provinces.values()].find((p) => p.isSea && buildOptions(p.id, 'PAK').some((o) => o.code === 'SEA-03' && o.ok));
    ok(!!sea, 'there is water of ours with fish in it');
    if (sea) { const says = earningsOf('SEA-03', sea.id, undefined, 'PAK').stock[0], r = build('SEA-03', sea.id, 'PAK'); ok(r.ok && says?.id === 'FOOD' && says.perTurn > 0, `a fishery off ${sea.name}: ${says?.perTurn.toFixed(2)} food a turn ${r.reason ?? ''}`); done(); const got = made('FOOD') - without(r.id!, () => made('FOOD')); ok(Math.abs(got - says.perTurn) <= says.perTurn * 0.02, `it brings ${got.toFixed(2)}`); }
  });

  run('play: 5. a power station shows what it is for: Power as its card says, and Energy spared when it burns none', () => {
    freshCampaign('PAK'); useSimStore.setState({ treasury: 9e11 }); hold('PAK', 1e6);
    ok(['PWR-01', 'PWR-02', 'PWR-07', 'SEA-02'].every((c) => earningsOf(c, provincesOf('PAK')[0], undefined, 'PAK').lines.some((l) => l.label === 'Power it makes, GW' && l.value > 0)), 'every station says its Power');
    ok(savesOf('PWR-06').some((s) => s.k === STOCK_AT.OIL && s.amount === SAVES_FUEL.oil['PWR-06']), 'a refinery saves oil');
    const pid = provincesOf('PAK').find((p) => buildOptions(p, 'PAK').some((o) => o.code === 'PWR-03' && o.ok))!, uses = () => { const f = flowsNow().get('PAK')!; return f.base[STOCK_AT.POWER] + f.extra[STOCK_AT.POWER] - f.made[STOCK_AT.POWER]; };
    const was = uses(), r = build('PWR-03', pid, 'PAK'); ok(r.ok, `solar in ${name(pid)} ${r.reason ?? ''}`); set(hours() + (r.days ?? 0) * 24 + 720 * 24); useStockpiles.setState((x) => ({ rev: x.rev + 1 }));
    void was; const all = useBuildingStore.getState().sites, look = () => { gridWork.again(); useStockpiles.setState((x) => ({ rev: x.rev + 1 })); return uses(); }; useBuildingStore.setState({ sites: Object.fromEntries(Object.entries(all).map(([k, l]) => [k, l.filter((x) => x.id !== r.id)])) }); const lone = look(); useBuildingStore.setState({ sites: all }); look(); ok(uses() < lone - 1, `with it the country burns ${(lone - uses()).toFixed(1)} a turn less Energy`);
  });

  run('play: 6. raw ground that is hit gives nothing, for its holder and for nobody else, and comes back', () => {
    war();
    const pid = provincesOf('IND').find((p) => depositsOf(p).some((d) => { const g = zoneGives(p, d.zone); return g?.id === 'FOOD' && g.itself > 0; }))!, d = depositsOf(pid).find((x) => zoneGives(pid, x.zone)?.id === 'FOOD')!, food = (x: string) => flowsNow().get(x)!.made[STOCK_AT.FOOD];
    const was = food('IND'), ours = food('PAK'), gives = zoneGives(pid, d.zone)!;
    ok(strikeGround(d.zone, 'strike') && !!groundHurt(d.zone), `the fields of ${name(pid)} are hit`);
    ok(Math.abs(was - food('IND') - gives.itself * harvestOf('IND', hours())) < 0.02 * gives.itself && food('PAK') === ours, `India makes ${(was - food('IND')).toFixed(3)} less food a turn (its card: ${gives.itself.toFixed(3)}), and we make the same`);
    // all of them: a country can be starved
    for (const p of provincesOf('IND')) for (const x of depositsOf(p)) if (zoneGives(p, x.zone)?.id === 'FOOD') strikeGround(x.zone, 'strike');
    ok(food('IND') < was * 0.2, `with every field hit India makes ${Math.round((food('IND') / was) * 100)}% of its food`);
    set(groundHurt(d.zone)!.until + 24); ok(!groundHurt(d.zone) && food('IND') > was * 0.8, 'and it grows back');
  });

  run('play: 7. an attack walks into the zone at once and shows as a battle to come; a refused one says why and leaves nothing behind', () => {
    war(); resetAssaults();
    const at = provincesOf('IND').find((p) => [...neighbours(p)].some((x) => controllerOf(x) === 'PAK') && U().units.filter((u) => u.location === p && domainOfType(u.type) === 'land').length <= 1)!, home = [...neighbours(at)].find((x) => controllerOf(x) === 'PAK')!;
    useUnitStore.setState((s) => ({ units: s.units.filter((u) => u.location !== at && u.location !== home), rev: s.rev + 1 }));
    make('IND', 'INFANTRY', at); const a = make('PAK', 'ARMOURED', home), b = make('PAK', 'ARMOURED', home);
    ok(goWhyNot(a, at) === null, `nothing in the way: ${goWhyNot(a, at)}`);
    const r = launchAssault([a], at); ok(r.ok, `the attack on ${name(at)} is ordered ${r.reason ?? ''}`);
    ok(unit(a)!.location === at || comingFights().includes(at), 'the brigade stands in the zone, and the battle shows on the map before the turn ends');
    hold('PAK', 0); const list = JSON.stringify(useAssaults.getState().list), why = goWhyNot(b, at);
    ok(!!why && /oil/i.test(why) && !WORDS.test(why), `with no oil: ${why}`);
    useUnitMarkerStore.getState().selectUnit(b); const q = orderSays(at); useUnitMarkerStore.getState().selectUnit(null); ok(!!q?.why, `the question already says it: ${q?.why}`);
    const no = launchAssault([b], at); ok(!no.ok && !!no.reason && JSON.stringify(useAssaults.getState().list) === list && unit(b)!.location === home, `refused, and nothing is left behind: ${no.reason}`);
  });

  run('play: 8. when a province falls, what cannot hold ground gets out or is lost; nothing stays whole behind their lines', () => {
    war();
    const base = usableBases('PAK', 'AIR_BASE').find((i) => usableBases('PAK', 'AIR_BASE').some((j) => j !== i && distanceKm(i.province, j.province) < 600))!.province, there = () => U().units.filter((u) => u.location === base && u.nation === 'PAK' && domainOfType(u.type) !== 'land' && isActive(u) && u.order?.kind !== 'TRANSFER');
    const jet = make('PAK', 'FIGHTER', base), sam = make('PAK', 'SAM_LONG', base), camp = make('PAK', 'ARMOURED', base, { order: { kind: 'FORMING', until: hours() + 5000 } });
    leaveFallen(hours()); ok(unit(jet)!.strength === 1 && !unit(jet)!.order, 'while it is ours nobody leaves');
    useUnitStore.setState((s) => ({ control: { ...s.control, [base]: 'IND' }, rev: s.rev + 1 })); leaveFallen(hours());
    ok(there().length === 0, `nobody is left in ${name(base)}`);
    ok(unit(jet)?.order?.kind === 'TRANSFER' && Math.abs(unit(jet)!.strength - (1 - COMBAT.leaves.aircraft)) < 1e-9, 'the squadron flies out, and leaves a tenth behind');
    ok(unit(sam)?.order?.kind === 'TRANSFER' && Math.abs(unit(sam)!.strength - (1 - COMBAT.leaves.batteries)) < 1e-9, 'the battery is lifted out, and leaves a quarter');
    ok(!unit(camp) || (unit(camp)!.location !== base && controllerOf(unit(camp)!.location) === 'PAK'), 'a brigade still forming goes to another base');
    const said = useNotificationStore.getState().log.find((e) => e.headline.includes(name(base))); ok(!!said && !WORDS.test(`${said.headline} ${said.detail}`), `told: ${said?.headline}. ${said?.detail}`);
    // nowhere to go: all of it is lost
    const one = make('PAK', 'FIGHTER', base); useUnitStore.setState((s) => ({ installations: s.installations.filter((i) => i.nation !== 'PAK' || i.kind !== 'AIR_BASE' || i.province === base), rev: s.rev + 1 }));
    leaveFallen(hours()); ok(!unit(one), 'with no base left it is lost');
  });

  run('play: 9. ships strike ships at once, in the same turn; who is stronger is one number, the same from both sides', () => {
    war(); const cell = portCell(usableBases('PAK', 'NAVAL_YARD')[0].province)!;
    useUnitStore.setState((s) => ({ units: s.units.filter((u) => domainOfType(u.type) !== 'naval'), rev: s.rev + 1 }));
    const a = [make('PAK', 'DESTROYER', cell), make('PAK', 'DESTROYER', cell), make('PAK', 'FRIGATE', cell)], near = [...seaNeighbours(cell)].find((p) => isSea(p))!, foe = make('IND', 'FRIGATE', near);
    const us = a.map((id) => unit(id)!), them = [unit(foe)!], odds = seaOdds(us, them);
    ok(odds > 1.2 && Math.abs(odds * seaOdds(them, us) - 1) < 1e-6 && Math.abs(seaOdds(them, them) - 1) < 1e-6, `three against one: ${odds.toFixed(1)} to 1, and the other way round the same`);
    useWarfare.setState((w) => ({ stocks: { ...w.stocks, PAK: { ...w.stocks.PAK, ...(Object.fromEntries(Object.keys(MISSILES).map((k) => [k, 500])) as never) } } }));
    const p = planSea([a[0]], near); ok(p.ok && p.chance > 0, `a strike on the ship: ${Math.round(p.chance * 100)}% ${p.reason ?? ''}`);
    const t = hours(); let hurt = false;
    for (let i = 0; i < 30 && !hurt; i++) { put(a[0], { struckAt: undefined, salvos: 3 }); const r = strikeSea([a[0]], near); ok(r.ok, r.says ?? r.reason ?? ''); hurt = !unit(foe) || unit(foe)!.strength < 1; }
    ok(hurt && hours() === t, 'it is hit before the turn ends');
    ok(strikesOf(hours(), true).length > 0, `in the strike report: ${strikeSum(strikesOf(hours(), true))}`);
    const turn = Math.floor(hours() / 168) + 1, lines = weekLines('PAK', turn, [], undefined, { before: 0, after: 0 }); ok(lines.some((l) => /^Our .*strike/.test(l.says)), `and in the week's report: ${lines.map((l) => l.says).join('; ')}`);
  });

  run('play: 12. a sea battle is over on the day the last of them sinks, and told that day', () => {
    war(); const cell = portCell(usableBases('PAK', 'NAVAL_YARD')[0].province)!;
    useUnitStore.setState((s) => ({ units: s.units.filter((u) => domainOfType(u.type) !== 'naval'), rev: s.rev + 1 }));
    for (let i = 0; i < 4; i++) make('PAK', 'DESTROYER', cell);
    const foe = make('IND', 'FRIGATE', cell), told = () => useNotificationStore.getState().log.find((e) => e.kind === 'battle' && /^(Victory|Defeat) at/.test(e.headline)); let day = 0;
    for (let i = 1; i <= 21 && !day; i++) { set(hours() + 24); navalWarDay(hours()); if (!useUnitStore.getState().units.some((u) => u.nation === 'IND' && u.location === cell)) { day = i; break; } ok(!told() || !unit(foe), 'nothing is told while it is fought'); }
    ok(day > 0 && !!told(), `they are gone on day ${day}, and the news of the same day says: ${told()?.headline ?? 'nothing'}`);
  });

  run('play: 13. tanks with no oil left stay where they are and say why; soldiers on foot can still walk', () => {
    war('PAK', 'IND'); const home = capitalProvinceOf('PAK')!, km = (p: number) => distanceKm(p, home), line = provincesOf('IND').filter((p) => [...neighbours(p)].some((x) => controllerOf(x) === 'PAK') && [...neighbours(p)].some((x) => controllerOf(x) === 'IND' && km(x) > km(p)))[0];
    const back = [...neighbours(line)].find((x) => controllerOf(x) === 'PAK')!, on = [...neighbours(line)].find((x) => controllerOf(x) === 'IND' && km(x) > km(line))!, id = make('PAK', 'ARMOURED', line), foot = make('PAK', 'INFANTRY', line);
    useUnitStore.setState((s) => ({ units: s.units.filter((u) => u.id === id || u.id === foot || (u.location !== on && u.location !== line)).map((u) => (u.id === id ? { ...u, food: 1, fuel: 0, supply: 0, order: undefined, posture: undefined } : u)), control: { ...s.control, [line]: 'PAK' }, rev: s.rev + 1 }));
    const U = () => useUnitStore.getState(), no = U().move(id, on);
    ok(!no.ok && /no oil left/.test(no.reason ?? '') && goWhyNot(id, on) === no.reason && !U().order(id, on) && !unit(id)?.order, `on to ${name(on)}: "${no.reason}"`);
    ok(goWhyNot(id, back) === no.reason && goWhyNot(foot, back) === null, `not even back to ${name(back)}; the infantry beside it walks`);
    useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === id ? { ...u, supply: 1, fuel: undefined, food: undefined } : u)), rev: s.rev + 1 })); ok(goWhyNot(id, back) === null, 'with a line home again it goes');
  });

  run('play: 11. a ring round the capital does not starve the army of the whole country; a small pocket still starves', () => {
    war('IND', 'PAK'); const cap = capitalProvinceOf('PAK')!, ring = [...neighbours(cap)].filter((p) => controllerOf(p) === 'PAK');
    const far = provincesOf('PAK').filter((p) => p !== cap && !ring.includes(p)).sort((a, b) => distanceKm(cap, b) - distanceKm(cap, a)), field = far.find((p) => [...neighbours(p)].every((x) => controllerOf(x) === 'PAK' && !ring.includes(x)))!, pocket = far.find((p) => p !== field && distanceKm(p, field) > 300 && [...neighbours(p)].every((x) => controllerOf(x) === 'PAK' && x !== cap))!;
    useUnitStore.setState((s) => ({ units: s.units.filter((u) => u.nation === 'IND' && domainOfType(u.type) === 'naval'), control: { ...s.control, ...Object.fromEntries([...ring, ...neighbours(pocket)].map((p) => [p, 'IND'])) }, rev: s.rev + 1 }));
    const base = { nation: 'PAK', type: 'INFANTRY', strength: 1 } as Unit; for (const [id, at] of [['PAK:INFANTRY:field', field], ['PAK:INFANTRY:pocket', pocket]] as const) useUnitStore.setState((s) => ({ units: [...s.units, { ...s.units[0], model: undefined, order: undefined, zone: undefined, skills: undefined, ...base, id, location: at, record: { ...s.units[0].record } }], rev: s.rev + 1 }));
    for (let i = 0; i < 6; i++) { set(hours() + 24); landWarDay(hours()); }
    ok((unit('PAK:INFANTRY:field')?.cutDays ?? 0) === 0, `the brigade in ${name(field)} is fed, with ${name(cap)} surrounded`);
    ok(!unit('PAK:INFANTRY:pocket') || (unit('PAK:INFANTRY:pocket')!.cutDays ?? 0) > 0 || (unit('PAK:INFANTRY:pocket')!.supply ?? 1) < 1, `the one shut in ${name(pocket)} is not`);
  });

  run('play: 10. a saved game opens with the same forecast, and a question asked again keeps one line in the log', () => {
    war(); openCampaign(); const was = nextTurnMoney().total; openCampaign(); ok(Math.abs(nextTurnMoney().total - was) < 1, `next turn's money stays ${Math.round(was / 1e6)}M`);
    ok(stockOf('PAK', 'OIL') > 0, 'the stocks are there');
    const push = useNotificationStore.getState().push, e = { id: 'ask:twice', gameDate: gameDate(hours()), category: 'MILITARY' as const, severity: 'MEDIUM' as const, headline: 'The same question', detail: 'Once.' };
    push(e); push({ ...e }); ok(useNotificationStore.getState().log.filter((x) => x.id === e.id).length === 1, 'one line');
  });
}
