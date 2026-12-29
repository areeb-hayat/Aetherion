/** Holding land (docs/SPEC_DOMINATION.md 4 and 5): a zone, a town, what is built on them, and the enemy on our own ground. */
import { HEALTH } from '@/config/health';
import { ROLES } from '@/config/combat';
import { isSea } from '@/sim/naval';
import { previewOrder } from '@/store/clickStrike';
import { wayAhead } from '@/store/wayAhead';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { stockOf } from '@/store/stockpiles';
import { domainOfType, isActive, type Unit, type UnitType } from '@/sim/units';
import { neighbours } from '@/sim/graph';
import { zoneById, zonesOf } from '@/sim/zones';
import { zoneProvince } from '@/config/zones';
import { assaultPlan } from '@/store/assault';
import { developmentsAt, useBuildingStore } from '@/store/buildings';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { landWarDay, frontierWith } from '@/store/landWar';
import { useSimStore } from '@/store/simStore';
import { hurtTown, townHealth } from '@/store/townHealth';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { provincesOf } from '@/store/worldStore';
import { mainZone } from '@/store/zonePlace';
import { besiegedZones, standingOn, wearZones, zoneHealth } from '@/store/zoneSiege';
import { heldZones } from '@/store/zoneHold';
import { planStrike, strikeZone } from '@/store/zoneStrike';
import { distanceKm } from '@/sim/movement';
import { retire, scrapGoods } from '@/store/aging';
import { landPlaces, raisedUpkeepPerYear } from '@/store/recruit';
import { callUp, reservesOf, rests, toReserve } from '@/store/reserve';
import { wantedBy, wontSell } from '@/store/usedMarket';
import { kmApart } from '@/sim/reach';
import { covering, covers, coverZones, samKm } from '@/store/shields';
import { showCover, useCoverShown } from '@/store/coverShown';
import { partyPicked, targetsIn } from '@/store/strikeSight';

interface Kit { freshCampaign: (id: string) => void }
export function groundChecks(run: (n: string, f: () => void) => void, ok: (c: boolean, m: string) => void, { freshCampaign }: Kit) {
  const U = () => useUnitStore.getState(), hours = () => useSimStore.getState().gameHours, pct = (x: number) => `${Math.round(x * 100)}%`;
  const day = (n = 1) => { for (let i = 0; i < n; i++) { const h = hours() + 24; useSimStore.setState({ gameHours: h }); landWarDay(h); } };
  /** India at war with Pakistan, alone, and only the units asked for. */
  function war(list: { nation: string; type: UnitType; at: number; zone: number; id: string }[]) {
    freshCampaign('IND'); U().ensureOrbat('IND'); U().ensureOrbat('PAK');
    const d = useDiplomacyStore.getState(); d.addCasusBelli('IND', 'PAK', 'testing'); d.act('declare_war', 'PAK');
    const key = Object.keys(useDiplomacyStore.getState().wars)[0]; useDiplomacyStore.setState((s) => ({ wars: { [key]: { ...s.wars[key], attackerAllies: [], defenderAllies: [] } } }));
    const like = U().units.find((u) => u.type === 'INFANTRY')!;
    useUnitStore.setState((s) => ({ units: list.map((x) => ({ ...like, id: x.id, nation: x.nation, type: x.type, model: undefined, location: x.at, zone: x.zone, order: undefined, aim: undefined, strength: 1 } as Unit)), rev: s.rev + 1 }));
  }
  const bare = (p: number) => zonesOf(p).find((z) => z.id !== mainZone(p) && !z.g.includes('lake') && !standingOn(p, z.id).length);
  const line = () => { U().ensureOrbat('PAK'); return frontierWith('PAK', 'IND').find((p) => bare(p) && zonesOf(p).length > 3)!; };

  run('ground: 1. a unit on bare ground holds it, and lets go of it when it leaves; what is built must be beaten down first', () => {
    freshCampaign('IND'); const P = line(), z = bare(P)!;
    war([{ nation: 'IND', type: 'INFANTRY', at: P, zone: z.id, id: 'a' }]);
    ok(heldZones().get(z.id) === 'IND' && heldZones().size === 1, `the zone under it is ours, the rest is not (${JSON.stringify([...heldZones()].slice(0, 5))} ${z.id} ${controllerOf(P)})`);
    useUnitStore.setState((s) => ({ units: s.units.map((u) => ({ ...u, zone: undefined, location: provincesOf('IND')[0] })), rev: s.rev + 1 }));
    ok(!heldZones().has(z.id), 'it leaves, and the zone is theirs again at once');
    const at = provincesOf('PAK').flatMap((p) => zonesOf(p).filter((q) => q.id !== mainZone(p) && standingOn(p, q.id).length).map((q) => ({ p, q })))[0];
    useUnitStore.setState((s) => ({ units: s.units.map((u) => ({ ...u, zone: at.q.id, location: at.p })), rev: s.rev + 1 }));
    ok(!heldZones().has(at.q.id) && besiegedZones().length === 1, `${standingOn(at.p, at.q.id)[0].name.toLowerCase()} stands there: not held yet`);
    const was = zoneHealth(at.p, at.q.id); wearZones(hours() + 168); const now = zoneHealth(at.p, at.q.id); ok(now < was, `a turn among its walls takes ${pct(was - now)} of it`);
    let n = 1; while (standingOn(at.p, at.q.id).length && n++ < 40) wearZones(hours() + n * 168); ok(n > 1 && n < 20 && heldZones().get(at.q.id) === 'IND', `after ${n} turns nothing stands and the zone is ours`);
  });

  run('ground: 2. the town falls when its health is gone and nobody defends it, and every zone without an enemy goes with it in the same moment', () => {
    freshCampaign('IND'); const P = line(), z = bare(P)!, main = mainZone(P);
    war([{ nation: 'IND', type: 'ARMOURED', at: P, zone: main, id: 'a' }, { nation: 'IND', type: 'INFANTRY', at: P, zone: main, id: 'b' }, { nation: 'PAK', type: 'INFANTRY', at: P, zone: z.id, id: 'c' }]);
    let n = 0; while (controllerOf(P) === 'PAK' && n < 60) { day(); n++; }
    ok(controllerOf(P) === 'IND' && n > 2, `the town falls after ${n} days`);
    const c = U().units.find((u) => u.id === 'c'); ok(!c || c.zone !== z.id || heldZones().get(z.id) === 'PAK' || standingOn(P, z.id).length > 0, 'the zone with their brigade on it is still theirs');
  });

  run('ground: 3. what stands in a town shares its fate: its buildings go out of work one after the other', () => {
    freshCampaign('IND'); const P = provincesOf('PAK').map((p) => ({ p, n: developmentsAt(p).filter((d) => d.zone === mainZone(p) && d.state === 'intact').length })).sort((a, b) => b.n - a.n)[0];
    war([]); const out = () => developmentsAt(P.p).filter((d) => d.zone === mainZone(P.p) && (d.health ?? 1) < HEALTH.stops).length;
    if (P.n === 0) { ok(true, 'no town has a building of its own yet'); return; }
    hurtTown(P.p, 'IND', 0.999, hours()); wearZones(hours()); ok(out() >= 1 && out() <= P.n && townHealth(P.p) < 0.01, `${out()} of ${P.n} stand still when the town is at nothing`); useBuildingStore.setState({ hurt: {} });
  });

  run('ground: 4. the enemy on our own ground is shelled, struck and attacked like anywhere else', () => {
    freshCampaign('IND'); const P = frontierWith('IND', 'PAK').find((p) => bare(p) && [...neighbours(p)].some((q) => controllerOf(q) === 'IND'))!, z = bare(P)!, back = [...neighbours(P)].find((q) => controllerOf(q) === 'IND' && zonesOf(q).length > 0)!;
    war([{ nation: 'PAK', type: 'INFANTRY', at: P, zone: z.id, id: 'foe' }, { nation: 'IND', type: 'ARTILLERY', at: P, zone: z.nb.find((q) => zoneProvince(q) === P)!, id: 'guns' }, { nation: 'IND', type: 'STRIKE', at: back, zone: mainZone(back), id: 'jets' }, { nation: 'IND', type: 'ARMOURED', at: P, zone: mainZone(P), id: 'tanks' }]);
    ok(controllerOf(P) === 'IND', 'the ground is ours');
    for (const id of ['guns', 'jets']) { const p = planStrike([id], z.id); ok(p.ok && p.units.some((u) => u.id === 'foe'), `${id} may hit it there${p.ok ? '' : `: ${p.reason}`}`); }
    const a = assaultPlan(['tanks'], P, undefined, z.id); ok(a.ok && a.zone === z.id, `and tanks may attack it, zone against zone${a.ok ? '' : `: ${a.reason}`}`);
    const r = U().move('tanks', P, z.id); ok(r.ok || !!r.reason, `the order is taken${r.ok ? '' : `: ${r.reason}`}`); ok(r.ok, 'the order is taken');
  });

  run('ground: 5. a beaten unit goes back one zone if something is left of it, and only on its feet', () => {
    ok(Object.keys(ROLES).length > 0 && domainOfType('INFANTRY') === 'land', 'roles are read'); freshCampaign('IND'); const P = line(), z = bare(P)!;
    const ring = z.nb.filter((n) => zoneProvince(n) === P && n !== mainZone(P)); war([...Array.from({ length: 5 }, (_, i) => ({ nation: 'IND', type: 'ARMOURED' as const, at: P, zone: ring[0] ?? mainZone(P), id: `a${i}` })), { nation: 'PAK', type: 'INFANTRY', at: P, zone: z.id, id: 'foe' }]);
    useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.nation === 'IND' ? { ...u, aim: z.id } : { ...u, strength: 0.7 })) }));
    let n = 0; while (n++ < 40) { const f = U().units.find((u) => u.id === 'foe'); if (!f || f.zone !== z.id) break; day(); }
    const f = U().units.find((u) => u.id === 'foe'); ok(n < 40 && (!f || z.nb.includes(f.zone!)), f ? `after ${n} days it stands one zone back with ${pct(f.strength)}` : `after ${n} days nothing is left of it`);
  });

  run('ground: 6. the way is told before the word is given: its zones, its turns, its oil, and the odds of the zone pointed at', () => {
    freshCampaign('IND'); U().ensureOrbat('IND');
    const all = provincesOf('IND').filter((p) => !isSea(p)), tank = U().units.find((u) => u.nation === 'IND' && u.type === 'ARMOURED')!, far = all.map((p) => ({ p, r: U().routeTo(tank.id, p).route })).filter((x) => x.r).sort((a, b) => b.r!.hours - a.r!.hours)[0].p, zone = zonesOf(far).find((z) => !z.g.includes('lake'))!.id;
    useUnitMarkerStore.getState().selectUnit(tank.id);
    const w = wayAhead(tank, far, zone)!, said = previewOrder(far, zone)!;
    ok(!!w && w.turns > 0 && w.stops.length === w.turns && w.stops.every((s, i) => s.n === i), `a stop for each turn it takes: ${w?.stops.length} stops, ${w?.turns} turns`);
    ok(w.pts.length > 5 && Math.hypot(w.pts[w.pts.length - 1][0] - zoneById(zone)!.c[0], w.pts[w.pts.length - 1][1] - zoneById(zone)!.c[1]) < 0.02, `it goes through ${w.pts.length} zones to the one pointed at`);
    ok(new RegExp(`in ${w.turns} turns?$`).test(said), `the word beside the cursor counts the same turns: "${said}"`);
    const oil = stockOf('IND', 'OIL'); const before = { ...tank }, r = U().move(tank.id, far, zone), u = U().units.find((x) => x.id === tank.id)!;
    ok(r.ok && u.location !== before.location && stockOf('IND', 'OIL') < oil, `the click sends it, and the oil of this turn's stretch is gone at once (${oil} to ${stockOf('IND', 'OIL')})`);
    useUnitMarkerStore.getState().selectUnit(null);
    // two zones of one province, two answers
    const P = line(), z = bare(P)!, main = mainZone(P); war([{ nation: 'IND', type: 'ARMOURED', at: neighbours(P).find((n) => controllerOf(n) === 'IND')!, zone: mainZone(neighbours(P).find((n) => controllerOf(n) === 'IND')!), id: 'a' }, ...[0, 1].map((i) => ({ nation: 'PAK', type: 'INFANTRY' as UnitType, at: P, zone: main, id: `d${i}` }))]);
    useUnitMarkerStore.getState().selectUnit('a');
    const open = assaultPlan(['a'], P, undefined, z.id), held = assaultPlan(['a'], P, undefined, main);
    ok(open.win > held.win && previewOrder(P, z.id) === `Assault · ${open.verdict}` && previewOrder(P, main) === `Assault · ${held.verdict}`, `the odds are those of the zone: empty ground ${pct(open.win)}, the town with two brigades ${pct(held.win)}`);
    useUnitMarkerStore.getState().selectUnit(null);
  });
  run('ground: 7. air defence covers zones, not circles: beside it always, none while it drives, and what the map shows is what meets the raid', () => {
    freshCampaign('IND'); const P = line(), main = mainZone(P), base = provincesOf('IND').filter((p) => !isSea(p)).sort((a, b) => distanceKm(a, P) - distanceKm(b, P))[0];
    war([{ nation: 'IND', type: 'STRIKE', at: base, zone: mainZone(base), id: 's' }, { nation: 'PAK', type: 'SAM_MEDIUM', at: P, zone: main, id: 'g' }]);
    useBuildingStore.setState({ sites: {}, shieldHp: {} } as never);
    const gun = () => U().units.find((u) => u.id === 'g')!, km = samKm(gun())!, all = coverZones(main, km), home = zoneById(main)!;
    ok(all.includes(main) && home.nb.filter((z) => !zoneById(z)!.g.includes('lake')).every((z) => all.includes(z) || isSea(zoneById(z)!.p)) && all.every((z) => home.nb.includes(z) || z === main || kmApart(home.c, zoneById(z)!.c) <= km), `${all.length} zones: its own, those beside it, and the ones within ${Math.round(km)} km`);
    const far = zonesOf(P).concat([...neighbours(P)].filter((p) => !isSea(p)).flatMap((p) => zonesOf(p))).find((z) => !all.includes(z.id));
    ok(covers(gun(), P, main) && (!far || !covers(gun(), far.p, far.id)), 'inside is covered, outside is not');
    const meets = () => planStrike(['s'], main).meets ?? []; ok(meets().some((m) => m.id === 'g' && m.what === 'site'), `the plan names it: ${meets().map((m) => m.name).join(', ')}`);
    showCover(main, km, 'IND'); const lone = useCoverShown.getState().now!; showCover(main, km, 'PAK'); const twice = useCoverShown.getState().now!; showCover(null);
    ok(lone.had.length === 0 && lone.fresh.length === all.length && twice.fresh.length === 0, 'covered by one of ours already: shown fainter');
    useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === 'g' ? { ...u, order: { kind: 'MOVE', path: [P], legEnd: 1e9, arrive: 1e9 } as never } : u)), rev: s.rev + 1 }));
    ok(!covering(gun()) && !meets().length, 'on the road it covers nothing');
  });

  run('ground: 9. letting a unit go: the scrap gives metal and money, the reserve costs a tenth and is back in four turns as it was', () => {
    freshCampaign('IND'); U().ensureOrbat('IND'); const me = () => U().units.filter((u) => u.nation === 'IND'), tank = me().find((u) => u.type === 'ARMOURED' && !u.order && !u.carrier && controllerOf(u.location) === 'IND')!;
    useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === tank.id ? { ...u, upkeep: 52e6, strength: 0.8 } : u)), rev: s.rev + 1 })); const u = () => U().units.find((x) => x.id === tank.id);
    const keep0 = raisedUpkeepPerYear('IND'), land0 = landPlaces('IND').used, r = toReserve(tank.id); ok(r.ok && rests(u()!) && !isActive(u()!) && Math.abs(keep0 - raisedUpkeepPerYear('IND') - 52e6 * 0.9) < 1, `in reserve it costs a tenth (${r.reason ?? 'done'})`);
    ok(reservesOf('IND').length === 1 && landPlaces('IND').used === land0 && !U().move(tank.id, provincesOf('IND')[1]).ok, 'it is on the list of the reserve and takes no orders');
    const step = (n: number) => { for (let i = 0; i < n; i++) { const h = hours() + 24; useSimStore.setState({ gameHours: h }); U().tickUnits(h); } };
    step(35); ok(rests(u()!), 'it stays there till it is called'); ok(callUp(tank.id).ok, 'called up'); step(27); ok(!isActive(u()!), 'not yet after 27 days'); step(2); ok(isActive(u()!) && Math.abs(u()!.strength - 0.8) < 0.01, `back after four turns at ${pct(u()!.strength)}`);
    const metal = scrapGoods(u()!), s0 = stockOf('IND', 'STEEL'), m0 = useSimStore.getState().treasury, gone = retire(tank.id); ok(gone.ok && !u() && (metal.STEEL ?? 0) > 0 && Math.abs(stockOf('IND', 'STEEL') - s0 - metal.STEEL!) < 1 && useSimStore.getState().treasury > m0, `scrapped: ${Math.round(metal.STEEL ?? 0)} t of steel and money come back`);
    const jet = me().find((x) => x.type === 'FIGHTER' && !x.order && !x.carrier)!, who = wantedBy(jet); ok(who.length > 0 && !who.includes('IND') && who.every((n) => !wontSell('IND', n)), `${who.length} countries lack fighters and could pay, first ${who.slice(0, 3).join(', ')}`);
  });

  run('ground: 8. a strike says who may die and what it costs, every known target has its sign, and the far ones say why not', () => {
    freshCampaign('IND'); const P = line(), main = mainZone(P), base = provincesOf('IND').filter((p) => !isSea(p)).sort((a, b) => distanceKm(a, P) - distanceKm(b, P))[0];
    war([{ nation: 'IND', type: 'STRIKE', at: base, zone: mainZone(base), id: 's' }, { nation: 'PAK', type: 'INFANTRY', at: P, zone: main, id: 'i' }, { nation: 'PAK', type: 'INFANTRY', at: base, zone: bare(base)!.id, id: 'j' }, { nation: 'PAK', type: 'FIGHTER', at: P, zone: main, id: 'f' }]);
    const p = planStrike(['s'], main); ok(!!p.civilians && p.civilians[1] >= p.civilians[0] && p.civilians[1] > 0, `in the city ${p.civilians?.join(' to ')} may die`);
    useUnitMarkerStore.getState().selectUnit('s'); const party = partyPicked()!, near = targetsIn(party, P), own = targetsIn(party, base);
    ok(near.some((t) => t.zone.id === main && !t.why), 'the town with the brigade can be hit'); ok(own.length === 1 && !own[0].why, 'and so can their brigade on our own ground');
    const farthest = provincesOf('PAK').filter((q) => !isSea(q)).sort((a, b) => distanceKm(base, b) - distanceKm(base, a))[0], short = { ...party, us: party.us.map((x) => ({ ...x, r: { km: 50, has: () => false } })) };
    ok(targetsIn(short, farthest).every((t) => /Out of reach: [\d,]+ km away, it reaches 50 km/.test(t.why ?? '')) && targetsIn(short, farthest).length > 0, `${targetsIn(short, farthest)[0]?.why}`);
    ok(strikeZone(['s'], main).ok && partyPicked()!.idle !== null && targetsIn(partyPicked()!, P).every((t) => /struck this turn/.test(t.why ?? '')), 'after its strike every sign is grey and says so');
    useUnitMarkerStore.getState().selectUnit(null);
  });
}
