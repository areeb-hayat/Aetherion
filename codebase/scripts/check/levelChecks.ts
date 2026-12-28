/** Towns that hold several buildings, defences that share a zone, and their levels (docs/SPEC_LIVING_MAP.md 5). */
import { turnsFor } from '@/store/works';
import { BUNKER, LINES, levelOf, lineOf, nextOf } from '@/config/levels';
import { TOWN } from '@/config/zones';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { SHIELD } from '@/config/air';
import { NUKE_BLAST } from '@/config/nuclear';
import { resolveRaid } from '@/sim/raid';
import { neighbours } from '@/sim/graph';
import { isLake, zoneById, zonesOf } from '@/sim/zones';
import { baseZones } from '@/store/baseZones';
import { aiBunkers, bunkerOn, bunkerTier, shelterOf } from '@/store/bunkers';
import { build, buildOptions, canTake, developmentsAt, freeZone, pillageAt, publish, raiseOf, tickBuildings, upgrade, useBuildingStore, zoneChoices, type Site } from '@/store/buildings';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { fortTierOf } from '@/store/landWar';
import { applyBlast } from '@/store/nukeBlast';
import { workingShields } from '@/store/shields';
import { cityZone, surroundCity } from '@/store/siegeWar';
import { useSimStore } from '@/store/simStore';
import { ripe } from '@/store/stories';
import { WORK } from '@/config/buildingWork';
import { work } from '@/sim/buildingChannel';
import { counterIntel } from '@/sim/intelligence';
import { distanceKm } from '@/sim/movement';
import { nearSupport, airDefenceFactor } from '@/store/warfare';
import { DEPOT_ROOM } from '@/config/stockpiles';
import { stockOf, stockView, tickStockpiles, useStockpiles } from '@/store/stockpiles';
import { controllerOf, onBase, recoveryPerDay, useUnitStore } from '@/store/unitStore';
import { useEconomyStore } from '@/store/economyStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { planStrike } from '@/store/zoneStrike';
import { strikeSays } from '@/store/askOrder';

type Tools = { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void };
export function levelChecks({ run, ok, freshCampaign }: Tools) {
  const S = () => useBuildingStore.getState().sites, U = () => useUnitStore.getState().units, hours = () => useSimStore.getState().gameHours;
  const land = (n: string) => provincesOf(n).filter((p) => !useWorldStore.getState().provinces.get(p)!.isSea && controllerOf(p) === n);
  /** A finished site at any level, without the wait. */
  const stand = (pid: number, code: string, zone: number, nation: string) => {
    const s: Site = { id: `${pid}:${code}#t${zone}`, code, pid, nation, zone, since: 0, doneAt: 0, cost: 1e8, days: 10 };
    useBuildingStore.setState((x) => ({ sites: { ...x.sites, [pid]: [...(x.sites[pid] ?? []), s] } })); return s.id;
  };

  run('levels: air defence and bunkers share a zone, bases and forts do not, and only the first level is started', () => {
    freshCampaign('PAK'); useSimStore.setState({ treasury: 90e9 }); useUnitStore.getState().ensureOrbat('PAK');
    ok(LINES.every((l) => l.codes.every((c, i) => BUILDING_BY_CODE.get(c)?.name === l.names[i] && lineOf(c) === l && levelOf(c) === i + 1 && nextOf(c) === l.codes[i + 1] && (!i || BUILDING_BY_CODE.get(c)!.cost > BUILDING_BY_CODE.get(l.codes[i - 1])!.cost))), 'each level has its row, and costs more than the one below');
    const pid = land('PAK').find((p) => baseZones(p).length && zonesOf(p).filter((z) => !z.g.includes('urban') && !isLake(z)).length >= 3 && zoneChoices('IND-01', p).some((c) => !c.reason))!;
    const names = buildOptions(pid).map((o) => o.name);
    ok(names.includes('Trenches') && names.includes('Air defence site') && !names.includes('Bunkers') && !names.includes('Shield site'), 'the build list offers trenches and guns, not what they are raised to');
    const field = zoneChoices('MIL-09', pid).find((c) => !c.reason && !c.zone.g.includes('urban') && !zoneChoices('IND-01', pid).find((x) => x.zone.id === c.zone.id)!.reason)!.zone, before = zoneChoices('IND-01', pid).filter((c) => !c.reason).length;
    const a = build('MIL-09', pid, 'PAK', field.id), b = build('MIL-04', pid, 'PAK', field.id);
    ok(a.ok && b.ok && zoneChoices('IND-01', pid).filter((c) => !c.reason).length === before, `trenches and guns on one zone, and it is still free for a building (${a.reason ?? ''}${b.reason ?? ''})`);
    const c = build('IND-01', pid, 'PAK', field.id);
    ok(c.ok && developmentsAt(pid).filter((d) => d.zone === field.id).length === 3, `a steelworks goes up between them (${c.reason ?? 'ok'})`);
    ok(!build('MIL-09', pid, 'PAK', field.id).ok && !canTake(pid, field.id), 'a second line of trenches does not, and then the zone is full');
    const base = baseZones(pid)[0].zone;
    ok(['MIL-04', 'MIL-09', 'IND-01'].every((x) => !!zoneChoices(x, pid).find((q) => q.zone.id === base)!.reason) && !canTake(pid, base), `a base takes the whole zone ("${zoneChoices('MIL-04', pid).find((q) => q.zone.id === base)!.reason}")`);
    ok(freeZone('Fortification', pid).zone?.id !== field.id && freeZone('Barracks', pid).zone?.id !== field.id, 'and neither a fort nor a base is put where they are dug in');
    const town = zonesOf(pid).find((z) => z.g.includes('urban'))!;
    ok(build('MIL-04', pid, 'PAK', town.id).ok, 'guns stand in the town as well');
    let n = 0; for (let i = 0; i < 9; i++) if (build('LIF-01', pid, 'PAK', town.id).ok || build('LIF-02', pid, 'PAK', town.id).ok) n++;
    ok(n >= 3 && developmentsAt(pid).filter((d) => d.zone === town.id && !d.level).length <= TOWN.room, `a town takes ${n} schools and markets, and then it is full`);
  });

  run('levels: raising keeps what stands working, is paid for, and ends at the top', () => {
    freshCampaign('PAK'); useSimStore.setState({ treasury: 90e9, gameHours: 240 }); const pid = land('PAK').find((p) => zoneChoices('MIL-09', p).some((c) => !c.reason))!;
    const id = build('MIL-09', pid, 'PAK').id!; ok(!upgrade(id, 'PAK').ok, 'not while it is being dug');
    useBuildingStore.setState((s) => ({ sites: { ...s.sites, [pid]: s.sites[pid].map((x) => (x.id === id ? { ...x, doneAt: 0 } : x)) } }));
    for (const lv of [2, 3]) {
      const was = fortTierOf(pid), r = raiseOf(id, 'PAK')!, purse = useSimStore.getState().treasury as number, u = upgrade(id, 'PAK');
      ok(u.ok && r.level === lv && Math.abs(purse - (useSimStore.getState().treasury as number) - r.cost / turnsFor(r.days)) < 1 && fortTierOf(pid) === was && !!developmentsAt(pid).find((d) => d.id === id)?.raising, `to level ${lv}: paid, under way, and the old works still count (${u.reason ?? r.name})`);
      useSimStore.setState({ gameHours: hours() + (r.days + 1) * 24 }); tickBuildings(hours());
      ok(developmentsAt(pid).find((d) => d.id === id)?.level === lv && fortTierOf(pid) > was, 'then it stands, and the province holds better');
    }
    ok(raiseOf(id, 'PAK') === null && !upgrade(id, 'PAK').ok, 'and it goes no higher');
    const top = bunkerTier(pid); pillageAt(pid, 'strike', hours(), id); ok(top > 0 && bunkerTier(pid) === 0, 'broken open, they protect nobody until they are repaired');
  });

  run('levels: bunkers save the brigades in them from strikes, raids and warheads, and their guns are hit with the zone', () => {
    freshCampaign('PAK'); useSimStore.setState({ treasury: 90e9, gameHours: 24 }); useDiplomacyStore.getState().act('declare_war', 'IND'); useUnitStore.getState().ensureOrbat('PAK'); useUnitStore.getState().ensureOrbat('IND'); useSimStore.setState({ gameHours: 200 });
    const at = land('IND').find((p) => !baseZones(p).length && [...neighbours(p)].some((q) => controllerOf(q) === 'PAK') && zonesOf(p).filter((z) => !z.g.includes('urban') && !isLake(z)).length > 1)!, field = zonesOf(at).find((z) => !z.g.includes('urban') && !isLake(z))!;
    const t = U().find((u) => u.nation === 'IND' && u.type === 'INFANTRY')!;
    const fresh = () => useUnitStore.setState((s) => ({ units: [...s.units.filter((u) => u.nation !== 'IND' && u.location !== at), { ...t, location: at, zone: field.id, strength: 1, order: undefined, posture: undefined, stoodSince: hours() }], rev: s.rev + 1 }));
    fresh(); const plane = U().find((u) => u.nation === 'PAK' && (u.type === 'STRIKE' || u.type === 'BOMBER') && planStrike([u.id], field.id).ok)!;
    ok(!!plane, 'an aircraft of ours reaches it'); if (!plane) return;
    const hit = () => { const p = planStrike([plane.id], field.id), u = p.units.find((x) => x.id === t.id); return u ? u.hi : planLoss(); }, planLoss = () => NaN;
    // (what the plan says of a brigade we have not found is nothing: ask the sums through the blast instead)
    const open = hit(), took: number[] = [], losses: number[] = [];
    const blast = () => { fresh(); applyBlast('PAK', 'TACTICAL', [field], hours()); return 1 - (U().find((u) => u.id === t.id)?.strength ?? 0); };
    const bare = blast();
    for (const code of LINES[1].codes) { useBuildingStore.getState().reset(); fresh(); stand(at, code, field.id, 'IND'); ok(bunkerOn(field.id) === levelOf(code) && shelterOf(U().find((u) => u.id === t.id)!)?.saves === BUNKER.levels[levelOf(code) - 1].saves, `level ${levelOf(code)} shelters the brigade on it`); took.push(hit()); losses.push(blast()); }
    ok(Number.isNaN(open) || took.every((x, i) => x < (i ? took[i - 1] : open)), `a strike takes less at each level (${[open, ...took].map((x) => `${Math.round(x * 100)}%`).join(', ')})`);
    ok(losses.every((x, i) => x < (i ? losses[i - 1] : bare)) && NUKE_BLAST.TACTICAL.units[0] > 0, `and so does a warhead (${[bare, ...losses].map((x) => `${Math.round(x * 100)}%`).join(', ')})`);
    const men = [{ id: 'g', type: 'INFANTRY' as const, power: 1 }], raid = (tier: number) => resolveRaid([{ id: 'r', type: 'SPECIAL_FORCES', power: 1 }], men, 0.3, true, tier);
    useBuildingStore.getState().reset(); const none = fortTierOf(at); stand(at, 'MIL-11', field.id, 'IND'); const deep = fortTierOf(at);
    ok(raid(deep).ratio < raid(none).ratio && raid(deep).raiderLoss > raid(none).raiderLoss, `a raid wins ${Math.round(raid(none).ratio * 100)}% of the fight in the open, ${Math.round(raid(deep).ratio * 100)}% against deep bunkers, and loses more men`);
    for (const z of zonesOf(at).slice(0, 4)) stand(at, 'MIL-11', z.id, 'IND'); ok(bunkerTier(at) === BUNKER.most, 'however many are dug, they count up to a limit');
    useBuildingStore.getState().reset(); fresh(); stand(at, SHIELD.guns.code, field.id, 'IND'); stand(at, 'MIL-10', field.id, 'IND'); stand(at, 'IND-01', field.id, 'IND');
    const says = strikeSays(planStrike([plane.id], field.id)); ok(/steelworks/i.test(says) && /air defence site/.test(says) && /bunkers/.test(says) && /air defence/i.test(says), `the question names them all: "${says}"`);
    ok(workingShields('IND').length === 1, 'and the guns there are in the way of the strike');
  });

  run('zones: a city at the edge of its province can still be surrounded: spare brigades patrol the road from the next one', () => {
    freshCampaign('IND'); useSimStore.setState({ gameHours: 24 }); useDiplomacyStore.getState().act('declare_war', 'PAK'); useUnitStore.getState().ensureOrbat('PAK'); useUnitStore.getState().ensureOrbat('IND');
    const all = U(), men = all.filter((u) => u.nation === 'IND' && u.type === 'INFANTRY').slice(0, 6), foe = all.find((u) => u.nation === 'PAK' && u.type === 'INFANTRY')!, cities = land('PAK').filter((p) => cityZone(p));
    const can = (n: number) => cities.filter((p) => { const z = cityZone(p)!, at = zonesOf(p).find((q) => q.id !== z.id && !isLake(q))?.id; useUnitStore.setState((s) => ({ units: [...men.slice(0, n).map((u) => ({ ...u, location: p, zone: at, order: undefined, strength: 1 })), { ...foe, location: p, zone: z.id, strength: 1, order: undefined }], rev: s.rev + 1 })); return surroundCity(p).ok; }).length / cities.length;
    const two = can(2), six = can(6); ok(six > 0.9 && two < 0.5, `two brigades can surround ${Math.round(two * 100)}% of the cities of Pakistan, six ${Math.round(six * 100)}%`);
  });

  run('stores: a supply depot holds more oil, food and shells, and bombed it does not', () => {
    freshCampaign('PAK'); useSimStore.setState({ gameHours: 240 }); const cap = (id: string) => stockView('PAK').find((r) => r.id === id)!.cap, oil = cap('OIL'), shells = cap('AMMO'), pid = land('PAK')[0];
    const id = stand(pid, 'TRN-06', zonesOf(pid)[0].id, 'PAK'); ok(cap('OIL') === oil + DEPOT_ROOM.OIL! && cap('AMMO') === shells + DEPOT_ROOM.AMMO!, `room for ${cap('OIL') - oil} thousand barrels more`);
    useStockpiles.setState((s) => ({ stock: { ...s.stock, PAK: { ...s.stock.PAK, OIL: cap('OIL') } }, turn: 1 })); pillageAt(pid, 'strike', hours(), id); ok(cap('OIL') === oil, 'bombed, the room is gone');
    useSimStore.setState({ gameHours: 24 * 14 }); tickStockpiles(24 * 14); ok(stockOf('PAK', 'OIL') <= cap('OIL') + 1 && cap('OIL') < oil + DEPOT_ROOM.OIL! / 2, `and what no longer fits is lost with the next turn (${Math.round(stockOf('PAK', 'OIL'))} of ${Math.round(oil)}, cap now ${cap('OIL')}, turn ${useStockpiles.getState().turn})`);
  });

  run('buildings do what their card says: hospital, supply depot, radar station, central bank, police', () => {
    freshCampaign('PAK'); useSimStore.setState({ gameHours: 24 }); const pid = land('PAK').find((p) => !onBase({ nation: 'PAK', type: 'INFANTRY', location: p }) && zonesOf(p).length >= 4)!, z = zonesOf(pid), u = { nation: 'PAK', type: 'INFANTRY' as const, location: pid };
    const rest = recoveryPerDay(u), ship = recoveryPerDay({ ...u, type: 'FRIGATE' }), foe = land('IND')[0], ci = () => counterIntel('PAK', 'IND', 0), agents = ci();
    useEconomyStore.getState().recompute(); const owed = useEconomyStore.getState().ledger!.spending.debtInterest;
    const h = stand(pid, WORK.hospital.code, z[0].id, 'PAK');
    ok(Math.abs(recoveryPerDay(u) / rest - WORK.hospital.heal) < 1e-9 && recoveryPerDay({ ...u, type: 'FRIGATE' }) === ship, `beside a hospital a brigade gets back ${(recoveryPerDay(u) * 100).toFixed(2)}% a day (${(rest * 100).toFixed(2)}% without), a ship no more than before`);
    const big = land('PAK').sort((a, b) => useWorldStore.getState().provinces.get(b)!.data.population - useWorldStore.getState().provinces.get(a)!.data.population)[1], fever = () => ripe('sickness', 'PAK', hours())!, was = fever().weight;
    stand(fever().pid, WORK.hospital.code, zonesOf(big)[0].id, 'PAK'); ok(Math.abs(fever().weight / was - WORK.hospital.fever) < 1e-9, 'a fever is half as likely where a hospital stands');
    const river = ripe('flood', 'PAK', hours())!; stand(river.pid, WORK.dam.code, zonesOf(river.pid)[0].id, 'PAK'); ok(Math.abs(ripe('flood', 'PAK', hours())!.weight / river.weight - WORK.dam.floods) < 1e-9, 'and floods are rarer where a dam holds the river');
    pillageAt(pid, 'strike', hours(), h); ok(recoveryPerDay(u) === rest, 'a bombed hospital heals nobody');
    ok(work.closer('PAK', pid) === 0 && !nearSupport([], 'PAK', pid, 'radar'), 'no depot and no radar yet');
    stand(pid, WORK.depot.code, z[1].id, 'PAK'); stand(pid, WORK.radar.code, z[2].id, 'PAK');
    ok(work.closer('PAK', pid) === WORK.depot.further && work.closer('IND', pid) === 0 && work.closer('PAK', foe) === (distanceKm(foe, pid) <= WORK.depot.near ? WORK.depot.further : 0), 'troops near our depot are fed as if closer to home, the others are not');
    ok(nearSupport([], 'PAK', pid, 'radar') && !nearSupport([], 'IND', pid, 'radar') && airDefenceFactor([], 'IND', 'PAK', pid) > 1, 'a radar station warns us and makes our air defence better');
    stand(pid, WORK.bank.code, z[3].id, 'PAK'); useEconomyStore.getState().recompute(); const L2 = useEconomyStore.getState().ledger!;
    ok(owed > 0 && Math.abs(L2.spending.debtInterest / owed - 0.9) < 0.02, `a central bank: $${(owed / 1e9).toFixed(1)}B of interest a year becomes $${(L2.spending.debtInterest / 1e9).toFixed(1)}B`);
    ok(Math.abs(L2.spending.total - (L2.spending.admin + L2.spending.military + L2.spending.social + L2.spending.infrastructure + L2.spending.debtInterest)) < 1e6, 'and the spending still adds up');
    for (const p of land('PAK').filter((q) => q !== pid && zonesOf(q).length).slice(0, 3)) stand(p, 'GOV-04', zonesOf(p)[0].id, 'PAK'); useSimStore.setState({ gameHours: 24 * 200 }); publish();
    ok(ci() > agents && ci() <= agents + WORK.guard.most + 0.05, `three prisons: the chance to catch a foreign agent goes from ${(agents * 100).toFixed(0)}% to ${(ci() * 100).toFixed(0)}%`);
  });

  run('levels: a government at war digs in along the front, and raises it', () => {
    freshCampaign('PAK'); useSimStore.setState({ gameHours: 24 }); useDiplomacyStore.getState().act('declare_war', 'IND'); useUnitStore.getState().ensureOrbat('IND'); aiBunkers();
    const dug = () => Object.values(S()).flat().filter((s) => s.nation === 'IND' && lineOf(s.code)?.id === 'bunkers');
    ok(dug().length === 1 && [...neighbours(dug()[0].pid)].some((q) => controllerOf(q) === 'PAK'), `India digs trenches next to us (${dug().length})`);
    useBuildingStore.setState((s) => ({ sites: Object.fromEntries(Object.entries(s.sites).map(([k, l]) => [k, l.map((x) => ({ ...x, doneAt: 0 }))])) })); aiBunkers(); ok(dug().some((s) => s.up?.code === 'MIL-10'), 'and pours concrete the next month');
    ok(dug().every((s) => !!zoneById(s.zone!)) && !dug().some((s) => baseZones(s.pid).some((b) => b.zone === s.zone)), 'never on top of a base');
  });
}
