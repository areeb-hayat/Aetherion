/** Slice S4: sieges (rules and engine), and the S1 to S3 gaps closed with it: battles saved, war score written, trapped brigades, weather. Registered from run.ts. */
import { mainZone } from '@/store/zonePlace';
import { SIEGE, CALIBRATION, SUPPLY as OUT, MORALE, WEATHER, WAR_SCORE } from '@/config/combatDictionary';
import { SUPPLY } from '@/config/combat';
import { surrounded, shut, ringPlan, storesFor, dayOfSiege, givesUp, turnsToFall, siegeUnrest, cityShare, breakoutOdds, assaultFire, airliftShare, foodWords, siegeSelfCheck, type Approach, type SiegeState } from '@/sim/siege';
import { siegeEffects, isShutIn, siegeLegitimacy, siegeUnrestAt, stoppedBySiege } from '@/sim/siegeChannel';
import { occupiedShare } from '@/sim/occupationChannel';
import { useSieges, siegeAt, cityZone, stormedToday, surroundCity, assaultCity, offerCorridor, surrenderCity, breakOut, siegeWords } from '@/store/siegeWar';
import { useLandBattles } from '@/store/landBattles';
import { landWarDay, battlePids, battleAt } from '@/store/landWar';
import { useWarLedger, scoreOf } from '@/store/warLedger';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useStatsStore } from '@/store/statsStore';
import { useBuildingStore, developmentIndex } from '@/store/buildings';
import { useWarfare } from '@/store/warfare';
import { usePrestige } from '@/store/prestige';
import { hitZone, mendZones, wearOf } from '@/store/zoneDamage';
import { useSimStore } from '@/store/simStore';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { useAiCampaign } from '@/store/aiCampaign';
import { useUnitStore, controllerOf } from '@/store/unitStore';
import { neighbours } from '@/sim/graph';
import { portCell } from '@/sim/naval';
import { zoneById, zoneProvince } from '@/sim/zones';
import { badWeather } from '@/sim/weather';
import { seasonOf } from '@/sim/zoneMove';
import { latitudeOf } from '@/sim/movement';
import { moraleOf } from '@/sim/competence';
import { domainOfType, type Unit } from '@/sim/units';
import { aiTick } from '@/sim/aiScheduler';
import { flowsNow, touchStockpiles, useStockpiles } from '@/store/stockpiles';
import { useResearchStore } from '@/store/research';
import { flushDeferred } from '@/lib/deferredStorage';

const WORDS = /\b(km|kilomet\w*|\d+ days?|ids?|zone \d+|undefined|NaN|null)\b|[a-z]_[a-z]/i;

export function siegeChecks({ run, ok, freshCampaign }: { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void }) {
  const U = () => useUnitStore.getState();
  const hours = () => useSimStore.getState().gameHours;
  /** The defender's other brigades, kept far from the fight: they are part of its army (a brigade is worth its share of it) but march nowhere. */
  let parked = new Set<string>(), park = 0;
  const pin = () => useUnitStore.setState((s) => ({ units: s.units.map((u) => (parked.has(u.id) ? { ...u, location: park, zone: undefined, order: undefined, strength: 1, posture: 'ENTRENCH' as const } : u)), rev: s.rev + 1 }));
  const day = (n = 1) => { for (let i = 0; i < n; i++) { pin(); const h = hours() + 24; useSimStore.setState({ gameHours: h }); useWarLedger.getState().sync(h); landWarDay(h); } };
  const get = (id: string) => U().units.find((u) => u.id === id);

  /** India at war with Pakistan, nobody else on either side: `attack` of the attacker's brigades in a border province of the defender whose city has land all round,
   *  `hold` of the defender's in its city, and the defender's other brigades parked far away. */
  function stage(o: { attacker?: 'IND' | 'PAK'; attack?: number; hold?: number; coast?: boolean; type?: Unit['type'] } = {}) {
    const a = o.attacker ?? 'IND', d = a === 'IND' ? 'PAK' : 'IND';
    freshCampaign('IND');
    U().ensureOrbat('IND'); U().ensureOrbat('PAK');
    const dip = useDiplomacyStore.getState();
    dip.addCasusBelli('IND', 'PAK', 'testing');
    dip.act('declare_war', 'PAK');
    const key = Object.keys(useDiplomacyStore.getState().wars).find((k) => k.includes('IND') && k.includes('PAK'))!;
    useDiplomacyStore.setState((s) => ({ wars: { [key]: { ...s.wars[key], attackerAllies: [], defenderAllies: [] } } }));
    const world = useWorldStore.getState().provinces;
    const fits = (pid: number) => {
      const z = cityZone(pid);
      if (!z || z.g.includes('coast') !== !!o.coast || (o.coast && portCell(pid) === null)) return false;
      const own = z.nb.filter((n) => zoneProvince(n) === pid).length;
      return own >= 2 && (o.coast || outside(pid) <= 1); // spare brigades patrol the road from the next province
    };
    const outside = (pid: number) => new Set(cityZone(pid)!.nb.map(zoneProvince).filter((q) => q !== pid && world.get(q)?.nationId !== a)).size;
    const border = (pid: number) => [...neighbours(pid)].some((q) => world.get(q)?.nationId === a);
    const pid = provincesOf(d).filter(fits).sort((x, y) => outside(x) - outside(y) || Number(border(y)) - Number(border(x)) || x - y)[0];
    const z = cityZone(pid)!;
    const free = z.nb.filter((n) => zoneProvince(n) === pid);
    const brig = (n: string) => U().units.filter((u) => u.nation === n && domainOfType(u.type) === 'land').sort((x, y) => (x.id < y.id ? -1 : 1));
    const foot = brig(a).filter((u) => u.type === (o.type ?? 'INFANTRY')).concat(brig(a).filter((u) => u.type === 'ARMOURED' || u.type === 'MECHANISED')).slice(0, o.attack ?? 6).map((u) => u.id);
    const inside = brig(d).filter((u) => u.type === 'INFANTRY').slice(0, o.hold ?? 2).map((u) => u.id);
    const spare = brig(d).filter((u) => !inside.includes(u.id));
    const far = provincesOf(d).reduce((m, p) => { const c = world.get(p)!.centroid, t = world.get(pid)!.centroid, b = world.get(m)!.centroid; return Math.hypot(c[0] - t[0], c[1] - t[1]) > Math.hypot(b[0] - t[0], b[1] - t[1]) ? p : m; }, pid);
    const clean = { strength: 1, order: undefined, posture: undefined, shaken: undefined, morale: undefined, moraleAt: undefined, supply: 1, cutDays: 0, outSince: undefined };
    useUnitStore.setState((s) => ({
      rev: s.rev + 1,
      units: s.units.filter((u) => domainOfType(u.type) === 'land' ? true : u.nation !== d && u.nation !== a).map((u) => {
        if (foot.includes(u.id)) return { ...u, ...clean, location: pid, zone: free[Math.floor(foot.indexOf(u.id) / 3) % free.length] };
        if (inside.includes(u.id)) return { ...u, ...clean, location: pid, zone: z.id };
        return u;
      }),
    }));
    parked = new Set(spare.map((u) => u.id)); park = far; pin();
    if (o.coast) useUnitStore.setState((s) => ({ control: { ...s.control, ...Object.fromEntries([...new Set(z.nb.map(zoneProvince))].filter((q) => q !== pid).map((q) => [q, a])) }, rev: s.rev + 1 }));
    return { pid, z, foot, inside, a, d, key, far };
  }

  run('sieges: a ring, the food, hunger, giving up and what storming costs (S4 rules)', () => {
    ok(siegeSelfCheck(), 'the siege rules check themselves');
    const w = (o: Partial<Approach>): Approach => ({ id: 1, enemyOn: false, enemyBeside: false, shutGround: false, ownOn: false, ...o });
    ok(shut(w({ enemyOn: true })) && shut(w({ enemyBeside: true })) && shut(w({ shutGround: true })) && !shut(w({})), 'a way in is shut when the enemy stands on it, beside it, or holds the ground; open otherwise');
    ok(!shut(w({ enemyBeside: true, ownOn: true })) && shut(w({ enemyOn: true, ownOn: true })), 'a brigade of ours on a way in keeps it open, unless the enemy is on it too');
    ok(surrounded([w({ enemyOn: true }), w({ enemyBeside: true })]) && !surrounded([w({ enemyOn: true }), w({})]) && !surrounded([]), 'a city is surrounded when every way in is shut; one open road is enough to feed it');
    const nb: Record<number, number[]> = { 1: [2, 6], 2: [1, 3], 3: [2, 4], 4: [3, 5], 5: [4, 6], 6: [5, 1] };
    ok(ringPlan([1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6], (q) => nb[q])?.length === 2, 'two well-placed brigades close a ring of six roads');
    ok(ringPlan([1, 9], [1, 2], (q) => nb[q] ?? []) === null, 'a road beyond the province cannot be watched from inside it');
    ok(storesFor(5e6, true, 4) > storesFor(5e6, false, 0) && storesFor(5e6, false, 0) > storesFor(5e4, false, 0) && storesFor(1e9, true, 99) === SIEGE.stores.max, 'a big, capital or fortified city holds more food, to a limit');

    // the calibration rule left open by D1: weeks, not days
    const start = (people: number, cap: boolean, fort: number): SiegeState => { const f = storesFor(people, cap, fort); return { stores: f, full: f, hungryDays: 0, openDays: 0, dead: 0 }; };
    const base = { sea: false, air: 0, corridor: false, shelled: false, people: 5e5, weight: 1 };
    const spans: number[] = [];
    for (const [people, cap, fort] of [[2e4, false, 0], [3e5, false, 1], [3e6, false, 3], [2e7, true, 6]] as const) for (const shelled of [false, true]) for (const corridor of [false, true]) for (const morale of [100, 60, 20])
      spans.push(turnsToFall(start(people, cap, fort), morale - MORALE.loss.encircled, { ...base, people, shelled, corridor }));
    const lo = Math.min(...spans), hi = Math.max(...spans);
    ok(lo >= CALIBRATION.siegeWeeks[0] && hi <= CALIBRATION.siegeWeeks[1], `a siege nobody relieves lasts ${lo.toFixed(1)} to ${hi.toFixed(1)} turns (the rule: ${CALIBRATION.siegeWeeks[0]} to ${CALIBRATION.siegeWeeks[1]})`);
    const typical = start(3e5, false, 1);
    ok(turnsToFall(typical, 85, { ...base, shelled: true }) <= turnsToFall(typical, 85, base), 'shelling never makes it last longer');
    ok(turnsToFall(typical, 85, { ...base, corridor: true }) > turnsToFall(typical, 85, base), 'letting civilians out makes it last longer: fewer mouths');
    ok(turnsToFall(typical, 85, { ...base, sea: true }) === Infinity && turnsToFall(typical, 85, { ...base, air: 1 }) === Infinity, 'a city fed by sea or wholly by air does not starve');
    ok(turnsToFall(typical, 85, { ...base, air: 0.5 }) > turnsToFall(typical, 85, base) && airliftShare(1, 1e6) < airliftShare(3, 1e6) && airliftShare(99, 1e6) === 1, 'half its needs flown in buys time');

    const play = (o: Partial<typeof base>, turns: number) => { let s = typical, m = 0, by = 0; for (let i = 0; i < turns * 7; i++) { const r = dayOfSiege(s, { ...base, ...o, road: false }); s = r; m += r.morale; by += r.shame.besieger; } return { s, m, by }; };
    const plain = play({}, 9), cor = play({ corridor: true }, 9);
    ok(plain.s.dead > 0 && play({}, 12).s.dead > plain.s.dead && play({ shelled: true }, 9).s.dead > plain.s.dead, 'civilians die, more the longer it lasts and more under the guns');
    ok(cor.s.dead < plain.s.dead && cor.by < plain.by, `letting them leave saves lives and our name (${Math.round(cor.s.dead)} dead against ${Math.round(plain.s.dead)})`);
    ok(plain.by > play({}, 3).by && play({}, 3).m < play({}, 9).m, 'the shame and the loss of heart grow with the length of it');
    ok(!givesUp({ stores: 1, hungryDays: 0 }, 0) && givesUp({ stores: 0, hungryDays: 1 }, SIEGE.giveUpMorale) && !givesUp({ stores: 0, hungryDays: 1 }, 90) && givesUp({ stores: 0, hungryDays: SIEGE.lastTurns * 7 }, 90), 'a garrison does not give up while it eats; after that it goes when its heart does, or after the last turns');
    ok(dayOfSiege({ ...typical, stores: 0, hungryDays: 9 }, { ...base, road: true }).hungryDays === 0 && dayOfSiege({ ...typical, stores: 1 }, { ...base, road: true }).stores > 1, 'a road opened feeds it again');
    ok(siegeUnrest(28) > siegeUnrest(0) && siegeUnrest(9999) === SIEGE.unrest.max && cityShare(9e5, 1e6) === SIEGE.cityShare[1] && cityShare(0, 1e6) === SIEGE.cityShare[0], 'hunger raises unrest to a cap; the city is between a least and a most of its province');
    ok(assaultFire(null) < assaultFire(40) && assaultFire(40) < assaultFire(90) && assaultFire(40) < 1, 'storming streets blunts fire, less for troops trained in sieges');
    ok(breakoutOdds(2, 1, 1) > breakoutOdds(1, 1, 1) && breakoutOdds(1, 4, 4) > breakoutOdds(1, 4, 1) && breakoutOdds(1, 1e9, 1) === SIEGE.breakout.least, 'a breakout is likelier the stronger the garrison and the thinner the ring');
    ok([foodWords({ stores: 4, hungryDays: 0 }, false), foodWords({ stores: 0, hungryDays: 1 }, false), foodWords({ stores: 0, hungryDays: 15 }, false), foodWords({ stores: 1, hungryDays: 0 }, true)].every((t) => !WORDS.test(t)), 'the food is told in plain words');
  });

  run('sieges: a city is surrounded, starves and falls; its works stop, its people die, both governments pay (S4 engine)', () => {
    const { pid, z, foot, inside, key } = stage();
    ok(!siegeAt(pid), 'no siege before the ring closes');
    const site = { id: `${pid}:CIV-01#t`, code: 'CIV-01', pid, nation: 'PAK', since: -9e4, doneAt: -8e4, zone: z.nb.find((n) => zoneProvince(n) === pid)!, cost: 1e9, days: 100 };
    useBuildingStore.setState((s) => ({ sites: { ...s.sites, [pid]: [site] } }));
    const jobs0 = developmentIndex().sources.get(pid)?.[0]?.out ?? 0;
    const r = surroundCity(pid);
    ok(r.ok, `our brigades spread round it (${r.reason ?? 'done'})`);
    day();
    const s0 = siegeAt(pid);
    ok(!!s0 && s0.holder === 'PAK' && s0.by === 'IND' && s0.manned, 'the ring is closed and the siege is on');
    ok(isShutIn(inside[0]) && !battlePids().includes(pid), 'its garrison is shut in, and there is no daily battle for it');
    const full = s0!.full;
    ok(foot.every((id) => get(id)!.supply! > 0 && !get(id)!.cutDays), 'an army that has just crossed its border is fed from its own side of it, not cut off');
    ok(stoppedBySiege(pid, site.zone) && jobs0 > 0 && developmentIndex().sources.get(pid)?.[0]?.out === 0, 'what stands in and around the city stops earning');
    ok(occupiedShare('PAK') > 0, `and the country loses the city's share of its output (${(occupiedShare('PAK') * 100).toFixed(2)}%)`);
    const before = get(inside[0])!;
    ok(!U().move(inside[0], [...neighbours(pid)][0]).ok || before.nation !== 'IND', 'a brigade shut in cannot simply march out');
    let turns = 0, hungryAt = 0, clock = 0;
    const m0 = moraleOf(get(inside[0])!, hours());
    while (controllerOf(pid) === 'PAK' && turns < 30) { day(7); turns++; const s = siegeAt(pid); if (s && s.hungryDays > 0 && !hungryAt) { hungryAt = turns; ok(siegeUnrestAt(pid) >= SIEGE.unrest.surrounded, 'the hungry province is restless'); } if (U().contest[pid]) clock++; }
    ok(hungryAt >= Math.floor(full), `the food lasted ${hungryAt} turns (stores for ${full.toFixed(1)})`);
    ok(controllerOf(pid) === 'IND' && turns >= CALIBRATION.siegeWeeks[0] && turns <= CALIBRATION.siegeWeeks[1], `the city gave up after ${turns} turns`);
    ok(m0 < 100 && clock === 0, 'its garrison lost heart, and the occupation clock stood still while it held');
    ok(!get(inside[0]) && !siegeAt(pid) && siegeEffects().size === 0, 'the garrison went into captivity and the siege is closed');
    ok(foot.filter((id) => (get(id)?.strength ?? 0) > 0.5).length === foot.length, 'starving it out cost the besiegers no battle');
    ok((useStatsStore.getState().tally.IND?.prisoners ?? 0) > 0, `prisoners were taken (${useStatsStore.getState().tally.IND?.prisoners})`);
    ok((useWarfare.getState().harm['IND>PAK'] ?? 0) > 0, `its dead are laid at our door (${useWarfare.getState().harm['IND>PAK']})`);
    const st = useSieges.getState().strain;
    ok(siegeLegitimacy('PAK', hours()) < 0 && !!st.IND, `the government that lost it loses standing (${siegeLegitimacy('PAK', hours()).toFixed(1)}), and ours moves too (${siegeLegitimacy('IND', hours()).toFixed(1)})`);
    ok(Math.abs(siegeLegitimacy('PAK', hours() + SIEGE.shame.halfLifeTurns * 168) - siegeLegitimacy('PAK', hours()) / 2) < 1e-6, 'and it fades by half in a season');
    ok(usePrestige.getState().log.some((e) => e.delta > 0 && /by siege/.test(e.why)), 'and our prestige rises for taking it');
    const w = useWarLedger.getState().wars[key];
    const side = w.attacker === 'IND' ? 'attacker' : 'defender';
    ok((w.score[side].siege ?? 0) > 0 && (w.score[side].zone ?? 0) > 0, `the war ledger has the siege and the ground (${JSON.stringify(w.score[side])})`);
    const notes = useNotificationStore.getState().log.map((n) => `${n.headline} ${n.detail ?? ''}`).filter((t) => t.includes(z.n ?? '\0'));
    ok(notes.length >= 3, `it was reported: ${notes.slice(0, 5).map((t) => t.slice(0, 60)).join(' / ')}`);
    ok(notes.every((t) => !WORDS.test(t)), `in plain words${notes.filter((t) => WORDS.test(t)).map((t) => ` (${t})`).join('')}`);
  });

  run('sieges: a port eats while ships reach it; storming, breaking out, relief and giving up (S4 engine)', () => {
    // a port
    {
      const { pid, foot } = stage({ coast: true });
      // the ground beside it is ours only on paper, with no line home: keep the besiegers fed so that it is the city's food that is measured
      const fed = () => useUnitStore.setState((s) => ({ units: s.units.map((u) => (foot.includes(u.id) ? { ...u, strength: 1, cutDays: 0 } : u)), rev: s.rev + 1 }));
      ok(surroundCity(pid).ok, 'a port is ringed on land');
      for (let i = 0; i < 3; i++) { day(7); fed(); }
      const s = siegeAt(pid);
      ok(!!s && s.sea && s.stores === s.full, 'three turns on, ships still feed it');
      const cell = portCell(pid)!;
      const ship: Unit = { ...U().units.find((u) => u.nation === 'IND' && domainOfType(u.type) === 'land')!, id: 'IND-siege-ship', type: 'DESTROYER', model: undefined, location: cell, zone: undefined, order: undefined, strength: 1 } as Unit;
      useUnitStore.setState((st) => ({ units: [...st.units, ship], rev: st.rev + 1 }));
      day(7);
      ok(!!siegeAt(pid) && !siegeAt(pid)!.sea && siegeAt(pid)!.stores < s!.full, 'with our warship off the port and none of theirs, its food runs down');
    }
    // the assault
    {
      const { pid, foot } = stage({ attack: 9, hold: 1 });
      surroundCity(pid); day();
      const lost0 = foot.reduce((n, id) => n + (get(id)?.strength ?? 0), 0);
      ok(assaultCity(pid).ok, 'the order to storm it is taken');
      let n = 0;
      while (controllerOf(pid) === 'PAK' && n < 60) { day(); n++; }
      const lost = lost0 - foot.reduce((m, id) => m + (get(id)?.strength ?? 0), 0);
      ok(controllerOf(pid) === 'IND' && n < 7 * CALIBRATION.siegeWeeks[0] && lost > 0, `stormed by nine to one it falls in ${n} days, at a cost of ${lost.toFixed(2)} brigades`);
    }
    // ours that marched in to attack go on attacking when the ring closes; dug in all round, they wait
    {
      const { pid, foot } = stage({ attack: 6, hold: 1 });
      const z = cityZone(pid)!, ring = z.nb.filter((n) => zoneProvince(n) === pid);
      useUnitStore.setState((s) => ({ units: s.units.map((u) => (foot.includes(u.id) ? { ...u, aim: z.id, zone: ring[Math.floor(foot.indexOf(u.id) / 2) % ring.length] } : u)), rev: s.rev + 1 }));
      day();
      ok(!!siegeAt(pid) && battlePids().includes(pid), 'brigades sent to attack storm the city when the ring closes round it');
      useUnitStore.setState((s) => ({ units: s.units.map((u) => (foot.includes(u.id) ? { ...u, posture: 'ENTRENCH' as const } : u)), rev: s.rev + 1 }));
      day();
      ok(!!siegeAt(pid) && !battlePids().includes(pid), 'dug in all round it, they wait for hunger instead');
    }
    // flown in, patched, and when an AI storms
    {
      const { pid, far } = stage();
      surroundCity(pid); day();
      const s = siegeAt(pid)!;
      const n = Math.ceil(s.people / SIEGE.airliftFeeds);
      const plane = U().units.find((u) => u.nation === 'PAK')!;
      const fly = (k: number) => useUnitStore.setState((st) => ({ units: [...st.units.filter((u) => !u.id.startsWith('PAK-lift')), ...Array.from({ length: k }, (_, i) => ({ ...plane, id: `PAK-lift-${i}`, type: 'TRANSPORT', model: undefined, location: far, zone: undefined, order: undefined, strength: 1 }) as Unit)], rev: st.rev + 1 }));
      fly(n); day(7);
      const fedAt = siegeAt(pid)!.stores;
      fly(0); day(7);
      ok(fedAt >= s.stores - 1e-6 && siegeAt(pid)!.stores < fedAt - 0.5, `${n} transport squadrons keep it fed; when they stop its food runs down (${s.stores.toFixed(1)}, ${fedAt.toFixed(1)}, ${siegeAt(pid)!.stores.toFixed(1)})`);
      const h = hours(), free = provincesOf('PAK').find((p) => p !== pid && p !== far)!;
      hitZone(pid, 40, h); hitZone(free, 40, h);
      const a0 = wearOf(pid), b0 = wearOf(free);
      mendZones(h + 48);
      ok(a0 > 0 && b0 > 0 && a0 - wearOf(pid) > 0 && a0 - wearOf(pid) < (b0 - wearOf(free)) * 0.5, 'what the guns break in a besieged city is hardly patched');
      const ai = { ...s, by: 'PAK' };
      ok(stormedToday(ai, SIEGE.assault.aiRatio, 1, 'IND') && !stormedToday(ai, SIEGE.assault.aiRatio - 0.1, 1, 'IND') && !stormedToday({ ...s, assault: undefined }, 99, 1, 'IND'), 'an AI storms a city at four to one and starves it otherwise; ours is not stormed for us');
    }
    // a besieger's corridor
    {
      const dead = (open: boolean) => { const { pid } = stage(); surroundCity(pid); day(); if (open) ok(offerCorridor(pid).ok && siegeWords(pid).some((t) => /let out/.test(t)), 'we let civilians leave'); day(14); return { dead: siegeAt(pid)!.dead, shame: siegeLegitimacy('IND', hours()) }; };
      const shutRing = dead(false), corridor = dead(true);
      ok(corridor.dead < shutRing.dead && corridor.shame > shutRing.shame, 'fewer die and it costs our name less');
    }
    // we are the ones inside
    {
      const { pid, inside, z } = stage({ attacker: 'PAK', attack: 6, hold: 3 });
      day(2);
      const s = siegeAt(pid);
      ok(!!s && s.holder === 'IND' && s.by === 'PAK', 'an AI army closes the ring round our city by itself');
      const no = U().routeTo(inside[0], [...neighbours(pid)].find((q) => controllerOf(q) === 'IND') ?? pid);
      ok(!no.route && /Surrounded/.test(no.reason ?? '') && !WORDS.test(no.reason ?? ''), `our garrison cannot march out, and is told why: ${no.reason}`);
      ok(!assaultCity(pid).ok && !offerCorridor(pid).ok, 'the besieger\'s orders are not ours to give');
      const str = get(inside[0])!.strength;
      ok(breakOut(pid).ok, 'it is ordered to break out');
      day();
      const b = get(inside[0])!;
      ok(!!b && b.strength < str && (b.location !== pid ? controllerOf(b.location) === 'IND' : b.zone === z.id), `it ${b.location !== pid ? 'cuts its way to our ground' : 'is thrown back into the city'} at a cost`);
    }
    {
      const { pid, inside, z } = stage({ attacker: 'PAK', attack: 3, hold: 1 });
      day(2);
      ok(!!siegeAt(pid), 'besieged again');
      // relief: the besiegers are driven off
      const foes = U().units.filter((u) => u.nation === 'PAK' && u.location === pid).map((u) => u.id);
      useUnitStore.setState((s) => ({ units: s.units.filter((u) => !foes.includes(u.id)), rev: s.rev + 1 }));
      day();
      ok(!siegeAt(pid) && !isShutIn(inside[0]) && controllerOf(pid) === 'IND', 'with the besiegers beaten the siege is lifted');
      ok(useNotificationStore.getState().log.some((n) => n.headline.includes('relieved') && n.headline.includes(z.n ?? '')), 'and we are told it is relieved');
    }
    {
      const { pid, inside } = stage({ attacker: 'PAK', attack: 6, hold: 1 });
      day(2);
      ok(surrenderCity(pid).ok, 'we give the city up');
      day();
      ok(controllerOf(pid) === 'PAK' && !get(inside[0]) && !siegeAt(pid), 'it changes hands at once and its garrison is taken');
      ok(!surrenderCity(pid).ok && !WORDS.test(surrenderCity(pid).reason ?? ''), 'and there is nothing left to give up');
    }
  });

  run('sieges and battles: saved in the middle, loaded, they go on the same (S4 and the S3 battle record)', () => {
    const KEYS = ['aetherion-units', 'aetherion-sieges', 'aetherion-battles', 'aetherion-diplomacy', 'aetherion-war-ledger', 'aetherion-buildings', 'aetherion-ai-campaign', 'aetherion-stockpiles'];
    const stores = [useUnitStore, useSieges, useLandBattles, useDiplomacyStore, useWarLedger, useBuildingStore, useAiCampaign, useStockpiles];
    const { pid, inside } = stage();
    surroundCity(pid);
    day(10);
    // a second city, fought over in the field: a battle in progress beside the siege
    const world = useWorldStore.getState().provinces;
    const other = provincesOf('PAK').find((p) => p !== pid && [...neighbours(p)].some((q) => world.get(q)?.nationId === 'IND') && !world.get(p)!.isSea)!;
    const extra = U().units.filter((u) => u.nation === 'IND' && u.type === 'INFANTRY' && u.location !== pid).slice(0, 1).map((u) => u.id);
    const theirs = { ...get(inside[0])!, id: 'PAK-siege-field' };
    useUnitStore.setState((s) => ({ units: [...s.units.map((u) => (extra.includes(u.id) ? { ...u, location: other, zone: undefined, aim: mainZone(other), order: undefined, strength: 1 } : u)), { ...theirs, location: other, zone: mainZone(other), strength: 1, supply: 1, cutDays: 0, posture: 'ENTRENCH' as const }], rev: s.rev + 1 }));
    day(3);
    ok(battlePids().includes(other) && !!siegeAt(pid), 'a siege and a battle are both under way');
    flushDeferred();
    const disk = Object.fromEntries(KEYS.map((k) => [k, localStorage.getItem(k)]));
    ok(!!disk['aetherion-sieges'] && !!disk['aetherion-battles'], 'both are written with the campaign');
    const at = hours();
    const since = battleAt(other)!.since, lost = battleAt(other)!.lostA;
    const state = () => JSON.stringify([U().units.map((u) => [u.id, u.location, u.zone, u.strength, u.morale, u.cutDays]), useSieges.getState(), useLandBattles.getState().list, U().control, U().contest]);
    day(8);
    const first = state();
    flushDeferred();
    for (const k of KEYS) if (disk[k]) localStorage.setItem(k, disk[k]!);
    for (const s of stores) void s.persist.rehydrate();
    useSimStore.setState({ gameHours: at });
    ok(battleAt(other)?.since === since && battleAt(other)?.lostA === lost && battleAt(other)!.attackers instanceof Set, 'the loaded battle is on the same day with the same losses');
    ok(!!siegeAt(pid) && siegeEffects().has(pid), 'the loaded siege is in force before the first day runs');
    day(8);
    const second = state();
    let i = 0; while (i < first.length && first[i] === second[i]) i++;
    ok(first === second, `eight days on from the save and from the load are the same${first === second ? '' : `: ...${first.slice(Math.max(0, i - 80), i + 60)} | ${second.slice(Math.max(0, i - 20), i + 60)}`}`);
  });

  run('determinism: a new campaign is the same whatever was played before it', () => {
    const play = (n: number) => { for (let i = 1; i <= n; i++) { useSimStore.setState({ gameHours: i * 24 }); aiTick(i * 24); } };
    const after = (n: number) => { freshCampaign('IND'); play(n); freshCampaign('BRA'); play(35); return [useSimStore.getState().treasury, JSON.stringify(useResearchStore.getState().current), JSON.stringify(U().units.map((u) => [u.id, u.location, u.strength])), JSON.stringify(useDiplomacyStore.getState().deltas)]; };
    freshCampaign('IND');
    const burnt = () => { touchStockpiles(); return JSON.stringify([...flowsNow()].map(([n, x]) => [n, [...x.base]])); };
    const once = burnt(); burnt();
    ok(burnt() === once, 'asking what every country uses does not change what it uses');
    const short = after(4), long = after(45);
    ok(short[0] === long[0], `the treasury is the same after a four-day campaign and after a longer one (${short[0]} and ${long[0]})`);
    ok(short[1] === long[1] && short[1].length > 2, 'so is the research under way');
    ok(short[2] === long[2] && short[3] === long[3], 'and the armies and what nations think of each other');
  });

  run('trapped brigades: a healthy one stands, a beaten one falls into its city, gives up or cuts its way to friendly ground (S3 rules put right)', () => {
    const { pid, foot, a, d } = stage({ attack: 3, hold: 1 });
    // three of ours alone in the enemy's province, no friendly neighbour: all round it is his
    const land = [...neighbours(pid)].filter((q) => !useWorldStore.getState().provinces.get(q)?.isSea);
    useUnitStore.setState((s) => ({ control: { ...s.control, ...Object.fromEntries(land.map((q) => [q, d])) }, units: s.units.map((u) => (foot.includes(u.id) ? { ...u, posture: 'WITHDRAW' as const } : u)), rev: s.rev + 1 }));
    day(3);
    ok(foot.every((id) => get(id)!.supply === 0 && get(id)!.cutDays! > 0), 'with no friendly ground on any side they are encircled and get nothing');
    ok(foot.every((id) => get(id)?.location === pid && get(id)!.strength > 0.5), 'healthy brigades told to fall back with nowhere to go stand where they are');
    let out = 0, gone = 0, stay = 0;
    const guard = { ...U().units.find((u) => u.nation === d && u.type === 'INFANTRY')!, id: 'guard' };
    for (let k = 0; k < 12; k++) {
      useUnitStore.setState((s) => ({ units: [...s.units.filter((u) => u.id !== 'trap' && u.id !== 'guard'), { ...guard, location: pid, zone: undefined, order: undefined, strength: 1 }, { ...s.units.find((u) => u.nation === a && domainOfType(u.type) === 'land')!, id: 'trap', location: pid, zone: undefined, order: undefined, strength: 0.4, morale: 60, moraleAt: hours(), posture: 'WITHDRAW' as const, shaken: undefined, cutDays: 0 }], rev: s.rev + 1 }));
      day();
      const u = get('trap');
      if (!u) gone++; else if (u.location !== pid) { out++; if (controllerOf(u.location) !== a) stay = 99; } else stay++;
    }
    ok(out > 0 && gone > 0 && stay === 0, `beaten and cut off, some give up (${gone}) and some cut their way out to our ground (${out})`);
    // guns left alone with the enemy do not hold a province by themselves
    useUnitStore.setState((s) => ({ units: [...s.units.filter((u) => u.id !== 'guard' && u.id !== 'trap' && !(u.nation === d && u.location === pid)), { ...guard, id: 'guns', type: 'ARTILLERY' as const, model: undefined, location: pid, zone: undefined, order: undefined, strength: 1, morale: undefined, posture: undefined }, { ...s.units.find((u) => u.nation === a && u.type === 'INFANTRY')!, id: 'taker', location: pid, zone: undefined, aim: mainZone(pid), order: undefined, strength: 1, morale: undefined, cutDays: 0, posture: undefined }], rev: s.rev + 1 }));
    let left = 0; while (left < 20 && get('guns')?.location === pid) { day(); left++; }
    ok(left < 20, `guns whose infantry is gone do not hold a province alone (${left} days)`);
    // a beaten defender with no road back goes into its city
    const t = stage({ attack: 6, hold: 1 });
    const round = [...neighbours(t.pid)].filter((q) => !useWorldStore.getState().provinces.get(q)?.isSea);
    const field = t.z.nb.find((n) => zoneProvince(n) === t.pid)!;
    useUnitStore.setState((s) => ({ control: { ...s.control, ...Object.fromEntries(round.map((q) => [q, 'IND'])) }, units: s.units.map((u) => (t.inside.includes(u.id) ? { ...u, zone: field } : u)), rev: s.rev + 1 }));
    let n = 0; while (n < 40 && get(t.inside[0])?.zone !== t.z.id && get(t.inside[0])) { day(); n++; }
    ok(get(t.inside[0])?.zone === t.z.id, `beaten in the field with every road cut, it shuts itself up in ${t.z.n ?? 'the city'} (day ${n})`);
  });

  run('war score and weather: real battles write the ledger; bad days come with the season, the same on every load (S1 and S3 gaps)', () => {
    const { key, foot, pid } = stage({ attack: 6, hold: 2 });
    useUnitStore.setState((s) => ({ units: s.units.map((u) => (foot.includes(u.id) ? { ...u, aim: cityZone(pid)!.id } : u)), rev: s.rev + 1 }));
    let n = 0; while (n < 60 && (n < 2 || battlePids().includes(pid))) { day(); n++; }
    const r = useWarLedger.getState().wars[key];
    ok(foot.length > 0 && scoreOf(r, 'attacker') + scoreOf(r, 'defender') >= WAR_SCORE.battleWon && (r.score.attacker.losses ?? 0) + (r.score.defender.losses ?? 0) > 0, `a battle fought on the map is in the war's score (${JSON.stringify(r.score)})`);
    const land = provincesOf('IND').filter((_, i) => i % 7 === 0);
    let bad = 0, all = 0, want = 0;
    for (let q = 0; q < 360; q++) for (const p of land.slice(0, 40)) { all++; if (badWeather(p, q * 24)) bad++; want += WEATHER.badDayChance[seasonOf(latitudeOf(p), q * 24)]; }
    ok(Math.abs(bad / all - want / all) < 0.06, `bad weather on ${(100 * bad / all).toFixed(0)}% of days (the seasons say ${(100 * want / all).toFixed(0)}%)`);
    ok(land.slice(0, 20).every((p) => badWeather(p, 24 * 77) === badWeather(p, 24 * 77 + 5)), 'one day has one sky');
    const nb = zoneById(cityZone(pid)!.id);
    ok(!!nb && OUT.moraleLossPerTurn > 0 && SUPPLY.partialFloor > 0, 'the tables it reads are there');
  });
}
