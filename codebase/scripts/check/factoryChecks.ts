/** The factory's board, whole units, and placing them (docs/SPEC_CLEAR_PLAY.md 8). Registered from run.ts. */
import { batchOf, BOARD, DESIGNS, isKit, loadOf, PLANTS, SALVO, STUDIED_AT, type PlantKind } from '@/config/armsDictionary';
import { ZONE_CAP } from '@/config/combatDictionary';
import { MODELS } from '@/config/models';
import { TECHS } from '@/config/research';
import { STOCK_IDS, TURN_DAYS } from '@/config/stockpiles';
import { isRetired } from '@/config/unitSpecs';
import { noticeChoices } from '@/features/notifications/noticeChoices';
import { useZoneSelect } from '@/features/units3d/zoneSelect';
import { domainOfType } from '@/sim/units';
import { landZones, zoneProvince } from '@/sim/zones';
import { allFactories, boardOf, doing, idleFactories, pickedOf, restOf, techOf, thenOf } from '@/store/factoryBoard';
import { basesFor, crowdOn, onAnyZone, placeBest, placeUnit, placeWhyNot, readyList, storageOf, zonesFor, zoneSays, askPlace, madeButton } from '@/store/placing';
import { addMade, lineOf, MADE_NOTICE, madeOf, orderMade, plantsOf, plantView, setDesign, setMore, setStudy, setThen, startMaking, studyBill, studyLeft, studyWhyNot, tellMade, tickPlants, workedOn } from '@/store/plants';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { batteryBill, landPlaces, raisedUpkeepPerYear, recruitOptions } from '@/store/recruit';
import { knows, turnsToStudy } from '@/store/research';
import { useNotificationStore } from '@/store/notificationStore';
import { useSimStore } from '@/store/simStore';
import { stockOf, tickStockpiles, useStockpiles } from '@/store/stockpiles';
import { useUIStore } from '@/store/uiStore';
import { roundsOf, useWarfare } from '@/store/warfare';
import { pathOf } from '@/store/weaponPath';

type Tools = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };
const WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|\bdays?\b|\bkm\b|\b[A-Z]{2,4}-\d\d\b|\.\./;

export function factoryChecks({ run, ok, freshCampaign }: Tools) {
  const T = TURN_DAYS * 24, hours = () => useSimStore.getState().gameHours, U = () => useUnitStore.getState(), cash = () => useSimStore.getState().treasury;
  const fill = (n: string) => useStockpiles.setState((s) => ({ stock: { ...s.stock, [n]: Object.fromEntries(STOCK_IDS.map((id) => [id, 5000])) }, rev: s.rev + 1 }));
  const start = (n = 'IND') => { freshCampaign(n); useSimStore.setState({ gameHours: T + 1, treasury: 2e12 }); tickStockpiles(T + 1); for (const x of ['IND', 'PAK', n]) U().ensureOrbat(x); fill(n); };
  const work = (turns: number, n = 'IND') => { for (let i = 0; i < turns; i++) { useSimStore.setState({ gameHours: hours() + T }); fill(n); tickPlants(); } };
  const plant = (kind: PlantKind, n = 'IND') => plantsOf(n).find((s) => s.code === PLANTS[kind].code)!;

  run('board: every design of a kind has its own place on it, and every line runs from left to right', () => {
    start();
    for (const kind of Object.keys(PLANTS) as PlantKind[]) {
      const cells = BOARD[kind], all = Object.keys(DESIGNS).filter((d) => DESIGNS[d].kind === kind), at = Object.values(cells).map((c) => c.join());
      ok(all.every((d) => cells[d]) && Object.keys(cells).every((d) => all.includes(d) || TECHS.some((t) => t.id === d)) && new Set(at).size === at.length, `${kind.toLowerCase()}: all ${all.length} are on the board (${all.filter((d) => !cells[d]).join() || 'none left out'}), no two in one place`);
      const s = plant(kind); if (!s) continue;
      const nodes = boardOf(s.id), by = new Map(nodes.map((n) => [n.id, n]));
      ok(nodes.every((n) => n.from.every((f) => by.has(f) && by.get(f)!.col < n.col)), 'what comes first stands further left');
      for (const n of nodes) { const t = techOf(n.id), can = !t || knows('IND', t) || studyWhyNot(s, t) === null; if (n.open !== can) ok(false, `${n.name}: its line is ${n.open ? 'black' : 'thin'}, and it ${can ? 'can' : 'cannot'} be had or found out`); }
      for (const n of nodes) for (const tab of ['build', 'research'] as const) { const p = pickedOf(s.id, n.id, tab), text = [p.name, p.says, p.note, p.state, p.act?.label, p.act?.hint, n[tab].says, ...p.facts.flat()].filter(Boolean).join(' | '); if (WORDS.test(text)) ok(false, text); }
    }
    for (const f of allFactories()) { const r = restOf(f.id), d = doing(f.id), text = `${f.name} ${r?.says} ${r?.act?.label} ${d.word} ${d.what}`.replaceAll('undefined', ''); ok(!WORDS.test(text), text); }
    ok(idleFactories() === plantsOf('IND').filter((s) => lineOf(s.id).level > 0).length, `${idleFactories()} of ours rest at the start, until we order`);
  });

  run('factory: it builds whole units, keeps what it began, and goes on or rests as it was told', () => {
    start(); const s = plant('AIRCRAFT'), v = () => plantView(s.id)!;
    ok(startMaking(s.id, 'AIR-02').ok && v().bar!.all === 18 && v().bar!.left === 18, 'a squadron of fighters takes eighteen turns, as before');
    const m0 = cash(); work(5); ok(v().bar!.done === 5 && madeOf('IND', 'AIR-02') === 0 && Math.abs(m0 - cash() - 5 * DESIGNS['AIR-02'].cost * 1) / m0 < 0.01, 'after five, five of eighteen are done and paid for');
    const told = pickedOf(s.id, 'HEL-01', 'build').facts.find(([a]) => a === 'Takes')![1];
    ok(startMaking(s.id, 'HEL-01').ok, 'it turns to helicopters'); const say = v().bar!.left; ok(told.startsWith(String(say)), `the board said ${told}, the bar says ${say}`);
    let n = 0; while (!madeOf('IND', 'HEL-01') && n < 60) { work(1); n++; } ok(n === say && madeOf('IND', 'HEL-01') === 18, `and it took ${n}: eighteen at once`);
    ok(v().rest === 'order' && !v().bar, 'then it rests, with no order');
    const back = pickedOf(s.id, 'AIR-02', 'build').facts.find(([a]) => a === 'Takes')![1]; startMaking(s.id, 'AIR-02'); const b = v().bar!;
    ok(b.left === PLANTS.AIRCRAFT.tool.turns - 1 + 13 && back.startsWith(String(b.left)), `back to fighters: thirteen turns of work are left of eighteen, and the setting up (${b.left}; the board said ${back})`);
    setMore(s.id, 1); ok(thenOf(s.id)!.kind === 'build' && (thenOf(s.id) as { more: number }).more === 1, 'one more after this');
    work(b.left + 18); ok(madeOf('IND', 'AIR-02') === 36 && v().rest === 'order', 'two squadrons, then rest');
    setMore(s.id, null); work(40); ok(madeOf('IND', 'AIR-02') >= 36 + 36, 'without end: it goes on');
    orderMade(s.id, 0); startMaking(s.id, 'AIR-02'); setMore(s.id, 3); setMore(s.id, 0); ok(v().order!.n - v().order!.done === loadOf('AIR-02'), 'more can be taken back, down to the one in hand');
  });

  run('factory: missiles come ten at a time, for all the kinds', () => {
    start(); const s = plant('MISSILE'); useWarfare.setState((w) => ({ stocks: { ...w.stocks, IND: Object.fromEntries(Object.keys(roundsOf('IND')).map((k) => [k, 0])) as never } }));
    startMaking(s.id, 'CRUISE'); let n = 0; while (!roundsOf('IND').CRUISE && n < 20) { work(1); n++; }
    ok(roundsOf('IND').CRUISE === SALVO, `after ${n} turns a salvo of ${SALVO} is there at once`);
  });

  run('factory: research asks what a country can pay, and may be followed by the first one built', () => {
    for (const [n, least, most] of [['PAK', 1, 100], ['IND', 1, 70], ['USA', 1, 40], ['NPL', 1, 100], ['KEN', 1, 100]] as const) {
      start(n); const open = TECHS.filter((t) => STUDIED_AT[t.id] && !knows(n, t.id) && t.year <= 2030);
      const bills = open.map((t) => ({ t, turns: turnsToStudy(n, t), money: studyBill(t.id, n).money })), top = bills.reduce((a, b) => (b.turns > a.turns ? b : a), bills[0]);
      ok(!!top && bills.every((b) => b.turns >= least && b.turns <= most && b.money > 0), `${n}: ${bills.length} to work out, none takes over ${most} turns (${top?.t.name}: ${top?.turns}, $${Math.round((top?.money ?? 0) / 1e6)}M a turn)`);
    }
    start(); const s = plant('AIRCRAFT'), left = studyLeft('stealthFighter', 'IND'); ok(setStudy(s.id, 'stealthFighter', 'IND', true).ok, 'set to the stealth fighter, then build one');
    const t = thenOf(s.id)!; ok(t.kind === 'research' && t.build, 'the board shows both'); setThen(s.id, false); ok(!(thenOf(s.id) as { build: boolean }).build, 'the second can be taken back'); setThen(s.id, true);
    ok(plantView(s.id)!.bar!.left === left, `${left} turns, on the bar too`); work(left);
    ok(knows('IND', 'stealthFighter') && lineOf(s.id).design === 'AIR-03' && plantView(s.id)!.bar !== null, `known after ${left} turns, and it is being set up to build the first squadron`);
    ok(workedOn('IND', 'stealthFighter') === 0, 'nothing of it is counted twice');
  });

  const useZoneOf = (n: string): Set<number> => { const out = new Set<number>(); for (const i of U().installations) if (i.nation === n && controllerOf(i.province) === n) out.add(i.province); return out; };
  run('placing: soldiers, guns and launchers on any free zone of ours that our supply reaches; aircraft and ships at their bases', () => {
    start('PAK'); fill('PAK');
    const land = MODELS.filter((m) => !isRetired(m.code) && onAnyZone(m.type)), at = zonesFor('PAK', 'INFANTRY'); ok(at.size > 20, `${at.size} provinces are lit for a brigade, not only the ${U().installations.filter((i) => i.nation === 'PAK' && i.kind === 'ACADEMY').length} with an army base`);
    const pids = [...at.keys()], pid = pids.find((p) => !U().installations.some((i) => i.province === p && i.kind === 'ACADEMY') && at.get(p)!.length > 2)!, z = at.get(pid)![1];
    ok(placeWhyNot('PAK', 'INFANTRY', z) === null && !WORDS.test(zoneSays('INFANTRY', z)), zoneSays('INFANTRY', z));
    const n0 = landPlaces('PAK').used, m0 = cash(), r = placeUnit('INF-01', pid, z); const u = U().units.find((x) => x.nation === 'PAK' && x.location === pid && x.zone === z && x.order?.kind === 'FORMING');
    ok(r.ok && !!u && cash() < m0 && landPlaces('PAK').used === n0 + 1, `infantry stands up on that very zone, with no army base there (${r.reason ?? 'placed'})`);
    useStockpiles.setState((s) => ({ rev: s.rev + 1 })); for (let i = 1; i < ZONE_CAP; i++) { fill('PAK'); placeUnit('INF-01', pid, z); }
    ok(crowdOn(U().units, 'PAK', z) === ZONE_CAP && /most a zone takes/.test(placeWhyNot('PAK', 'INFANTRY', z) ?? '') && !placeUnit('INF-01', pid, z).ok && !(zonesFor('PAK', 'INFANTRY').get(pid) ?? []).includes(z), `${ZONE_CAP} is the most, and it goes dark`);
    const theirs = [...useZoneOf('IND')].filter((p) => controllerOf(p) !== 'PAK').flatMap((p) => landZones(p))[0]; ok(/not our ground/.test(placeWhyNot('PAK', 'INFANTRY', theirs.id) ?? ''), 'never on the ground of others');
    const air = zonesFor('PAK', 'FIGHTER'), bases = basesFor('PAK', 'FIGHTER'); ok(air.size === bases.length && [...air].every(([p, l]) => l.length === 1 && U().installations.some((i) => i.province === p && i.kind === 'AIR_BASE')), `${air.size} air bases with room are lit for a squadron, and nothing else`);
    ok(land.every((m) => domainOfType(m.type) === 'land' || domainOfType(m.type) === 'missile'), 'and launchers go where soldiers go');
    const have = landPlaces('PAK'), some = U().units.find((x) => x.nation === 'PAK' && x.type === 'INFANTRY')!; useUnitStore.setState((s) => ({ units: [...s.units, ...Array.from({ length: have.all - have.used }, (_, i) => ({ ...some, id: `full${i}`, zone: undefined }))] }));
    ok(/Our army is full/.test(placeWhyNot('PAK', 'INFANTRY', at.get(pids[3])![0]) ?? '') && zonesFor('PAK', 'INFANTRY').size === 0, `${landPlaces('PAK').used} of ${landPlaces('PAK').all}: ${placeWhyNot('PAK', 'INFANTRY', at.get(pids[3])![0])}`);
    ok(zonesFor('PAK', 'CRUISE').size > 0, 'a launcher takes no place of the land army');
  });
  run('placing: from what is ready to the zone by clicks, and it costs storage until then', () => {
    start('PAK'); addMade('PAK', 'ARM-02', batchOf('ARM-02')!.size * 2); tellMade('ARM-02');
    const list = readyList(); ok(list.length === 1 && list[0].n === 2 && storageOf('ARM-02') > 0, `two tank brigades wait, $${Math.round(storageOf('ARM-02') / 1e3)}K a turn each`);
    const y0 = raisedUpkeepPerYear('PAK'); addMade('PAK', 'ARM-02', batchOf('ARM-02')!.size); ok(Math.abs(raisedUpkeepPerYear('PAK') - y0 - storageOf('ARM-02') * 52) < 1, 'each one more costs just that much'); addMade('PAK', 'ARM-02', -batchOf('ARM-02')!.size);
    const c = useNotificationStore.getState().toasts.find((t) => t.id === MADE_NOTICE + 'ARM-02')!, b = noticeChoices(c)[0]; ok(b.label === madeButton('ARM-02')!.label && !WORDS.test(`${c.headline} ${c.detail} ${b.label} ${b.hint}`), `${c.headline}. ${c.detail} [${b.label}]`);
    b.run(); const pick = useUIStore.getState().pick!; ok(!!pick && pick.valid.size > 20, `${pick?.label} ${pick?.valid.size} provinces are lit`);
    const pid = [...pick.valid][5], z = zonesFor('PAK', 'ARMOURED').get(pid)![0]; useZoneSelect.setState({ pid, zone: z }); const ask = pick.says!(pid)!;
    ok(!ask.why && !WORDS.test(`${ask.title} ${ask.detail}`), `${ask.title}: ${ask.detail}`); pick.go(pid);
    const u = U().units.find((x) => x.nation === 'PAK' && x.type === 'ARMOURED' && x.order?.kind === 'FORMING')!; ok(u?.zone === z && zoneProvince(z) === pid && madeOf('PAK', 'ARM-02') === batchOf('ARM-02')!.size, 'one brigade of the two forms on that zone');
    ok(useUIStore.getState().pick !== null, 'and the next one is asked for at once'); useUIStore.setState({ pick: null, confirm: null });
    const h = (u.order as { until: number }).until; useSimStore.setState({ gameHours: h }); U().tickUnits(h); const now = U().units.find((x) => x.id === u.id); ok((h - T - 1) / T <= 1 && !!now, 'it stands there next turn');
    addMade('PAK', 'RIFLES', batchOf('RIFLES')!.size); ok(isKit('RIFLES') && askPlace('RIFLES').ok && /Which brigade/.test(useUIStore.getState().pick!.label), 'what the infantry carries asks for a brigade instead'); useUIStore.setState({ pick: null });
  });

  run('launcher: from an order in the missile factory to a battery on the map, the way the card tells', () => {
    start('PAK'); const s = plant('MISSILE', 'PAK'), code = 'FIR-03';
    ok(boardOf(s.id).find((n) => n.id === code)!.build.lit && pickedOf(s.id, code, 'build').act !== undefined, 'the launcher is on the board of the missile factory, for everybody');
    const p = pathOf(code); ok(!!p && p.steps.every((x) => !WORDS.test(`${x.title} ${x.says}`)), p!.steps.map((x) => x.title).join(', '));
    ok(startMaking(s.id, code).ok, 'ordered'); const left = plantView(s.id)!.bar!.left; work(left, 'PAK'); ok(madeOf('PAK', code) === batchOf(code)!.size, `${batchOf(code)!.size} launchers after ${left} turns`);
    const n = U().units.filter((u) => u.nation === 'PAK' && u.model === code).length, r = placeBest(code); ok(r.ok && U().units.filter((u) => u.nation === 'PAK' && u.model === code).length === n + 1 && madeOf('PAK', code) === 0, `a battery stands up (${r.reason ?? 'placed'})`);
    ok(!setDesign(plant('VEHICLE', 'PAK').id, code).ok, 'a tank factory makes none');
  });

  run('launcher: 2. missiles in stock are enough: an air base recruits the battery and its launchers are bought with it (owner, 2026-12-29)', () => {
    start('PAK'); const base = U().installations.find((i) => i.nation === 'PAK' && i.kind === 'AIR_BASE' && !i.lease)!, code = 'ADA-04', option = () => recruitOptions('PAK').find((o) => o.code === code)!;
    const hold = (n: number) => { for (const m of ['SRBM', 'MRBM', 'IRBM', 'GLIDER'] as const) addMade('PAK', m, -roundsOf('PAK')[m]); addMade('PAK', 'SRBM', n); };
    hold(SALVO - 1); ok(!option().ok && /missiles to fire/.test(option().reason ?? '') && !U().raise('BALLISTIC', base.province, code).ok, `without missiles, none: ${option().reason}`);
    ok(!WORDS.test(pathOf(code).steps.map((x) => `${x.title} ${x.says}`).join(' ')) && pathOf(code).steps.some((x) => x.id === 'make'), `and the card says to make them: ${pathOf(code).line}`);
    hold(SALVO); const o = option(), bill = batteryBill('PAK', code)!, c0 = cash(), steel = stockOf('PAK', 'STEEL'); ok(o.ok && o.cost === bill.money && !o.made, `with ${SALVO}, yes, for ${o.cost / 1e6} million`);
    const r = U().raise('BALLISTIC', base.province, code), u = U().units.at(-1)!; ok(r.ok && u.model === code && u.location === base.province && u.order?.kind === 'FORMING', `it forms at the air base (${r.reason ?? 'yes'})`);
    ok(Math.abs(c0 - cash() - bill.money) < 1 && Math.abs(steel - stockOf('PAK', 'STEEL') - bill.bag.STEEL!) < 1e-6 && roundsOf('PAK').SRBM === SALVO, 'money and steel are paid once, the missiles stay in stock');
    addMade('PAK', code, batchOf(code)!.size); ok(batteryBill('PAK', code) === null && option().made?.held === batchOf(code)!.size && option().cost === 0, 'launchers a factory finished are used first, and cost nothing more');
    ok(U().raise('BALLISTIC', base.province, code).ok && madeOf('PAK', code) === 0, 'and leave the store');
  });
}
