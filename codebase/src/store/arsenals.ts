/** Ammunition factories: every army starts with a few at its bases, and more can be built (Build, Military). Only an intact
 *  one makes anything, so a strike that hits it stops production until it is repaired. */
import { stood } from '@/sim/nuclearChannel';
import { ENRICH, START_CARRIERS, WARHEAD_PLANT } from '@/config/nuclear';
import { poweredShare } from '@/sim/powerChannel';
import { BUILD_RULES_OF, BUILDING_BY_CODE } from '@/config/buildings';
import { AMMO_RULES, TURN_DAYS, type StockId } from '@/config/stockpiles';
import { MADE, START_WORKS, WORKS, WORKS_BY_CODE, START_ROOM, START_MISSILES, START_AIRCRAFT, START_VEHICLES, START_YARDS, START_STATIONS, START_SCIENCE, DESIGNS, MISSILES, PLANTS, SILO, PLANT_BY_CODE, type MadeStock, type PlantKind } from '@/config/armsDictionary';
import { nationStatsMap } from '@/features/menu/nationStats';
import { groundWhyNot } from '@/sim/buildings';
import { stoppedBySiege } from '@/sim/siegeChannel';
import { hasZones } from '@/sim/zones';
import { unmetOf } from '@/sim/stockChannel';
import { STOCKS } from '@/config/warfare';
import { MISSILE_FORCES } from '@/config/units';
import { forcesOf } from '@/sim/military';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { useUnitStore } from '@/store/unitStore';
import { earnerOf } from '@/store/zoneHold';
import { useBuildingStore, freeZone, zoneChoices } from '@/store/buildings';
import { useSimStore } from '@/store/simStore';
import { ACADEMY, COMPUTING, START_LICENCES } from '@/config/research';
import { fieldedAtStart, knewAtStart } from '@/store/research';
import { dealsNow, setDeals } from '@/store/dealState';
import { countsOf, type Installation } from '@/sim/orbat';

export const FACTORY = 'MIL-06';

/** Stand up a nation's starting factories where its bases are, once. */
export function ensureArsenals(nation: string, installations: readonly Installation[]): void {
  const def = BUILDING_BY_CODE.get(FACTORY)!;
  const sites = useBuildingStore.getState().sites;
  if (Object.values(sites).some((l) => l.some((s) => s.code === FACTORY && s.nation === nation))) return;
  const order = { ACADEMY: 0, AIR_BASE: 1, NAVAL_YARD: 2 } as const;
  const mine = installations.filter((i) => i.nation === nation).sort((a, b) => order[a.kind] - order[b.kind] || a.province - b.province);
  const pids = [...new Set(mine.map((i) => i.province))].slice(0, AMMO_RULES.startFactories);
  const t = useSimStore.getState().gameHours;
  for (const pid of pids) {
    const zone = freeZone(def.name, pid, true).zone?.id;
    useBuildingStore.setState((s) => ({ seq: s.seq + 1, sites: { ...s.sites, [pid]: [...(s.sites[pid] ?? []), { id: `${pid}:${FACTORY}#${s.seq + 1}`, code: FACTORY, pid, nation, since: t, doneAt: t, zone, cost: def.cost, days: def.days, seed: true }] } }));
  }
}

/** The steelworks, smelters, electronics plants and chemical works every economy starts with (config/armsDictionary START_WORKS), and the missile and aircraft plants its forces imply (START_MISSILES, START_AIRCRAFT, START_YARDS, START_VEHICLES): in the campaign's first turn only, so that
 *  what is pulled down later stays down. */
export function ensureWorks(): void {
  if (useSimStore.getState().gameHours >= TURN_DAYS * 24) return;
  const have = new Set(Object.values(useBuildingStore.getState().sites).flat().filter((s) => WORKS_BY_CODE.has(s.code) || (PLANT_BY_CODE.has(s.code) && s.code !== FACTORY)).map((s) => s.nation));
  for (const n of [...nationStatsMap().keys()].sort()) if (!have.has(n)) startWorks(n);
  stood.then();
}
/** Told when a new campaign's works stand (store/warheads loads what carries a warhead). */
/** One country's, in its most peopled provinces. */
function startWorks(nation: string): void {
  const gdp = nationStatsMap().get(nation)?.gdp ?? 0, each = START_WORKS.filter((x) => gdp >= x).length;
  // missile plants for whoever has a missile force, or a stock so big that a line must be filling it
  const f = forcesOf(nation, 0).budget / 1e9, lines = Math.round((f * (STOCKS.cruisePerBn + STOCKS.ballisticPerBn) * START_MISSILES.refill) / MISSILES.CRUISE.perTurn);
  const plants = Math.min(START_MISSILES.plants, Math.max(lines, MISSILE_FORCES[nation] ? 1 : 0));
  // and aircraft plants by the size of the air force, where there are works to feed them
  const jets = each ? START_AIRCRAFT.filter((x) => countsOf(nation).aircraft >= x).length : 0;
  // shipyards by the hulls it keeps at sea, vehicle plants by its brigades (A5)
  const c = countsOf(nation), yards = each ? START_YARDS.filter((x) => c.surface + c.subs + c.carriers >= x).length : 0, vehicles = each ? START_VEHICLES.filter((x) => c.brigades >= x).length : 0;
  const stations = START_STATIONS[nation] ?? 0;
  const colleges = START_SCIENCE.universities.filter((x) => gdp >= x).length, academy = c.brigades >= START_SCIENCE.academy ? 1 : 0, servers = knewAtStart(nation, 'datacentres') ? START_SCIENCE.computing.filter((x) => gdp >= x).length : 0;
  const carry = START_CARRIERS[nation], enrich = carry || nation === 'IRN' ? 1 : 0;
  if (!each && !plants && !stations && !colleges && !academy && !enrich) return;
  // what its factories were building and it could not have worked out itself, they build under licence
  const held = (Object.keys(PLANTS) as PlantKind[]).flatMap((k) => (({ MISSILE: plants, AIRCRAFT: jets, SHIP: yards, VEHICLE: vehicles, ARMS: 0 })[k] ? START_LICENCES[k].filter((d) => { const t = DESIGNS[d].tech!; return fieldedAtStart(nation, t) && !knewAtStart(nation, t); }) : []));
  if (held.length) setDeals({ designs: { ...dealsNow().designs, [nation]: [...new Set([...(dealsNow().designs[nation] ?? []), ...held])] } });
  const ports = new Set(useUnitStore.getState().installations.filter((i) => i.nation === nation && i.kind === 'NAVAL_YARD').map((i) => i.province));
  const world = useWorldStore.getState();
  const homes = provincesOf(nation).map((id) => world.provinces.get(id)!).filter((p) => !p.isSea).sort((a, b) => b.data.population - a.data.population || a.id - b.id);
  const t = useSimStore.getState().gameHours;
  let at = 0;
  for (const [code, count] of [...MADE.map((id) => [WORKS[id].code, each] as const), [PLANTS.MISSILE.code, plants] as const, [PLANTS.AIRCRAFT.code, jets] as const, [PLANTS.SHIP.code, yards] as const, [PLANTS.VEHICLE.code, vehicles] as const, ['PWR-02', stations] as const, ['CIV-02', colleges] as const, [ACADEMY.code, academy] as const, [ENRICH.code, enrich] as const, [WARHEAD_PLANT, carry ? 1 : 0] as const, [SILO.code, carry?.silos ?? 0] as const, [COMPUTING.code, servers] as const]) {
    const def = BUILDING_BY_CODE.get(code)!;
    for (let n = 0; n < count; n++) {
      // the next big province with ground and a free zone for it
      for (let tries = 0; tries < 2 * homes.length; tries++) {
        const p = homes[at++ % homes.length], free = freeZone(def.name, p.id, true);
        // a crowded city keeps room for what its owner wants there, unless the whole country is crowded
        if (code === PLANTS.SHIP.code && ((ports.size && !ports.has(p.id)) || (useBuildingStore.getState().sites[p.id] ?? []).some((s) => s.code === code))) continue;
        if (groundWhyNot(def.name, p) || (hasZones() && (!free.zone || zoneChoices(def.code, p.id).filter((z) => !z.reason).length <= (tries < homes.length ? START_ROOM : 0)))) continue;
        useBuildingStore.setState((s) => ({ seq: s.seq + 1, sites: { ...s.sites, [p.id]: [...(s.sites[p.id] ?? []), { id: `${p.id}:${def.code}#${s.seq + 1}`, code: def.code, pid: p.id, nation, since: t, doneAt: t, zone: free.zone?.id, cost: def.cost, days: def.days, seed: true }] } }));
        break;
      }
    }
  }
}

/** How much of a full turn a works of this kind makes for `nation`: short of what it burns, that much less. */
export const worksShare = (id: MadeStock, nation: string): number => 1 - Math.max(...Object.keys(WORKS[id].burns).map((r) => unmetOf(nation, r as StockId)));

/** The works running today and how much of a full turn each makes: short of what it burns, it makes that much less. */
export function workingMakers(hours: number): { pid: number; holder: string; id: MadeStock; share: number }[] {
  const { sites, hurt } = useBuildingStore.getState(), out: { pid: number; holder: string; id: MadeStock; share: number }[] = [];
  for (const [pid, list] of Object.entries(sites)) for (const s of list) {
    const id = WORKS_BY_CODE.get(s.code);
    if (!id || hours < s.doneAt || hurt[s.id] || stoppedBySiege(Number(pid), s.zone)) continue;
    // a new works fills up over its first turns, as what it burns does (store/buildings gather)
    const full = s.seed ? 1 : Math.min(1, (hours - s.doneAt) / (BUILD_RULES_OF.rampDays * 24));
    const holder = earnerOf(Number(pid), s.zone) || s.nation;
    out.push({ pid: Number(pid), holder, id, share: full * worksShare(id, holder) * poweredShare(holder, s.code) });
  }
  return out;
}

/** The provinces where a factory is working today, one entry a factory. */
export const workingArsenals = (hours: number): number[] => arsenalsAtWork(hours).map((x) => x.pid);
/** The same, with whoever each works for. */
export function arsenalsAtWork(hours: number): { pid: number; holder: string }[] {
  const { sites, hurt } = useBuildingStore.getState();
  const out: { pid: number; holder: string }[] = [];
  for (const [pid, list] of Object.entries(sites)) for (const s of list) if (s.code === FACTORY && hours >= s.doneAt && !hurt[s.id] && !stoppedBySiege(Number(pid), s.zone)) out.push({ pid: Number(pid), holder: earnerOf(Number(pid), s.zone) || s.nation });
  return out;
}
