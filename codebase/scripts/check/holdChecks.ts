/** Whoever holds the ground earns from it: deposits, works, factories, rigs, buildings, landmarks and natural wonders (store/zoneHold); and nothing is ever built on a natural wonder. */
import { standingOn, wearZones } from '@/store/zoneSiege';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { PLANTS } from '@/config/armsDictionary';
import { LANDMARKS, WONDERS, landmarksIn, wonderOn } from '@/config/landmarks';
import { STOCK_IDS, type StockId } from '@/config/stockpiles';
import { zoneProvince } from '@/config/zones';
import { standsIn } from '@/features/living/world/stands';
import { effectsOf } from '@/sim/buildingChannel';
import { groundSwing } from '@/sim/heldGround';
import { nationLedger } from '@/sim/nationLedger';
import { groundYield, stockFed, worksYield } from '@/sim/stockpiles';
import { domainOfType, type Unit } from '@/sim/units';
import { zoneById, zonesOf } from '@/sim/zones';
import { arsenalsAtWork } from '@/store/arsenals';
import { baseZones } from '@/store/baseZones';
import { publish, tickBuildings, useBuildingStore, zoneChoices, type Site } from '@/store/buildings';
import { depositsOf } from '@/store/deposits';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { earningsOf, RIG } from '@/store/earnings';
import { landmarkEffects, landmarkGives, landmarkZone, watchLandmarks, wonderGives, forgetLandmarks } from '@/store/landmarks';
import { marketWatchDay, resetMarketWatch } from '@/store/marketWatch';
import { lineOf, nextPlantMoney, orderMade, plantsOf, setDesign, stopped, tickPlants } from '@/store/plants';
import { usePrestige } from '@/store/prestige';
import { useSimStore } from '@/store/simStore';
import { sourcesOf } from '@/store/sources';
import { flowsNow, touchStockpiles } from '@/store/stockpiles';
import { useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { earnerOf, heldZones, holdsGround, takenShare } from '@/store/zoneHold';

interface Tools { run: (name: string, fn: () => void) => void; ok: (cond: boolean, msg: string) => void; freshCampaign: (id: string) => void; play: (years: number, onDay?: (d: number) => void) => void }

export function holdChecks({ run, ok, freshCampaign, play }: Tools) {
  const U = () => useUnitStore.getState(), W = () => useWorldStore.getState().provinces, hours = () => useSimStore.getState().gameHours, near = (a: number, b: number, by = 1e-6) => Math.abs(a - b) <= by * Math.max(1, Math.abs(a), Math.abs(b));
  /** India at war with Pakistan, alone, every unit out of the way; and one Indian brigade to put where we like. */
  function war(): string {
    freshCampaign('IND'); U().ensureOrbat('IND'); U().ensureOrbat('PAK');
    const d = useDiplomacyStore.getState(); d.addCasusBelli('IND', 'PAK', 'testing'); d.act('declare_war', 'PAK');
    const key = Object.keys(useDiplomacyStore.getState().wars).find((k) => k.includes('IND') && k.includes('PAK'))!;
    useDiplomacyStore.setState((s) => ({ wars: { [key]: { ...s.wars[key], attackerAllies: [], defenderAllies: [] } } }));
    const one = U().units.filter((u) => u.nation === 'IND' && u.type === 'INFANTRY').sort((a, b) => (a.id < b.id ? -1 : 1))[0], sail = U().units.find((u) => u.nation === 'IND' && domainOfType(u.type) === 'naval')!;
    useUnitStore.setState((s) => ({ units: [{ ...one, strength: 1, order: undefined }, { ...sail, strength: 1, order: undefined }], rev: s.rev + 1 }));
    return one.id;
  }
  const put = (id: string, to: Partial<Unit>) => { useUnitStore.setState((s) => ({ units: s.units.map((u) => (u.id === id ? { ...u, ...to } : u)), rev: s.rev + 1 })); touchStockpiles(); };
  const take = (pid: number, by: string | null) => { useUnitStore.setState((s) => { const control = { ...s.control }; if (by) control[pid] = by; else delete control[pid]; return { control, rev: s.rev + 1 }; }); touchStockpiles(); };
  const site = (s: Partial<Site> & Pick<Site, 'id' | 'code' | 'pid' | 'nation'>): Site => ({ since: -9e4, doneAt: -8e4, cost: BUILDING_BY_CODE.get(s.code)!.cost, days: 100, ...s });
  const stand = (s: Site) => { useBuildingStore.setState((b) => ({ sites: { ...b.sites, [s.pid]: [...(b.sites[s.pid] ?? []), s] } })); touchStockpiles(); };
  const made = (n: string, id: StockId) => flowsNow().get(n)?.made[STOCK_IDS.indexOf(id)] ?? 0;
  const home = 100; // any Indian ground: overwritten below
  const away = () => ({ location: provincesOf('IND').find((p) => !W().get(p)!.isSea) ?? home, zone: undefined });

  run('holding: 1. a brigade that stands on an enemy deposit has what it gives, for as long as it stands there', () => {
    const id = war(); put(id, away());
    const at = provincesOf('PAK').flatMap((p) => depositsOf(p).map((d) => ({ ...d, pid: p }))).find((d) => stockFed(d.res) && groundYield(d.pid, d.res) > 0 && !standingOn(d.pid, d.zone).length && !zoneById(d.zone)!.g.includes('urban'))!, good = stockFed(at.res)!, share = 1 / depositsOf(at.pid).filter((x) => x.res === at.res).length;
    const was = [made('PAK', good), made('IND', good)], all = groundYield(at.pid, at.res) * share, sum = was[0] + was[1];
    put(id, { location: at.pid, zone: at.zone });
    ok(heldZones().get(at.zone) === 'IND' && earnerOf(at.pid, at.zone) === 'IND' && earnerOf(at.pid) === 'PAK', 'the zone works for us, the rest of the province for them');
    ok(made('PAK', good) < was[0] && made('IND', good) > was[1], `${good.toLowerCase()}: theirs ${was[0].toFixed(2)} to ${made('PAK', good).toFixed(2)}, ours ${was[1].toFixed(2)} to ${made('IND', good).toFixed(2)} a turn`);
    ok(near((made('IND', good) - was[1]) / (was[0] - made('PAK', good)), takenShare(at.pid, 'IND'), 1e-4) && was[0] - made('PAK', good) >= all * 0.99 && made('IND', good) + made('PAK', good) < sum, 'they lose all of that deposit, we get an occupier\'s part of it');
    ok(sourcesOf(good, 'IND').some((s) => s.pid === at.pid), 'and it is among the places our goods come from');
    resetMarketWatch(); marketWatchDay(hours() + 24); ok((groundSwing('IND')[at.res] ?? 0) > 0 && (groundSwing('PAK')[at.res] ?? 0) < 0, 'what it sells for is ours as well');
    const field = [...BUILDING_BY_CODE.values()].find((b) => b.group === 'Resources' && b.needs?.includes(at.res))!, a = [made('PAK', good), made('IND', good)];
    stand(site({ id: `${at.pid}:${field.code}#9`, code: field.code, pid: at.pid, nation: 'PAK', zone: at.zone })); ok(earnerOf(at.pid, at.zone) === 'PAK' && made('IND', good) < a[1], `a ${field.name.toLowerCase()} of theirs on it stands in the way: it works for them until it is beaten down`);
    let weeks = 0; while (standingOn(at.pid, at.zone).length && weeks++ < 60) wearZones(hours() + weeks * 168); touchStockpiles(); ok(weeks > 1 && weeks < 20 && earnerOf(at.pid, at.zone) === 'IND' && near(made('IND', good), a[1], 1e-3), `our brigade beats it down in ${weeks} turns, and the zone is ours`); useBuildingStore.setState((b) => ({ hurt: {}, sites: { ...b.sites, [at.pid]: (b.sites[at.pid] ?? []).filter((x) => !x.id.endsWith('#9')) } })); touchStockpiles();
    put(id, away()); ok(earnerOf(at.pid, at.zone) === 'PAK' && near(made('PAK', good), was[0], 1e-3) && near(made('IND', good), was[1]), 'the brigade leaves, and it is theirs again');
    const them = { ...U().units.find((u) => u.id === id)!, id: 'them', nation: 'PAK', location: at.pid, zone: at.zone }; put(id, { location: at.pid, zone: at.zone }); useUnitStore.setState((s) => ({ units: [...s.units, them], rev: s.rev + 1 })); ok(earnerOf(at.pid, at.zone) === 'PAK', 'while a soldier of theirs still stands beside it, nobody has taken anything');
  });

  run('holding: 2. a province taken pays whoever took it: goods, royalties, exports, buildings', () => {
    const id = war(); put(id, away());
    const pid = provincesOf('PAK').filter((p) => Object.keys(W().get(p)!.data.resources ?? {}).some((r) => stockFed(r) && groundYield(p, r) > 0)).sort((a, b) => W().get(b)!.data.population - W().get(a)!.data.population)[0], res = Object.keys(W().get(pid)!.data.resources!).find((r) => stockFed(r) && groundYield(pid, r) > 0)!, good = stockFed(res)!;
    const mall = [...BUILDING_BY_CODE.values()].filter((b) => (b.eff.gdp ?? 0) > 0 && b.group !== 'Resources' && !b.atSea && !b.needs).sort((a, b) => (b.eff.gdp ?? 0) - (a.eff.gdp ?? 0))[0], z = zonesOf(pid).find((q) => !q.g.includes('urban') && q.id !== depositsOf(pid).find((d) => d.res === res)?.zone)!;
    stand(site({ id: 'm1', code: mall.code, pid, nation: 'PAK', zone: z.id })); publish(hours()); resetMarketWatch(); marketWatchDay(hours() + 24);
    const goods = [made('PAK', good), made('IND', good)], gdp = [effectsOf('PAK').gdp, effectsOf('IND').gdp], books = [nationLedger('PAK')!.revenue.resource, nationLedger('IND')!.revenue.resource];
    ok(gdp[0] > gdp[1], `the ${mall.name.toLowerCase()} adds to its owner's output first`);
    take(pid, 'IND'); publish(hours()); resetMarketWatch(); marketWatchDay(hours() + 24);
    const now = [nationLedger('PAK')!.revenue.resource, nationLedger('IND')!.revenue.resource];
    ok(made('PAK', good) < goods[0] && made('IND', good) > goods[1], `${good.toLowerCase()} comes to us`);
    ok(effectsOf('IND').gdp > gdp[1] && effectsOf('PAK').gdp < gdp[0], 'so does what the building adds');
    ok(now[0] < books[0] && now[1] > books[1], `and the royalties: theirs $${(books[0] / 1e9).toFixed(3)}bn to $${(now[0] / 1e9).toFixed(3)}bn, ours $${(books[1] / 1e9).toFixed(3)}bn to $${(now[1] / 1e9).toFixed(3)}bn a year`);
    const zone = depositsOf(pid).find((d) => d.res === res)?.zone; if (zone) { const g = { ...U().units.find((u) => u.id === id)!, id: 'back', nation: 'PAK', location: pid, zone }, had = made('PAK', good); useUnitStore.setState((s) => ({ units: [...s.units, g], rev: s.rev + 1 })); for (let i = 1; i < 60 && standingOn(pid, zone).length; i++) wearZones(hours() + i * 168); touchStockpiles(); ok(earnerOf(pid, zone) === 'PAK' && made('PAK', good) > had, 'and their brigade that takes back the field alone gets the field alone back'); useUnitStore.setState((s) => ({ units: s.units.filter((u) => u.id !== 'back'), rev: s.rev + 1 })); }
    take(pid, null); publish(hours()); resetMarketWatch(); marketWatchDay(hours() + 24);
    ok(near(made('PAK', good), goods[0]) && near(effectsOf('PAK').gdp, gdp[0], 1e-3) && near(nationLedger('PAK')!.revenue.resource, books[0], 1e-6) && near(nationLedger('IND')!.revenue.resource, books[1], 1e-6), 'given back, everything is as it was');
    const u = provincesOf('PAK').find((p) => (W().get(p)!.data.resources?.uranium ?? 0) > 0); if (u) { ok(holdsGround('PAK', 'uranium'), 'who has uranium under his ground can enrich it'); for (const p of provincesOf('PAK')) if ((W().get(p)!.data.resources?.uranium ?? 0) > 0) take(p, 'IND'); ok(!holdsGround('PAK', 'uranium') && holdsGround('IND', 'uranium'), 'and not when somebody else holds it'); }
  });

  run('holding: 3. a captured factory works for whoever captured it', () => {
    const id = war(); put(id, away());
    const shells = arsenalsAtWork(hours()).filter((x) => x.holder === 'PAK').length, s = Object.values(useBuildingStore.getState().sites).flat().find((x) => x.nation === 'PAK' && x.code === PLANTS.ARMS.code && x.zone !== undefined)!;
    const ammo = [made('PAK', 'AMMO'), made('IND', 'AMMO')]; put(id, { location: s.pid, zone: s.zone });
    ok(shells > 0 && made('IND', 'AMMO') === ammo[1], 'a brigade among its walls does not have its shells yet');
    put(id, away()); take(s.pid, 'IND'); ok(arsenalsAtWork(hours()).filter((x) => x.holder === 'PAK').length < shells && made('PAK', 'AMMO') < ammo[0] && made('IND', 'AMMO') > ammo[1], 'with the province its shells come to us'); take(s.pid, null);
    const plant = plantsOf('PAK').find((x) => x.code === PLANTS.MISSILE.code)!, theirs = lineOf(plant.id), n = plantsOf('IND').length; setDesign(plant.id, 'CRUISE', 'PAK');
    take(plant.pid, 'IND');
    const mine = plantsOf('IND').find((x) => x.id === plant.id);
    ok(!!mine && plantsOf('IND').length > n && !plantsOf('PAK').some((x) => x.id === plant.id) && stopped(mine!) === null, 'a missile factory is one of ours now, and it stands ready');
    ok(!setDesign(plant.id, 'CRUISE', 'PAK').ok, 'its old owner has nothing to say there'); orderMade(plant.id, 500);
    ok(lineOf(plant.id).level === theirs.level && nextPlantMoney('IND') > 0, 'it keeps its lines and we pay for what it makes'); tickPlants(1);
    take(plant.pid, null); ok(plantsOf('PAK').some((x) => x.id === plant.id) && lineOf(plant.id).order?.n !== 500, 'taken back, it takes no more orders from us');
    useWorldStore.getState().transfer([plant.pid], 'IND'); try { tickBuildings(hours() + 48); ok(useBuildingStore.getState().sites[plant.pid].every((x) => x.nation === 'IND') && takenShare(plant.pid, 'IND') === 1, 'ground won for good brings what stands on it, whole'); } finally { useWorldStore.getState().transfer([plant.pid], 'PAK'); }
  });

  run('holding: 4. a rig brings up oil, and works for the navy that has the water to itself', () => {
    const id = war(), sail = U().units.find((u) => u.id !== id)!; put(id, away());
    const cell = [...W().values()].find((p) => p.isSea && p.nationId === 'PAK' && ((p.data.resources?.oil ?? 0) > 0 || (p.data.resources?.gas ?? 0) > 0)) ?? [...W().values()].find((p) => p.isSea && p.nationId === 'PAK')!;
    const plain = cell.data.resources; if (!plain?.oil && !plain?.gas) cell.data.resources = { ...plain, oil: 3 };
    try {
      const was = [made('PAK', 'OIL'), made('IND', 'OIL')], gas = !cell.data.resources!.oil, good: StockId = stockFed(gas ? 'gas' : 'oil')!; put(sail.id, { location: provincesOf('IND').find((p) => W().get(p)!.isSea) ?? sail.location });
      const old = [made('PAK', good), made('IND', good)]; stand(site({ id: 'rig', code: RIG, pid: cell.id, nation: 'PAK' })); publish(hours());
      const up = earningsOf(RIG, cell.id).stock.find((x) => x.id === good)!; ok(near(made('PAK', good) - old[0], up.perTurn, 1e-3) && up.perTurn > 0 && was.length === 2, `a rig of theirs brings up ${up.perTurn.toFixed(2)} a turn, as its card says`);
      const gdp = effectsOf('PAK').gdp; put(sail.id, { location: cell.id }); publish(hours());
      ok(earnerOf(cell.id) === 'IND' && near(made('PAK', good), old[0], 1e-6) && made('IND', good) > old[1], 'our warships alone at it: the oil is ours');
      ok(effectsOf('PAK').gdp < gdp && effectsOf('IND').gdp > 0, 'and the money');
      useUnitStore.setState((s) => ({ units: [...s.units, { ...sail, id: 'guard', nation: 'PAK', location: cell.id }], rev: s.rev + 1 })); ok(earnerOf(cell.id) === 'PAK', 'a ship of theirs beside it keeps it theirs');
    } finally { cell.data.resources = plain; }
  });

  run('landmarks: 1. every one stands in its city on the map, and every natural wonder has a zone to itself', () => {
    freshCampaign('FRA');
    const lost = LANDMARKS.filter((l) => { const z = landmarkZone(l), m = z === null ? undefined : standsIn(l.pid).get(z)?.marks?.find((x) => x.piece === `lm:${l.piece}`); return !m || zoneById(m.zone)!.r * 5000 < 0.95 || !standsIn(zoneProvince(m.zone)).get(m.zone)?.marks?.some((x) => x.piece === m.piece && x.zone === m.zone); });
    ok(LANDMARKS.length > 180 && !lost.length, `${LANDMARKS.length} landmarks${lost.length ? `, not seen: ${lost.map((l) => l.name).join(', ')}` : ''}`);
    ok(new Set(LANDMARKS.map((l) => l.piece)).size === LANDMARKS.length && new Set(WONDERS.map((w) => w.zone)).size === WONDERS.length, 'no two alike');
    ok(WONDERS.every((w) => zoneById(w.zone) && standsIn(zoneProvince(w.zone)).get(w.zone)?.id === 'wonder'), `${WONDERS.length} natural wonders`);
    ok(landmarksIn(LANDMARKS.find((l) => l.piece === 'eiffel')!.pid).some((l) => l.name === 'Eiffel Tower'), 'and Paris has the Eiffel Tower');
  });

  const clear = (): string[] => WONDERS.flatMap((w) => {
    const pid = zoneProvince(w.zone), on: string[] = [];
    if (depositsOf(pid).some((d) => d.zone === w.zone)) on.push(`${w.name}: a deposit`);
    if ((useBuildingStore.getState().sites[pid] ?? []).some((s) => s.zone === w.zone)) on.push(`${w.name}: a building`);
    if (baseZones(pid).some((b) => b.zone === w.zone)) on.push(`${w.name}: a base`);
    return on;
  });
  run('landmarks: 2. nothing is built, based or dug on a natural wonder, not even after two years', () => {
    freshCampaign('NPL'); ok(!clear().length, `at the start: ${clear().join('; ') || 'nothing'}`);
    const open = WONDERS.flatMap((w) => [...BUILDING_BY_CODE.values()].filter((b) => !b.atSea).flatMap((b) => zoneChoices(b.code, zoneProvince(w.zone)).filter((z) => z.zone.id === w.zone && !z.reason).map(() => `${b.name} on ${w.name}`)));
    ok(!open.length && !!wonderOn(WONDERS[0].zone), `no building may be put there${open.length ? `: ${open.slice(0, 4).join(', ')}` : ''}`);
    play(2); ok(!clear().length, `two years on: ${clear().join('; ') || 'nothing'}`);
  });

  run('landmarks: 3. they pay whoever holds them, and being taken is news once', () => {
    const id = war(); put(id, away());
    const l = LANDMARKS.find((x) => W().get(x.pid)?.nationId === 'PAK')!, w = WONDERS.find((x) => W().get(zoneProvince(x.zone))?.nationId === 'PAK')!, own = landmarkGives(l), k = wonderGives(w);
    ok(own.holder === 'PAK' && own.output + own.trade > 0 && k.holder === 'PAK' && k.trade > 0, `${l.name} brings $${((own.trade + own.output) / 1e6).toFixed(0)}m a year, ${w.name} $${(k.trade / 1e6).toFixed(0)}m`);
    forgetLandmarks(); watchLandmarks(); const p0 = usePrestige.getState(), before = JSON.stringify(p0);
    put(id, { location: zoneProvince(w.zone), zone: w.zone }); take(l.pid, 'IND');
    const a = landmarkGives(l), b = wonderGives(w); ok(a.holder === 'IND' && b.holder === 'IND' && a.trade > 0 && a.trade < own.trade && b.trade > 0 && b.trade < k.trade, 'a city taken, and a brigade on the wonder: both are ours, less than whole');
    ok((landmarkEffects().get('IND')?.visitors ?? 0) >= a.trade + b.trade - 1, 'and in our books'); watchLandmarks(); const one = JSON.stringify(usePrestige.getState()); watchLandmarks(); ok(one !== before && JSON.stringify(usePrestige.getState()) === one, 'the world notices, once');
  });
}
