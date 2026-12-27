/** Slice S5: the air war (rules and engine). Contest of a sky, strikes through shields, seeded missile defence with saturation, shields that draw the blow. Registered from run.ts. */
import { AIR_WAR, AIR_CALIBRATION, WAR_SCORE, WEATHER, COMPETENCE } from '@/config/combatDictionary';
import { AIR, INFRA_FAILS_AT, SHIELD, SAM_RANGE_KM, MISSILE } from '@/config/air';
import { airFightSelfCheck, contestSky, drawn, exposureOf, holderOf, isStealthy, meetSalvo, reaches, sortiesAt, supplyFire, type Patrol } from '@/sim/airFight';
import { resolveStrike } from '@/sim/air';
import { swing, upset } from '@/sim/luck';
import { badWeather } from '@/sim/weather';
import { airWarDay, forecastStrike } from '@/store/airWar';
import { skyReader } from '@/store/sky';
import { seaBattle } from '@/store/navalWar';
import { shotsUsed, useShots, useWarfare } from '@/store/warfare';
import { useWarLedger } from '@/store/warLedger';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useBuildingStore, publish } from '@/store/buildings';
import { shields, conditionWords } from '@/store/shields';
import { reach } from '@/store/reach';
import { useStockpiles } from '@/store/stockpiles';
import { useSimStore } from '@/store/simStore';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { useUnitStore } from '@/store/unitStore';
import { distanceKm } from '@/sim/movement';
import { domainOfType, isActive, type Unit } from '@/sim/units';
import { captureCampaign } from '@/lib/saveSlots';
import { flushDeferred } from '@/lib/deferredStorage';
import { BUILDINGS } from '@/config/buildings';

const WORDS = /\b(km|kilomet\w*|\d+ days?|ids?|undefined|NaN|null|SAM|AEW)\b|[a-z]_[a-z]|[A-Z]{3}-\d\d/;

export function airChecks({ run, ok, freshCampaign }: { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void }) {
  const U = () => useUnitStore.getState();
  const hours = () => useSimStore.getState().gameHours;
  const get = (id: string) => U().units.find((u) => u.id === id);
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  const name = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '?';
  const day = (n = 1) => { for (let i = 0; i < n; i++) { const h = hours() + 24; useSimStore.setState({ gameHours: h }); useWarLedger.getState().sync(h); airWarDay(h); } };
  /** Move the clock to the day before one with (or without) bad weather over a place. */
  const until = (pid: number, bad: boolean) => { for (let i = 0; i < 200 && badWeather(pid, hours() + 24) !== bad; i++) useSimStore.setState({ gameHours: hours() + 24 }); };

  /** India at war with Pakistan, nobody else on either side, no unit under orders, and only the units named in `keep` able to fly or shoot. */
  function stage(keep: (u: Unit) => boolean) {
    freshCampaign('IND');
    U().ensureOrbat('IND'); U().ensureOrbat('PAK');
    const dip = useDiplomacyStore.getState();
    dip.addCasusBelli('IND', 'PAK', 'testing');
    dip.act('declare_war', 'PAK');
    const key = Object.keys(useDiplomacyStore.getState().wars).find((k) => k.includes('IND') && k.includes('PAK'))!;
    useDiplomacyStore.setState((s) => ({ wars: { [key]: { ...s.wars[key], attackerAllies: [], defenderAllies: [] } } }));
    useUnitStore.setState((s) => ({ units: s.units.filter((u) => domainOfType(u.type) === 'land' ? u.nation === 'IND' : (u.nation === 'IND' || u.nation === 'PAK') && keep(u)).map((u) => ({ ...u, order: undefined, strength: 1 })), rev: s.rev + 1 }));
    useBuildingStore.setState({ sites: {}, shieldHp: {} });
    useStockpiles.setState((x) => ({ rev: x.rev + 1, stock: { ...x.stock, PAK: { ...x.stock.PAK, AMMO: 1e4, OIL: 1e4 }, IND: { ...x.stock.IND, AMMO: 1e4, OIL: 1e4 } } })); // the depots are full
    return key;
  }
  const put = (id: string, x: Partial<Unit>) => useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === id ? { ...u, ...x } : u)), rev: s.rev + 1 }));
  const patrolAt = (id: string, pid: number, x: Partial<Unit> = {}) => put(id, { location: pid, order: { kind: 'MISSION', mission: 'PATROL', target: pid }, ...x });
  const site = (pid: number, nation: string, tier: 'small' | 'large', n = 0) => {
    const id = `${pid}:t${n}`;
    useBuildingStore.setState((s) => ({ sites: { ...s.sites, [pid]: [...(s.sites[pid] ?? []), { id, pid, code: SHIELD[tier].code, nation, doneAt: 0, startedAt: 0, cost: 0 } as never] } }));
    publish(hours());
    return id;
  };

  run('air: the rules of the air table (a fair day, a generation gap, a saturated shield, stealth)', () => {
    ok(airFightSelfCheck(), 'the pure rules hold');
    const p = (id: string, nation: string, power = 1, fire = 1): Patrol => ({ id, nation, type: 'FIGHTER', station: 1, power, fire });
    const foes = (a: Patrol, b: Patrol) => a.nation !== b.nation;
    const even = contestSky([p('a', 'A'), p('b', 'B')], foes).losses.get('a')!;
    ok(even >= AIR_CALIBRATION.fairDay[0] && even <= AIR_CALIBRATION.fairDay[1], `an even day over a sky costs each squadron ${pct(even)}`);
    // squadrons of the second and of the fourth-and-a-half generation (their worth is the catalogue's), a hundred fights to half strength, with the day's luck and its upsets
    let won = 0;
    for (let k = 0; k < 100; k++) {
      let a = 1.5, b = 0.6;
      for (let d = 0; d < 200 && a > 0.75 && b > 0.3; d++) {
        const up = upset(`${k}|${d}`, 2.5, ['weather']).happens ? AIR_WAR.upsetFire : 1;
        const out = contestSky([p('a', 'A', a, swing(`${k}|${d}|a`, 1)), p('b', 'B', b, swing(`${k}|${d}|b`, 1) * up)], foes);
        a *= 1 - (out.losses.get('a') ?? 0); b *= 1 - (out.losses.get('b') ?? 0);
      }
      if (a > 0.75) won++;
    }
    ok(won >= AIR_CALIBRATION.gapWins, `fighters two generations ahead win ${won} of 100 equal-sized fights`);
    // saturation
    const shots = AIR_WAR.shotsPerTurn.SAM_LONG, best = [{ id: 's', shots, chance: AIR_WAR.shotChance.CRUISE.SAM_LONG }];
    const small = meetSalvo(12, best, 'q'), big = meetSalvo(shots * AIR_CALIBRATION.saturated.times, best, 'q');
    ok(small.stopped >= 6, `a large site stops ${small.stopped} of 12 cruise missiles`);
    ok(1 - big.stopped / (shots * AIR_CALIBRATION.saturated.times) >= AIR_CALIBRATION.saturated.leaks && big.spent.get('s') === shots, `and of ${shots * AIR_CALIBRATION.saturated.times} it stops ${big.stopped}: it runs out of shots and the rest leak`);
    const many = (build: 'plain' | 'stealth' | 'hypersonic') => meetSalvo(400, [{ id: 's', shots: 400, chance: 0.75 }], 'z', build).stopped;
    ok(many('plain') > many('stealth') && many('stealth') > many('hypersonic') && many('hypersonic') > 0, `stealth and hypersonic missiles slip through more (${many('plain')}, ${many('stealth')} and ${many('hypersonic')} of 400 stopped)`);
    ok(meetSalvo(50, best, 'same').stopped === meetSalvo(50, best, 'same').stopped, 'the same salvo on the same day ends the same way');
    const two = meetSalvo(12, [...best, { id: 't', shots, chance: 0.6 }], 'q');
    ok(two.stopped >= small.stopped, 'a second site behind the first only helps');
    // the shield draws the blow, and a weak one is ignored
    ok(reaches(100, drawn(1)) === 100 * (1 - AIR_WAR.absorb.share) && reaches(10, drawn(1)) === 0 && reaches(10, 0) === 10, 'a strong shield takes its share of a blow and lets a weak one do nothing; without a shield all of it lands');
    // aircraft
    ok(isStealthy({ type: 'BOMBER', model: 'BMB-04' }) && !isStealthy({ type: 'BOMBER', model: 'BMB-02' }) && exposureOf({ type: 'HELICOPTER', model: 'HEL-01' }) < 1, 'the flying wing is stealthy, the jet bomber is not, and helicopters come in low');
    const none = { patrol: [], scramble: [], aew: false }, sam = { id: 'm', type: 'SAM_LONG' as const, power: 1 };
    const loss = (exposure: number) => resolveStrike({ strikers: [{ id: 's', type: 'BOMBER', power: 1, exposure }], escorts: [], aew: false }, { ...none, sams: [sam] }, 1).losses.get('s')!;
    ok(Math.abs(loss(0.3) / loss(1) - 0.3) < 1e-9, 'stealth cuts what a shield does to an aircraft by its share');
    ok(sortiesAt(1, INFRA_FAILS_AT) === 1 && Math.abs(sortiesAt(INFRA_FAILS_AT, INFRA_FAILS_AT) - AIR_WAR.crateredSorties) < 1e-9 && sortiesAt(0.75, INFRA_FAILS_AT) < 1, 'cratered runways cut how many aircraft get up, by how cratered they are');
    ok(supplyFire(0) === 1 && supplyFire(1) < supplyFire(0.5), 'a side short of ammunition fires less');
    ok(holderOf(2, 1) === 'contested' && holderOf(3, 1) === 'ours' && holderOf(1, 3) === 'theirs' && holderOf(0, 0) === null, 'three to one holds a sky, two to one contests it');
  });

  run('air: patrols contest a sky, the winner is known, and the troops and ships below feel it', () => {
    stage((u) => u.type === 'FIGHTER');
    const pid = provincesOf('PAK').find((p) => !useWorldStore.getState().provinces.get(p)!.isSea)!;
    const ind = U().units.filter((u) => u.nation === 'IND' && u.type === 'FIGHTER').slice(0, 4).map((u) => u.id), pak = U().units.filter((u) => u.nation === 'PAK' && u.type === 'FIGHTER').slice(0, 2).map((u) => u.id);
    useUnitStore.setState((s) => ({ units: s.units.filter((u) => domainOfType(u.type) === 'land' || ind.includes(u.id) || pak.includes(u.id)) }));
    // (Pakistan's own command keeps a patrol only where there are Indian troops below)
    for (const b of U().units.filter((u) => domainOfType(u.type) === 'land').slice(0, 2)) put(b.id, { location: pid });
    for (const id of ind) patrolAt(id, pid);
    for (const id of pak) put(id, { strength: 0.1 }); // too worn to fly
    until(pid, false);
    day();
    ok(ind.every((id) => get(id)!.strength === 1) && Object.keys(useWarfare.getState().skies).length === 0, 'with nobody else up a patrol loses nothing and nothing is reported');
    for (const id of pak) patrolAt(id, pid, { strength: 1 });
    for (const id of ind) put(id, { strength: 1 });
    until(pid, false);
    const n0 = useNotificationStore.getState().log.length;
    day();
    const lost = (ids: string[]) => ids.reduce((n, id) => n + 1 - (get(id)?.strength ?? 0), 0);
    ok(lost(ind) > 0 && lost(pak) > 0, `over ${name(pid)} the patrols fight: India loses ${pct(lost(ind))} of a squadron, Pakistan ${pct(lost(pak))}`);
    ok(ind.some((id) => get(id)!.record.aircraftDowned > 0) && (get(ind[0])!.skills?.airToAir ?? 0) > COMPETENCE.start, 'the kills are on the squadrons\' records and the pilots learn from it');
    const down = ind.reduce((n, id) => n + get(id)!.record.aircraftDowned, 0);
    ok(Math.abs(down - lost(pak) * 18) < 0.01, `and the aircraft India is credited with (${down.toFixed(2)}) are the aircraft Pakistan lost`);
    const fresh = useNotificationStore.getState().log.slice(0, useNotificationStore.getState().log.length - n0);
    const told = fresh.filter((n) => /sky|clash/i.test(n.headline));
    ok(told.length === 1, `the player is told once: "${told[0]?.headline}. ${told[0]?.detail}"`);
    ok(told.every((n) => !WORDS.test(`${n.headline} ${n.detail}`)), 'in plain words');
    until(pid, false); const n1 = useNotificationStore.getState().log.length; const was = useWarfare.getState().skies[pid]; day();
    ok(useWarfare.getState().skies[pid] !== was || useNotificationStore.getState().log.length === n1, 'and not again while nothing changes');
    const rec = Object.values(useWarLedger.getState().wars).find((w) => w.endedAt === undefined)!;
    ok((rec.score.attacker.strike ?? 0) > 0 && (rec.score.defender.strike ?? 0) > 0, `aircraft shot down count in the war score (${(rec.score.attacker.strike ?? 0).toFixed(2)} against ${(rec.score.defender.strike ?? 0).toFixed(2)}, at ${WAR_SCORE.squadronDowned} a squadron)`);
    // far apart they do not meet
    const s0 = get(pak[0])!.strength, off = [...useWorldStore.getState().provinces.values()].find((p) => !p.isSea && distanceKm(p.id, pid) > AIR.patrolRadiusKm * 3)!.id;
    for (const id of pak) patrolAt(id, off);
    day();
    ok(get(pak[0])!.strength >= s0, 'patrols over different skies do not meet');
    ok(useNotificationStore.getState().log.some((n) => /is clear$/.test(n.headline)), 'and the player hears that the sky is clear');
    // the sky below
    for (const id of pak) patrolAt(id, pid);
    const over = skyReader(U().units);
    ok(over(pid, (n) => n === 'IND') > over(pid, (n) => n === 'PAK') && over(off, (n) => n === 'IND') === 0, 'the land and sea war read the same sky');
    const ship = (id: string, nation: string) => ({ ...U().units[0], id, nation, type: 'DESTROYER', model: 'NAV-02', strength: 1 }) as Unit;
    const plain = seaBattle([ship('x', 'IND')], [ship('y', 'PAK')]), held = seaBattle([ship('x', 'IND')], [ship('y', 'PAK')], 1.25, 1);
    ok(held.get('y')! > plain.get('y')! && held.get('x') === plain.get('x'), 'ships under a sky their side holds hit harder');
  });

  run('air: what a strike meets (weather, damaged runways, sites on the way in, surprise)', () => {
    stage((u) => (u.type === 'STRIKE' && u.nation === 'IND') || u.type === 'FIGHTER');
    const sq = U().units.find((u) => u.nation === 'IND' && u.type === 'STRIKE')!;
    // a target with a Pakistani district between it and the base
    const base = sq.location;
    const pak = provincesOf('PAK').filter((p) => distanceKm(base, p) <= 650);
    const far = pak.sort((a, b) => distanceKm(base, b) - distanceKm(base, a) || a - b)[0];
    const mid = pak.filter((p) => distanceKm(p, far) > SHIELD.large.km + 10).sort((a, b) => distanceKm(base, a) + distanceKm(a, far) - distanceKm(base, b) - distanceKm(b, far) || a - b)[0];
    ok(far !== undefined && mid !== undefined, `from ${name(base)} to ${name(far)} the way in crosses ${name(mid ?? -1)}`);
    until(far, false); useSimStore.setState({ gameHours: hours() + 24 });
    const f = () => forecastStrike([sq.id], [], far, 'POWER')!;
    const open = f();
    site(mid!, 'PAK', 'large');
    const through = f();
    ok(through.sams === open.sams && through.onTheWay === open.onTheWay + 1 && through.lostAircraft > open.lostAircraft, `a site it only crosses costs it aircraft too (${open.lostAircraft.toFixed(2)} before, ${through.lostAircraft.toFixed(2)} after)`);
    useBuildingStore.setState({ sites: {}, shieldHp: {} }); site(far, 'PAK', 'large');
    const over = f();
    ok(over.lostAircraft > through.lostAircraft, `and one over the target costs it more (${over.lostAircraft.toFixed(2)})`);
    put(sq.id, { type: 'BOMBER', model: 'BMB-02' }); const jet = f();
    put(sq.id, { type: 'BOMBER', model: 'BMB-04' }); const wing = f();
    ok(wing.lostAircraft < jet.lostAircraft, `a stealth bomber gets through where a jet bomber pays (${wing.lostAircraft.toFixed(2)} against ${jet.lostAircraft.toFixed(2)})`);
    put(sq.id, { type: 'STRIKE', model: sq.model });
    // runways
    useBuildingStore.setState({ sites: {}, shieldHp: {} });
    const whole = f().targetLoss;
    useUnitStore.setState((s) => ({ infra: { ...s.infra, [`${base}:RUNWAY`]: { health: 0.6 } } }));
    const hurt = f().targetLoss;
    ok(hurt < whole && hurt > 0, `a base with damaged runways sends a smaller strike (${pct(hurt)} of the grid instead of ${pct(whole)})`);
    useUnitStore.setState({ infra: {} });
    // weather
    until(far, true); useSimStore.setState({ gameHours: hours() + 24 });
    const storm = f().targetLoss;
    ok(Math.abs(storm / whole - WEATHER.airSorties) < 0.05, `and in bad weather only ${pct(storm / whole)} of the blow arrives`);
    // surprise: the same strike day after day (their bombers are grounded: they would close our runway in answer); sometimes nobody goes up in time
    const reports: string[] = [];
    put(sq.id, { order: { kind: 'MISSION', mission: 'STRIKE', target: far, strike: 'POWER' } });
    for (let i = 0; i < 60; i++) { put(sq.id, { strength: 1, readiness: 1 }); useUnitStore.setState({ infra: {} }); useNotificationStore.setState({ log: [] }); day(); for (const n of useNotificationStore.getState().log) { if (/strike on/i.test(n.headline)) reports.push(`${n.headline} ${n.detail}`); } }
    const unseen = reports.filter((x) => /did not see us coming/.test(x)).length;
    ok(reports.length >= 50 && unseen > 0 && unseen < reports.length * 0.4, `of ${reports.length} strikes ${unseen} came as a surprise, and the report says so`);
    ok(reports.some((x) => /Bad weather/.test(x)) && reports.every((x) => !WORDS.test(x)), `reports are in plain words ("${reports.find((x) => /did not see/.test(x))}")`);
    const rec = Object.values(useWarLedger.getState().wars).find((w) => w.endedAt === undefined)!;
    ok((rec.score.attacker.strike ?? 0) >= WAR_SCORE.knockedOut, 'the grid it knocked out counts in the war score');
  });

  run('air: missiles against shields (each one shot at, shots run out for the turn, the shield takes part of the blow)', () => {
    stage((u) => u.type === 'CRUISE');
    const bats = U().units.filter((u) => u.nation === 'IND' && u.type === 'CRUISE').slice(0, 3);
    ok(bats.length > 0, `India has ${bats.length} cruise missile batteries to fire`);
    const tgt = provincesOf('PAK').filter((p) => bats.every((b) => distanceKm(b.location, p) < 900)).sort((a, b) => a - b)[0];
    const at = tgt ?? provincesOf('PAK')[0];
    if (tgt === undefined) for (const b of bats) put(b.id, { location: [...provincesOf('IND')].sort((x, y) => distanceKm(x, at) - distanceKm(y, at))[0] });
    // start of a turn, so every day below is one turn's
    while ((Math.floor(hours() / 24) + 1) % 7 !== 0) useSimStore.setState({ gameHours: hours() + 24 });
    const start = hours();
    const fly = () => { for (const b of bats) put(b.id, { order: { kind: 'MISSION', mission: 'STRIKE', target: at, strike: 'POWER' }, salvos: 10, strength: 1 }); };
    const grid = () => 1 - (U().infra[`${at}:POWER`]?.health ?? 1);
    fly(); day();
    const bare = grid();
    ok(bare > 0, `with no shield a salvo takes ${pct(bare)} off the power grid of ${name(at)}`);
    const again = (tier: 'small' | 'large' | null) => {
      useUnitStore.setState({ infra: {} }); useBuildingStore.setState({ sites: {}, shieldHp: {} }); useWarfare.setState({ shots: { turn: -1, used: {} } });
      for (const b of bats) put(b.id, { order: undefined });
      useSimStore.setState({ gameHours: start }); airWarDay(start); // (the clock back to the turn's start, nobody firing)
      const id = tier ? site(at, 'PAK', tier) : '';
      fly(); day();
      return { hit: grid(), id: `shield:${id}` };
    };
    const small = again('small'), large = again('large');
    const turn = Math.floor(hours() / 24 / 7), used = shotsUsed(large.id, turn);
    ok(large.hit < small.hit && small.hit < bare, `a small site brings it down to ${pct(small.hit)}, a large one to ${pct(large.hit)}`);
    ok(used >= Math.min(bats.length * MISSILE.salvo, AIR_WAR.shotsPerTurn.SAM_LONG), `each missile is a shot gone (${used} this turn)`);
    ok(shields('PAK')[0].health < 1, `and the site takes part of the blow itself (health ${pct(shields('PAK')[0].health)})`);
    // the shots do not come back until the next turn
    useShots(turn, new Map([[large.id, AIR_WAR.shotsPerTurn.SAM_LONG]]));
    const h0 = grid(); fly(); day();
    ok(grid() - h0 > large.hit, `out of shots, the next day's salvo gets through (${pct(grid() - h0)} more)`);
    ok(shotsUsed(large.id, turn + 1) === 0, 'and with the next turn it has them again');
    ok(!WORDS.test(conditionWords(shields('PAK')[0]).note), 'the site says how it is in plain words');
    // saved
    flushDeferred();
    const blob = JSON.stringify(captureCampaign(localStorage));
    ok(blob.includes('shots') && blob.includes('skies'), 'the shots used and the skies held are in the save');
  });

  run('air: the computer flies patrols and keeps some fighters home; a carrier covers its fleet; no kilometres on the screens', () => {
    stage((u) => u.type === 'FIGHTER' || u.type === 'CARRIER');
    const front = provincesOf('PAK').filter((p) => !useWorldStore.getState().provinces.get(p)!.isSea).sort((a, b) => a - b)[0];
    const bdes = U().units.filter((u) => u.nation === 'IND' && domainOfType(u.type) === 'land').slice(0, 3);
    for (const b of bdes) put(b.id, { location: front });
    day(2);
    const f = U().units.filter((u) => u.nation === 'PAK' && u.type === 'FIGHTER' && isActive(u));
    const up = f.filter((u) => u.order?.kind === 'MISSION' && u.order.mission === 'PATROL');
    ok(up.length >= 1 && up.length <= AIR_WAR.ai.patrols && f.length - up.length >= Math.floor(f.length * AIR_WAR.ai.atHome), `Pakistan puts ${up.length} of ${f.length} fighter squadrons over the front and keeps the rest to answer strikes`);
    useDiplomacyStore.setState({ wars: {} }); day();
    ok(!U().units.some((u) => u.nation === 'PAK' && u.order?.kind === 'MISSION' && u.order.mission === 'PATROL'), 'and they come down when the war is over');
    // the carrier
    stage((u) => u.type === 'CARRIER' || u.type === 'STRIKE' || !!u.carrier);
    const cv = U().units.find((u) => u.nation === 'IND' && u.type === 'CARRIER')!, st = U().units.find((u) => u.nation === 'PAK' && u.type === 'STRIKE')!;
    const sea = [...useWorldStore.getState().provinces.values()].filter((p) => p.isSea).sort((a, b) => distanceKm(st.location, a.id) - distanceKm(st.location, b.id) || a.id - b.id)[0].id;
    put(cv.id, { location: sea }); for (const w of U().units.filter((u) => u.carrier === cv.id)) put(w.id, { location: sea });
    const met = forecastStrike([st.id], [], sea, 'SHIPS')!;
    ok(met.interceptors >= 1, 'a strike on a carrier at sea is met by the carrier\'s own aircraft');
    // screens
    const words = [reach(st.id)!.why, ...BUILDINGS.filter((b) => b.code === SHIELD.small.code || b.code === SHIELD.large.code).map((b) => JSON.stringify(b))];
    ok(words.every((w) => !/\bkm\b/.test(w)), `reach and shields are told in provinces ("${words[0]}")`);
    ok(SAM_RANGE_KM.SAM_LONG === SHIELD.large.km, 'and one radius serves the site and the battery it replaced');
  });
}
