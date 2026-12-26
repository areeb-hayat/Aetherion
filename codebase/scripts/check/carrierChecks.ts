/** Aircraft carriers (docs/SPEC_REALISM.md 3 and 4.4): four kinds, real squadrons on their decks, flights that take time and stay within reach, and who may build one. */
import { CARRIERS, CARRIER_FLEETS } from '@/config/carriers';
import { DESIGNS } from '@/config/armsDictionary';
import { MODELS, modelByCode } from '@/config/models';
import { SPEC_BY_CODE } from '@/config/unitSpecs';
import { distanceKm } from '@/sim/movement';
import { isActive, type Unit } from '@/sim/units';
import { reachKm } from '@/sim/reach';
import { deckWhyNot, deploy, fillDecks, hostedOn, recall, syncCarriers, wingCapacity, withWings } from '@/store/carriers';
import { armsSellers } from '@/store/armsOrders';
import { designWhyNot, lineOf, plantsOf, usePlants } from '@/store/plants';
import { priceOf } from '@/store/recruit';
import { useSimStore } from '@/store/simStore';
import { knows } from '@/store/research';
import { useUnitStore, usableBases } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { portCell } from '@/sim/naval';
import { aiTick } from '@/sim/aiScheduler';
import { armyOf } from '@/store/dealItems';

interface Kit { run: (name: string, fn: () => void) => void; ok: (cond: boolean, msg: string) => void; freshCampaign: (id: string) => void }
export function carrierChecks({ run, ok, freshCampaign }: Kit) {
  const U = () => useUnitStore.getState(), by = (id: string) => U().units.find((u) => u.id === id)!, set = (id: string, x: Partial<Unit>) => useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === id ? { ...u, ...x } : u)), rev: s.rev + 1 }));
  const day = (n = 1) => { for (let i = 0; i < n; i++) { const h = useSimStore.getState().gameHours + 24; useSimStore.setState({ gameHours: h }); aiTick(h); } };

  run('real: carriers 1. four kinds of ship, each with its places, its price and its model; navies start with what they have in life, and with their decks full', () => {
    freshCampaign('USA');
    const codes = Object.keys(CARRIERS);
    ok(codes.map((c) => CARRIERS[c].places).join() === '1,2,3,4' && codes.every((c) => modelByCode.get(c)?.type === 'CARRIER' && DESIGNS[c]?.kind === 'SHIP' && SPEC_BY_CODE.has(c)), `four kinds: ${codes.map((c) => modelByCode.get(c)!.name).join(', ')}`);
    ok(MODELS.filter((m) => m.type === 'CARRIER').length === 4, 'and no fifth');
    const price = codes.map((c) => priceOf('IND', 'CARRIER', c) / 1e9);
    ok(price.every((p, i) => Math.abs(p / [3, 5, 9, 13][i] - 1) < 0.15) && codes.every((c, i) => Math.abs(DESIGNS[c].cost / 1e9 - [3, 5, 9, 13][i]) < 0.01), `they cost ${price.map((p) => `$${p.toFixed(1)}B`).join(', ')}`);
    const us = U().units.filter((u) => u.nation === 'USA' && u.type === 'CARRIER');
    ok(us.length === 11 && us.every((u) => u.model === 'NAV-11' && hostedOn(U().units, u.id).length === 4), 'America has eleven supercarriers with four squadrons on each');
    ok(us.every((u) => hostedOn(U().units, u.id).every((s) => (s.type === 'FIGHTER' || s.type === 'STRIKE') && s.location === u.location)), 'fighters and strike jets, standing where the ship stands');
    for (const [n, list] of Object.entries(CARRIER_FLEETS)) {
      const units = armyOf(n).units, cv = units.filter((u) => u.type === 'CARRIER'), want = list.reduce((k, [, m]) => k + m, 0), full = cv.filter((u) => hostedOn(units, u.id).length === CARRIERS[u.model ?? 'NAV-03'].places).length;
      ok(cv.length === want && (full === want || units.filter((u) => u.type === 'FIGHTER').length < 2 * list.reduce((k, [c, m]) => k + m * CARRIERS[c].places, 0)) && cv.every((u) => hostedOn(units, u.id).length > 0) && cv.every((u) => hostedOn(units, u.id).every((s) => CARRIERS[u.model ?? 'NAV-03'].takes.includes(s.type))), `${n}: ${want} of ${list.map(([c]) => modelByCode.get(c)!.name.toLowerCase()).join(', ')}, ${full} with a full deck`);
      const ashore = units.filter((u) => u.type === 'FIGHTER' && !u.carrier).length; ok(ashore >= 1, `${n} keeps ${ashore} fighter squadrons at home`);
    }
  });

  run('real: carriers 2. a squadron flies to a ship within its own range and takes the flight; too far, too big or no room is refused in plain words', () => {
    freshCampaign('IND');
    const cv = U().units.find((u) => u.nation === 'IND' && u.type === 'CARRIER')!, wing = hostedOn(U().units, cv.id);
    ok(wing.length === 2 && wingCapacity(cv) === 2, `India's light carrier has ${wing.length} of 2 places taken`);
    const free = () => U().units.filter((u) => u.nation === 'IND' && u.type === 'FIGHTER' && !u.carrier && !u.order && isActive(u)).sort((a, b) => distanceKm(a.location, cv.location) - distanceKm(b.location, cv.location));
    ok(/No place left/.test(deploy(free()[0].id, cv.id).reason ?? ''), `a full deck: ${deckWhyNot(free()[0], cv)}`);
    // one goes ashore: by air, to a base in reach
    const r = recall(wing[0].id); ok(r.ok, `one is sent ashore${r.ok ? '' : `: ${r.reason}`}`);
    const on = by(wing[0].id).order; ok(on?.kind === 'TRANSFER' && !by(wing[0].id).carrier && on.until > useSimStore.getState().gameHours, 'it is in the air first');
    day(3); ok(!by(wing[0].id).order && usableBases('IND', 'AIR_BASE').some((b) => b.province === by(wing[0].id).location), 'and stands at an air base of ours two days later');
    // another comes aboard
    const near = free().find((u) => distanceKm(u.location, cv.location) <= reachKm(U().units, u)), far = [...free()].reverse()[0];
    ok(!!near, 'a squadron stands near enough'); if (!near) return;
    ok(distanceKm(far.location, cv.location) > reachKm(U().units, far) && /Too far/.test(deploy(far.id, cv.id).reason ?? ''), `one ${Math.round(distanceKm(far.location, cv.location))} km away cannot: ${deckWhyNot(far, by(cv.id))}`);
    ok(deploy(near.id, cv.id).ok && !by(near.id).carrier && by(near.id).order?.kind === 'TRANSFER', 'it takes off and is not aboard at once');
    ok(/No place left/.test(deckWhyNot(free()[0], by(cv.id)) ?? ''), 'the place is kept for it');
    day(2); ok(by(near.id).carrier === cv.id && by(near.id).location === cv.location && !by(near.id).order, 'the next day it is aboard, in port as well as at sea');
    // a bomber never
    freshCampaign('USA'); const ship = U().units.find((u) => u.nation === 'USA' && u.type === 'CARRIER')!, bomber = U().units.find((u) => u.nation === 'USA' && u.type === 'BOMBER')!;
    set(bomber.id, { location: ship.location }); ok(/too big/.test(deckWhyNot(by(bomber.id), ship) ?? ''), `a bomber: ${deckWhyNot(by(bomber.id), ship)}`);
    freshCampaign('TUR'); const heli = U().units.find((u) => u.nation === 'TUR' && u.type === 'CARRIER')!, jet = U().units.find((u) => u.nation === 'TUR' && u.type === 'FIGHTER')!;
    ok(/Only helicopters/.test(deckWhyNot({ ...jet, location: heli.location }, heli) ?? ''), `a jet on a helicopter carrier: ${deckWhyNot(jet, heli)}`);
    for (const h of hostedOn(U().units, heli.id)) set(h.id, { carrier: undefined });
    const drone = U().units.find((u) => u.nation === 'TUR' && u.type === 'DRONE_STRIKE'); ok(!drone || deckWhyNot({ ...drone, location: heli.location }, by(heli.id)) === null, 'a drone squadron is welcome there');
  });

  run('real: carriers 3. no base in reach, and it stays aboard; a hurt ship sends off those it has no room for; a sunk one takes its squadrons with it', () => {
    freshCampaign('USA');
    const cv = U().units.find((u) => u.nation === 'USA' && u.type === 'CARRIER')!, wing = hostedOn(U().units, cv.id).map((u) => u.id), sail = (pid: number, strength = 1) => { set(cv.id, { location: pid, strength }); for (const id of wing) if (U().units.some((u) => u.id === id)) set(id, { location: pid }); };
    const home = portCell(cv.location)!, bases = usableBases('USA', 'AIR_BASE').map((b) => b.province);
    const sea = [...useWorldStore.getState().provinces.values()].filter((p) => p.isSea).map((p) => p.id), away = sea.sort((a, b) => Math.min(...bases.map((q) => distanceKm(b, q))) - Math.min(...bases.map((q) => distanceKm(a, q))))[0];
    sail(away); const no = recall(wing[0]);
    ok(!no.ok && /stays aboard/.test(no.reason ?? '') && by(wing[0]).carrier === cv.id, `far from home: ${no.reason}`);
    sail(home, 0.5); syncCarriers();
    ok(hostedOn(U().units, cv.id).length === 2 && wing.every((id) => U().units.some((u) => u.id === id)), `half a ship holds ${hostedOn(U().units, cv.id).length}; the other two are flying to a base, not lost`);
    const left = hostedOn(U().units, cv.id).map((u) => u.id);
    sail(away, 0.2); syncCarriers(); ok(hostedOn(U().units, cv.id).length === 1 && left.filter((id) => U().units.some((u) => u.id === id)).length === 1, 'with no base in reach the one too many is lost');
    set(cv.id, { strength: 0.05 }); syncCarriers(); ok(!left.some((id) => U().units.some((u) => u.id === id)), 'and what was aboard goes down with the ship');
  });

  run('real: carriers 4. an order to the ship is an order to its squadrons, and an empty deck strikes nobody; the other countries fill their own decks', () => {
    freshCampaign('IND');
    const cv = U().units.find((u) => u.nation === 'IND' && u.type === 'CARRIER')!, wing = hostedOn(U().units, cv.id);
    ok(withWings([cv.id]).sort().join() === wing.map((u) => u.id).sort().join(), 'the ship picked means what stands on its deck');
    for (const u of wing) set(u.id, { carrier: undefined, location: usableBases('IND', 'AIR_BASE')[0].province });
    ok(withWings([cv.id]).length === 0 && /no squadron aboard/.test(U().fly(cv.id, 'STRIKE', cv.location, 'UNITS').reason ?? ''), 'an empty deck: there is no squadron aboard');
    const fr = U().units.find((u) => u.nation === 'CHN' && u.type === 'CARRIER') ?? null;
    if (fr) { const w = hostedOn(U().units, fr.id); for (const u of w) set(u.id, { carrier: undefined }); for (let i = 0; i < 4; i++) fillDecks('CHN'); ok(U().units.filter((u) => u.order?.kind === 'TRANSFER' && u.order.deck === fr.id).length === 3, 'China sends three squadrons to its empty ship'); }
  });

  run('real: carriers 5. who may build one: a large yard, warships to crew it and years; a small country cannot, and the great powers sell no great ones', () => {
    freshCampaign('IND');
    const yard = plantsOf('IND').find((p) => lineOf(p.id) && p.code === 'IND-07');
    ok(!!yard, 'India has a naval shipyard'); if (!yard) return;
    usePlants.setState((s) => ({ lines: { ...s.lines, [yard.id]: { ...lineOf(yard.id), level: 1 } } }));
    ok(/large shipyard/.test(designWhyNot(yard, 'NAV-03') ?? '') && designWhyNot(yard, 'NAV-10') === null, `one slip: a light carrier, and no fleet carrier (${designWhyNot(yard, 'NAV-03')})`);
    usePlants.setState((s) => ({ lines: { ...s.lines, [yard.id]: { ...lineOf(yard.id), level: 2 } } }));
    ok(designWhyNot(yard, 'NAV-03') === null, 'two slips: a fleet carrier');
    ok(!knows('IND', 'superCarriers') && /research/i.test(designWhyNot(yard, 'NAV-11') ?? '') && knows('USA', 'superCarriers'), `a supercarrier wants research first (${designWhyNot(yard, 'NAV-11')})`);
    const small = { ...yard, nation: 'CRI' }; ok(designWhyNot(small, 'NAV-10') !== null && designWhyNot(small, 'NAV-09') !== null, `Costa Rica: ${designWhyNot(small, 'NAV-10')}`);
    ok(1 / DESIGNS['NAV-03'].perTurn === 40 && 1 / DESIGNS['NAV-11'].perTurn === 52, 'a fleet carrier takes a slip forty weeks and a supercarrier a year');
    ok(armsSellers('NAV-11').every((s) => !!s.why) && armsSellers('NAV-03').every((s) => !!s.why) && armsSellers('NAV-10').length > 0, 'nobody sells a great one; a light one has makers');
  });
}
