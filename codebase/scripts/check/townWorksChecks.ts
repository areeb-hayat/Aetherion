/** Slice 8 (docs/SPEC_DOMINATION.md 9): buildings in the town, what each of them does, the window before it is built, and the road crew. */
import { ENRICH, WARHEAD_PLANT } from '@/config/nuclear';
import { existsSync } from 'node:fs';
import { BUILDINGS, BUILDING_BY_CODE } from '@/config/buildings';
import { DUTIES, MONUMENT, WORK } from '@/config/buildingWork';
import { lineOfKind } from '@/config/levels';
import { TOWN } from '@/config/zones';
import { signOfBuilding } from '@/config/signs';
import { STOCK_IDS } from '@/config/stockpiles';
import { NAMED } from '@/features/living/siteNames';
import { lookOf, standsIn } from '@/features/living/world/stands';
import { work } from '@/sim/buildingChannel';
import { neighbours } from '@/sim/graph';
import { zoneById, zonesOf } from '@/sim/zones';
import { askBuild } from '@/store/askOrder';
import { build, nameMonument, placesIn, publish, useBuildingStore, zoneChoices } from '@/store/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { usePages } from '@/store/pages';
import { crewTurn, orderRoad, planRoad, roadLeft } from '@/store/roadCrew';
import { useRoadCrew } from '@/store/roadCrewList';
import { linkAt, useRoadStore } from '@/store/roadStore';
import { rocketsFired, SHIELD_ID, shields } from '@/store/shields';
import { useSimStore } from '@/store/simStore';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { useStockpiles } from '@/store/stockpiles';
import { CAMPAIGN } from '@/store/campaignStores';
import { provincesOf, useWorldStore } from '@/store/worldStore';

interface Kit { run: (name: string, f: () => void) => void; ok: (c: boolean, says: string) => void; freshCampaign: (n: string) => void }
const YEAR = 8640;
export function townWorksChecks({ run, ok, freshCampaign }: Kit) {
  const B = () => useBuildingStore.getState(), hours = () => useSimStore.getState().gameHours, name = (p: number) => useWorldStore.getState().provinces.get(p)!.name;
  /** A finished building, put there by hand. */
  const put = (pid: number, code: string, own?: object, age = 24) => { const seq = B().seq + 1, id = `${pid}:${code}#${seq}`; useBuildingStore.setState((s) => ({ seq, sites: { ...s.sites, [pid]: [...(s.sites[pid] ?? []), { id, code, pid, nation: playerActor()!, since: hours() - age - 24, doneAt: hours() - age, zone: zonesOf(pid).find((z) => z.g.includes('urban'))?.id, cost: 1, days: 1, ...own } as never] } })); publish(hours()); return id; };
  const begin = () => { freshCampaign('IND'); useSimStore.setState({ treasury: 1e13 }); const me = useStockpiles.getState(); void me; void STOCK_IDS; };

  run('town works: 1. every building does something that is felt, and says what in plain words', () => {
    const none = BUILDINGS.filter((b) => !b.needs && !DUTIES[b.code]?.length && !Object.values(b.eff).some((v) => typeof v === 'number' && v > 0) && !(b.eff.pollution! < 0) && ![WORK.reserve.code, 'MIL-06', MONUMENT.code, ENRICH.code, WARHEAD_PLANT].includes(b.code));
    ok(!none.length, `${BUILDINGS.length} buildings; without any effect: ${none.map((b) => b.name).join(', ') || 'none'}`);
    const bad = Object.entries(DUTIES).filter(([c, l]) => !BUILDING_BY_CODE.has(c) || l.some((d) => !(d.by > 0) || d.most < d.by || d.says.length < 12 || /[—_]|undefined|NaN/.test(d.says))); ok(!bad.length, `${Object.keys(DUTIES).length} with a duty of their own, each a sentence with its number${bad.map(([c]) => ` ${c}`)}`);
    const signs = new Map<string, string>(), twice: string[] = []; for (const b of BUILDINGS) { const s = signOfBuilding(b.code); if (!s) { twice.push(`${b.name} has none`); continue; } if (signs.has(s)) twice.push(`${b.name} and ${signs.get(s)}`); signs.set(s, b.name); } ok(!twice.length, `each its own sign ${twice.join(', ')}`);
    const no = BUILDINGS.filter((b) => !b.needs && !existsSync(`src/features/living/pictures/${b.code === MONUMENT.code ? 'lm-ourMonument' : NAMED[b.name] ?? '-'}.webp`)).filter((b) => !['SOC-04', 'SEA-03'].includes(b.code) && !lineOfKind(b.name)); ok(!no.length, `each its own picture ${no.map((b) => b.name).join(', ')}`);
  });

  run('town works: 2. each duty is nothing without the building and takes hold with it, up to its most', () => {
    const wrong: string[] = []; let n = 0;
    for (const [code, rows] of Object.entries(DUTIES)) {
      begin(); const at = provincesOf('IND').filter((p) => controllerOf(p) === 'IND' && zonesOf(p).some((z) => z.g.includes('urban'))), here = at[5], was = rows.map((d) => work.duty('IND', d.key, here)); put(here, code);
      rows.forEach((d, i) => { n++; const now = work.duty('IND', d.key, here); if (!(now > was[i] + 1e-9)) wrong.push(`${code} ${d.key} ${was[i]} to ${now}`); if (d.wide === 'here') { const next = neighbours(here).find((q) => at.includes(q)); if (next && work.duty('IND', d.key, next) !== 0) wrong.push(`${code} ${d.key} next door`); } });
      if (code === 'CIV-06') { for (let k = 0; k < 30; k++) put(at[k % at.length], code); if (work.duty('IND', 'fever') > 0.95) wrong.push('fever without end'); }
    }
    ok(!wrong.length, `${n} duties tried ${wrong.join('; ')}`);
    begin(); const p = provincesOf('IND')[3], r0 = work.room('IND', 'FOOD'); put(p, WORK.reserve.code); ok(work.room('IND', 'FOOD') > r0, 'reserves add room for food and oil');
  });

  run('town works: 3. a town has 4 to 14 places, its buildings stand in it, and it is full at last', () => {
    begin(); const own = provincesOf('IND').filter((p) => controllerOf(p) === 'IND'), towns = own.flatMap((p) => zonesOf(p).filter((z) => z.g.includes('urban'))), n = towns.map((z) => placesIn(z)); ok(Math.min(...n) >= 4 && Math.max(...n) <= 14 && Math.max(...n) > 8, `${towns.length} towns with ${Math.min(...n)} to ${Math.max(...n)} places`);
    const z = towns.reduce((a, b) => (placesIn(b) < placesIn(a) ? b : a)), kinds = TOWN.kinds.map((k) => BUILDINGS.find((b) => b.name === k)!).filter((b) => b && !b.tech && !b.one && !b.beside && !b.minPop); let put0 = 0, why = '';
    for (const b of [...kinds, ...kinds]) { const c = zoneChoices(b.code, z.p).find((x) => x.zone.id === z.id); if (c?.reason) { why = c.reason; if (/full|place/i.test(why)) break; continue; } const r = build(b.code, z.p, undefined, z.id); if (r.ok) put0++; }
    ok(put0 > 0 && put0 <= placesIn(z), `${name(z.p)}: ${put0} begun in ${placesIn(z)} places, then "${why}"`);
  });

  run('town works: 4. our own monument has the shape, the name and the gift it was given, and grows with age', () => {
    begin(); const p = provincesOf('IND').find((q) => zonesOf(q).some((z) => z.g.includes('urban')))!, r = build(MONUMENT.code, p); ok(r.ok, r.reason ?? 'begun'); nameMonument(r.id!, { form: 'tower', gift: 'influence', name: 'Lamp of Hyderabad' });
    const own = B().sites[p].find((s) => s.id === r.id)!; ok(own.own?.name === 'Lamp of Hyderabad' && own.own.form === 'tower', 'as it was asked for'); const before = work.duty('IND', 'influence');
    useBuildingStore.setState((s) => ({ sites: { ...s.sites, [p]: s.sites[p].map((x) => (x.id === r.id ? { ...x, since: 0, doneAt: hours() - 1 } : x)) } })); publish(hours()); const young = work.duty('IND', 'influence') - before;
    useSimStore.setState({ gameHours: hours() + YEAR * MONUMENT.years }); publish(hours()); const old = work.duty('IND', 'influence') - before; ok(young > 0 && old > young * 2, `Influence a turn: ${young.toFixed(1)} new, ${old.toFixed(1)} after ${MONUMENT.years} years`);
    const stand = [...standsIn(p).values()].flatMap((s) => [s.id, ...(s.among ?? []).map((e) => e.id)]); ok(stand.some((x) => x.includes('ourTower')) || !lookOf('IND', [0, 0]), 'and stands in the town in its shape');
  });

  run('town works: 5. one bank a country, no college without a school, no rockets for a laser', () => {
    begin(); const own = provincesOf('IND').filter((p) => controllerOf(p) === 'IND'), has = own.find((p) => (B().sites[p] ?? []).some((s) => s.code === 'GOV-05')); if (has === undefined) put(own[2], 'GOV-05'); const second = build('GOV-05', own.find((p) => p !== has && p !== own[2])!); ok(!second.ok && /One is enough/.test(second.reason ?? ''), second.reason ?? '');
    const bare = own.find((p) => !(B().sites[p] ?? []).some((s) => s.code === 'LIF-01') && zonesOf(p).some((z) => z.g.includes('urban')))!, no = build('CIV-07', bare); ok(!no.ok && /school/.test(no.reason ?? ''), no.reason ?? ''); put(bare, 'LIF-01'); const yes = build('CIV-07', bare); ok(yes.ok, yes.reason ?? 'with a school it is begun');
    const id = put(bare, 'MIL-16'); ok(shields('IND').some((s) => s.id === id && s.tier === 'laser'), 'the laser site guards the sky'); ok(rocketsFired([SHIELD_ID + id]) === 0 && rocketsFired([SHIELD_ID + `${bare}:MIL-10#1`, 'unit']) === 2, 'it fires no rockets, the others do');
  });

  run('town works: 6. nothing is built before its window has been read', () => {
    begin(); const p = provincesOf('IND').find((q) => zoneChoices('LIF-01', q).some((z) => !z.reason))!, n = () => Object.values(B().sites).flat().length, was = n(); askBuild({ code: 'LIF-01', pid: p, name: 'School', cost: 1, gain: 1, id: 'FOOD' } as never);
    const now = usePages.getState().now; ok(now?.kind === 'build' && now.code === 'LIF-01' && now.pid === p && n() === was, 'the window opens and nothing has begun'); usePages.setState({ now: null });
  });

  run('town works: 7. the road crew takes the cheapest way over our own land, lays it stretch by stretch and goes on to the next', () => {
    begin(); const own = provincesOf('IND').filter((p) => controllerOf(p) === 'IND' && zonesOf(p).length), hub = (p: number) => zonesOf(p)[0].id, start = own[10]; const far = new Map([[start, 0]]), q = [start]; for (const p of q) for (const m of neighbours(p)) if (own.includes(m) && !far.has(m)) { far.set(m, far.get(p)! + 1); q.push(m); }
    const end = q.find((p) => far.get(p) === 4)!, plan = planRoad(hub(start), hub(end), 1); ok(typeof plan !== 'string', typeof plan === 'string' ? plan : ''); if (typeof plan === 'string') return;
    ok(plan.path[0] === start && plan.path[plan.path.length - 1] === end && plan.legs.length > 0 && plan.path.every((p, i) => !i || neighbours(plan.path[i - 1]).includes(p)) && plan.way.pts.length > 3 && plan.way.stops.length > 0, `${name(start)} to ${name(end)}: ${plan.legs.length} stretches, ${Math.round(plan.km)} km, ${plan.bridges} bridges, ${plan.turns} turns`);
    ok(typeof planRoad(hub(start), zonesOf(start)[1].id, 1) === 'string', 'inside one province there is nothing to lay'); const abroad = [...useWorldStore.getState().provinces.values()].find((p) => p.nationId === 'PAK' && !p.isSea && zonesOf(p.id).length)!; ok(/our land/.test(String(planRoad(hub(start), hub(abroad.id), 1))), String(planRoad(hub(start), hub(abroad.id), 1)));
    orderRoad(plan); const second = planRoad(hub(end), hub(own.find((p) => far.get(p) === 2 && !plan.path.includes(p))!), 1); if (typeof second !== 'string') orderRoad(second); const jobs = () => useRoadStore.getState().projects.filter((p) => p.nation === 'IND').length; ok(jobs() === 1, 'one stretch at a time');
    const shut = plan.legs[1]?.b ?? plan.legs[0].b; let turns = 0, held = false; for (; turns < 400 && useRoadCrew.getState().orders.length; turns++) {
      useSimStore.setState({ gameHours: hours() + 168 }); useRoadStore.getState().tick(hours());
      if (turns === 1) { useUnitStore.setState((s) => ({ control: { ...s.control, [shut]: 'PAK' }, rev: s.rev + 1 })); } if (turns === 30) { held = !!useRoadCrew.getState().orders[0]?.held; useUnitStore.setState((s) => { const c = { ...s.control }; delete c[shut]; return { control: c, rev: s.rev + 1 }; }); } crewTurn(); if (jobs() > 1) break; }
    ok(held, `it stops where the land is not ours, and says so`); ok(plan.path.every((p, i) => !i || !!linkAt(plan.path[i - 1], p)) && !useRoadCrew.getState().orders.length, `all of it stands after ${turns} turns, and the list is empty`); void roadLeft; void zoneById;
    ok(CAMPAIGN.some((s) => s.persist.getOptions().name === 'aetherion-road-crew'), 'the list is in the saved game');
  });
}
