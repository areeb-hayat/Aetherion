/** The factory's board, whole units, and placing them (docs/SPEC_CLEAR_PLAY.md 8). Registered from run.ts. */
import { learnWay } from './researchChecks';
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
import { basesFor, moreRoom, noPlace, placeBest, placeUnit, readyList, storageOf, zonesFor, zoneSays, askPlace, madeButton } from '@/store/placing';
import { capOn, zoneOfBase } from '@/store/baseRoom';
import { neighbours } from '@/sim/graph';
import { usePlants, addMade, lineOf, MADE_NOTICE, madeOf, orderMade, plantsOf, plantView, setDesign, setMore, setStudy, setThen, startMaking, studyBill, studyLeft, studyWhyNot, tellMade, tickPlants, workedOn } from '@/store/plants';
import { controllerOf, movesFor, usableBases, useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { useBuildingStore } from '@/store/buildings';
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
  const start = (n = 'IND') => { freshCampaign(n); learnWay(n, 'stealthFighter'); useSimStore.setState({ gameHours: T + 1, treasury: 2e12 }); tickStockpiles(T + 1); for (const x of ['IND', 'PAK', n]) U().ensureOrbat(x); fill(n); };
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
    start(); const s = plant('AIRCRAFT'); usePlants.setState((q) => ({ lines: { ...q.lines, [s.id]: { ...lineOf(s.id), level: 3 } } })); useUnitStore.setState((q) => ({ units: q.units.map((u) => (u.nation === 'IND' && u.type === 'FIGHTER' ? { ...u, record: { ...u.record, exercises: 9 } } : u)) })); const left = studyLeft('stealthFighter', 'IND'); ok(setStudy(s.id, 'stealthFighter', 'IND', true).ok, 'set to the stealth fighter, then build one');
    const t = thenOf(s.id)!; ok(t.kind === 'research' && t.build, 'the board shows both'); setThen(s.id, false); ok(!(thenOf(s.id) as { build: boolean }).build, 'the second can be taken back'); setThen(s.id, true);
    ok(plantView(s.id)!.bar!.left === left, `${left} turns, on the bar too`); work(left);
    ok(knows('IND', 'stealthFighter') && lineOf(s.id).design === 'AIR-03' && plantView(s.id)!.bar !== null, `known after ${left} turns, and it is being set up to build the first squadron`);
    ok(workedOn('IND', 'stealthFighter') === 0, 'nothing of it is counted twice');
  });

  run('placing: a unit forms on a base of its kind with room, on the base\'s own zone; a full base takes nobody until one moves away or it is enlarged', () => {
    start('PAK'); fill('PAK');
    const camps = U().installations.filter((i) => i.nation === 'PAK' && i.kind === 'ACADEMY'), at = zonesFor('PAK', 'INFANTRY'); ok(at.size > 0 && [...at].every(([p, l]) => l.length === 1 && camps.some((i) => i.province === p && zoneOfBase(i) === l[0])), `${at.size} of our ${camps.length} army bases have room, and nothing else is lit`);
    const [pid, [z]] = [...at][0], base = camps.find((i) => i.province === pid)!; ok(!WORDS.test(zoneSays('INFANTRY', z)), zoneSays('INFANTRY', z));
    const free = U().capacity(base) - U().occupancy(base), n0 = landPlaces('PAK').used, m0 = cash(), r = placeUnit('INF-01', pid), u = U().units.at(-1)!;
    ok(r.ok && u.zone === z && u.order?.kind === 'FORMING' && cash() < m0 && landPlaces('PAK').used === n0 + 1 && U().occupancy(base) === U().capacity(base) - free + 1, `it forms on the base (${r.reason ?? 'placed'})`);
    for (let k = 1; k < free; k++) { fill('PAK'); placeUnit('INF-01', pid); } fill('PAK'); const no = placeUnit('INF-01', pid);
    ok(!no.ok && /full: \d+ units stand on it/.test(no.reason ?? '') && !zonesFor('PAK', 'INFANTRY').has(pid), `${no.reason}`);
    const other = landZones(pid).find((x) => x.id !== z && !U().units.some((v) => v.zone === x.id))!; useUnitStore.setState((s) => ({ units: s.units.map((v) => (v.id === u.id ? { ...v, strength: 1, order: undefined } : v)), rev: s.rev + 1 }));
    ok(U().placeOnZone(u.id, other.id).ok && zonesFor('PAK', 'INFANTRY').has(pid) && placeUnit('INF-01', pid).ok, 'one steps over to the next zone: there is room again');
    ok(capOn(z) === ZONE_CAP + base.level - 1 && capOn(other.id) === ZONE_CAP && /Enlarge/.test(moreRoom(pid, 'ACADEMY')?.label ?? '') && /^Go to/.test(moreRoom([...zonesFor('PAK', 'FIGHTER').keys()][0] ?? U().installations.find((i) => i.nation === 'PAK' && i.kind === 'AIR_BASE')!.province, 'AIR_BASE')?.label ?? ''), 'an army base is enlarged, for aircraft it names one with room');
    const air = basesFor('PAK', 'FIGHTER'), guns = basesFor('PAK', 'CRUISE'); ok([...air, ...guns].every((b) => U().installations.some((i) => i.province === b.pid && i.kind === 'AIR_BASE')) && guns.length > 0, `${air.length} air bases have room for a squadron, ${guns.length} for a battery`);
    const b = guns[0], inst = U().installations.find((i) => i.province === b.pid && i.kind === 'AIR_BASE')!, was = U().occupancy(inst); fill('PAK'); const some = U().units.find((x) => x.nation === 'PAK' && x.type === 'INFANTRY')!;
    useUnitStore.setState((s) => ({ units: [...s.units, ...Array.from({ length: b.free }, (_, k) => ({ ...some, id: `gun${k}`, type: 'CRUISE' as const, model: undefined, location: b.pid, zone: b.zone }))], rev: s.rev + 1 }));
    ok(U().occupancy(inst) === was && U().occupancy(inst, 'batteries') === U().capacity(inst) && !basesFor('PAK', 'CRUISE').some((x) => x.pid === b.pid), 'batteries fill their own three places, not those of the squadrons');
    const next = [...neighbours(b.pid)].find((p) => controllerOf(p) === 'PAK' && !useWorldStore.getState().provinces.get(p)!.isSea)!, go = U().move('gun0', next); ok(go.ok && basesFor('PAK', 'CRUISE').some((x) => x.pid === b.pid), `a battery drives off by road (${go.reason ?? 'on its way'})`);
    const have = landPlaces('PAK'); useUnitStore.setState((s) => ({ units: [...s.units, ...Array.from({ length: have.all - have.used }, (_, k) => ({ ...some, id: `full${k}`, zone: undefined }))], rev: s.rev + 1 }));
    ok(/Our army is full/.test(noPlace('INF-01')?.says ?? '') && zonesFor('PAK', 'INFANTRY').size === 0 && zonesFor('PAK', 'CRUISE').size > 0, `${noPlace('INF-01')?.says}; a launcher takes no place of it`);
  });
  run('placing: a civil airport is a home for one squadron, and raises none', () => {
    start('PAK'); const has = new Set(U().installations.filter((i) => i.kind === 'AIR_BASE').map((i) => i.province)), pid = provincesOf('PAK').find((p) => !has.has(p) && landZones(p).length > 2)!, z = landZones(pid)[1], jets = () => U().units.filter((u) => u.nation === 'PAK' && u.type === 'FIGHTER' && !u.order && !u.carrier);
    ok(!usableBases('PAK', 'AIR_BASE').some((i) => i.province === pid), 'no airfield there'); useBuildingStore.setState((s) => ({ sites: { ...s.sites, [pid]: [...(s.sites[pid] ?? []), { id: 'port1', code: 'LIF-05', pid, nation: 'PAK', since: 0, doneAt: 0, zone: z.id, cost: 1 }] } }));
    const field = usableBases('PAK', 'AIR_BASE').find((i) => i.province === pid)!; ok(!!field && U().capacity(field) === 1 && !basesFor('PAK', 'FIGHTER').some((b) => b.pid === pid) && !U().raise('FIGHTER', pid).ok, 'one place, nobody is recruited there');
    const [a, b] = jets(), go = U().rebase(a.id, pid); ok(go.ok && !U().rebase(b.id, pid).ok, `one flies in (${go.reason ?? 'on its way'}), the second is refused: ${movesFor(b.id).find((m) => m.province === pid)?.reason}`);
  });
  run('placing: from what is ready to the zone by clicks, and it costs storage until then', () => {
    start('PAK'); addMade('PAK', 'ARM-02', batchOf('ARM-02')!.size * 2); tellMade('ARM-02');
    const list = readyList(); ok(list.length === 1 && list[0].n === 2 && storageOf('ARM-02') > 0, `two tank brigades wait, $${Math.round(storageOf('ARM-02') / 1e3)}K a turn each`);
    const y0 = raisedUpkeepPerYear('PAK'); addMade('PAK', 'ARM-02', batchOf('ARM-02')!.size); ok(Math.abs(raisedUpkeepPerYear('PAK') - y0 - storageOf('ARM-02') * 52) < 1, 'each one more costs just that much'); addMade('PAK', 'ARM-02', -batchOf('ARM-02')!.size);
    const c = useNotificationStore.getState().toasts.find((t) => t.id === MADE_NOTICE + 'ARM-02')!, b = noticeChoices(c)[0]; ok(b.label === madeButton('ARM-02')!.label && !WORDS.test(`${c.headline} ${c.detail} ${b.label} ${b.hint}`), `${c.headline}. ${c.detail} [${b.label}]`);
    b.run(); const pick = useUIStore.getState().pick!; ok(!!pick && pick.valid.size > 0, `${pick?.label} ${pick?.valid.size} provinces are lit`);
    const pid = [...pick.valid][0], z = zonesFor('PAK', 'ARMOURED').get(pid)![0]; useZoneSelect.setState({ pid, zone: z }); const ask = pick.says!(pid)!;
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
