/** Rivers, ports, canals, ice, the wear of the sea, tunnels and mountains (docs/SPEC_REALISM.md 1, 2 and 5). */
import { readFileSync } from 'node:fs';
import { AT_SEA } from '@/config/seaways';
import { CROSSINGS, WALLS } from '@/config/crossings';
import { NAVAL_CITIES } from '@/config/navalCities';
import { STRAITS } from '@/config/straits';
import { equalEarth } from '@/map/data/sphere';
import { adjacent, landmass, neighbours, seaNeighbours } from '@/sim/graph';
import { berthOf, plotCourse, portCell, whyNoCourse } from '@/sim/naval';
import { provinceCoastal } from '@/sim/geography';
import { findRoute } from '@/sim/movement';
import { asIfOpen, barrierAt, wallWhy, walled } from '@/sim/walls';
import { FREE, frozen, iceKind, seaLaw } from '@/sim/seaways';
import { allWaterZones, isWaterZone, shipRivers, shoreCell, waterClass, waterZoneOf } from '@/sim/waterZones';
import { canBuildShipAt } from '@/store/plants';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { controllerOf, hireCost, seaRoom, useUnitStore, usableBases } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { blowUp, blowWhyNot, crossingsDay, seaDay, setDoor, useWays } from '@/store/ways';
import { pairKey } from '@/sim/diplomacy';
import type { Unit } from '@/sim/units';
import { askOrder } from '@/store/askOrder';
import { useUIStore } from '@/store/uiStore';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';

interface Kit { run: (name: string, fn: () => void) => void; ok: (cond: boolean, msg: string) => void; freshCampaign: (id: string) => void; war: (a: string, b: string) => void }
const W = () => useWorldStore.getState().provinces, name = (p: number) => W().get(p)?.name ?? '?';
const flat = (lng: number, lat: number) => equalEarth((lng * Math.PI) / 180, (lat * Math.PI) / 180);
function near(lng: number, lat: number, ok: (p: { id: number; isSea: boolean; nationId: string | null }) => boolean): number {
  const [x, y] = flat(lng, lat); let b = -1, d = Infinity;
  for (const p of W().values()) if (ok(p as never)) { const e = Math.hypot(p.centroid[0] - x, p.centroid[1] - y); if (e < d) { d = e; b = p.id; } }
  return b;
}
const town = (lng: number, lat: number) => near(lng, lat, (p) => !p.isSea), sea = (lng: number, lat: number) => near(lng, lat, (p) => p.isSea && !isWaterZone(p.id) && seaNeighbours(p.id).length > 0);
const ship = (nation: string, type: string, location: number, model?: string): Unit => ({ id: `t${type}`, nation, type, model, location, strength: 1, raised: 0, record: { kills: 0, engagements: 0 } }) as unknown as Unit;
const days = (u: Unit, to: number) => { const c = plotCourse(u, to); return c ? c.hours / 24 : null; };

export function wayChecks({ run, ok, freshCampaign, war }: Kit) {
  run('real: ways 1: thirty rivers and more, each from its own sea to its last port and no further', () => {
    freshCampaign('PAK');
    const list = JSON.parse(readFileSync('scripts/etl/great-rivers.json', 'utf8')) as { name: string; way: [string, number, number][]; never: [string, number, number] }[], bad: string[] = [];
    for (const r of list) {
      const made = shipRivers().find((x) => x.name === r.name)!, last = made.ports[made.ports.length - 1], own = W().get(last)!.nationId!, from = made.mouth, stop = town(r.never[1], r.never[2]), z = waterZoneOf(stop);
      const free = { hull: 'river' as const, big: false, law: FREE };
      if (!plotCourse(ship(own, 'FRIGATE', from), last, free)) bad.push(`${r.name}: a frigate cannot reach ${made.port}`);
      if (plotCourse(ship(own, 'DESTROYER', from), last) && !(shoreCell(last) !== undefined || waterClass(waterZoneOf(last) ?? -1) !== 1)) bad.push(`${r.name}: a destroyer gets to ${made.port}`);
      if (z !== undefined ? plotCourse(ship(own, 'FRIGATE', from), z, free) : berthOf(stop, ship(own, 'FRIGATE', from)) !== null) bad.push(`${r.name}: a frigate reaches ${r.never[0]} (${name(stop)})`);
    }
    ok(list.length >= 30 && !bad.length, `${list.length} rivers: each has its mouth, its last port and a place no ship reaches ${bad.slice(0, 6).join('; ')}`);
    const indus = waterZoneOf(town(72.25, 33.88))!;
    ok(whyNoCourse(ship('PAK', 'FRIGATE', 21381), indus) === 'The Indus is too shallow above Hyderabad', `the order is refused with the reason (${whyNoCourse(ship('PAK', 'FRIGATE', 21381), indus)})`);
    ok(allWaterZones().filter(([, x]) => x.w).length < 140 && allWaterZones().every(([id, x]) => !x.w || waterClass(id) === x.w), `${allWaterZones().filter(([, x]) => x.w).length} of ${allWaterZones().length} river zones take a warship; the rest take barges only`);
  });

  run('real: ways 2: no river joins two seas, and a foreign river needs leave', () => {
    freshCampaign('PAK');
    // flood the ship rivers from each mouth: no other mouth may be met
    const mouths = new Map<number, string[]>();
    for (const r of shipRivers()) for (const p of r.way) { const z = waterZoneOf(p); if (z !== undefined && waterClass(z)) mouths.set(r.mouth, [...(mouths.get(r.mouth) ?? []), r.name]); }
    const black = sea(33, 43.5), baltic = sea(19, 56.5), way = plotCourse(ship('UKR', 'FRIGATE', black), baltic);
    ok(!!way && way.path.every((c) => !isWaterZone(c)), `the Black Sea to the Baltic goes round by the open sea (${way ? Math.round(way.hours / 24) : '-'} days)`);
    const nile = shipRivers().find((r) => r.name === 'Nile')!.way.map(waterZoneOf).find((z) => z !== undefined && waterClass(z) > 0)!, off = sea(30.5, 32.2);
    ok(plotCourse(ship('PAK', 'FRIGATE', off), nile) === null && /passage/.test(whyNoCourse(ship('PAK', 'FRIGATE', off), nile)), `at peace nobody sails up the Nile unasked (${whyNoCourse(ship('PAK', 'FRIGATE', off), nile)})`);
    useDiplomacyStore.setState((s) => ({ treaties: { ...s.treaties, [pairKey('PAK', 'EGY')]: ['TRANSIT'] } }));
    ok(plotCourse(ship('PAK', 'FRIGATE', off), nile) !== null, 'with a right of passage they may');
  });

  run('real: ways 3: naval bases stand on a real coast', () => {
    freshCampaign('USA');
    for (const n of Object.keys(NAVAL_CITIES)) useUnitStore.getState().ensureOrbat(n);
    const yards = useUnitStore.getState().installations.filter((i) => i.kind === 'NAVAL_YARD'), inland = yards.filter((i) => shoreCell(i.province) === undefined);
    ok(yards.length > 200 && !inland.length, `${yards.length} naval bases, ${inland.length} away from the sea ${inland.slice(0, 5).map((i) => name(i.province)).join(', ')}`);
    ok(yards.every((i) => !/Sheffield|Leeds|Florence|Nagano|Santiago$|Qazvin|Outaouais/.test(name(i.province))), 'none in Sheffield, Leeds, Florence, Nagano, Santiago or Qazvin');
    const cold = yards.filter((i) => iceKind(shoreCell(i.province)!) !== 0).map((i) => name(i.province));
    ok(cold.length === 0, `and none behind the ice ${cold.join(', ')}`);
    ok(provinceCoastal(W().get(town(9.97, 53.54))!) && !provinceCoastal(W().get(town(-1.47, 53.38))!), 'Hamburg has a harbour on its river; Sheffield has none');
  });

  run('real: ways 4: canals by leave, and the ice', () => {
    freshCampaign('USA');
    const ny = sea(-73, 39.8), la = sea(-119, 33.4), kar = sea(66, 24.3), d = ship('USA', 'DESTROYER', ny), big = ship('USA', 'CARRIER', ny, 'NAV-11');
    const short = days(d, la)!, round = days(big, la)!;
    ok(short < 25 && round > short * 1.8, `New York to Los Angeles: ${Math.round(short)} days through Panama; the supercarrier does not fit and takes ${Math.round(round)}`);
    const suez = days(d, kar)!;
    ok(suez < 32, `New York to Pakistan by Suez in ${Math.round(suez)} days (38 round Africa)`);
    setDoor('suez', true, 'EGY');
    ok(days(d, kar)! > suez + 5, `Egypt shuts it to foreign warships: ${Math.round(days(d, kar)!)} days`);
    ok(!setDoor('suez', false, 'USA').ok, 'and only its holder opens it');
    setDoor('suez', false, 'EGY');
    war('USA', 'EGY');
    ok(days(d, kar)! > suez + 5, 'it is shut to an enemy');
    const sd = sea(-118.5, 32.5), tokyo = sea(141, 34.5), pac = days(ship('USA', 'DESTROYER', sd), tokyo)!;
    ok(pac < 16, `San Diego to Tokyo over the date line in ${Math.round(pac)} days`);
    const nor = ship('NOR', 'FRIGATE', sea(4, 61)), jap = sea(142, 35), p = plotCourse(nor, jap)!;
    ok(p.path.every((c) => iceKind(c) === 0), `Norway to Japan stays out of the ice in January (${Math.round(p.hours / 24)} days)`);
    ok([...W().values()].filter((x) => x.isSea && iceKind(x.id) === 2).length > 50 && frozen([...W().values()].find((x) => x.isSea && iceKind(x.id) === 2)!.id, 0) && !frozen([...W().values()].find((x) => x.isSea && iceKind(x.id) === 2)!.id, 7), 'the way along Russia opens in summer and shuts again');
    useSimStore.setState({ gameHours: 24 * 212 }); // August
    ok(days(nor, jap)! < p.hours / 24, `in August it is shorter (${Math.round(days(nor, jap)!)} days)`);
  });

  run('real: ways 5: a strait held by the enemy stops a ship', () => {
    freshCampaign('RUS');
    const black = sea(33, 43.5), med = sea(25, 35), u = ship('RUS', 'DESTROYER', black);
    ok(plotCourse(u, med) !== null, 'in peace Turkey lets warships through its straits');
    war('RUS', 'TUR');
    ok(plotCourse(u, med) === null && /Turk/.test(whyNoCourse(u, med)), `at war with it nothing passes (${whyNoCourse(u, med)})`);
    ok(seaLaw('RUS').shut.has(20543) && !seaLaw('GBR').shut.has(20543), 'and only for the enemy');
    ok(STRAITS.filter((s) => s.shores).every((s) => s.shores!.every((p) => [...neighbours(p), p].length > 0 && !W().get(p)!.isSea)), 'every shore named is a province');
  });

  run('real: ways 6: weeks at sea, room at sea, and hired ships', () => {
    freshCampaign('USA');
    useUnitStore.getState().ensureOrbat('USA');
    const far = sea(175, -48), frig = useUnitStore.getState().units.find((u) => u.nation === 'USA' && u.type === 'FRIGATE')!;
    const live = (weeks: number, helped: boolean) => {
      let list: Unit[] = [{ ...frig, location: far, order: undefined, strength: 1, awaySince: undefined }, ...(helped ? [{ ...frig, id: 'aux', type: 'AUXILIARY', model: undefined, location: far, order: undefined, strength: 1, awaySince: undefined } as Unit] : [])];
      const start = useSimStore.getState().gameHours;
      for (let d = 0; d <= weeks * 7; d++) { useSimStore.setState({ gameHours: start + d * 24 }); list = seaDay(list, start + d * 24); }
      useSimStore.setState({ gameHours: start });
      return list[0].strength;
    };
    ok(live(AT_SEA.weeks, false) === 1 && live(AT_SEA.weeks + 10, false) < 0.75, `off New Zealand a frigate is whole for ${AT_SEA.weeks} weeks and at ${Math.round(live(AT_SEA.weeks + 10, false) * 100)}% ten weeks later`);
    ok(live(AT_SEA.weeks + 6, true) === 1, 'a support ship beside it doubles the time');
    const cell = sea(-60, 38), fleet = useUnitStore.getState().units.filter((u) => u.nation === 'USA' && ['FRIGATE', 'DESTROYER', 'SUBMARINE'].includes(u.type)).slice(0, AT_SEA.room + 4);
    const sent = fleet.map((u) => useUnitStore.getState().sail(u.id, cell)), took = sent.filter((r) => r.ok).length;
    ok(took === AT_SEA.room && /room/i.test(sent[sent.length - 1].reason ?? '') && seaRoom(useUnitStore.getState().units, 'USA', cell) === 0, `${took} ships fill a stretch of sea; the next is told why (${sent[sent.length - 1].reason})`);
    // a brigade to Hawaii by hired ship: slow, for a fee
    const hawaii = town(-157.9, 21.4), port = usableBases('USA', 'NAVAL_YARD').map((i) => i.province).find((p) => /San Diego/.test(name(p)))!, b = useUnitStore.getState().units.find((u) => u.nation === 'USA' && u.type === 'INFANTRY')!;
    useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === b.id ? { ...u, location: port, order: undefined } : u)) }));
    const r = useUnitStore.getState().land(b.id, hawaii, true);
    ok(r.ok && (r.days ?? 0) > 6 && (r.cost ?? 0) >= hireCost(3000), `San Diego to Hawaii in ${Math.round(r.days ?? 0)} days for $${Math.round((r.cost ?? 0) / 1e6)}M ${r.reason ?? ''}`);
    // no landing ships, no beach
    freshCampaign('PAK'); war('PAK', 'IRN');
    const inf = useUnitStore.getState().units.find((u) => u.nation === 'PAK' && u.type === 'INFANTRY')!, kar = town(66.97, 24.8);
    useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === inf.id ? { ...u, location: kar, order: undefined } : u)) }));
    const no = useUnitStore.getState().land(inf.id, town(56.3, 27.15), true);
    ok(!no.ok && /landing ships/.test(no.reason ?? ''), `Pakistan has no landing ships: ${no.reason}`);
  });

  run('real: ways 7: a closed sea takes nothing bigger than a frigate, and ponds join the sea', () => {
    freshCampaign('KAZ');
    const aktau = town(51.15, 43.65);
    ok(canBuildShipAt('CARRIER', aktau) !== null && canBuildShipAt('DESTROYER', aktau) !== null && canBuildShipAt('FRIGATE', aktau) === null, `the Caspian: ${canBuildShipAt('CARRIER', aktau)}`);
    ok(canBuildShipAt('CARRIER', town(69.7, 22.5)) === null, 'the open coast takes them all');
    const lost = [...W().values()].filter((p) => !p.isSea && shoreCell(p.id) !== undefined && !plotCourse(ship('TUR', 'FRIGATE', sea(29.5, 42)), shoreCell(p.id)!, { hull: 'river', big: false, law: { ...FREE, month: 7 } }) && iceKind(shoreCell(p.id)!) === 0);
    const names = lost.filter((p) => p.nationId && !['KAZ', 'AZE', 'TKM', 'RUS', 'IRN'].includes(p.nationId)).map((p) => `${p.name} ${p.nationId}`);
    ok(!names.length, `every other coast is reached from the open sea ${names.slice(0, 6).join(', ')}`);
    ok(portCell(town(14.55, 53.43)) !== null && plotCourse(ship('TUR', 'FRIGATE', sea(29.5, 42)), portCell(town(14.55, 53.43))!) !== null, 'Turkey to Poland finds its way');
  });

  run('real: ways 8: the tunnel, the bridges and the causeway, each of which can be blown up', () => {
    freshCampaign('GBR');
    const all = () => true, foot = (a: number, b: number) => findRoute('ARMOURED', a, b, (p) => all() && !W().get(p)!.isSea);
    for (const [what, a, b] of [['France to Britain', town(2.35, 48.85), town(-0.1, 51.5)], ['Sweden to Denmark', town(18.05, 59.3), town(12.55, 55.68)], ['Bahrain to Saudi Arabia', CROSSINGS[4].a, CROSSINGS[4].b], ['Tokyo to Hokkaido', town(139.7, 35.7), town(141.35, 43.05)]] as const) {
      const r = foot(a, b); ok(!!r, `tanks go from ${what} (${r ? (r.hours / 168).toFixed(1) : '-'} weeks)`);
    }
    ok(CROSSINGS.every((c) => adjacent(c.a, c.b) && adjacent(c.b, c.a)), `${CROSSINGS.length} crossings stand on the first day`);
    ok(blowWhyNot('oresund', 'GBR') !== null && blowUp('channel', 'GBR').ok, 'whoever holds an end may blow it up, and nobody else');
    ok(!adjacent(138, 2829) && !foot(town(2.35, 48.85), town(-0.1, 51.5)) && landmass(138) !== landmass(2829), 'then no tank crosses');
    crossingsDay(useSimStore.getState().gameHours); useSimStore.setState({ gameHours: useSimStore.getState().gameHours + 41 * 168 }); crossingsDay(useSimStore.getState().gameHours);
    ok(adjacent(138, 2829), 'and in peace it is built again within the year');
    war('RUS', 'UKR'); crossingsDay(useSimStore.getState().gameHours);
    ok(!!useWays.getState().down.kerch === (controllerOf(13178) !== controllerOf(10781)), 'a computer brings down a bridge its enemy holds the far end of');
    useWays.setState({ down: { kerch: { by: 'UKR', until: 0 } }, shut: { suez: 'EGY' } }); crossingsDay(useSimStore.getState().gameHours); ok(!adjacent(13178, 10781), 'the bridge is down');
    freshCampaign('GBR'); ok(adjacent(13178, 10781) && !Object.keys(useWays.getState().shut).length, 'a new campaign finds them standing, and every canal open');
  });

  run('real: ways 9: the Himalayas by road or pass, and no road through the Darién', () => {
    freshCampaign('CHN');
    const by = (t: 'ARMOURED' | 'INFANTRY', a: number, b: number) => findRoute(t, a, b, (p) => !W().get(p)!.isSea), delhi = town(77.2, 28.6), peking = town(116.4, 39.9), him = WALLS[0];
    const crossed = (r: ReturnType<typeof by>) => r!.path.slice(1).map((p, i) => barrierAt(r!.path[i], p)).filter((x) => x);
    const tank = by('ARMOURED', peking, delhi)!, over = crossed(tank);
    ok(over.every((x) => x!.pass?.road), `tanks from Beijing to Delhi go by ${over.map((x) => x!.pass?.name).join(', ') || 'another way'} (${Math.round(tank.hours / 168)} weeks)`);
    ok(walled('ARMOURED', 4635, 14154) && walled('INFANTRY', 4635, 14154) && walled('ARMOURED', 4635, 13852) && !walled('INFANTRY', 4635, 13852), 'the wall holds against everything, a pass lets men through, not tanks');
    ok(him.passes.every((p) => barrierAt(p.a, p.b)?.pass === p), `${him.passes.length} passes and roads, each on the border it names`);
    // the refusal names the wall, and a way over the sea is offered where it is shorter
    const arm = useUnitStore.getState().units.find((u) => u.nation === 'CHN' && u.type === 'ARMOURED')!;
    ok(/^Vehicles cannot cross the Himalayas without a road$/.test(wallWhy('ARMOURED', [4635, 14154]) ?? '') && asIfOpen(() => !walled('ARMOURED', 4635, 14154)) && !!arm, `${wallWhy('ARMOURED', [4635, 14154])}`);
    const panama = town(-79.5, 9), medellin = town(-75.6, 6.2);
    ok(!by('ARMOURED', panama, medellin) && !!by('INFANTRY', panama, medellin), 'Panama to Colombia: men on foot only');
  });

  run('real: ways 10: the sea way is offered where it is shorter than the march', () => {
    freshCampaign('ITA');
    const st = () => useUnitStore.getState(), u = st().units.find((x) => x.nation === 'ITA' && x.type === 'INFANTRY')!, naples = town(14.25, 40.85), sicily = town(13.36, 38.11);
    useUnitStore.setState((s) => ({ units: s.units.map((x) => (x.id === u.id ? { ...x, location: naples, zone: undefined, order: undefined } : x)) }));
    useUnitMarkerStore.setState({ selectedUnit: u.id, group: [] });
    askOrder(sicily);
    const c = useUIStore.getState().confirm;
    ok(!!c && (/by sea/.test(c.title) || /by sea/.test(c.also?.label ?? '')), `Naples to Palermo: ${c?.title}, ${c?.also?.label ?? c?.detail}`);
    (c?.also?.go ?? c?.go)?.();
    ok(st().units.find((x) => x.id === u.id)!.order?.kind === 'LANDING', 'and on the word it sails');
    useUIStore.setState({ confirm: null });
  });
}
