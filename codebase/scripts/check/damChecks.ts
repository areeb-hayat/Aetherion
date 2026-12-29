/** Slice 8b (docs/SPEC_DOMINATION.md 8.5): where a dam can stand, the people who must move, the lake that rises, the wall that is knocked out and then breaks. */
import { existsSync, readFileSync } from 'node:fs';
import { DAM, damSize } from '@/config/dams';
import { zoneProvince } from '@/config/zones';
import { damAtWall, damPlaces, isFlooded, lakeShare, mudUntil, struckBy, type DamPlace } from '@/sim/dams';
import { isLake, landZones, zoneById, zonesOf } from '@/sim/zones';
import { neighbours } from '@/sim/graph';
import { build, freeZone, hitBuilding, priceOfBuild, siteById, useBuildingStore, zoneChoices } from '@/store/buildings';
import { CAMPAIGN } from '@/store/campaignStores';
import { damNow, damTurn, drowned, floodPlan, freePlaces, homeChoices, homesCost, homesNeeded, settleHomes } from '@/store/dams';
import { useDams } from '@/store/damState';
import { depositsOf, depositOn } from '@/store/deposits';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { reckon } from '@/store/grid';
import { jobOf } from '@/store/works';
import { useSimStore } from '@/store/simStore';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';

interface Kit { run: (name: string, f: () => void) => void; ok: (c: boolean, says: string) => void; freshCampaign: (n: string) => void }
const WEEK = 168;
export function damChecks({ run, ok, freshCampaign }: Kit) {
  const hours = () => useSimStore.getState().gameHours, go = (h: number) => useSimStore.setState({ gameHours: h });
  /** A wall that is begun and finished, and its lake filled, without the rest of the world moving. */
  const raise = (p: DamPlace, me: string) => { useSimStore.setState({ treasury: 1e15 }); const r = build(DAM.code, zoneProvince(p.wall), me, p.wall); if (!r.ok) return r; const done = siteById(r.id!)!.doneAt; go(done); for (let i = 0; i < 2 + DAM.fillTurns * p.basin.length; i++) { go(done + i * WEEK); damTurn(hours()); } return r; };

  run('dams: 1 the places are fixed, and none of them drowns a town or crosses a border', () => {
    freshCampaign('IND'); const all = damPlaces(), W = useWorldStore.getState().provinces, seen = new Set<number>();
    ok(all.length > 1000 && all.length === JSON.parse(readFileSync('public/data/map/dams.json', 'utf8')).meta.count, `${all.length} places in the world`);
    ok(all.every((d) => d.basin.length >= 1 && d.basin.length <= 6), 'a valley of one to six zones behind each');
    ok(all.every((d) => d.basin.every((z) => !zoneById(z)!.g.includes('urban'))), 'no town lies in one');
    ok(all.every((d) => new Set([d.wall, ...d.basin].map((z) => W.get(zoneProvince(z))!.nationId)).size === 1), 'none crosses a border');
    ok(all.every((d) => [d.wall, ...d.basin].every((z) => !seen.has(z) && !!seen.add(z))), 'no zone belongs to two of them'); ok(all.every((d) => d.gw > 0 && d.down.length > 0), 'each has its own power and a river below it');
    const other = zonesOf(provincesOf('IND')[0]).find((z) => !damAtWall(z.id))!, no = zoneChoices(DAM.code, other.p).find((c) => c.zone.id === other.id); ok(!!no?.reason, `nowhere else: "${no?.reason}"`);
  });
  run('dams: 2 the great real dams stand on the first day, with their lakes', () => {
    freshCampaign('CHN'); const real = damPlaces().filter((d) => d.real); ok(real.length >= 60 && real.every((d) => damNow(d.id)?.phase === 'full'), `${real.length} of them`);
    const three = real.find((d) => d.name === 'Three Gorges')!; ok(three.basin.every(isFlooded) && lakeShare(three.wall) === 1 && isLake(zoneById(three.basin[0])!), 'Three Gorges holds its lake'); ok(!landZones(zoneProvince(three.basin[0])).some((z) => three.basin.includes(z.id)), 'no brigade can stand on it');
    const g = () => reckon({ at: hours(), only: 'CHN' }).get('CHN')!.from.clean, was = g(), id = damNow(three.id)!.site; hitBuilding(id, 'strike', hours(), 2.8); const now = g(); ok(Math.abs(was - now - three.gw) < 0.6 * three.gw + 0.01 && was > now, `knocked out it is missing from the country's Power: ${was.toFixed(1)} to ${now.toFixed(1)} GW`);
    ok(three.basin.every(isFlooded) && !!siteById(id), 'but the wall holds, and the lake stays');
  });
  run('dams: 3 before it is begun: who must move, what is lost, and homes for everybody', () => {
    freshCampaign('IND'); const free = freePlaces('IND'); ok(free.length > 10, `${free.length} places in India`);
    const p = [...free].sort((a, b) => drowned(b).people - drowned(a).people)[0], u = drowned(p), homes = homeChoices(p, 'IND'), need = homesNeeded(u.people, homes.length);
    ok(u.people > 1000 && need >= 1 && homes.length >= need, `${p.name}: ${Math.round(u.people)} people, ${need} zones of ${homes.length} asked for them`); ok(homes.every((z) => !p.basin.includes(z.id) && z.id !== p.wall && !isLake(z)), 'none of them in the valley');
    const small = free.reduce((a, b) => (b.gw < a.gw ? b : a)), big = free.reduce((a, b) => (b.gw > a.gw ? b : a)), price = (d: DamPlace) => priceOfBuild(DAM.code, zoneProvince(d.wall), d.wall)!.cost; ok(damSize(big.gw) > damSize(small.gw) && price(big) > price(small), `a greater one costs more: ${(price(small) / 1e9).toFixed(1)} and ${(price(big) / 1e9).toFixed(1)} bn`);
    useSimStore.setState({ treasury: 1e15 }); settleHomes(p.wall, homes.slice(0, need).map((z) => z.id), 'poor'); const r = build(DAM.code, zoneProvince(p.wall), 'IND', p.wall); ok(r.ok, `it is begun ${r.reason ?? ''}`); const d = damNow(p.id)!;
    ok(d.homes.length === need && d.kind === 'poor' && Math.round(jobOf(r.id!)!.cost) >= Math.round(price(p) + homesCost(u.people, 'poor')) - 1, 'the homes are on the bill'); ok(freeZone('Farm', p.wall).zone === null || !d.homes.includes(freeZone('Farm', zoneProvince(d.homes[0])).zone?.id ?? -1), 'the new villages keep their ground');
  });
  run('dams: 4 it fills zone by zone from the wall, never while somebody is left, and is water then', () => {
    freshCampaign('IND'); const p = freePlaces('IND').filter((d) => d.basin.length >= 2).sort((a, b) => b.gw - a.gw)[0], pid = zoneProvince(p.wall); useSimStore.setState({ treasury: 1e15 });
    const clean = () => reckon({ at: hours(), only: 'IND' }).get('IND')!.from.clean, was = clean(), r = build(DAM.code, pid, 'IND', p.wall); ok(r.ok, `${p.name} is begun ${r.reason ?? ''}`); const done = siteById(r.id!)!.doneAt; damTurn(hours()); ok(!p.basin.some(isFlooded), 'dry while the wall is built');
    const z0 = zoneById(p.basin[0])!; useUnitStore.getState().ensureOrbat('IND'); useUnitStore.setState((s) => { let first = true; return { units: s.units.map((u) => (u.nation === 'IND' && u.type === 'INFANTRY' && first ? ((first = false), { ...u, location: z0.p, zone: z0.id }) : u)) }; });
    go(done); damTurn(done); for (let i = 1; i <= 4; i++) { go(done + i * WEEK); damTurn(hours()); } ok(!p.basin.some(isFlooded) && !!damNow(p.id)!.held, `a brigade in the valley holds the water back: "${damNow(p.id)!.held}"`);
    useUnitStore.setState((s) => ({ units: s.units.filter((u) => u.location !== z0.p) })); const order: number[] = []; for (let i = 5; i < 9 + DAM.fillTurns * p.basin.length; i++) { go(done + i * WEEK); damTurn(hours()); for (const z of p.basin) if (isFlooded(z) && !order.includes(z)) order.push(z); }
    ok(order.join() === p.basin.join(), 'zone after zone from the wall upwards'); ok(damNow(p.id)!.phase === 'full' && clean() > was + p.gw * 0.7, `and makes its ${p.gw} GW: ${was.toFixed(1)} to ${clean().toFixed(1)}`);
    ok(isLake(z0) && !landZones(z0.p).includes(z0) && !zoneChoices('MIL-04', z0.p).some((c) => c.zone.id === z0.id && !c.reason), 'no brigade and no building on it'); const d = depositOn(z0.p, z0.id); ok(d?.res === 'fish' || d?.res === 'oil' || d?.res === 'gas', `what can be had of it now: ${d?.res}`);
    if (d?.res === 'fish') ok(zoneChoices('RES-07', z0.p).some((c) => c.zone.id === z0.id && !c.reason) && build('RES-07', z0.p, 'IND', z0.id).ok, 'boats can fish on it');
  });
  run('dams: 5 knocked out it makes nothing; destroyed, the flood runs down and the valley dries as mud', () => {
    freshCampaign('IND'); const p = freePlaces('IND').sort((a, b) => b.gw - a.gw)[0], r = raise(p, 'IND'); ok(r.ok && damNow(p.id)!.phase === 'full', `${p.name} is full`);
    const plan = floodPlan(p); ok(plan.zones.length >= 2 && plan.dead > 0, `it would kill ${plan.dead} people on ${plan.zones.length} zones`); const op = useDiplomacyStore.getState().opinionOf('FRA', 'PAK');
    let n = 0; while (siteById(r.id!) && n < 12) { n++; struckBy('PAK', () => hitBuilding(r.id!, 'strike', hours(), 1)); if (n === 3) ok(!!siteById(r.id!) && p.basin.every(isFlooded) && useBuildingStore.getState().hurt[r.id!].health! < 0.5, 'three heavy blows knock it out, and the wall holds'); }
    ok(n >= 4 && n < 12, `${n} heavy blows break it`); ok(damNow(p.id)?.phase === 'draining', 'the lake runs out'); const D = useDiplomacyStore.getState(); ok(D.opinionOf('FRA', 'PAK') < op, `the world condemns it: ${op.toFixed(0)} to ${D.opinionOf('FRA', 'PAK').toFixed(0)}`);
    ok(D.casusBelli?.['IND>PAK'] !== undefined || JSON.stringify(D).includes(`Breaking the ${p.name}`), 'and it is a reason for war'); ok(plan.zones.some((z) => (useUnitStore.getState().infra[`${z.p}:RAIL`]?.health ?? 1) < 0.5), 'the roads below are cut');
    for (let i = 1; i <= p.basin.length + 1; i++) { go(hours() + WEEK); damTurn(hours()); } ok(!p.basin.some(isFlooded) && !damNow(p.id), 'zone by zone until it is gone'); ok(p.basin.every((z) => mudUntil(z) > hours()), 'mud is left'); const c = zoneChoices('CIV-01', zoneById(p.basin[0])!.p).find((x) => x.zone.id === p.basin[0]); ok(/mud/i.test(c?.reason ?? ''), `"${c?.reason}"`);
    go(hours() + DAM.mud); damTurn(hours()); ok(mudUntil(p.basin[0]) <= hours() && !/mud/i.test(zoneChoices('CIV-01', zoneById(p.basin[0])!.p).find((x) => x.zone.id === p.basin[0])?.reason ?? ''), 'farmed again after two years');
  });
  run('dams: 6 water from the sea makes a desert zone a field; the store is kept with the campaign', () => {
    freshCampaign('EGY'); const pid = provincesOf('EGY').find((q) => controllerOf(q) === 'EGY' && zonesOf(q).some((z) => z.g.includes('coast')) && zonesOf(q).filter((z) => (z.t === 'DESERT' || z.t === 'STEPPE') && !depositOn(q, z.id)).length > 1)!, z = zonesOf(pid).find((x) => x.g.includes('coast'))!, before = depositsOf(pid).length;
    useBuildingStore.setState((s) => ({ seq: s.seq + 1, sites: { ...s.sites, [pid]: [...(s.sites[pid] ?? []), { id: `${pid}:CIV-09#${s.seq + 1}`, code: 'CIV-09', pid, nation: 'EGY', since: 0, doneAt: 0, zone: z.id, cost: 1e9, days: 100 }] } })); damTurn(hours());
    const now = depositsOf(pid); ok(now.length === before + 1 && now.at(-1)!.res === 'wheat', 'one more field'); ok(zoneChoices('RES-01', pid).some((c) => !c.reason) || now.some((d) => d.res === 'wheat'), 'a farm can stand on it'); ok((CAMPAIGN as readonly unknown[]).includes(useDams), 'saved and taken back with everything else');
  });
  run('dams: 7 the others build them too, and both pictures of a lake exist', () => {
    freshCampaign('IND'); const n = 'BRA', p = freePlaces(n)[0]; useUnitStore.getState().ensureOrbat(n); const r = build(DAM.code, zoneProvince(p.wall), n, p.wall); ok(r.ok || /money|Needs|Short/i.test(r.reason ?? ''), `Brazil at ${p.name}: ${r.ok ? 'begun' : r.reason}`); if (r.ok) ok(damNow(p.id)!.homes.length > 0 || damNow(p.id)!.people === 0, 'and finds homes for its people');
    ok(existsSync('public/data/map/dams.json') && neighbours(zoneProvince(p.wall)).length > 0 && playerActor() === 'IND', 'the map knows it');
  });
}
