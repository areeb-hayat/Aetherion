/**
 * ============================================================================
 *  AETHERION — BUILDINGS: BUILD, DAMAGE, REPAIR, EFFECTS  (P-040, P-041)
 * ============================================================================
 *  A province holds SITES (the buildings of config/buildings: power, society,
 *  state, public life, future) and also has the six slot developments the
 *  economy already tracks (Rail hub, Industry, Port, Airfield, City district).
 *  Every one has a STATE the map reads:
 *    building   under construction (progress 0..1)
 *    intact     working
 *    pillaged   looted or bombed: a tenth of its output, until repaired
 *    repairing  being put right (progress 0..1; output climbs to 0.6, then whole)
 *  War calls sim/buildingChannel `pillage(pid, cause)` when a district is
 *  taken (a share of everything is looted), raided or struck (one building).
 *  Repair costs a share of the build and a share of the days; an AI nation
 *  repairs itself after a time (no AI treasury is modelled); a ruin left too
 *  long is lost. Once a month the standing buildings of each nation add up to
 *  living standard, stability (fed to unrest), legitimacy (fed to the regime),
 *  pollution, research and a power grid; the economy reads gdp / trade / upkeep.
 */
import { peopleByZone } from '@/store/census';
import { worksLost } from '@/store/warLosses';
import type { Unit } from '@/sim/units';
import { running, whole, type Bits } from '@/sim/bits';
import { hotTurns } from '@/sim/nuclearChannel';
import { signOfBuilding } from '@/config/signs';
import { UNIT_TYPES } from '@/config/units';
import { depositsOf, soilWhyNot, placeWhyNot } from '@/store/deposits';
import { TECHS } from '@/config/research';
import { PLANTS, WORKS_BY_CODE } from '@/config/armsDictionary';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { BUILDINGS, BUILDING_BY_CODE, BUILDING_BY_NAME, BUILD_RULES_OF, DAMAGE, SLOT_KIND, type BuildingDef } from '@/config/buildings';
import { landmarkCalm, landmarkEffects, watchLandmarks } from '@/store/landmarks';
import { earnerOf, heldWaters, heldZones, holdKey, takenShare } from '@/store/zoneHold';
import { wonderIn, wonderOn } from '@/config/landmarks';
import { DEV_SLOT_ORDER } from '@/config/infrastructure';
import { FUELLED, GRID, makesGw } from '@/config/grid';
import { DAM, damSize } from '@/config/dams';
import { damAtWall, damWork, homesOn, homeZones, movedAnger } from '@/sim/dams';
import { foundPoints } from '@/sim/findsChannel';
import { depot } from '@/sim/stockChannel';
import { gridOf, gridRev, gridWork, poweredShare } from '@/sim/powerChannel';
import { buildingCost, buildingDays, damagedOutput, groundWhyNot, repairCost, repairDays, repairShare } from '@/sim/buildings';
import { NO_EFFECTS, effectsOf, onPillage, publishEffects, publishHurt, setDevMood, type NationEffects, type PillageCause, work } from '@/sim/buildingChannel';
import { evaluate, crewOf, stockToBuild, outputScale, type Source, type DevProvince } from '@/sim/developments';
import { DEV_BY_CODE, SLOT_CODE, BASE_CODE, OVERSEAS_CODE } from '@/config/developments';
import { useOverseasStore } from '@/store/overseas';
import { askMore, cannotStart, pausedSays, priceEach, priceSays, startWork, stopWork, forget } from '@/store/works';
import { aiMoney } from '@/store/aiTreasury';
import { PLAN, PLANS } from '@/config/aiPlans';
import { planBuilds, plans, purseOf, spentAll } from '@/store/aiPlans';
import { STOCK_AT, N as STOCK_N, worksBurns } from '@/sim/stockpiles';
import { HEALTH, strongOf } from '@/config/health';
import { GROWS, ORES, ORE_MONEY, ORE_OF_CODE } from '@/config/ores';
import { oreOf, publishOres, stepGain } from '@/sim/oreChannel';
import { trendRateAt, yearsElapsed } from '@/sim/growth';
import { TRADE } from '@/config/economy';
import type { Bag, StockId } from '@/config/stockpiles';
import { baseInfra, mergeLevels } from '@/sim/infrastructure';
import { provinceGdp, perCapitaFor } from '@/sim/economy';
import { devIndex } from '@/config/economy';
import { nationLedger, populationNow } from '@/sim/nationLedger';
import { deferredStorage } from '@/lib/deferredStorage';
import { siegeEffects, stoppedBySiege } from '@/sim/siegeChannel';
import { leasedZones } from '@/sim/leaseChannel';
import { gameDate, money } from '@/lib/format';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { jobKinds } from '@/sim/worksChannel';
import { WORKS_RULES } from '@/config/works';
import { controllerOf, engineersAt } from '@/store/unitStore';
import { useSimStore } from '@/store/simStore';
import { provincesOf, useWorldStore, getProvince } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useEconomyStore } from '@/store/economyStore';
import { mayRaise } from '@/store/research';
import { isSovereign } from '@/sim/sovereignty';
import { isTown, hasZones, zonesOf, zoneById, zoneProvince, linkZones, isLake, type Zone } from '@/sim/zones';
import { LINES, WHOLE_ZONE, levelOf, lineOf, lineOfKind, nextOf } from '@/config/levels';
import { baseZones } from '@/store/baseZones';
import { monumentNow, type MonumentGift } from '@/config/buildingWork';
import type { WonderForm } from '@/config/ourWonder';
import { SETTLEMENT, ECONOMIC, TOWN, waterNeed } from '@/config/zones';
import { neighbours } from '@/sim/graph';
import { useRoadStore } from '@/store/roadStore';
import { provinceZoneBlock } from '@/sim/zoneRules';
import { useUnitStore } from '@/store/unitStore';
import { useRiverPorts } from '@/store/riverPorts';
import { addBoost, boostsOf } from '@/store/boosts';
import { hard } from '@/store/hardness';
import { needsOf } from '@/sim/aiLeans';

export type SiteState = 'building' | 'intact' | 'pillaged' | 'repairing';

export interface Site {
  id: string;
  code: string;
  pid: number;
  nation: string;
  /** gameHours it was started, and when it is (or was) finished. */
  since: number;
  doneAt: number;
  /** The zone it stands on (P-042); absent only on an old save before zones were baked. */
  zone?: number;
  cost: number;
  days: number;
  /** Being raised to its next level (config/levels): it goes on working at the old one until that is done. */
  up?: { code: string; since: number; doneAt: number };
  /** Our own monument: how it is shaped, what we call it and what it was raised for (config/buildingWork MONUMENT). */
  own?: { form: WonderForm; name: string; gift: MonumentGift };
  /** One of the starting factories and works (store/arsenals): already inside the nation's figures, so it adds no output, jobs, upkeep or belt. */
  seed?: boolean;
}
export interface Hurt {
  state: 'pillaged' | 'repairing';
  /** gameHours it was damaged, repair started, and repair completes (repairing only). */
  since: number;
  repairFrom?: number;
  until?: number;
  cause: PillageCause;
  /** Beyond saving: it has to be built again, at the full price and in the full time. */
  gone?: true;
  /** What is left of it, 0 to 1 (config/health). */
  health?: number;
  /** What building it new costs and how long that takes: a repair is a part of it. */
  cost: number;
  days: number;
}

/** One development as the map reads it. */
export interface DevelopmentView {
  /** Site id, or `${pid}:${kind}` for a slot development. */
  id: string;
  pid: number;
  /** The asset code (TRN-03...) or null for the six slot developments. */
  code: string | null;
  /** Plain kind: 'Hospital', 'Rail hub'... the name the map draws. */
  kind: string;
  state: SiteState;
  /** 0..1: construction progress while building, repair progress while repairing, else 1 (pillaged: 0). */
  progress: number;
  /** Share of its full output it gives now. */
  output: number;
  cause?: PillageCause;
  repairCost?: number;
  repairDays?: number;
  /** The goods the repair takes, and how often it was hit since it last stood whole. */
  repairBag?: Partial<Record<StockId, number>>;
  health?: number;
  /** Its level, of the kinds that have levels (config/levels), and the next one while it is being raised. */
  level?: number;
  raising?: { name: string; daysLeft: number; progress: number };
  /** Destroyed: to be built again, not repaired. */
  gone?: true;
  /** Days until it is finished or put right. */
  daysLeft?: number;
  says: string;
  /** The zone it stands on, or null; and the unit standing on that zone, which hides it (P-042). */
  zone: number | null;
  hiddenBy?: string;
}

interface State {
  sites: Record<number, Site[]>;
  hurt: Record<string, Hurt>;
  /** Shield sites (store/shields): the share of full health each has left, and when it was last hit (gameHours). Absent = whole. */
  shieldHp: Record<string, { hp: number; hitAt: number }>;
  /** Wear on a zone from strikes and shelling (store/zoneDamage): saved with the game. */
  wear: Record<number, { w: number; at: number }>;
  /** Raw ground struck flat, by zone (store/groundHurt). A save from before it has none. */
  ground: Record<number, { since: number; until: number; cause: PillageCause; mending?: true }>;
  seq: number;
  reset: () => void;
}

const DAY = 24;
const now = () => useSimStore.getState().gameHours;
const note = (severity: 'INFO' | 'HIGH', headline: string, detail?: string, sign?: string) =>
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'ECONOMIC', kind: severity === 'HIGH' ? 'war' : 'works', severity, headline, detail: detail ?? '', sign });
const noteQuiet = (headline: string, detail?: string, sign?: string) =>
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'ECONOMIC', severity: 'INFO', headline, detail: detail ?? '', quiet: true, sign });
const nationOf = (pid: number) => getProvince(pid)?.nationId ?? '';

export const useBuildingStore = create<State>()(
  persist(
    () => ({ sites: {}, hurt: {}, wear: {}, shieldHp: {}, ground: {}, seq: 0, reset: () => reset() }),
    {
      name: 'aetherion-buildings',
      version: 2,
      // v1 -> v2: sites gain a zone; the old ones are placed by ensureZones() once zones are loaded.
      migrate: (s) => s as Partial<State>,
      storage: deferredStorage<Partial<State>>(),
      partialize: (s) => ({ sites: s.sites, hurt: s.hurt, wear: s.wear, shieldHp: s.shieldHp, ground: s.ground, seq: s.seq }),
      onRehydrateStorage: () => () => publish(now()),
    },
  ),
);
const st = () => useBuildingStore.getState();
function reset() {
  useBuildingStore.setState({ sites: {}, hurt: {}, wear: {}, shieldHp: {}, ground: {}, seq: 0 });
  lastDay = -1; lastMonth = -1; // a new campaign starts its own days and months
  publish(now());
}

/* -- views ------------------------------------------------------------------ */

const slotLevels = (pid: number): Record<string, number> => {
  const p = getProvince(pid);
  if (!p || p.isSea || !p.nationId) return {};
  const lv = mergeLevels(baseInfra(p, devIndex(perCapitaFor(p.nationId))), useEconomyStore.getState().built[pid]);
  return Object.fromEntries(DEV_SLOT_ORDER.map((s) => [SLOT_KIND[s], lv[s]]));
};

function stateOf(s: Site, t: number): { state: SiteState; progress: number; output: number; h?: Hurt } {
  if (t < s.doneAt) return { state: 'building', progress: Math.max(0, Math.min(1, (t - s.since) / Math.max(1, s.doneAt - s.since))), output: 0 };
  return hurtState(st().hurt[s.id], t);
}
/** How much of its full work it does today: 1 whole, less while it lies in ruins or is mended, none before it opens. */
export const siteOutput = (s: Site): number => stateOf(s, now()).output * poweredShare(earnerOf(s.pid, s.zone) || s.nation, s.code);
/** How it stands at an hour, and what of its work its damage leaves it (the Power it gets is another matter: sim/powerChannel). */
export const stateAt = stateOf;
/** What is left of it: 1 whole, 0 a ruin. */
const healthIn = (h: Hurt): number => (h.gone ? 0 : h.health ?? 0.45);
export const healthOf = (id: string): number => { const h = st().hurt[id]; return h ? healthIn(h) : 1; };
function hurtState(h: Hurt | undefined, t: number): { state: SiteState; progress: number; output: number; h?: Hurt } {
  if (!h) return { state: 'intact', progress: 1, output: 1 };
  if (h.state === 'pillaged') return { state: 'pillaged', progress: 0, output: damagedOutput(healthIn(h)), h };
  const p = Math.max(0, Math.min(1, (t - (h.repairFrom ?? h.since)) / Math.max(1, (h.until ?? t + 1) - (h.repairFrom ?? h.since))));
  return { state: 'repairing', progress: p, output: damagedOutput(healthIn(h) + (1 - healthIn(h)) * p), h };
}

/** What it takes to put it right: a part of the price, or all of it when nothing is left. */
const mendCost = (h: Hurt) => (h.gone ? h.cost : repairCost(h.cost, healthIn(h))), mendDays = (h: Hurt) => (h.gone ? h.days : repairDays(h.days, healthIn(h)));
const SLOT_OF = new Map(DEV_SLOT_ORDER.map((s) => [SLOT_KIND[s] as string, s] as const));
/** The goods it takes: the same part of what the building took. */
function mendBag(id: string, h: Hurt): Partial<Record<StockId, number>> {
  const [pidS, kind] = id.split(':'), slot = SLOT_OF.get(kind), code = id.includes('#') ? siteById(id)?.code ?? kind.split('#')[0] : slot && SLOT_CODE[slot];
  if (!code) return {};
  const part = h.gone ? 1 : repairShare(healthIn(h)), out: Partial<Record<StockId, number>> = {};
  for (const [k, v] of Object.entries(stockToBuild(code, slot ? slotLevels(Number(pidS))[kind] || 1 : 1))) out[k as StockId] = Math.round(v! * part * 100) / 100;
  return out;
}
/** How it stands, in a word: never the name the code has for it. */
export const stateWord = (d: Pick<DevelopmentView, 'state' | 'gone' | 'health'>): string => (d.state === 'intact' ? 'working' : d.state === 'building' ? 'being built' : d.state === 'repairing' ? 'under repair' : d.gone ? 'destroyed' : (d.health ?? 0) < HEALTH.stops ? 'badly damaged, stands still' : 'damaged, still working');
function viewOf(id: string, pid: number, code: string | null, kind: string, says: string, v: ReturnType<typeof stateOf>, t: number): DevelopmentView {
  return {
    id, pid, code, kind, says, zone: null, state: v.state, progress: v.progress, output: v.output, cause: v.h?.cause,
    repairCost: v.h && v.state === 'pillaged' ? mendCost(v.h) : undefined, gone: v.h?.gone, health: v.h ? healthIn(v.h) + (1 - healthIn(v.h)) * (v.state === 'repairing' ? v.progress : 0) : 1, repairBag: v.h && v.state === 'pillaged' ? mendBag(id, v.h) : undefined,
    repairDays: v.h && v.state === 'pillaged' ? mendDays(v.h) : undefined,
    daysLeft: v.state === 'repairing' && v.h?.until ? Math.max(0, Math.ceil((v.h.until - t) / DAY)) : undefined,
  };
}

/** Everything built in a province, with its state: sites, then the slot developments the economy tracks. */
export function developmentsAt(pid: number): DevelopmentView[] {
  const t = now();
  const out: DevelopmentView[] = [];
  for (const s of st().sites[pid] ?? []) {
    const def = BUILDING_BY_CODE.get(s.code)!;
    const v = stateOf(s, t);
    const view = viewOf(s.id, pid, s.code, def.name, def.says, v, t);
    if (v.state === 'building') view.daysLeft = Math.max(0, Math.ceil((s.doneAt - t) / DAY));
    view.zone = s.zone ?? null;
    if (lineOf(s.code)) view.level = levelOf(s.code);
    if (s.up) view.raising = { name: BUILDING_BY_CODE.get(s.up.code)!.name, daysLeft: Math.max(0, Math.ceil((s.up.doneAt - t) / DAY)), progress: Math.max(0, Math.min(1, (t - s.up.since) / Math.max(1, s.up.doneAt - s.up.since))) };
    out.push(view);
  }
  for (const [kind, level] of Object.entries(slotLevels(pid))) {
    if (level <= 0) continue;
    const id = `${pid}:${kind}`;
    const hurtV = hurtState(st().hurt[id], t);
    const h = st().hurt[id];
    out.push(viewOf(id, pid, null, kind, `${kind}, tier ${level}`, hurtV, t));
    out[out.length - 1].zone = slotLayout(pid)[kind] ?? null;
    if (h && h.state === 'pillaged') out[out.length - 1].repairCost = mendCost(h);
  }
  // A unit standing on a zone hides what is built there; it is not damaged or switched off (P-042).
  const stand = standingAt(pid);
  if (stand?.length) for (const d of out) if (d.zone !== null) d.hiddenBy = stand.find((u) => u.zone === d.zone)?.id;
  return out;
}

/** Land units on a zone, by province: sorted out once for each state of the armies. */
let standing: { units: readonly Unit[] | null; at: Map<number, Unit[]> } = { units: null, at: new Map() };
function standingAt(pid: number): Unit[] | undefined {
  const { units } = useUnitStore.getState();
  if (standing.units !== units) { const at = new Map<number, Unit[]>(); for (const u of units) if (u.zone !== undefined && u.strength > 0 && UNIT_TYPES[u.type].domain === 'land') (at.get(u.location) ?? at.set(u.location, []).get(u.location)!).push(u); standing = { units, at }; }
  return standing.at.get(pid);
}

/* -- zones: one development per zone, several in a town ---------------------------------- */

/** How many developments stand on each used zone of the province. */
type Use = Map<number, number>;
const put = (use: Use, zone: number) => use.set(zone, (use.get(zone) ?? 0) + 1);
/** Places in this town: by the people of the province, shared among its towns. */
export const placesIn = (z: Zone): number => TOWN.room((getProvince(z.p)?.data.population ?? 0) / Math.max(1, zonesOf(z.p).filter(isTown).length));
/** So full that not even what shares a zone fits: a base or a fort stands there. */
const WHOLE = 99;
/** What shares its zone (air defence, bunkers) on this one. */
const sharing = (z: Zone): Site[] => (st().sites[z.p] ?? []).filter((s) => s.zone === z.id && !!lineOf(s.code));
/** Whether one more can stand on this zone: open ground takes one, a town takes several; air defence and bunkers share it with anything but a base or a fort. */
const hasRoom = (z: Zone, use: Use, kind?: string) => {
  const line = kind ? lineOfKind(kind) : undefined, n = use.get(z.id) ?? 0;
  if (line) return n < WHOLE && !isLake(z) && !sharing(z).some((s) => lineOf(s.code) === line);
  return n < (isTown(z) ? placesIn(z) : 1) && !(kind && WHOLE_ZONE.includes(kind) && sharing(z).length);
};
/** Zones of the province already used by a placed building. */
const siteZones = (pid: number): Use => {
  const out: Use = new Map();
  for (const s of st().sites[pid] ?? []) if (s.zone !== undefined && !lineOf(s.code)) put(out, s.zone);
  const port = useRiverPorts.getState().built[pid]?.zone;
  if (port !== undefined) put(out, port);
  const wonder = wonderIn(pid);
  if (wonder) out.set(wonder.zone, WHOLE); // a natural wonder takes its zone, for good
  if (homeZones().size) for (const z of zonesOf(pid)) if (homesOn(z.id) && !isTown(z)) out.set(z.id, WHOLE); // the new homes of those who made room for a lake
  for (const z of leasedZones(pid)) out.set(z, WHOLE); // given up to a foreign base for as long as it stands (S7b)
  return out;
};
/** The same with the six slot developments laid out among them. */
const usedZones = (pid: number): Use => {
  const out = siteZones(pid);
  for (const [kind, z] of Object.entries(slotLayout(pid))) if (WHOLE_ZONE.includes(kind)) out.set(z, WHOLE); else put(out, z);
  return out;
};
/** What a mine, a well or a farm finds taken: the works a country starts with are laid out round what was built on purpose, so they move aside for whoever digs up the ground under them (a fort or an airfield does not). */
const makingRoom = (pid: number): Use => {
  const out = siteZones(pid);
  for (const [kind, z] of Object.entries(slotLayout(pid))) if (WHOLE_ZONE.includes(kind)) out.set(z, WHOLE);
  return out;
};
/** The same, and the zones of the bases with it: what the player and the others may still build on. */
const openZones = (pid: number, kind?: string): Use => {
  const out = kind && (BUILDING_BY_NAME.get(kind)?.group === 'Resources' || kind === 'Dam') ? makingRoom(pid) : usedZones(pid);
  for (const b of baseZones(pid)) out.set(b.zone, WHOLE);
  return out;
};
/** Whether anything at all can still be put on this zone: a building of its own, a town building, air defence or bunkers beside what stands there. */
export function canTake(pid: number, zone: number): boolean {
  const z = zoneById(zone), use = openZones(pid);
  if (!z || (use.get(zone) ?? 0) >= WHOLE) return false;
  return hasRoom(z, use) || (!isLake(z) && sharing(z).length < LINES.length);
}
/** Room left in a town's zone for what belongs in a town, or null when the zone is no town. */
export function townRoom(pid: number, zone: number): number | null {
  const z = zoneById(zone);
  return z && isTown(z) ? Math.max(0, placesIn(z) - (usedZones(pid).get(zone) ?? 0)) : null;
}

/** The biggest free zone of the province where `kind` may stand (ties by id), or null. */
function bestZone(kind: string, pid: number, use: Use, whyNot = placeWhyNot): Zone | null {
  let best: Zone | null = null;
  // left to choose, nothing is raised on top of a raw resource while other ground will do
  const held = new Set(depositsOf(pid).map((d) => d.zone));
  let ok = zonesOf(pid).filter((z) => hasRoom(z, use, kind) && !whyNot(kind, pid, z));
  // what belongs in a town goes to a town, the emptiest first
  const towns = ok.filter(isTown);
  if (towns.length && !(TOWN.shore.includes(kind) && towns.length < ok.length)) return towns.reduce((a, b) => ((use.get(b.id) ?? 0) < (use.get(a.id) ?? 0) ? b : a));
  if (TOWN.shore.includes(kind)) ok = ok.filter((z) => !isTown(z));
  for (const z of ok.some((z) => !held.has(z.id)) ? ok.filter((z) => !held.has(z.id)) : ok) if (!best || z.r > best.r + 1e-9 || (Math.abs(z.r - best.r) <= 1e-9 && z.id < best.id)) best = z;
  return best;
}

const anyGround = (kind: string, _pid: number, z: Zone) => (isTown(z) || wonderOn(z.id) || isLake(z) || waterNeed(kind) ? 'Not here' : null);
/** Where the six slot developments stand: laid out deterministically around the placed buildings, one zone each. */
export function slotLayout(pid: number): Record<string, number> {
  const out: Record<string, number> = {};
  if (!hasZones()) return out;
  const use = siteZones(pid);
  for (const [kind, level] of Object.entries(slotLevels(pid))) {
    if (level <= 0) continue;
    // it stood there before the ground was hot, and its ruin still does; the works a country starts with stand somewhere even where the ground is poor
    const z = bestZone(kind, pid, use, soilWhyNot) ?? bestZone(kind, pid, use, anyGround);
    if (z) { out[kind] = z.id; put(use, z.id); }
  }
  return out;
}

/** Zones of a province that are free for a new building of this kind, with the reason when there are none. */
export function freeZone(kind: string, pid: number, open = false): { zone: Zone | null; reason?: string } {
  if (!hasZones()) return { zone: null };
  const z = bestZone(kind, pid, open ? openZones(pid, kind) : usedZones(pid));
  if (z) return { zone: z };
  const block = provinceZoneBlock(kind, zonesOf(pid));
  return { zone: null, reason: block ?? 'Every zone in this province is already built on' };
}

/** Old saves: place sites that have no zone yet (once zones are loaded). */
let placed: unknown = null;
function ensureZones(): boolean {
  if (!hasZones() || placed === st().sites) return false;
  let changed = false;
  const were = st().sites; let sites = were;
  for (const [pidS, list] of Object.entries(were)) {
    if (list.every((s) => s.zone !== undefined)) continue;
    const pid = Number(pidS);
    const use = siteZones(pid);
    if (sites === were) sites = { ...were };
    sites[pid] = list.map((s) => {
      if (s.zone !== undefined) return s;
      const def = BUILDING_BY_CODE.get(s.code)!;
      const z = bestZone(def.name, pid, use) ?? zonesOf(pid).find((q) => hasRoom(q, use)) ?? zonesOf(pid)[0];
      if (z) { put(use, z.id); changed = true; return { ...s, zone: z.id }; }
      return s;
    });
  }
  if (changed) useBuildingStore.setState({ sites });
  placed = st().sites;
  return changed;
}

/** Every zone of the province for this building, with why one is refused (the zone picker). */
export function zoneChoices(code: string, pid: number): { zone: Zone; reason: string | null }[] {
  const def = BUILDING_BY_CODE.get(code);
  if (!def || !hasZones()) return [];
  const use = openZones(pid, def.name), lent = leasedZones(pid), line = lineOfKind(def.name), bases = new Set(baseZones(pid).map((b) => b.zone));
  return zonesOf(pid).map((zone) => {
    const ground = placeWhyNot(def.name, pid, zone);
    return { zone, reason: wonderOn(zone.id) ? ground : lent.includes(zone.id) ? 'A foreign base stands on it' : bases.has(zone.id) ? 'A base takes the whole zone' : line ? ground ?? (hasRoom(zone, use, def.name) ? null : isLake(zone) ? 'Open water' : sharing(zone).length ? `${line.name} here already` : 'A fort takes the whole zone') : isTown(zone) ? ground ?? (hasRoom(zone, use) ? null : 'The town is full') : hasRoom(zone, use) ? ground : 'Already built on' };
  });
}

/** A free zone of the province a foreign base could stand on: not the city, nothing built or based there, ground that suits it, no raw resource while other ground will do. */
export function leaseZone(kind: string, pid: number, also: ReadonlySet<number>): Zone | null {
  if (!hasZones()) return null;
  const use = usedZones(pid);
  for (const z of zonesOf(pid)) if (also.has(z.id) || isTown(z)) use.set(z.id, WHOLE);
  return bestZone(kind, pid, use);
}

/** The building kinds that can be started in this province now, with a plain reason when not. */
export interface BuildOption { code: string; name: string; group: string; cost: number; days: number; ok: boolean; reason?: string; says: string; tech?: string }
export function buildOptions(pid: number, nation?: string): BuildOption[] {
  const p = getProvince(pid);
  const who = nation ?? playerActor() ?? '';
  // the higher levels are raised to, not started
  return BUILDINGS.filter((def) => levelOf(def.code) < 2).map((def) => {
    const base = { code: def.code, name: def.name, group: def.group, says: def.says, tech: def.tech };
    if (!p || !!p.isSea !== !!def.atSea) return { ...base, cost: def.cost, days: def.days, ok: false, reason: def.atSea ? 'Only at sea' : 'Not land' };
    const cost = buildingCost(def, p);
    const days = buildingDays(def, p);
    // what it costs is said before the click, like every other reason
    const why = whyNot(def, pid, who) ?? cannotStart(who, cost, stockToBuild(def.code), days);
    return { ...base, cost, days, ok: !why, reason: why ?? undefined };
  });
}

function whyNot(def: BuildingDef, pid: number, nation: string): string | null {
  const p = getProvince(pid);
  if (!p || !!p.isSea !== !!def.atSea) return def.atSea ? 'Only at sea' : 'Not land';
  const line = lineOf(def.code);
  if (levelOf(def.code) > 1) return `Raise ${BUILDING_BY_CODE.get(line!.codes[levelOf(def.code) - 2])!.name.toLowerCase()} to it`;
  // our own ground while we hold it, and ground we have captured
  if (controllerOf(pid) !== nation) return p.nationId === nation ? 'The enemy holds it' : 'Not our territory';
  const g = def.atSea ? (def.needs && !def.needs.some((r) => p.data.resources[r]) ? 'Nothing under this water to drill' : null) : def.group === 'Resources' || TOWN.shore.includes(def.name) ? null : groundWhyNot(def.name, p);
  if (g) return g;
  if (!def.atSea && def.needs && !def.needs.some((r) => p.data.resources?.[r] || foundPoints(pid, r) > 0)) return 'No such deposit here';
  // a naval shipyard grows out of a naval base (A5)
  if (def.code === PLANTS.SHIP.code && !useUnitStore.getState().installations.some((i) => i.nation === nation && i.kind === 'NAVAL_YARD' && i.province === pid && !i.lease)) return 'Needs a naval base of ours here first';
  if (def.one) for (const l of Object.values(st().sites)) { const o = l.find((s) => s.code === def.code && s.nation === nation); if (o) return `One is enough for a country: ours is in ${getProvince(o.pid)?.name}`; }
  if (def.beside && !(st().sites[pid] ?? []).some((s) => s.code === def.beside && s.doneAt <= now())) return `Needs a ${BUILDING_BY_CODE.get(def.beside)!.name.toLowerCase()} in the province first`;
  if (!mayRaise(nation, def.code, def.tech)) return `Needs research: ${TECHS.find((x) => x.id === def.tech)?.name ?? def.tech}`;
  // resource works are limited by their deposits (one to a deposit zone), the rest by the table
  if (line && (st().sites[pid] ?? []).filter((s) => lineOf(s.code) === line).length >= line.most) return `At most ${line.most} here`;
  if (def.group !== 'Resources' && (st().sites[pid] ?? []).filter((s) => s.code === def.code).length >= def.max) return `At most ${def.max} here`;
  const fz = freeZone(def.name, pid, true);
  if (!def.atSea && hasZones() && !fz.zone) return def.group === 'Resources' ? 'Every deposit here is already taken' : fz.reason ?? 'No free zone';
  return null;
}

/** Why this cannot be started here (our own money aside), or null; and what it costs here. */
export const startBlock = (code: string, pid: number, nation = playerActor() ?? ''): string | null => { const def = BUILDING_BY_CODE.get(code), p = getProvince(pid); return def ? whyNot(def, pid, nation) ?? (p ? cannotStart(nation, 0, stockToBuild(code), buildingDays(def, p)) : null) : 'Unknown building'; };
/** What it asks a turn, for how long, and in all. */
export const priceOfBuild = (code: string, pid: number, at?: number) => { const def = BUILDING_BY_CODE.get(code), p = getProvince(pid), k = sizeAt(code, at); return def && p ? priceEach(buildingCost(def, p) * k, bagTimes(stockToBuild(code), k), buildingDays(def, p)) : null; };
/** A dam is as great as its place: the table's price is for one of 0.8 GW. */
const sizeAt = (code: string, zone?: number): number => { const d = code === DAM.code && zone !== undefined ? damAtWall(zone) : undefined; return d ? damSize(d.gw) : 1; };
const bagTimes = (bag: Bag, k: number): Bag => (k === 1 ? bag : Object.fromEntries(Object.entries(bag).map(([id, v]) => [id, Math.round(v! * k * 10) / 10])));
export const priceHere = (code: string, pid: number): number => { const def = BUILDING_BY_CODE.get(code), p = getProvince(pid); return def && p ? buildingCost(def, p) : 0; };

/* -- actions ---------------------------------------------------------------- */

/** What a building would add a year in this province, a year after it opens: to output (the step it brings and the lift in growth), and to the treasury (the extra
 *  output at the tax rate, the extra trade at the trade rate: measured against the real ledger). A second market where the first already serves everyone adds nothing. */
export function revenueOf(code: string, pid: number, nation: string): { gdp: number; revenue: number } {
  const def = BUILDING_BY_CODE.get(code), p = getProvince(pid), l = useEconomyStore.getState().ledger;
  if (!def || !p || !l || l.gdp <= 0) return { gdp: 0, revenue: 0 };
  const d = previewAt(code, pid, 1);
  const g0 = provinceGdp(nation, p.data.population, p.data.economy.resourceOutput, 1);
  const gdp = g0 * (d.gdp + d.level + namedEarns(nation, code));
  return { gdp, revenue: gdp * (l.revenue.total / l.gdp) + g0 * d.trade * TRADE.baseShare };
}

/** A famous producer's works of that kind earn more (config/ores GROWS, 'money'): a share of the province's output. */
const namedEarns = (nation: string, code: string): number => { const res = ORE_OF_CODE.get(code); return res && GROWS[res]?.does === 'money' ? ORE_MONEY[ORES[res].money] * stepGain(nation, 'money', res) : 0; };

/** What keeping it up costs a year: the share of its price the table gives. */
export function buildingUpkeepOf(code: string, pid: number): number {
  const def = BUILDING_BY_CODE.get(code), p = getProvince(pid);
  return def && p ? buildingCost(def, p) * def.upkeep * (1 - oreOf(controllerOf(pid), 'zinc')) : 0;
}

/** "Adds about $X a year to the treasury", in words for the notice that a building is ready. */
export function yearlyGain(code: string, pid: number, nation: string): string {
  const { gdp, revenue } = revenueOf(code, pid, nation);
  return revenue > 0 ? `Adds about ${money(gdp)} to output and ${money(revenue)} to the treasury a year.` : '';
}

export function build(code: string, pid: number, nation?: string, at?: number): { ok: boolean; reason?: string; cost?: number; days?: number; id?: string; zone?: number } {
  const who = nation ?? playerActor() ?? '';
  const def = BUILDING_BY_CODE.get(code);
  const p = getProvince(pid);
  if (!def) return { ok: false, reason: 'Unknown building' };
  if (!who || !p) return { ok: false, reason: 'Unknown province' };
  const why = whyNot(def, pid, who);
  if (why) return { ok: false, reason: why };
  const picked = at === undefined ? undefined : zoneChoices(code, pid).find((c) => c.zone.id === at);
  if (at !== undefined && (!picked || picked.reason)) return { ok: false, reason: picked?.reason ?? 'No such zone' };
  const zone = at ?? freeZone(def.name, pid, true).zone?.id, k = sizeAt(code, zone), bag = bagTimes(stockToBuild(code), k);
  const cost = buildingCost(def, p) * k;
  const days = buildingDays(def, p);
  const isPlayer = who === playerActor();
  const t = now();
  const seq = st().seq + 1;
  const id = `${pid}:${code}#${seq}`;
  const went = startWork({ id, kind: 'site', nation: who, cost, bag, days });
  if (!went.ok) return { ok: false, reason: went.reason, cost };
  useBuildingStore.setState((s) => ({ seq, sites: { ...s.sites, [pid]: [...(s.sites[pid] ?? []), { id, code, pid, nation: who, since: t, doneAt: t + days * DAY, zone, cost, days }] } }));
  if (code === DAM.code && zone !== undefined) damWork.begun(id, zone, who);
  if (isPlayer) noteQuiet(`${def.name} started in ${p.name}`, priceSays(priceEach(cost, bag, days)), signOfBuilding(code));
  return { ok: true, cost, days, id, zone };
}

/** Our own monument: its shape, its name and what it stands for, as it was begun. */
export const nameMonument = (id: string, own: NonNullable<Site['own']>): void => { const pid = Number(id.split(':')[0]); useBuildingStore.setState((s) => ({ sites: { ...s.sites, [pid]: (s.sites[pid] ?? []).map((x) => (x.id === id ? { ...x, own } : x)) } })); };

/** Put a pillaged development right. `id` is DevelopmentView.id. */
/** Hours left on a site, rounded up to whole turns (weeks). */
export const turnsLeft = (s: Site) => Math.max(1, Math.ceil((s.doneAt - now()) / DAY / 7));
let byCode: { of: unknown; by: Map<string, Site[]> } = { of: null, by: new Map() };
/** Every development of a kind in the world, finished or not. The list is kept until a development comes, goes or changes: 17,000 are too many to look through at every question. */
export function sitesCoded(code: string): readonly Site[] {
  const { sites } = st();
  if (byCode.of !== sites) { const by = new Map<string, Site[]>(); for (const l of Object.values(sites)) for (const s of l) (by.get(s.code) ?? by.set(s.code, []).get(s.code)!).push(s); byCode = { of: sites, by }; }
  return byCode.by.get(code) ?? [];
}
/** (a site's id starts with its province) */
export const siteById = (id: string) => st().sites[Number(id.split(':')[0])]?.find((x) => x.id === id) ?? Object.values(st().sites).flat().find((x) => x.id === id);

/** Half the price again to finish in half the remaining turns (at least one turn off): what is left to pay falls due in the turns that are left. */
export function speedUp(id: string): { ok: boolean; reason?: string } {
  const site = siteById(id);
  if (!site || now() >= site.doneAt) return { ok: false, reason: 'Nothing to speed up' };
  if (site.nation !== playerActor()) return { ok: false, reason: 'Not ours' };
  const left = Math.max(1, Math.ceil((site.doneAt - now()) / (7 * DAY))); // the turns of work left, whatever slows them
  if (left < 2) return { ok: false, reason: 'Done next turn already' };
  const price = Math.round(site.cost * 0.5);
  if (pausedSays(id)) return { ok: false, reason: 'It has paused: let it go on first' };
  const keep = Math.ceil(left / 2);
  askMore(id, price);
  useBuildingStore.setState((x) => ({ sites: { ...x.sites, [site.pid]: x.sites[site.pid].map((q) => (q.id === id ? { ...q, doneAt: now() + keep * 7 * DAY } : q)) } }));
  return { ok: true };
}

/** What raising a site to its next level takes, or null when it has no next level. */
export interface Raise { code: string; name: string; level: number; cost: number; days: number; reason: string | null; says: string }
export function raiseOf(id: string, nation?: string): Raise | null {
  const site = siteById(id), code = site && nextOf(site.code), def = code ? BUILDING_BY_CODE.get(code) : undefined, p = site && getProvince(site.pid);
  if (!site || !def || !p) return null;
  const who = nation ?? playerActor() ?? '', cost = buildingCost(def, p), days = buildingDays(def, p);
  const reason = site.up ? 'Already being raised' : now() < site.doneAt ? 'Finish it first' : controllerOf(site.pid) !== who ? 'We do not hold it' : st().hurt[id] ? 'Repair it first'
    : !mayRaise(who, def.code, def.tech) ? `Needs research: ${TECHS.find((x) => x.id === def.tech)?.name ?? def.tech}`
    : cannotStart(who, cost, stockToBuild(def.code), days);
  return { code: def.code, name: def.name, level: levelOf(def.code), cost, days, reason, says: def.says };
}
/** Raise a site to its next level. It works at the old one until the new one stands. */
export function upgrade(id: string, nation?: string): { ok: boolean; reason?: string; cost?: number; days?: number } {
  const who = nation ?? playerActor() ?? '', r = raiseOf(id, who), site = siteById(id);
  if (!r || !site) return { ok: false, reason: 'As high as it goes' };
  if (r.reason) return { ok: false, reason: r.reason };
  const went = startWork({ id: `up:${id}`, kind: 'raise', nation: who, cost: r.cost, bag: stockToBuild(r.code), days: r.days });
  if (!went.ok) return { ok: false, reason: went.reason };
  const t = now();
  useBuildingStore.setState((x) => ({ sites: { ...x.sites, [site.pid]: x.sites[site.pid].map((q) => (q.id === id ? { ...q, up: { code: r.code, since: t, doneAt: t + r.days * DAY } } : q)) } }));
  if (who === playerActor()) noteQuiet(`${BUILDING_BY_CODE.get(site.code)!.name} in ${getProvince(site.pid)!.name} is being raised`, `${r.name}: ${priceSays(priceEach(r.cost, stockToBuild(r.code), r.days))}`);
  return { ok: true, cost: r.cost, days: r.days };
}

/** Stop a build: half of what was paid so far comes back, money and goods, and nothing more is asked. */
export function cancelSite(id: string): { ok: boolean; reason?: string } {
  const site = siteById(id);
  if (!site || now() >= site.doneAt) return { ok: false, reason: 'Nothing to cancel' };
  if (site.nation !== playerActor()) return { ok: false, reason: 'Not ours' };
  stopWork(id, WORKS_RULES.back);
  useBuildingStore.setState((x) => ({ sites: { ...x.sites, [site.pid]: x.sites[site.pid].filter((q) => q.id !== id) } }));
  return { ok: true };
}

/** Why a repair cannot be begun, or null. */
export function repairWhyNot(id: string, who = playerActor() ?? ''): string | null {
  const h = st().hurt[id];
  if (!h) return 'Nothing to repair';
  if (h.state === 'repairing') return 'Already being repaired';
  const pid = Number(id.split(':')[0]);
  if (controllerOf(pid) !== who) return 'The enemy holds it';
  const at = slotLayout(pid)[id.split(':')[1]], hot = h.gone && at !== undefined ? hotTurns(pid, at, now()) : 0;
  if (hot > 0) return `A nuclear weapon fell here: nobody can build for ${hot} more turn${hot === 1 ? '' : 's'}`;
  return cannotStart(who, mendCost(h), mendBag(id, h), mendDays(h));
}
export function repair(id: string, nation?: string): { ok: boolean; reason?: string; cost?: number; days?: number } {
  const who = nation ?? playerActor() ?? '', why = repairWhyNot(id, who), h = st().hurt[id];
  if (why) return { ok: false, reason: why };
  const cost = mendCost(h);
  const days = engineersAt(who, Number(id.split(':')[0])) ? Math.ceil(mendDays(h) / 2) : mendDays(h);
  const went = startWork({ id: `fix:${id}`, kind: 'fix', nation: who, cost, bag: mendBag(id, h), days });
  if (!went.ok) return { ok: false, reason: went.reason, cost };
  const t = now();
  useBuildingStore.setState((s) => ({ hurt: { ...s.hurt, [id]: { ...h, state: 'repairing', repairFrom: t, until: t + days * DAY } } }));
  tell(t);
  return { ok: true, cost, days };
}

/* -- as the till sees them (store/works): the building itself, its raise to the next level, its repair --------------------- */
const editSites = (ids: ReadonlySet<string>, f: (s: Site) => Site) => useBuildingStore.setState((x) => {
  const sites = { ...x.sites };
  for (const pid of new Set([...ids].map((id) => Number(id.split(':')[0])))) if (sites[pid]) sites[pid] = sites[pid].map((s) => (ids.has(s.id) ? f(s) : s));
  return { sites };
});
const less = (ids: ReadonlySet<string>, n: number) => new Set([...ids].map((id) => id.slice(n)));
const siteName = (id: string): string => { const s = siteById(id); return s ? `${BUILDING_BY_CODE.get(s.code)?.name ?? 'A building'} in ${getProvince(s.pid)?.name ?? ''}` : 'A building'; };
jobKinds.site = { until: (id) => siteById(id)?.doneAt ?? null, shift: (ids, h) => editSites(ids, (s) => ({ ...s, doneAt: s.doneAt + h })), name: siteName, pid: (id) => Number(id.split(':')[0]) };
jobKinds.raise = { until: (id) => siteById(id.slice(3))?.up?.doneAt ?? null, shift: (ids, h) => editSites(less(ids, 3), (s) => (s.up ? { ...s, up: { ...s.up, doneAt: s.up.doneAt + h } } : s)), name: (id) => `Raising: ${siteName(id.slice(3))}`, pid: (id) => Number(id.slice(3).split(':')[0]) };
jobKinds.fix = {
  until: (id) => { const h = st().hurt[id.slice(4)]; return h?.state === 'repairing' ? h.until ?? null : null; },
  shift: (ids, by) => useBuildingStore.setState((x) => { const hurt = { ...x.hurt }; for (const id of less(ids, 4)) if (hurt[id]?.until !== undefined) hurt[id] = { ...hurt[id], until: hurt[id].until! + by }; return { hurt }; }),
  name: (id) => { const k = id.slice(4), [pid, kind] = k.split(':'); return `Repair: ${k.includes('#') ? siteName(k) : `${kind.toLowerCase()} in ${getProvince(Number(pid))?.name ?? ''}`}`; }, pid: (id) => Number(id.slice(4).split(':')[0]),
};

const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 100000) / 100000;
};

/** What a development that came with the country is worth. */
const slotCost = (pid: number, level: number) => level * 0.6e9 * Math.max(0.5, Math.log10(Math.max(1, (getProvince(pid)?.data.population ?? 0) / 200_000)) + 0.5);
/** What a hit does, by the state the thing is in (SPEC_CLEAR_PLAY 7). One rule for every building of every country. */
export type HitResult = 'lost' | 'damaged' | 'worse' | 'destroyed' | 'undone';
export const HIT_WORDS: Record<HitResult, string> = { lost: 'lost while it was being built', damaged: 'knocked out: it stands still', worse: 'damaged', destroyed: 'destroyed', undone: 'its repair undone' };
/** What a blow of `loss` would do to it, for the card that asks before a strike. */
export const nextHit = (d: Pick<DevelopmentView, 'state' | 'gone' | 'health' | 'code' | 'level'>, loss: number = HEALTH.blow): HitResult | null => { if (d.state === 'building') return 'lost'; if (d.gone && d.state === 'pillaged') return null; const left = (d.health ?? 1) - loss / strongOf(d.code, d.level); return left <= HEALTH.gone ? 'destroyed' : d.state === 'repairing' ? 'undone' : left < HEALTH.stops ? 'damaged' : 'worse'; };
export function hitBuilding(id: string, cause: PillageCause, t: number, blow: number = HEALTH.blow): HitResult | null {
  const pid = Number(id.split(':')[0]), loss = blow * (1 - work.duty(controllerOf(pid), 'harm', pid)), kind = id.split(':')[1], slot = SLOT_OF.get(kind), site = id.includes('#') ? siteById(id) : undefined;
  if (id.includes('#') && !site) return null;
  if (site && t < site.doneAt) {
    stopWork(id, 0);
    useBuildingStore.setState((s) => ({ sites: { ...s.sites, [pid]: s.sites[pid].filter((x) => x.id !== id) } }));
    tell(t);
    return 'lost';
  }
  const level = slot ? slotLevels(pid)[kind] ?? 0 : 1, lost = slot ? useEconomyStore.getState().loseProject(pid, slot) : false; // (its next level was being built)
  if (level <= 0) return lost ? 'lost' : null;
  if (site?.up) { stopWork(`up:${id}`, 0); useBuildingStore.setState((s) => ({ sites: { ...s.sites, [pid]: s.sites[pid].map((x) => { if (x.id !== id) return x; const { up: _, ...rest } = x; return rest; }) } })); }
  const h = st().hurt[id], cost = site ? site.cost : slotCost(pid, level), days = site ? site.days : 120;
  if (damWork.striker) worksLost(controllerOf(pid), damWork.striker, cost * Math.min(1, loss));
  if (h?.gone && h.state === 'pillaged') return null;
  const was = h ? healthIn(h) + (h.state === 'repairing' ? 0 : 0) : 1, left = was - loss / strongOf(site?.code ?? (slot ? SLOT_CODE[slot] : null) ?? null, site ? levelOf(site.code) : level);
  if (h?.state === 'repairing') stopWork(`fix:${id}`, 0);
  if (left <= HEALTH.gone) { ruin(id, t, cause); return 'destroyed'; }
  useBuildingStore.setState((s) => ({ hurt: { ...s.hurt, [id]: { state: 'pillaged', since: t, cause, cost, days, health: left, ...(h?.gone ? { gone: true as const } : {}) } } }));
  tell(t);
  return h?.state === 'repairing' ? 'undone' : left < HEALTH.stops && was >= HEALTH.stops ? 'damaged' : 'worse';
}

/** What stands there is worth: its price, and the goods it is made of. */
export function lootWorth(id: string): { cost: number; bag: Partial<Record<StockId, number>> } {
  const [pidS, kind] = id.split(':'), slot = SLOT_OF.get(kind), site = siteById(id), code = site?.code ?? (slot && SLOT_CODE[slot]), level = slot ? slotLevels(Number(pidS))[kind] || 1 : 1;
  return { cost: site ? site.cost : slotCost(Number(pidS), level), bag: code ? stockToBuild(code, level) : {} };
}
/** Pillaged: whatever its strength, it stands still until it is repaired. */
export function loot(id: string, t: number): void {
  const h = st().hurt[id], site = siteById(id), w = lootWorth(id); if (h?.gone) return;
  if (h?.state === 'repairing') stopWork(`fix:${id}`, 0);
  useBuildingStore.setState((s) => ({ hurt: { ...s.hurt, [id]: { state: 'pillaged', since: t, cause: 'raid', cost: w.cost, days: site?.days ?? 120, health: Math.min(h ? healthIn(h) : 1, HEALTH.stops - 0.05) } } }));
  tell(t);
}

/** War damage: a raid or a strike hits one (`only`: that one). */
export function pillageAt(pid: number, cause: PillageCause, t: number, only?: string): number {
  // what still stands is looted or hit first; a raid finds what is being built or mended too, and what is broken already only when nothing else is left
  const p = getProvince(pid), all = developmentsAt(pid).filter((d) => !(d.code === null && (d.kind === 'Fortification' || !p?.nationId)) && !(d.gone && d.state === 'pillaged'));
  const whole = all.filter((d) => d.state === 'intact'), cands = only ? all.filter((d) => d.id === only) : whole.length ? whole : all.filter((d) => d.state !== 'pillaged').length ? all.filter((d) => d.state !== 'pillaged') : all;
  if (!cands.length) return 0;
  const day = Math.floor(t / DAY);
  const picked = [(cause === 'strike' && cands.find((c) => c.id.includes(':MIL-06#'))) || cands[Math.floor(hash(`${pid}:${cause}@${day}`) * cands.length)]];
  if (!picked.length) return 0;
  hitBuilding(picked[0].id, cause, t);
  const owner = nationOf(pid);
  if (owner === playerActor() && !(only && cause === 'strike')) note('HIGH', `${picked[0].kind} hit in ${p?.name}`, `${cause === 'raid' ? 'Raiders burned works' : cause === 'sabotage' ? 'Somebody set charges in the night' : 'A strike hit the works'}. ${controllerOf(pid) === owner ? 'It can be repaired: Build, Being built, Damaged.' : 'It can be repaired when we hold the province again.'}`);
  tell(t);
  return picked.length;
}
onPillage(pillageAt);
/** A building bombed flat: it is gone, and has to be built again. (What a country has always had there, a town's own works, is only put out of work for long.) */
export function destroySite(id: string): boolean {
  const site = siteById(id);
  if (!site || now() < site.doneAt) return false;
  forget([`up:${id}`, `fix:${id}`]);
  useBuildingStore.setState((s) => { const hurt = { ...s.hurt }, shieldHp = { ...s.shieldHp }; delete hurt[id]; delete shieldHp[id]; return { hurt, shieldHp, sites: { ...s.sites, [site.pid]: s.sites[site.pid].filter((x) => x.id !== id) } }; });
  if (site.code === DAM.code && site.zone !== undefined) damWork.fell(site.zone, now());
  if (site.nation === playerActor()) note('HIGH', `${BUILDING_BY_CODE.get(site.code)?.name ?? 'A development'} destroyed in ${getProvince(site.pid)?.name}`, 'Nothing of it can be saved: it has to be built again.');
  publish(now());
  return true;
}

/** One building becomes another on the same ground, standing at once (a camp that grows into a settlement). Says its new id. */
export function changeSite(id: string, code: string): string | null {
  const site = siteById(id), def = BUILDING_BY_CODE.get(code), p = site && getProvince(site.pid); if (!site || !def || !p) return null; const t = now(), seq = st().seq + 1, to = `${site.pid}:${code}#${seq}`;
  forget([`up:${id}`, `fix:${id}`]);
  useBuildingStore.setState((s) => { const hurt = { ...s.hurt }; delete hurt[id]; return { seq, hurt, sites: { ...s.sites, [site.pid]: s.sites[site.pid].map((x) => (x.id === id ? { id: to, code, pid: site.pid, nation: site.nation, since: t, doneAt: t, zone: site.zone, cost: buildingCost(def, p), days: def.days } : x)) } }; });
  publish(t); return to;
}

/** Torn down by its owner: gone without a word. (What came with the country leaves an empty lot, to be built on again.) */
export function tearSite(id: string): void {
  const site = siteById(id); if (!site) { ruin(id, now(), 'raid'); return; }
  forget([`up:${id}`, `fix:${id}`]);
  useBuildingStore.setState((s) => { const hurt = { ...s.hurt }, shieldHp = { ...s.shieldHp }; delete hurt[id]; delete shieldHp[id]; return { hurt, shieldHp, sites: { ...s.sites, [site.pid]: s.sites[site.pid].filter((x) => x.id !== id) } }; });
  if (site.code === DAM.code && site.zone !== undefined) damWork.fell(site.zone, now());
  publish(now());
}

/** Many at once, that nobody lives in any more: the figures are made up one time for all. (Built ones only, and no dam.) */
export function tearSites(ids: readonly string[]): void {
  if (!ids.length) return; const gone = new Set(ids); forget(ids.flatMap((id) => [`up:${id}`, `fix:${id}`])); const at = new Set(ids.flatMap((id) => siteById(id)?.pid ?? []));
  useBuildingStore.setState((s) => { const hurt = { ...s.hurt }, shieldHp = { ...s.shieldHp }, sites = { ...s.sites }; for (const id of ids) { delete hurt[id]; delete shieldHp[id]; } for (const p of at) sites[p] = sites[p].filter((x) => !gone.has(x.id)); return { hurt, shieldHp, sites }; });
  publish(now());
}

/** The water comes over a zone, or has run out of it: whatever was built there is gone. */
export function drown(zone: number): void {
  const pid = zoneProvince(zone), gone = (st().sites[pid] ?? []).filter((s) => s.zone === zone); if (!gone.length) return;
  forget(gone.flatMap((s) => [s.id, `up:${s.id}`, `fix:${s.id}`]));
  useBuildingStore.setState((s) => { const hurt = { ...s.hurt }; for (const x of gone) delete hurt[x.id]; return { hurt, sites: { ...s.sites, [pid]: s.sites[pid].filter((x) => x.zone !== zone) } }; });
  publish(now());
}

/** A development is destroyed beyond repair, whatever kind it is: one that was built is gone, one that came with the country has to be built again. */
export function ruin(id: string, t: number, cause: PillageCause = 'nuke'): boolean {
  if (id.includes('#')) {
    const site = siteById(id);
    if (!site) return false;
    if (t >= site.doneAt) return destroySite(id);
    stopWork(id, 0);
    useBuildingStore.setState((s) => ({ sites: { ...s.sites, [site.pid]: s.sites[site.pid].filter((x) => x.id !== id) } }));
    return true;
  }
  const [pidS, kind] = id.split(':'), pid = Number(pidS), level = slotLevels(pid)[kind] ?? 0;
  if (level <= 0) return false;
  forget([`fix:${id}`]);
  useBuildingStore.setState((s) => ({ hurt: { ...s.hurt, [id]: { state: 'pillaged', since: t, cause, gone: true, cost: slotCost(pid, level), days: 120 } } }));
  if (nationOf(pid) === playerActor()) note('HIGH', `${kind} destroyed in ${getProvince(pid)?.name}`, 'Nothing of it can be saved: it has to be built again.');
  tell(t);
  return true;
}

/* -- what the developments do, province by province (config/developments, sim/developments) ------------------------------ */

const YEAR_H = 360 * DAY;
const ageOf = (t: number, since: number) => Math.max(0, t - since) / YEAR_H;

/** Everything standing or being built in each province, as the table's sources: the sites, the slot tiers the player delivered, the bases built this campaign,
 *  the overseas postings. What a nation started with is not a source: it is already in its figures. */
function gather(t: number): Map<number, Source[]> {
  const by = new Map<number, Source[]>();
  const add = (pid: number, s: Source) => { const l = by.get(pid); if (l) l.push(s); else by.set(pid, [s]); };
  for (const [pidS, list] of Object.entries(st().sites)) {
    const pid = Number(pidS);
    const p = getProvince(pid);
    if (!p || !p.nationId) continue;
    const ctl = controllerOf(pid);
    for (const x of list) {
      if (!BUILDING_BY_CODE.has(x.code) || x.seed || (x.code === 'MIL-06' && x.since === x.doneAt)) continue; // (a save from before the flag: the starting factories stood up in no time)
      const who = earnerOf(pid, x.zone), to = who === ctl ? undefined : who;
      const v = stateOf(x, t);
      if (v.state === 'building') { add(pid, { code: x.code, units: 1, out: 0, age: 0, crew: crewOf(x.code) }); continue; }
      add(pid, { code: x.code, units: 1, to, down: !!v.h, out: stoppedBySiege(pid, x.zone) ? 0 : v.output * poweredShare(who, x.code) * (who === x.nation ? 1 : takenShare(pid, who)), ramp: Math.min(1, (t - x.doneAt) / (BUILD_RULES_OF.rampDays * DAY)), age: ageOf(t, x.doneAt) });
    }
  }
  // the six slots: the tiers built since the start, each with its own age; the ones being built have a crew
  const eco = useEconomyStore.getState();
  for (const [pidS, b] of Object.entries(eco.built)) {
    const pid = Number(pidS);
    const p = getProvince(pid);
    if (!p || !p.nationId) continue;
    const share = takenShare(pid, controllerOf(pid));
    const layout = siegeEffects().has(pid) ? slotLayout(pid) : null;
    for (const slot of DEV_SLOT_ORDER) {
      const n = b[slot] ?? 0;
      if (n <= 0) continue;
      const out = hurtState(st().hurt[`${pid}:${SLOT_KIND[slot]}`], t).output * (layout && stoppedBySiege(pid, layout[SLOT_KIND[slot]]) ? 0 : share);
      const at = eco.builtAt[pid]?.[slot] ?? [];
      for (let i = 0; i < n; i++) add(pid, { code: SLOT_CODE[slot], units: 1, out, age: ageOf(t, at[i] ?? 0) });
    }
  }
  for (const c of eco.projects) if (t < c.completesAt) add(c.provinceId, { code: SLOT_CODE[c.slotId], units: 1, out: 0, age: 0, crew: crewOf(SLOT_CODE[c.slotId], (eco.built[c.provinceId]?.[c.slotId] ?? 0) + 1) });
  // the bases built this campaign, and the ones going up
  const U = useUnitStore.getState();
  for (const i of U.installations) if ((i.added ?? 0) > 0) add(i.province, { code: BASE_CODE[i.kind], units: i.added!, out: 1, age: ageOf(t, i.since ?? 0) });
  for (const [pidS, until] of Object.entries(U.building)) {
    if (t >= until) continue;
    const kind = U.makes[Number(pidS)] ?? 'ACADEMY';
    add(Number(pidS), { code: BASE_CODE[kind], units: 1, out: 0, age: 0, crew: crewOf(BASE_CODE[kind], (U.installations.find((i) => i.province === Number(pidS) && i.kind === kind)?.level ?? 0) + 1) });
  }
  // overseas postings stand in the host's capital province: its jobs, its trade, its grievance
  for (const b of useOverseasStore.getState().bases) if (!b.seed) add(b.province, { code: OVERSEAS_CODE[b.kind], units: b.tier, out: 1, age: ageOf(t, b.since) });
  return by;
}

export interface DevIndex {
  /** What the developments do in each province that has any (every other province is untouched, and is never visited). */
  provinces: Map<number, DevProvince>;
  /** The same for the few places where more than one earns: what each of them gets out of it (jobs and mood stay the province's). */
  earners: Map<number, Map<string, DevProvince>>;
  /** Unrest points each nation's state buildings spread over all its provinces. */
  nation: Map<string, number>;
  /** Stock each nation's developments burn a turn (indexed by sim/stockpiles STOCK_AT). */
  burn: Map<string, Float64Array>;
  /** The sources behind each entry, for a preview of one more. */
  sources: Map<number, Source[]>;
}
let memo: { day: number; sites: unknown; hurt: unknown; built: unknown; projects: unknown; inst: unknown; building: unknown; bases: unknown; sieges: unknown; control: unknown; held: string; grid: number; idx: DevIndex } | null = null;

/** The developments' effects for every province that has any, kept for the game-day and until a site, a repair, a base or a posting changes: the unrest scan asks it
 *  of every province every day and finds most of them empty, so it must be one lookup, never a walk over the world. */
export function developmentIndex(): DevIndex {
  const t = now(), day = Math.floor(t / DAY);
  const s = st(), eco = useEconomyStore.getState(), U = useUnitStore.getState(), O = useOverseasStore.getState();
  if (memo && memo.day === day && memo.sites === s.sites && memo.hurt === s.hurt && memo.built === eco.built && memo.projects === eco.projects && memo.inst === U.installations && memo.building === U.building && memo.bases === O.bases && memo.control === U.control && memo.held === worksHeld() && memo.grid === gridRev() && memo.sieges === siegeEffects()) return memo.idx;
  const provinces = new Map<number, DevProvince>(), earners = new Map<number, Map<string, DevProvince>>();
  const nation = new Map<string, number>();
  const burn = new Map<string, Float64Array>();
  const peopleMemo = new Map<string, number>();
  const people = (n: string) => { let v = peopleMemo.get(n); if (v === undefined) { v = Math.max(1, populationNow(n)); peopleMemo.set(n, v); } return v; };
  const by = gather(t);
  for (const [pid, srcs] of by) {
    const p = getProvince(pid);
    if (!p || !p.nationId) continue;
    const n = p.nationId;
    const sum = (list: readonly Source[]) => evaluate(list, p.data.population, devIndex(perCapitaFor(n)), people(n), outputScale(perCapitaFor(n))), ctl = controllerOf(pid);
    const dp = sum(srcs);
    provinces.set(pid, dp);
    if (srcs.some((x) => x.to)) earners.set(pid, new Map([...new Set([ctl, ...srcs.map((x) => x.to ?? ctl)])].map((who) => [who, sum(srcs.filter((x) => (x.to ?? ctl) === who))])));
    // a parliament in enemy hands calms nobody
    if (dp.nation && ctl === n) nation.set(n, (nation.get(n) ?? 0) + dp.nation);
    for (const x of srcs) {
      const run = DEV_BY_CODE.get(x.code)?.run;
      if (!run || x.crew !== undefined || FUELLED.includes(x.code)) continue; // (what a station burns follows what is used of it: store/grid)
      // whoever it works for feeds it
      const who = x.to ?? ctl;
      let row = burn.get(who);
      if (!row) burn.set(who, (row = new Float64Array(STOCK_N)));
      const made = WORKS_BY_CODE.get(x.code);
      for (const [id, v] of Object.entries(run)) row[STOCK_AT[id as StockId]] += (made ? worksBurns(made, id as StockId, who) : v!) * x.units * x.out * (x.ramp ?? 1);
    }
  }
  const idx: DevIndex = { provinces, earners, nation, burn, sources: by };
  memo = { day, sites: s.sites, hurt: s.hurt, built: eco.built, projects: eco.projects, inst: U.installations, building: U.building, bases: O.bases, sieges: siegeEffects(), control: U.control, held: worksHeld(), grid: gridRev(), idx };
  return idx;
}
setDevMood((pid, n) => { const i = developmentIndex(); return (i.provinces.get(pid)?.unrest ?? 0) + (i.nation.get(n) ?? 0) + movedAnger(pid) - landmarkCalm(pid); });

/** Stock a turn the developments of each nation burn (gas and coal, oil, materials...): the stockpiles add it to what the nation uses. */
export const developmentBurn = (): ReadonlyMap<string, Float64Array> => developmentIndex().burn;
/** ...and one good of it for one country, by kind of building. */
export function burnByCode(nation: string, id: StockId): { code: string; name: string; many: number; amount: number }[] {
  const out = new Map<string, { code: string; name: string; many: number; amount: number }>();
  for (const [pid, srcs] of developmentIndex().sources) for (const x of srcs) {
    const v = DEV_BY_CODE.get(x.code)?.run?.[id]; if (!v || x.crew !== undefined || FUELLED.includes(x.code) || (x.to ?? controllerOf(pid)) !== nation) continue;
    const made = WORKS_BY_CODE.get(x.code), e = out.get(x.code) ?? out.set(x.code, { code: x.code, name: BUILDING_BY_CODE.get(x.code)?.name ?? x.code, many: 0, amount: 0 }).get(x.code)!;
    e.many += x.units; e.amount += (made ? worksBurns(made, id, nation) : v) * x.units * x.out * (x.ramp ?? 1);
  }
  return [...out.values()];
}

const NO_DEV: DevProvince = evaluate([], 0, 0, 1);
/** What the province's developments do now: jobs and the share of the workforce, the mood, the growth. For its card. */
export function provinceDev(pid: number): DevProvince & { trend: number; rate: number; unemployed: number } {
  const p = getProvince(pid);
  const dp = developmentIndex().provinces.get(pid) ?? NO_DEV;
  const n = p?.nationId ?? '';
  const trend = n ? trendRateAt(n, yearsElapsed(now())) * 100 : 0;
  // the nation's state buildings calm every province alike
  const nat = n ? developmentIndex().nation.get(n) ?? 0 : 0;
  return { ...dp, unrest: dp.unrest + nat, trend, rate: trend + dp.growth, unemployed: Math.max(0, dp.pool - dp.filled) };
}

/** What one more of this building would change here: the province's jobs, mood, growth and output with it, less without (a second of a kind where the first already serves everyone changes little). `age` years on. */
export function previewAt(code: string, pid: number, age = 0): DevProvince {
  const p = getProvince(pid);
  const none = { ...evaluate([], 0, 0, 1) };
  if (!p || !p.nationId || !DEV_BY_CODE.has(code)) return none;
  const cur = developmentIndex().sources.get(pid) ?? [];
  const dev = devIndex(perCapitaFor(p.nationId)), people = Math.max(1, populationNow(p.nationId));
  const sc = outputScale(perCapitaFor(p.nationId));
  const a = evaluate(cur, p.data.population, dev, people, sc);
  const b = evaluate([...cur, { code, units: 1, out: 1, age }], p.data.population, dev, people, sc);
  const d: Record<string, number> = {};
  for (const k of Object.keys(b) as (keyof DevProvince)[]) d[k] = b[k] - a[k];
  return d as unknown as DevProvince;
}

/* -- the daily and monthly passes ------------------------------------------- */

let lastDay = -1;
let lastMonth = -1;
let lastSieges = siegeEffects();
let lastControl: unknown = null, lastHolders = '', lastOwners = -1;
let worked: { held: string; sites: unknown; key: string } | null = null;
/** Who holds what of the ground and water that has something on it. A brigade that steps onto bare ground changes nothing here, and nothing is counted again for it. */
function worksHeld(): string {
  const held = holdKey(); if (held === '|') return held; const s = st().sites; if (worked && worked.held === held && worked.sites === s) return worked.key;
  const on = (pid: number, zone?: number) => (s[pid] ?? []).some((x) => !x.seed && (zone === undefined || x.zone === zone));
  const key = `${[...heldZones()].filter(([z]) => wonderOn(z) || on(zoneProvince(z), z)).join(';')}|${[...heldWaters()].filter(([c]) => on(c)).join(';')}`; worked = { held, sites: s, key }; return key;
}
/** Ground that changed hands for good takes what stands on it along: a site is entered under its new owner once nobody else holds the place. */
function deeds(): boolean {
  const rev = useWorldStore.getState().sovereigntyRev;
  if (rev === lastOwners) return false;
  lastOwners = rev;
  const next: Record<number, Site[]> = {};
  for (const [pidS, list] of Object.entries(st().sites)) {
    const pid = Number(pidS), owner = getProvince(pid)?.nationId;
    if (owner && controllerOf(pid) === owner && list.some((s) => s.nation !== owner)) next[pid] = list.map((s) => (s.nation === owner ? s : { ...s, nation: owner }));
  }
  if (!Object.keys(next).length) return false;
  useBuildingStore.setState((s) => ({ sites: { ...s.sites, ...next } }));
  return true;
}
export const tickBuildings = (t: number): boolean => whole(buildingsDay(t));
export function* buildingsDay(t: number): Bits<boolean> {
  const day = Math.floor(t / DAY);
  if (day === lastDay) return false;
  lastDay = day;
  let changed = ensureZones();
  changed = deeds() || changed;
  // ground that changed hands works for its new holder from the same day
  const holders = worksHeld();
  if (useUnitStore.getState().control !== lastControl || holders !== lastHolders) { lastControl = useUnitStore.getState().control; lastHolders = holders; changed = true; }
  watchLandmarks();
  // a ring that opened or closed yesterday round somewhere with developments: what they add up to is counted again (the war is last turn's here, never this one's)
  if (siegeEffects() !== lastSieges) {
    const src = developmentIndex().sources;
    changed ||= [...new Set([...siegeEffects().keys(), ...lastSieges.keys()])].some((pid) => src.has(pid) && siegeEffects().has(pid) !== lastSieges.has(pid));
    lastSieges = siegeEffects();
  }
  const s = st();
  const hurt = { ...s.hurt };
  let sites = s.sites; // (thousands of provinces: copied only on a day something in it changes)
  const set = (pid: number, list: Site[]) => { if (sites === s.sites) sites = { ...s.sites }; sites[pid] = list; };
  const player = playerActor(), toMend: [string, string][] = [];
  for (const [id, h] of Object.entries(s.hurt)) {
    const pid = Number(id.split(':')[0]);
    if (h.state === 'repairing' && t >= (h.until ?? Infinity)) { delete hurt[id]; changed = true; }
    else if (h.state === 'pillaged') {
      const owner = nationOf(pid);
      const wait = Math.floor((t - h.since) / DAY) - DAMAGE.aiWaitDays;
      if (owner && owner !== player && wait >= 0 && wait % 7 === 0 && controllerOf(pid) === owner) toMend.push([id, owner]);
      // left alone, it mends a little every turn by itself
      else if (!h.gone && t - h.since >= HEALTH.quietDays * DAY && Math.floor(t / DAY) % 7 === 0) { const health = healthIn(h) + HEALTH.mendsBy; if (health >= 1) delete hurt[id]; else hurt[id] = { ...h, health }; changed = true; }
    }
  }
  // what was being raised stands at its new level
  for (const [pidS, list] of Object.entries(sites)) {
    if (!list.some((x) => x.up && t >= x.up.doneAt)) continue;
    changed = true;
    set(Number(pidS), list.map((x) => {
      if (!x.up || t < x.up.doneAt) return x;
      const def = BUILDING_BY_CODE.get(x.up.code)!, pid = Number(pidS);
      if (x.nation === player) note('INFO', `${def.name} ready in ${getProvince(pid)?.name}`, def.says, signOfBuilding(def.code));
      const { up, ...rest } = x;
      return { ...rest, code: up.code, cost: buildingCost(def, getProvince(pid)!), days: buildingDays(def, getProvince(pid)!) };
    }));
  }
  // A finished site's first day: tell the player.
  if (player) for (const list of Object.values(s.sites)) for (const x of list) if (!x.seed && x.nation === player && t >= x.doneAt && t - x.doneAt < DAY) note('INFO', `${BUILDING_BY_CODE.get(x.code)?.name} ready in ${getProvince(x.pid)?.name}`, [BUILDING_BY_CODE.get(x.code)?.says, yearlyGain(x.code, x.pid, player)].filter(Boolean).join(' '), signOfBuilding(x.code));
  if (changed) useBuildingStore.setState({ hurt, sites });
  for (const [id, owner] of toMend) repair(id, owner);
  const month = Math.floor(day / 30);
  if (month !== lastMonth) {
    lastMonth = month;
    yield;
    publish(t);
    yield;
    yield* monthly(month);
    return true;
  }
  if (changed) { yield; publish(t); }
  return changed;
}

const SUN_AND_WIND = new Set(['PWR-03', 'PWR-04', 'SEA-02']);
/** What stands in one province gives its holder a year, as the books have it: `gdp` and `trade` before the lift of an industrial belt and the bite of a dark grid (`lift`), which fall on the whole country alike. */
export interface PlacePart { gdp: number; trade: number; visitors: number; known: number; upkeep: number; research: number; power: number }
let parts = new Map<string, Map<number, PlacePart>>(), lifts = new Map<string, { gdp: number; trade: number; research: number }>();
export const placeParts = (nation: string): ReadonlyMap<number, PlacePart> => parts.get(nation) ?? new Map();
export const placeLift = (nation: string): { gdp: number; trade: number; research: number } => lifts.get(nation) ?? { gdp: 1, trade: 1, research: 1 };

/** The mines and farms at work, by whoever they work for: what only each resource does follows from it (config/ores). */
function countOres(t: number): void {
  const by = new Map<string, Record<string, number>>();
  for (const [code, res] of ORE_OF_CODE) for (const x of sitesCoded(code)) {
    const pid = x.pid; if (t < x.doneAt || stoppedBySiege(pid, x.zone)) continue;
    const who = earnerOf(pid, x.zone), n = stateOf(x, t).output * (who === x.nation ? 1 : takenShare(pid, who)); if (!who || n <= 0) continue;
    let row = by.get(who); if (!row) by.set(who, (row = {})); row[res] = (row[res] ?? 0) + n;
  }
  publishOres(by);
}

let late = false;
/** Something was hit or looted: while a day runs the books are done once, when its fighting is over; between turns at once. */
const tell = (t: number): void => { if (running.id) late = true; else publish(t); };
/** After the day's fighting: the books, if anything was hit. */
export const publishLate = (t: number): void => { if (late) publish(t); };

/** Add up every nation's standing developments and publish them. */
export function publish(t: number): void {
  late = false;
  const s = st();
  gridWork.run(t);
  const hurtOut = new Map<number, Map<string, number>>();
  const put = (pid: number, kind: string, out: number) => {
    const m = hurtOut.get(pid) ?? new Map<string, number>();
    m.set(kind, Math.min(m.get(kind) ?? 1, out));
    hurtOut.set(pid, m);
  };
  for (const [id, h] of Object.entries(s.hurt)) {
    const pid = Number(id.split(':')[0]);
    const v = hurtState(h, t);
    const kind = id.includes('#') ? BUILDING_BY_CODE.get(id.split(':')[1].split('#')[0])?.name : id.split(':')[1];
    if (kind) put(pid, kind, v.output);
  }
  publishHurt(hurtOut);
  countOres(t);

  const idx = developmentIndex();
  const acc = new Map<string, NationEffects>();
  const eff = (n: string): NationEffects => { let e = acc.get(n); if (!e) acc.set(n, (e = { ...NO_EFFECTS })); return e; };
  const places = new Map<string, Map<number, PlacePart>>(), part = (n: string, pid: number): PlacePart => { let m = places.get(n); if (!m) places.set(n, (m = new Map())); let v = m.get(pid); if (!v) m.set(pid, (v = { gdp: 0, trade: 0, visitors: 0, known: 0, upkeep: 0, research: 0, power: 0 })); return v; };
  // what each province's developments do, once (sim/developments): output and trade go to whoever holds the ground, people and calm to its owner
  const peopleMemo = new Map<string, number>();
  const people = (n: string) => { let v = peopleMemo.get(n); if (v === undefined) { v = Math.max(1, populationNow(n)); peopleMemo.set(n, v); } return v; };
  for (const [pid, dp] of idx.provinces) {
    const p = getProvince(pid);
    if (!p || !p.nationId) continue;
    for (const [who, d] of idx.earners.get(pid) ?? [[controllerOf(pid), dp] as const]) {
      const e = eff(who), g = provinceGdp(who, p.data.population, p.data.economy.resourceOutput, 1);
      const at = part(who, pid), made = g * (d.gdp + d.level), sold = g * d.trade * TRADE.baseShare;
      e.gdp += made; at.gdp += made;
      e.trade += sold; at.trade += sold;
      e.living += d.living; e.legitimacy += d.legitimacy; e.security += d.security; e.pollution += d.pollution;
      e.jobs += d.jobs;
    }
    const o = eff(p.nationId);
    o.people += dp.migrants;
    o.stability -= (dp.unrest * p.data.population) / people(p.nationId);
  }
  for (const [n, u] of idx.nation) eff(n).stability -= u;
  // landmarks and natural wonders pay whoever has them (store/landmarks)
  for (const [n, l] of landmarkEffects((who, pid, visitors, known) => { const at = part(who, pid); at.visitors += visitors; at.known += known; })) { const e = eff(n); e.visitors += l.visitors; e.known += l.output; e.living += l.living; e.legitimacy += l.legitimacy; }
  // power, research and upkeep stand on the buildings themselves
  for (const [pidS, list] of Object.entries(s.sites)) {
    const pid = Number(pidS);
    const p = getProvince(pid);
    if (!p || !p.nationId) continue;
    // Whoever holds it gets it: the owner nothing, an occupier a degraded share.
    for (const x of list) {
      const def = BUILDING_BY_CODE.get(x.code);
      if (!def || x.seed) continue; // what a nation started with is in its figures already
      const n = earnerOf(pid, x.zone), e = eff(n);
      const v = stateOf(x, t);
      const at = part(n, pid), keep = x.cost * def.upkeep * (v.state === 'building' ? 0 : 1 - oreOf(n, 'zinc'));
      e.upkeep += keep; at.upkeep += keep;
      if (v.state === 'building') continue;
      // Output ramps in over a couple of months after the doors open.
      const ramp = Math.min(1, (t - x.doneAt) / (BUILD_RULES_OF.rampDays * DAY));
      const out = (stoppedBySiege(pid, x.zone) ? 0 : 1) * v.output * ramp * (n === x.nation ? 1 : takenShare(pid, n));
      const f = def.eff, fed = out * (1 + (SUN_AND_WIND.has(x.code) ? oreOf(n, 'lithium') : 0));
      const name = namedEarns(n, x.code); if (name) { const more = provinceGdp(n, p.data.population, p.data.economy.resourceOutput, 1) * name * out; e.gdp += more; at.gdp += more; }
      if (f.power) at.power += f.power * (f.power > 0 ? fed * poweredShare(n, x.code) : v.state === 'intact' ? 1 : 0.5);
      if (x.own?.gift === 'visitors') { const more = provinceGdp(n, p.data.population, p.data.economy.resourceOutput, 1) * monumentNow('visitors', x, t) * out; e.visitors += more; at.visitors += more; }
      if (x.own?.gift === 'support') e.legitimacy += monumentNow('support', x, t) * out;
      e.research += (f.research ?? 0) * out; at.research += (f.research ?? 0) * out;
    }
  }
  const plain = new Map([...acc].map(([n, e]) => [n, { gdp: e.gdp, trade: e.trade, research: e.research }]));
  // Economic zones: big clusters of developed zones add output, trade and research, and pollute (P-042).
  const by = sitesByNation();
  for (const [n, e] of acc) {
    const ez = economicZones(n, false, by);
    if (!ez.length) continue;
    const bonus = Math.min(ECONOMIC.cap, ez.reduce((a, c) => a + c.bonus, 0));
    e.gdp *= 1 + bonus; e.trade *= 1 + bonus; e.research *= 1 + bonus;
    e.pollution += ez.reduce((a, c) => a + c.pollution, 0);
  }
  for (const [n, e] of acc) {
    const g = gridOf(n); e.powerSupply = g.can; e.powerDraw = g.asked; e.powerRatio = g.asked > 0 ? Math.min(1, g.can / g.asked) : 1;
    e.pollution *= 1 - (e.pollution > 0 ? oreOf(n, 'gas') : 0);
    if (g.fed.towns < 1) e.living *= 0.5 + 0.5 * g.fed.towns; // (what a works loses by it is in its own output already)
  }
  for (const [n, e] of acc) e.legitimacy += stepGain(n, 'calm');
  const over = (a: number, b: number) => (b ? a / b : 1);
  parts = places; lifts = new Map([...acc].map(([n, e]) => { const p = plain.get(n)!; return [n, { gdp: over(e.gdp, p.gdp), trade: over(e.trade, p.trade), research: over(e.research, p.research) }]; }));
  publishEffects(acc);
}

/** Every new cluster of three developed zones that touch (an economic zone) lifts that nation's growth: one point a year for three years. */
function beltBoosts(): void {
  const h = now(), player = playerActor(), by = sitesByNation();
  const nations = new Set<string>();
  for (const list of Object.values(st().sites)) for (const x of list) if (h >= x.doneAt) nations.add(x.nation);
  for (const n of nations) {
    const had = boostsOf(n, h).filter((b) => b.label === 'Industrial belt').length;
    const belts = economicZones(n, false, by);
    if (belts.length <= had) continue;
    // it lifts the country by the weight of the ground it stands on: a belt round one town of a great country is a small thing
    const own = belts[had].provinces.reduce((t, p) => t + (getProvince(p)?.data.population ?? 0), 0) / Math.max(1, provincesOf(n).reduce((t, p) => t + (getProvince(p)?.data.population ?? 0), 0)), lift = ECONOMIC.beltBoost * Math.min(1, own * ECONOMIC.beltWeight);
    addBoost(n, 'Industrial belt', lift, ECONOMIC.beltYears, h);
    if (n === player) note('INFO', 'An industrial belt is forming', `Three developed zones now work as one. Growth runs ${lift >= 0.0005 ? `${(lift * 100).toFixed(1)} points a year` : 'a touch'} higher for ${ECONOMIC.beltYears} years.`);
  }
}

function* monthly(month: number): Bits {
  // What the developments do to a province's mood is no longer a monthly national pulse: it is read per province, every day (developmentIndex, store/politicsStore).
  beltBoosts();
  yield* aiBuild(month);
}

/** What the player's buildings add up to (for a panel): the same numbers the sim uses. */
export function buildingEffectsView(nation: string) {
  const e = effectsOf(nation);
  const sites = Object.values(st().sites).flat().filter((x) => x.nation === nation);
  // Counted off the damage records, not by laying out every province (livingView and legacyView ask this every game-day).
  let damaged = 0;
  for (const id of Object.keys(st().hurt)) if (nationOf(Number(id.split(':')[0])) === nation) damaged++;
  return {
    nation, count: sites.length, damaged,
    living: e.living, stability: e.stability, legitimacy: e.legitimacy, pollution: e.pollution, security: e.security, research: e.research,
    power: { supply: e.powerSupply, draw: e.powerDraw, ratio: e.powerRatio, says: e.powerRatio < 1 ? 'There is not enough Power for everybody.' : 'There is Power for everybody.' },
    gdp: e.gdp, trade: e.trade, upkeepPerYear: e.upkeep, jobs: e.jobs, people: e.people,
  };
}


/** Its provinces along the border with another. */
const frontierOf = (n: string, foe: string): Set<number> => new Set(provincesOf(n).filter((p) => neighbours(p).some((q) => getProvince(q)?.nationId === foe)));

/* -- a light AI: rich nations build something now and then -------------------- */
// Clean and useful first; coal last (a play test showed every AI nation raising a coal plant on day one).
const AI_WANTS = ['CIV-01', 'LIF-01', 'PWR-03', 'LIF-02', 'CIV-02', 'PWR-04', 'SOC-02', 'GOV-03', 'MIL-05', 'LIF-05', 'CIV-06', 'LIF-06', 'CIV-04', 'CIV-10', 'SOC-05', 'GOV-07', 'GOV-11', 'CIV-08', 'NXT-06', 'PWR-01'];
const AI_PROVINCES = 5;
const stationComing = (n: string): boolean => { const t = now(); return sitesByNation().get(n)?.some(([, l]) => l.some((x) => x.doneAt > t && makesGw(x.code) > 0)) ?? false; };
/** What it would build for Power, the best first: gas where it has fuel to spare, else what burns nothing. */
const stationsFor = (n: string, month: number): string[] => (gridOf(n).energy > 0.97 && depot.of(n, 'POWER') > 4 * GRID.fires['PWR-07'].per ? [...(hash(`${n}:river:${month}`) < GRID.aiRiver ? ['PWR-05'] : []), 'PWR-07', 'PWR-01', 'PWR-04', 'PWR-03'] : ['PWR-05', 'PWR-04', 'PWR-03', 'PWR-07', 'PWR-01']);
/** The dam a country would raise next: at least GRID.aiDam GW, the most for the fewest who must move, and only where nobody it is at war with stands near. */
function aiDam(n: string): boolean {
  if (sitesByNation().get(n)?.some(([, l]) => l.some((s) => s.code === DAM.code && s.doneAt > now()))) return false;
  const p = damWork.free(n).filter((d) => d.gw >= GRID.aiDam).sort((a, b) => b.gw / b.basin.length - a.gw / a.basin.length || a.id - b.id).slice(0, 6).find((d) => build(DAM.code, zoneProvince(d.wall), n, d.wall).ok);
  return !!p;
}
function* aiBuild(month: number): Bits {
  const player = playerActor();
  const nations = [...useWorldStore.getState().nations.keys()].filter((n) => n !== player && isSovereign(n)), atWarNow = new Set(Object.values(useDiplomacyStore.getState().wars).flatMap((w) => [w.attacker, w.defender]));
  for (const n of nations) {
    // whoever runs short of Power builds a station now, not when its turn comes
    const grid = gridOf(n), spare = grid.asked > 0 ? grid.can / grid.asked - 1 : 1, needy = spare < GRID.aiSlack && grid.asked >= 1 && !stationComing(n);
    if (!needy && hash(`${n}:build:${month}`) * PLAN.buildEvery >= hard().builds) continue;
    if ((nationLedger(n)?.gdp ?? 0) < PLAN.leastGdp) continue;
    yield;
    const plan = plans(n), purse = purseOf(n), have = aiMoney(n);
    // What the country has least of comes first (the order of the list between equals), in the biggest of its five largest provinces that has none: not a fourth hospital in the capital.
    const own = provincesOf(n).filter((pid) => controllerOf(pid) === n && !getProvince(pid)?.isSea).sort((a, b) => (getProvince(b)?.data.population ?? 0) - (getProvince(a)?.data.population ?? 0));
    // where: most people first; along the border it watches; or away from every border (store/aiPlans)
    const where = plan ? PLANS[plan.id].where : 'people', edge = where === 'front' && plan?.foe ? frontierOf(n, plan.foe) : null;
    const spots = where === 'front' && edge?.size ? [...own.filter((p) => edge.has(p)).slice(0, PLAN.places / 2), ...own.filter((p) => !edge.has(p)).slice(0, PLAN.places / 2)] : where === 'inland' ? own.slice(0, 40).filter((p) => neighbours(p).every((q) => getProvince(q)?.nationId === n)).concat(own.slice(0, AI_PROVINCES)) : own;
    const big = [...new Set(spots)].slice(0, own.length > 60 ? PLAN.places : AI_PROVINCES);
    const has = (pid: number, code: string) => (st().sites[pid] ?? []).some((s) => s.code === code);
    if (needy && stationsFor(n, month).some((code) => code === DAM.code ? aiDam(n) : own.slice(0, 40).some((pid) => build(code, pid, n).ok))) { if (purse < PLAN.purse) spentAll(n); continue; }
    if (needy && grid.asked >= 3) continue; // it saves for one, and builds nothing that would need more
    // what it lacks comes before what its plan would like, unless it is in danger
    const danger = atWarNow.has(n) || plan?.id === 'arm' || plan?.id === 'regain';
    if (!danger || hash(`${n}:lack:${month}`) < 0.5) { const x = needsOf.cures(n).find((c) => priceHere(c.code, c.pid) * purse <= have && build(c.code, c.pid, n).ok); if (x) { if (purse < PLAN.purse) spentAll(n); if (have < PLAN.flush * priceHere(x.code, x.pid)) continue; } }
    const wants = planBuilds(n, AI_WANTS).filter((c) => priceHere(c, big[0]) * purse <= have).map((code, i) => ({ code, i, have: big.filter((pid) => has(pid, code)).length })).filter((w) => w.have < big.length && !(spare >= GRID.aiSlack && makesGw(w.code) > 0)).sort((a, b) => a.have - b.have || a.i - b.i).slice(0, hard().choices);
    build: for (const w of wants) for (const pid of big) if (!has(pid, w.code) && build(w.code, pid, n).ok) { if (purse < PLAN.purse) spentAll(n); break build; }
  }
}

/* -- growth and economic zones (P-042, docs section 3) -------------------------------------- */

export type SettlementStage = (typeof SETTLEMENT)[number]['id'];
export interface ZoneLife { zone: number; people: number; stage: SettlementStage; developed: boolean; kind: string | null }
export interface GrowthView {
  pid: number;
  zones: ZoneLife[];
  /** No free zone left for anything: growth spills into the neighbours. */
  full: boolean;
  /** Neighbouring provinces of the same nation that still have a free zone, nearest first. */
  spillsTo: number[];
}

/** People on each zone today (store/census). */
export function growthOf(pid: number): GrowthView {
  const p = getProvince(pid);
  const zs = zonesOf(pid);
  const used = new Map<number, string>();
  for (const s of st().sites[pid] ?? []) if (s.zone !== undefined && !lineOf(s.code)) used.set(s.zone, BUILDING_BY_CODE.get(s.code)!.name);
  for (const [k, z] of Object.entries(slotLayout(pid))) used.set(z, k);
  const here = peopleByZone(pid);
  const zones = zs.map((z): ZoneLife => {
    const people = Math.round(here.get(z.id) ?? 0);
    const stage = [...SETTLEMENT].reverse().find((s) => people >= s.from)!.id;
    return { zone: z.id, people, stage, developed: used.has(z.id), kind: used.get(z.id) ?? null };
  });
  const full = zs.length > 0 && zs.every((z) => used.has(z.id) || isTown(z));
  const spillsTo = !full || !p ? [] : [...neighbours(pid)].filter((q) => {
    const n = getProvince(q);
    return n && !n.isSea && n.nationId === p.nationId && zonesOf(q).some((z) => !isTown(z) && !used.has(z.id) && !siteZones(q).has(z.id));
  }).sort((a, b) => a - b);
  return { pid, zones, full, spillsTo };
}

export interface EconomicZone {
  /** The developed zones that touch, or sit along one road or rail between provinces. */
  zones: number[];
  provinces: number[];
  /** Output, trade and research bonus (a share), pollution points, and how much more it is worth to the enemy. */
  bonus: number; pollution: number; target: number;
}

/** Every nation's sites, a list a province: laid out once by whoever asks about all of them. */
type SitesBy = Map<string, [number, Site[]][]>;
function sitesByNation(): SitesBy {
  const by: SitesBy = new Map();
  for (const [pidS, list] of Object.entries(st().sites)) { const pid = Number(pidS), n = nationOf(pid); if (n && controllerOf(pid) === n) (by.get(n) ?? by.set(n, []).get(n)!).push([pid, list]); }
  return by;
}
/** Clusters of developed zones in a nation (size >= ECONOMIC.minZones), biggest first. */
/** The roads each country laid, sorted once for as long as no road changes. */
let laid: { of: unknown; by: Map<string, string[]> } = { of: null, by: new Map() };
function linksOf(nation: string): readonly string[] {
  const { links } = useRoadStore.getState();
  if (laid.of !== links) { laid = { of: links, by: new Map() }; for (const [key, l] of Object.entries(links)) { const v = laid.by.get(l.nation); if (v) v.push(key); else laid.by.set(l.nation, [key]); } }
  return laid.by.get(nation) ?? [];
}
export function economicZones(nation: string, withSlots = true, by: SitesBy = sitesByNation()): EconomicZone[] {
  if (!hasZones()) return [];
  const dev = new Set<number>();
  for (const [pid, list] of by.get(nation) ?? []) {
    const built = list.filter((s) => !s.seed && !lineOf(s.code)); // the first works are no new belt, and nor is a trench
    if (!built.length && !withSlots) continue;
    for (const s of built) if (s.zone !== undefined) dev.add(s.zone);
    for (const z of Object.values(slotLayout(pid))) dev.add(z);
  }
  // slot developments exist in provinces with no site too: count them
  // (a monthly pass over every province of every nation is dear: the ledger asks withSlots = false)
  if (withSlots) for (const p of useWorldStore.getState().provinces.values()) {
    if (p.nationId !== nation || p.isSea || st().sites[p.id] || controllerOf(p.id) !== nation) continue;
    for (const z of Object.values(slotLayout(p.id))) dev.add(z);
  }
  if (dev.size < ECONOMIC.minZones) return [];
  const parent = new Map<number, number>();
  const find = (a: number): number => { let r = a; while (parent.get(r)! !== r) r = parent.get(r)!; parent.set(a, r); return r; };
  for (const z of dev) parent.set(z, z);
  const join = (a: number, b: number) => { if (parent.has(a) && parent.has(b)) parent.set(find(a), find(b)); };
  for (const z of dev) for (const n of zoneById(z)?.nb ?? []) join(z, n);
  for (const key of linksOf(nation)) {
    const [a, b] = key.split('|').map(Number);
    const chain = linkZones(a, b).filter((z) => dev.has(z));
    for (let i = 1; i < chain.length; i++) join(chain[0], chain[i]);
  }
  const groups = new Map<number, number[]>();
  for (const z of dev) { const r = find(z); (groups.get(r) ?? groups.set(r, []).get(r)!).push(z); }
  return [...groups.values()].filter((g) => g.length >= ECONOMIC.minZones).map((g): EconomicZone => {
    const extra = g.length - 2;
    return { zones: g.sort((a, b) => a - b), provinces: [...new Set(g.map(zoneProvince))].sort((a, b) => a - b), bonus: Math.min(ECONOMIC.cap, ECONOMIC.perZone * extra), pollution: ECONOMIC.pollutionPerZone * extra, target: 1 + ECONOMIC.targetPerZone * extra };
  }).sort((a, b) => b.zones.length - a.zones.length);
}
