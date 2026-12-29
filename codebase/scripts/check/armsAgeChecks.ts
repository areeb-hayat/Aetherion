/** A6 (docs/SPEC_ARMS.md 10.5, 11): age and wear, what is done about it, and the other countries' research and plants. Registered from run.ts. */
import { zoneById, zoneProvince } from '@/sim/zones';
import { mainZone } from '@/store/zonePlace';
import { AI_ARMS, batchOf, DESIGNS, MADE, PLANTS, WORKS } from '@/config/armsDictionary';
import { BATTLE, UNIT_LIFE, UNIT_STATE } from '@/config/combatDictionary';
import { neighbours } from '@/sim/graph';
import { landWarDay } from '@/store/landWar';
import { newWar as freshWar } from '@/sim/war';
import { pairKey } from '@/sim/diplomacy';
import { MODELS, PLAIN } from '@/config/models';
import { TECHS } from '@/config/research';
import { STOCK_IDS, TURN_DAYS } from '@/config/stockpiles';
import { isRetired } from '@/config/unitSpecs';
import { noticeChoices } from '@/features/notifications/noticeChoices';
import { flushDeferred } from '@/lib/deferredStorage';
import { conditionOf, lifeOf, wearOf, YEAR_HOURS } from '@/sim/competence';
import { CLOCK, effectiveness, isActive, type Unit } from '@/sim/units';
import { growArms, aiWorksMonth } from '@/store/aiArms';
import { wornChoices, agingMonth, ageView, refit, refitCost, refitWhyNot, retire, successor, tellWorn, upgrade, upgradeWhyNot, WORN_NOTICE, wornOut } from '@/store/aging';
import { useAiTreasury } from '@/store/aiTreasury';
import { useBuildingStore } from '@/store/buildings';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { addMade, lineOf, madeOf, plantsOf } from '@/store/plants';
import { knows, usefulness } from '@/store/research';
import { useSimStore } from '@/store/simStore';
import { tickStockpiles, useStockpiles } from '@/store/stockpiles';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { roundsOf } from '@/store/warfare';

type Tools = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };
const WORDS = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|\bdays?\b|\bkm\b|\b[A-Z]{2,4}-\d\d\b/;

export function armsAgeChecks({ run, ok, freshCampaign }: Tools) {
  const T = TURN_DAYS * 24, S = UNIT_STATE, hours = () => useSimStore.getState().gameHours, cash = () => useSimStore.getState().treasury, U = () => useUnitStore.getState();
  const fill = (n: string) => useStockpiles.setState((s) => ({ stock: { ...s.stock, [n]: Object.fromEntries(STOCK_IDS.map((id) => [id, 5000])) }, rev: s.rev + 1 }));
  const rich = (n: string, m = 2e12) => { if (n === 'IND') useSimStore.setState({ treasury: m }); else useAiTreasury.setState((s) => ({ money: { ...s.money, [n]: { ...s.money[n], m, at: hours() } as never } })); };
  const start = () => { freshCampaign('IND'); useSimStore.setState({ gameHours: T + 1 }); CLOCK.hours = T + 1; tickStockpiles(T + 1); for (const n of ['IND', 'PAK', 'NGA', 'USA']) { U().ensureOrbat(n); fill(n); rich(n); } };
  const mine = (n = 'IND') => U().units.filter((u) => u.nation === n);
  const get = (id: string) => U().units.find((u) => u.id === id);
  const put = (id: string, x: Partial<Unit>) => useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === id ? { ...u, ...x } : u)) }));
  /** Give it this wear by its years alone. */
  const age = (u: Unit, wear: number) => put(u.id, { born: hours() - wear * lifeOf(u) * YEAR_HOURS, wear: undefined });
  const idle = (n: string, type: string) => mine(n).filter((u) => u.type === type && isActive(u) && !u.order && controllerOf(u.location) === n);
  const mean = (n: string) => { const l = mine(n); return l.reduce((t, u) => t + wearOf(u, hours()), 0) / l.length; };

  run('arms: 31. every unit has an age, and each kind its own length of life', () => {
    ok(MODELS.filter((m) => !isRetired(m.code)).every((m) => UNIT_LIFE[m.code] >= 10 && UNIT_LIFE[m.code] <= 60), 'a length of life for everything we can field');
    ok(UNIT_LIFE['INF-01'] > UNIT_LIFE['AIR-02'] && UNIT_LIFE['NAV-03'] > UNIT_LIFE['AIR-02'] && UNIT_LIFE['AIR-02'] > S.missileYears, 'rifles and hulls outlast airframes, and those outlast missiles');
    start();
    ok(U().units.every((u) => u.born !== undefined && u.born <= hours()), 'every unit has a birthday');
    ok(U().units.every((u) => wearOf(u, hours()) < S.worn) && new Set(mine().map((u) => u.born)).size > mine().length * 0.6, 'nobody starts worn out, and they do not all grow old together');
    ok(mean('NGA') > mean('USA') + 0.05 && mean('NGA') > 0.4 && mean('NGA') < 0.7, `an army that is behind is older: ${Math.round(mean('NGA') * 100)}% of its life against ${Math.round(mean('USA') * 100)}%`);
    const a = mine().map((u) => u.born).join(); start(); ok(a === mine().map((u) => u.born).join(), 'the same campaign gives the same ages');
  });

  run('arms: 32. an old unit does less, and a damaged one ages faster', () => {
    start();
    const u = idle('IND', 'ARMOURED')[0], at = (w: number) => { age(u, w); return conditionOf(get(u.id)!, hours()); };
    const curve = [0, 0.3, 0.6, 0.8, 1, 1.25, 1.5, 3].map(at);
    ok(curve[1] === 1 && Math.abs(curve[4] - S.atWorn) < 1e-9 && curve[7] === S.floor && curve.every((x, i) => !i || x <= curve[i - 1]), `sound for most of its life, then less and less: ${curve.map((x) => Math.round(x * 100)).join(', ')}%`);
    age(u, 0.1); const fresh = effectiveness(get(u.id)!); age(u, 1); ok(Math.abs(effectiveness(get(u.id)!) / fresh - S.atWorn) < 1e-3, 'and that is what it fights with, on land, at sea and in the air');
    const [x, y] = idle('IND', 'INFANTRY'); age(x, 0.3); age(y, 0.3); put(x.id, { strength: 0.5 });
    for (let m = 1; m <= 12; m++) agingMonth(hours(), 'IND');
    ok(wearOf(get(x.id)!, hours()) > wearOf(get(y.id)!, hours()) + 0.5 * S.hurt / lifeOf(x) * 0.9 && !get(y.id)!.wear, 'a year at half strength costs it a year and a half more');
  });

  run('arms: 33. worn out: new weapons, the workshops, a while longer, or the end, by one question', () => {
    start();
    const tanks = idle('IND', 'ARMOURED').slice(0, 3); tanks.forEach((u, i) => age(u, 1.05 + i / 100));
    const card = () => useNotificationStore.getState().toasts.flatMap((t) => t.items).find((x) => x.id === `${WORN_NOTICE}ARMOURED`);
    for (const [t, l] of wornOut('IND')) tellWorn(t, l);
    const e = card(); ok(!!e && /^3 of ours are worn out/.test(e.headline), `${e?.headline}. ${e?.detail}`);
    let c = noticeChoices(e!); ok(c.map((x) => x.id).join() === 'upgrade,refit,keep,sell,retire', c.map((x) => `${x.label} (${x.hint})`).join(' | '));
    ok(c.every((x) => !WORDS.test(`${x.label} ${x.hint}`)) && !WORDS.test(`${e!.headline} ${e!.detail}`), 'in plain words');
    { const jet = idle('IND', 'FIGHTER')[0]; age(jet, 1.05); ok(wornChoices('FIGHTER').some((x) => x.id === 'sell'), 'a worn squadron may be sold too'); age(jet, 0.3); }
    ok(/^Needs 90/.test(upgradeWhyNot(get(tanks[0].id)!) ?? ''), 'new tanks have to be made first');
    const asked = c[0].run() as string; ok(!card() && !wornOut('IND').has('ARMOURED') && !WORDS.test(asked), `asked of a plant, the question rests: ${asked}`);
    useSimStore.setState({ gameHours: hours() + (S.askMade + 1) * T }); for (const [t, l] of wornOut('IND')) tellWorn(t, l); ok(!!card(), 'and comes back when they should be ready');
    // new weapons: one brigade's worth is there
    const next = successor(get(tanks[2].id)!)!; ok(next.code === 'ARM-02', `the next step is the ${next.name.toLowerCase()}`);
    addMade('IND', 'ARM-02', 90); const m0 = cash(), n0 = mine().length; c = noticeChoices(card()!); useNotificationStore.getState().dismiss(`${WORN_NOTICE}ARMOURED`); const said = c[0].run() as string;
    ok(madeOf('IND', 'ARM-02') === 0 && cash() < m0 && mine().length === n0 && /1 of 3/.test(said), `${said}`);
    ok(!!card() && /^2 of ours/.test(card()!.headline), 'what an answer leaves over is asked about again');
    const up = tanks.map((u) => get(u.id)!).find((u) => u.order)!; ok(up.order!.kind === 'FORMING' && up.strength === 0 && wearOf(up, hours()) < 0.01, 'it is out of action while it learns them, and young again');
    // the workshops
    const other = tanks.map((u) => get(u.id)!).filter((u) => !u.order), cost = refitCost(other[0]), m1 = cash();
    ok(refit(other[0].id).ok && Math.abs(m1 - cash() - cost) < 1 && Math.abs(wearOf(get(other[0].id)!, hours()) - S.refit.back) < 0.01, `refurbished for $${(cost / 1e9).toFixed(2)}B it is back in mid-life`);
    // back in service: worth no more to the nation than before
    useSimStore.setState({ gameHours: hours() + 10 * T }); U().tickUnits(hours());
    const back = get(other[0].id)!; ok(isActive(back) && back.strength === 1 && back.raised === undefined, 'it comes back whole, and is not counted as a new brigade');
    age(back, 1.1); ok(refit(back.id).ok, 'a second time'); useSimStore.setState({ gameHours: hours() + 10 * T }); U().tickUnits(hours()); age(back, 1.1);
    ok(/too often/.test(refitWhyNot(get(back.id)!) ?? ''), 'but not for ever');
    // a while longer
    const last = tanks.map((u) => get(u.id)!).find((u) => wornOut('IND').get('ARMOURED')?.some((x) => x.id === u.id) && u.id !== back.id)!;
    for (const [t, l] of wornOut('IND')) tellWorn(t, l);
    noticeChoices(card()!).find((x) => x.id === 'keep')!.run(); ok(!wornOut('IND').has('ARMOURED') && !card(), 'kept: the card goes');
    useSimStore.setState({ gameHours: hours() + (S.askAgain + 1) * T }); ok(!!wornOut('IND').get('ARMOURED')?.some((u) => u.id === last.id), 'and we are asked again later');
    // the end
    const n1 = mine().length, m2 = cash(); ok(retire(last.id).ok && mine().length === n1 - 1 && cash() > m2 && cash() - m2 < cost * 0.2, 'retired, it leaves the army, and the scrap brings a little');
    const spent = idle('IND', 'INFANTRY')[0]; age(spent, S.spent + 0.01); agingMonth(hours(), 'IND'); ok(!get(spent.id), 'and nothing serves past repair');
    const v = ageView(idle('IND', 'FIGHTER')[0]); ok(v.life === 30 && !WORDS.test(v.says), `on its card: ${v.says}, ${v.years} of ${v.life} years`);
    const busy = idle('IND', 'INFANTRY')[0]; age(busy, 1.1); put(busy.id, { order: { kind: 'EXERCISE', until: hours() + T } }); ok(/orders/.test(refitWhyNot(get(busy.id)!) ?? '') && !retire(busy.id).ok, 'not while it is under orders');
  });

  run('arms: 38. a brigade that gives up leaves the winner a share of its tanks', () => {
    ok(BATTLE.captured > 0 && BATTLE.captured < 1, 'a share, not all');
    start(); // two brigades alone against ten, with nowhere to go: the engine's own surrender
    const at = mine('PAK').find((u) => u.type === 'ARMOURED')!, pid = at.location, before = madeOf('IND', 'ARM-02');
    useUnitStore.setState((s) => ({ units: s.units.filter((u) => u.nation !== 'PAK' || u.id === at.id) })); put(at.id, { zone: mainZone(pid), strength: 0.6, supply: 0, cutDays: 60 });
    const ours = mine().filter((u) => ['ARMOURED', 'INFANTRY'].includes(u.type)).slice(0, 10); const ring = zoneById(mainZone(pid))!.nb.filter((z) => zoneProvince(z) === pid); ours.forEach((u, i) => put(u.id, { location: pid, zone: ring[i % ring.length], aim: i < 4 ? mainZone(pid) : undefined, order: undefined, strength: 1 }));
    useDiplomacyStore.setState((s) => ({ wars: { ...s.wars, [pairKey('IND', 'PAK')]: freshWar('IND', 'PAK', hours()) } }));
    for (const p of [...neighbours(pid)]) useUnitStore.setState((s) => ({ control: { ...s.control, [p]: 'IND' } }));
    for (let d = 0; d < 6 && get(at.id); d++) { useSimStore.setState({ gameHours: hours() + 24 }); U().tickUnits(hours()); landWarDay(hours()); }
    ok(!get(at.id), 'it gives up'); const got = madeOf('IND', 'ARM-02') - before; ok(got > 0 && got <= 27, `${got} tanks are ours`);
  });

  run('arms: 34. missiles do not keep, and it all survives a reload', () => {
    start();
    const r0 = roundsOf('IND').CRUISE; agingMonth(12 * 30 * 24, 'IND'); const lost = r0 - roundsOf('IND').CRUISE;
    ok(lost >= Math.floor(r0 / S.missileYears) && lost <= Math.ceil(r0 / S.missileYears), `${lost} of ${r0} cruise missiles scrapped in a year`);
    const r1 = roundsOf('IND').CRUISE; agingMonth(13 * 30 * 24, 'IND'); ok(roundsOf('IND').CRUISE === r1, 'once a year');
    const u = idle('IND', 'ARMOURED')[0]; age(u, 1.1); refit(u.id); flushDeferred();
    const saved = (JSON.parse(localStorage.getItem('aetherion-units')!).state.units as Unit[]).find((x) => x.id === u.id)!;
    ok(saved.refits === 1 && saved.born === get(u.id)!.born && saved.order?.kind === 'FORMING' && saved.order.refit === true, 'its age and the work on it are in the save');
  });

  run('arms: 35. the others see to their old units: new weapons if they have them, the workshops if not', () => {
    start();
    const [a, b, c] = idle('PAK', 'ARMOURED'); for (const u of mine('PAK')) if (wearOf(u, hours()) > 0.9) age(u, 0.5);
    age(a, 1.2); age(b, 1.15); addMade('PAK', 'ARM-02', 90); agingMonth(hours(), 'IND');
    ok(wearOf(get(a.id)!, hours()) < 0.01 && madeOf('PAK', 'ARM-02') === 0 && get(b.id)!.refits === 1, 'the oldest gets the new tanks, the next goes to the workshops');
    age(c, 1.02); agingMonth(hours(), 'IND'); ok(!get(c.id)!.order, 'one just worn out waits for new ones to be made');
    age(c, 1.2); rich('PAK', 0); agingMonth(hours(), 'IND'); ok(!get(c.id)!.order && !!get(c.id), 'without money it serves on');
    age(c, S.spent + 0.1); agingMonth(hours(), 'IND'); ok(!get(c.id), 'until it is past repair');
    rich('PAK'); const d = idle('PAK', 'INFANTRY')[0]; age(d, 1.2); useDiplomacyStore.setState((s) => ({ wars: { ...s.wars, 'PAK|XXX': { attacker: 'PAK', defender: 'XXX', attackerAllies: [], defenderAllies: [], since: 0 } as never } }));
    agingMonth(hours(), 'IND'); ok(!get(d.id)!.order, 'and in a war nobody leaves the line');
  });

  run('arms: 36. the others build the plants they lack, add lines, and see to their steel', () => {
    start();
    const sites = (n: string, code: string) => Object.values(useBuildingStore.getState().sites).flat().filter((s) => s.nation === n && s.code === code);
    const code = PLANTS.VEHICLE.code; useBuildingStore.setState((s) => ({ sites: Object.fromEntries(Object.entries(s.sites).map(([p, l]) => [p, l.filter((x) => x.nation !== 'PAK' || x.code !== code)])) }));
    rich('PAK', 1e6); growArms('PAK', 'ARM-02'); ok(sites('PAK', code).length === 0, 'not without money');
    rich('PAK'); growArms('PAK', 'ARM-02'); ok(sites('PAK', code).length === 1, 'a vehicle plant goes up');
    growArms('PAK', 'ARM-02'); ok(sites('PAK', code).length === 1, 'one at a time');
    useSimStore.setState({ gameHours: hours() + 200 * T }); fill('PAK'); rich('PAK');
    const p = plantsOf('PAK').find((s) => s.code === code)!, d = lineOf(p.id).design; growArms('PAK', d); ok(lineOf(p.id).growUntil !== undefined, 'later, still short, it adds a line');
    growArms('SOM', 'ARM-02'); ok(sites('SOM', code).length === 0, 'a small economy builds none');
    ok(AI_ARMS.every >= 13 && MADE.every((id) => !!WORKS[id].code), 'and never more than one step in a quarter');
    aiWorksMonth('IND'); ok(MADE.every((id) => sites('PAK', WORKS[id].code).every((s) => s.doneAt <= hours())), 'with full depots no works is built');
  });

  run('arms: 37. what the others research follows what they could use', () => {
    start();
    const t = (id: string) => TECHS.find((x) => x.id === id)!;
    const land = ['MNG', 'NPL', 'TCD', 'BOL', 'NER', 'UZB'].find((n) => !knows(n, 'destroyers'))!, use = usefulness(land);
    ok(use(t('destroyers')) < use(t('battleTanks')) && use(t('antiShip')) <= use(t('battleTanks')), 'a country without a navy leaves the destroyers for later');
    const calm = usefulness('PAK'); const peace = [calm(t('newTanks')), calm(t('prefab'))];
    useDiplomacyStore.setState((s) => ({ wars: { ...s.wars, 'PAK|XXX': { attacker: 'PAK', defender: 'XXX', attackerAllies: [], defenderAllies: [], since: 0 } as never } }));
    const hot = usefulness('PAK'); ok(hot(t('newTanks')) > peace[0] && hot(t('prefab')) < peace[1], 'a war turns the laboratories to arms');
    ok(PLAIN.ARMOURED === 'ARM-02' && Object.keys(DESIGNS).length > 30 && batchOf('ARM-02')!.size === 90, 'the tables stand');
  });
}
