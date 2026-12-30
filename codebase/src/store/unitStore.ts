/**
 * ============================================================================
 *  AETHERION — THE ARMED FORCES ON THE MAP  (WAR_MODEL.md)
 * ============================================================================
 *  Every unit the player commands — and, from slice 3, every unit fighting it
 *  — with its name, place, strength, orders and history.
 *
 *  Scope: the player's forces exist from the first day; any other nation's
 *  are raised the day it goes to war — with the player or, since slice 8b,
 *  with anyone. Every war between two principals is fought on the map.
 *
 *  What the player can do with a unit in slice 1: rename it, send it on an
 *  exercise (alone or with a partner's forces), and confer an award its record
 *  has EARNED. Nothing here makes a unit better except what it has done.
 *
 *  And INSTALLATIONS (config/installations): academies raise brigades, air
 *  bases station and raise squadrons, naval bases build and station ships.
 *  A raised unit is paid for at the arms market's own rate — a dollar buys
 *  `genQuality / 1e9` of power, at home with the domestic price edge — and
 *  ADDS that power to the nation's forces (unitChannel), so buying abroad and
 *  building at home stay comparable.
 */
import { airRoleOf, jobOf } from '@/config/unitJobs';
import { COLD, coldOf } from '@/sim/coldChannel';
import { LINKS } from '@/config/roads';
import { linkTier } from '@/sim/roadChannel';
import { work } from '@/sim/buildingChannel';
import { poolShort, resetManpower } from '@/store/manpower';
import { resetOccupation } from '@/store/occupation';
import { resetAssimilation } from '@/store/assimilation';
import { resetCountries } from '@/store/release';
import { resetMarks } from '@/store/marks';
import { resetStanding } from '@/store/standing';
import { resetGoals } from '@/store/goals';
import { resetAims } from '@/store/aims';
import { resetAiPlans } from '@/store/aiPlans';
import { resetMoves } from '@/store/moveState';
import { leaveOf, resetAllies } from '@/store/allyState';
import { resetHappenings } from '@/store/placeState';
import { resetHome } from '@/store/home';
import { forgetProvinceLife, resetProvinceLife } from '@/store/provinceLife';
import { resetProjects } from '@/store/projects';
import { resetFilm } from '@/store/film';
import { resetWays } from '@/store/ways';
import { resetVictories } from '@/store/victories';
import { resetStories } from '@/store/stories';
import { resetWorldEvents } from '@/store/worldEvents';
import { ensureArsenals, ensureWorks } from '@/store/arsenals';
import { isLake, landZones } from '@/sim/zones';
import { arrive, changedGround, foesOn, mainZone, settleOnZones, standsOn } from '@/store/zonePlace';
import { create } from 'zustand';
import { signOfBase, signOfUnit } from '@/config/signs';
import { AIRLIFT_KM, modelByCode, rangeFactor, paceOf, PLAIN } from '@/config/models';
import { isRetired, specOf } from '@/config/unitSpecs';
import { madeOf, takeMade } from '@/store/plants';
import { agingMonth } from '@/store/aging';
import { unitOf } from '@/config/armsDictionary';
import { airports, capOn, placesFor, zoneOfBase, standsAtBase, type BasePlaces } from '@/store/baseRoom';
import { batteryBill, crewOf, joinPower, keepPerYear, NO_SEA, landPlaces, roomLeft, priceOf, turnsFor, modelWhyNot, notMade, formingUnit, aiRecruitMonth, payUpkeepMonth } from '@/store/recruit';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { outputOf } from '@/sim/industry';
import { INDUSTRY } from '@/config/industry';
import { AWARDS, KM_PER_UNIT, type AwardId } from '@/config/units';
import { givesPassage } from '@/config/diplomacy';
import { buildOrbat, spreadStacks, seedInstallations, rivalsOf, type Installation } from '@/sim/orbat';
import { neighbours, landmass } from '@/sim/graph';
import type { War } from '@/sim/war';
import { INSTALLATIONS, RAISE_TURNS, RAISED_AT, INSTALLATION_LABEL, REBASE, BASE, WORKS_AS, type InstallationKind } from '@/config/installations';
import { publishRaised, type Raised } from '@/sim/unitChannel';
import { invalidateForces } from '@/sim/military';
import { buildCost, buildTimeDays, isCoastal } from '@/sim/infrastructure';
import { useEconomyStore } from '@/store/economyStore';
import type { UnitType } from '@/config/units';
import type { Skill } from '@/config/combatDictionary';
import { CONTACT_HOURS, ROLES, ROUTING, RECOVERY } from '@/config/combat';
import { POSTURES, MINES, RAID, RAID_TYPES, type Posture, OCCUPIED } from '@/config/hardWar';
import { workCost } from '@/sim/hold';
import { useRoadCrew } from '@/store/roadCrewList';
import { resetDams } from '@/store/damState';
import { damWork } from '@/sim/dams';
import { useRoadStore } from '@/store/roadStore';
import { useStatsStore } from '@/store/statsStore';
import { useEmblemStore, pushUnrest } from '@/store/emblemStore';
import { armCost } from '@/store/localDefence';
import { LOCAL } from '@/config/hardWar';
import { resetStrikes } from '@/store/strikeStore';
import { usePeopleStore } from '@/store/peopleStore';
import { resetCommand } from '@/store/command';
import { useOverseasStore } from '@/store/overseas';
import { useRefugeeStore } from '@/store/refugees';
import { useTimeline } from '@/store/timeline';
import { useTransition } from '@/store/transition';
import { useSecurity } from '@/store/security';
import { useObjectives } from '@/store/objectives';
import { useDilemmas } from '@/store/dilemmas';
import { useReputation } from '@/store/reputation';
import { resetPledges } from '@/store/pledges';
import { resetPretexts } from '@/store/pretexts';
import { resetRelief } from '@/store/relief';
import { resetBoosts } from '@/store/boosts';
import { resetAssaults } from '@/store/assault';
import { resetRecover } from '@/store/politicsStore';
import { useReign } from '@/store/reign';
import { useLegacy } from '@/store/legacy';
import { useRiverPorts } from '@/store/riverPorts';
import { useBuildingStore } from '@/store/buildings';
import { useResearchStore } from '@/store/research';
import { overflightBlocker, resetWarfare, roundsOf } from '@/store/warfare';
import { loadable } from '@/store/silos';
import { MISSILES, type MissileId } from '@/config/armsDictionary';
import { missileOf } from '@/sim/reach';
import { resetAiTreasury } from '@/store/aiTreasury';
import { resetWarLedger } from '@/store/warLedger';
import { resetWarLosses } from '@/store/warLosses';
import { resetAsks } from '@/store/peoplesTurn';
import { resetSeats } from '@/store/seats';
import { resetOutrage } from '@/store/outrage';
import { resetDisasters } from '@/store/disasterState';
import { resetCamps } from '@/store/campState';
import { helpingAt } from '@/sim/hazards';
import { resetRaze } from '@/store/raze';
import { resetPeoples } from '@/store/peoples';
import { resetCensus } from '@/store/census';
import { resetStatecraft } from '@/store/statecraft';
import { resetBaseSight } from '@/store/baseSight';
import { resetDeals } from '@/store/dealState';
import { asBooked, resetUsed } from '@/store/usedState';
import { resetWarFriends } from '@/store/warCold';
import { resetProxy } from '@/store/proxyState';
import { resetFlashpoints } from '@/store/flashState';
import { resetPleas } from '@/store/pleaState';
import { resetProducers } from '@/store/producers';
import { resetTradeState } from '@/store/tradeState';
import { resetAccount } from '@/store/accountState';
import { aiDrillMonth, beginDrill, drillCost, finishDrills, resetTraining } from '@/store/training';
import { oreOf, stepGain } from '@/sim/oreChannel';
import { legFuel, MARCH, needsFuel, pathFuel, type Way } from '@/sim/marchFuel';
import { jobKinds } from '@/sim/worksChannel';
import { priceEach, startWork, type Price } from '@/store/works';
import { resetStockpiles, bagShort, spendBag, touchStockpiles, bagText, payOrder, stockOf } from '@/store/stockpiles';
import { recipeOf } from '@/sim/stockpiles';
import { TURN_DAYS } from '@/config/stockpiles';
import { oilPace, oilRefusal, recruitRefusal } from '@/sim/stockChannel';
import { groundWhyNot } from '@/sim/buildings';
import { zoneById, zoneProvince } from '@/sim/zones';
import { INSTALLATION_KIND } from '@/config/buildings';
import { publishDamage, isKnockedOut, type Knocked } from '@/sim/damageChannel';
import { reachKm } from '@/sim/reach';
import { landOnDeck, withWings } from '@/store/carriers';
import { RADIUS_KM, MISSILE_RANGE_KM, AIR, type MissionKind, type StrikeTarget } from '@/config/air';
import { PACE, SUPPLY as SUPPLY_OF, ZONE_CAP } from '@/config/combatDictionary';
import { FORD } from '@/config/roads';
import { borderOf } from '@/sim/terrain';
import { reachBetween } from '@/sim/reaches';
import { pursuitLoss } from '@/sim/battle';
import { findRoute, legHours, roadTier, seasonLeg, distanceKm, type Route } from '@/sim/movement';
import { abroadBag, effectiveSpeed, refusal } from '@/sim/zoneMove';
import { isShutIn } from '@/sim/siegeChannel';
import { leaseAt, leaseRev, leasesAt } from '@/sim/leaseChannel';
import { orgPacts } from '@/sim/orgChannel';
import { BASES } from '@/config/overseas';
import { capitalProvinceOf } from '@/sim/territory';
import { plotCourse, legHoursAtSea, portCell, seaRoute, whyNoCourse } from '@/sim/naval';
import { courseFor } from '@/sim/seaways';
import { AT_SEA, HIRED } from '@/config/seaways';
import { asIfOpen, wallWhy } from '@/sim/walls';
import { aiPay } from '@/store/aiTreasury';
import { NAVAL, SAIL_KM_PER_DAY, GUN_SHIPS } from '@/config/naval';
import { SEA_WAR } from '@/config/combatDictionary';
import { seaLift } from '@/sim/seaFight';
import { inDefencePact, pairKey } from '@/sim/diplomacy';
import { provinceCoastal } from '@/sim/geography';
import { fullName } from '@/config/unitNames';
import { CLOCK, drives, earnedAwards, flies, genericName, unitName, domainOfType, takesGround, powerDomain, isActive, type Unit } from '@/sim/units';
import { stance } from '@/sim/diplomacy';
import { isSovereign } from '@/sim/sovereignty';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { statecraft } from '@/sim/statecraftChannel';
import { resetBonds } from '@/store/bonds';
import { useSimStore } from '@/store/simStore';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';
import { spendTreasury } from '@/engine/engineSingleton';
import { gameDate, money } from '@/lib/format';
import type { Severity } from '@/types';
import { BASE_CODE } from '@/config/developments';
import { stockToBuild } from '@/sim/developments';

interface UnitState {
  units: Unit[];
  installations: Installation[];
  /** Provinces held by someone other than their owner, in a war fought on
   *  the map (WAR_MODEL slice 3): province -> who holds it. */
  control: Record<number, string>;
  /** Infrastructure struck (slice 6, GDD 18.3): "pid:POWER" -> how much of
   *  it stands (1 whole), and until when it is knocked out. */
  /** `base`: a base's own health, which its owner has to pay to mend, by `mend` (store/baseHealth). */
  infra: Record<string, { health: number; until?: number; base?: true; mend?: number }>;
  /** Academies under construction: province -> gameHours done. */
  building: Record<number, number>;
  /** Districts being taken (slice 12a): province -> who is taking it and how
   *  far they have got, 0..1. The district changes hands at 1. */
  contest: Record<number, { by: string; p: number; /** When fire last fell on it (store/townHealth). */ at?: number }>;
  /** Obstacles laid in a district (slice 12a), 0..3 tiers (fractional while
   *  being cleared), and works under way: province -> { tier it will reach,
   *  gameHours done }. */
  mines: Record<number, number>;
  laying: Record<number, { tier: number; until: number }>;
  /** Districts whose depots a raid has hit (slice 12c): province -> gameHours
   *  until which supply in and beside it is cut. */
  disrupted: Record<number, number>;
  /** Local defence the owner has armed (P-016): province -> 1 militia, 2 defence force. */
  armed: Record<number, 1 | 2>;
  /** Works built on a district by a nation with no modelled treasury (the AI):
   *  extra fortification tiers (slice 12d). The player builds through the
   *  economy's own slots. */
  works: Record<number, number>;
  rev: number;
  /** How many units of its kind an installation can hold (or, for an
   *  academy, train at once) — its seeded level plus any airfield or port
   *  tiers built there. */
  capacity: (inst: Installation) => number;
  /** How many it holds (or is training) now. */
  /** Places taken; of an air base those of its squadrons, or of its batteries. */
  occupancy: (inst: Installation, of?: BasePlaces) => number;
  /** What raising one more unit of `type` costs us. */
  raiseCost: (type: UnitType, model?: string) => number;
  /** Raise a unit of `type` at our installation in `province`. */
  /** `model` = a catalogue code of that type (config/models); absent = the plain one. */
  raise: (type: UnitType, province: number, model?: string) => { ok: boolean; reason?: string };
  /** Move a squadron or ship to another of our bases with room for it. */
  rebase: (id: string, province: number, asAI?: boolean) => { ok: boolean; reason?: string; days?: number };
  /** Name one of our naval bases as a ship's home port. */
  setHome: (id: string, province: number) => { ok: boolean; reason?: string };
  /** Found (or enlarge) a military academy in one of our provinces. */
  buildAcademy: (province: number, zone?: number) => { ok: boolean; reason?: string };
  /** Start an army base, air base or naval base here; priced as the matching development. */
  buildBase: (province: number, kind: InstallationKind, zone?: number) => { ok: boolean; reason?: string };
  /** The zone each base under construction will stand on. */
  baseAt: Record<number, number>;
  baseCost: (province: number, kind: InstallationKind) => number;
  /** What each province under `building` is getting; absent = an army base. */
  makes: Record<number, InstallationKind>;
  academyCost: (province: number) => number;
  /** The route a brigade would take to `dest`, or why it cannot. */
  routeTo: (id: string, dest: number) => { route?: Route; reason?: string };
  /** March a brigade to `dest`. */
  /** `zone`: the zone of `dest` to end on. */
  /** Ours set out at once: `days` is what is left of the way (0: it is there), `met`: it is on the enemy and fights at the end of the turn. */
  move: (id: string, dest: number, zone?: number) => { ok: boolean; reason?: string; days?: number; met?: boolean };
  /** Stop where it stands (at the province it is in, or the next one). */
  halt: (id: string) => void;
  /** Set a brigade's stance (slice 12a). A brigade told to dig in will not march
   *  until the order is lifted. */
  setPosture: (id: string, posture: Posture) => { ok: boolean; reason?: string };
  /** Lay the next tier of obstacles in a district we hold (slice 12a): priced
   *  by its size, done in days, by a brigade standing there. */
  layMines: (province: number, nation?: string) => { ok: boolean; reason?: string; cost?: number };
  /** Send a brigade on a raid (slice 12c): it hits the depots, guns and air
   *  defence of an enemy district and comes home. `asAI`: any nation's. */
  raid: (id: string, target: number, asAI?: boolean) => { ok: boolean; reason?: string; days?: number };
  /** Give an artillery brigade a standing fire mission on a neighbouring
   *  district; `standDown` calls it off. */
  fire: (id: string, target: number, asAI?: boolean) => { ok: boolean; reason?: string };
  standDown: (id: string) => void;
  /** Put a province's grid, rail, port or runway out for `days` (cyber, store/warfare). */
  knockOut: (pid: number, what: 'POWER' | 'RAIL' | 'PORT' | 'RUNWAY', days: number) => void;
  /** The same march order, for any nation's brigade — what an AI commander
   *  uses (landWar). */
  order: (id: string, dest: number) => boolean;
  /** Give a squadron a standing mission (slice 5), or say why not. Any
   *  nation's — the player's through the UI, the AI's through airWar. */
  fly: (id: string, mission: MissionKind, target: number, strike?: StrikeTarget) => { ok: boolean; reason?: string };
  /** Load a launcher with a type of missile (store/silos `loadable`). */
  load: (id: string, missile: MissileId) => { ok: boolean; reason?: string };
  /** Call a squadron's mission off. */
  ground: (id: string) => void;
  /** Put a ship to sea for `dest` — a sea cell, or one of our ports with a
   *  naval base (slice 7c). */
  sail: (id: string, dest: number) => { ok: boolean; reason?: string; days?: number; met?: boolean };
  /** Carry a brigade by sea to land on an enemy coast (slice 7d). */
  land: (id: string, dest: number, /** Only ask: nothing is ordered or paid. */ ask?: boolean) => { ok: boolean; reason?: string; days?: number; /** What the hired ships cost. */ cost?: number };
  /** Drop an airborne brigade by parachute, from an air base of ours. */
  drop: (id: string, dest: number, ask?: boolean) => { ok: boolean; reason?: string; days?: number };
  /** Raise `nation`'s order of battle if it has none on the map. */
  ensureOrbat: (nation: string) => void;
  rename: (id: string, name: string) => { ok: boolean; reason?: string };
  /** Another of its country's names for it (config/unitNames), in place of the one it has. */
  retitle: (id: string, title: string) => void;
  /** Arm or organise a district's own people (militia, then a defence force): costs money and unrest. */
  armLocal: (province: number, tier: 1 | 2) => { ok: boolean; reason?: string; cost?: number };
  /** Unit insignia (units change theirs freely; no vote, no unrest). */
  setInsignia: (id: string, insigniaId: string | undefined) => { ok: boolean; reason?: string };
  /** Stand a land unit on a zone of the province it is in (P-042); null = off any zone. */
  placeOnZone: (id: string, zone: number | null) => { ok: boolean; reason?: string };
  /** Confer an award the unit's record has earned. */
  confer: (id: string, award: AwardId) => { ok: boolean; reason?: string };
  /** Who would exercise with us: partners on good enough terms. */
  exercisePartners: (id?: string) => string[];
  /** Send a unit on an exercise, alone or with `partner`'s forces. */
  exercise: (id: string, partner?: string, skill?: Skill) => { ok: boolean; reason?: string };
  /** What an exercise would cost this unit. */
  exerciseCost: (id: string) => number;
  tickUnits: (gameHours: number) => void;
  reset: () => void;
}

const DAY = 24;
const now = () => useSimStore.getState().gameHours;
const nationName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;

function notify(severity: Severity, headline: string, detail?: string, quiet?: boolean, sign?: string) {
  useNotificationStore.getState().push({
    quiet,
    id: crypto.randomUUID(),
    gameDate: gameDate(now()),
    category: 'MILITARY', kind: 'forces',
    severity,
    headline,
    detail,
    ...(sign ? { sign } : {}),
  });
}

/** A partner trains with our forces if it regards us as friendly or better
 *  (config/diplomacy STANCE_BANDS) — the same bar an arms seller holds for
 *  its most sensitive kit (config/arms). */
const PARTNER_STANCES = new Set(['FRIENDLY', 'ALLY']);

let lastDay = -1;
/** Is any raid or fire mission standing (slice 12c)? Conservative on load; the
 *  daily operations pass clears it when none is, so a quiet day costs nothing. */
let opsFlag = true;
export const opsPending = (): boolean => opsFlag;
export const setOpsPending = (v: boolean) => {
  opsFlag = v;
};

/** Where `nation`'s brigades may march in peacetime: its own provinces and
 *  those of states bound to it (a defence pact or an alliance). Into anyone
 *  else's is an act of war (slice 3). */
/** How fast `nation`'s defence industry is working today, as a divisor of
 *  a unit's time and price (GDD 14.1, floored at config/industry). */
export const defenceRate = (nation: string) => Math.max(INDUSTRY.defenceFloor, outputOf(nation, 'DEFENCE'));

/** Who holds a province: its occupier in a map-fought war, else its owner. */
export function controllerOf(pid: number): string {
  return useUnitStore.getState().control[pid] ?? useWorldStore.getState().provinces.get(pid)?.nationId ?? '';
}

/** The bases of a kind `nation` can use: any standing on ground it holds, its own or captured, and those it leases while the host still holds the ground (S7b). */
export const usableBases = (nation: string, kind: InstallationKind): Installation[] => { const s = useUnitStore.getState().installations, own = s.filter((i) => i.kind === kind && usable(i, nation)), more = kind === 'AIR_BASE' ? airports().filter((i) => usable(i, nation)) : []; return more.length ? own.concat(more) : own; };
const usable = (i: Installation, nation: string): boolean => { const by = controllerOf(i.province); return i.lease ? i.nation === nation && by === i.lease : by === nation || leaveOf(by, nation, i.kind) !== undefined; };
/** The country whose base it is, when an ally only lends us places there. */
export const hostOf = (i: Installation, nation: string): string | undefined => { const by = i.lease ?? controllerOf(i.province); return by === nation ? undefined : by; };
/** The base of a kind the country itself has in a province (never a foreign one standing beside it). */
const homeBase = (list: readonly Installation[], pid: number, kind: InstallationKind): Installation | undefined => list.find((i) => i.province === pid && i.kind === kind && !i.lease);
/** Who stands in each place, and who is on the way to it, in the order of the list. Kept until a unit changes: a base is asked for its free places thousands of times a day. */
interface Places { of: unknown; here: Map<number, Unit[]>; coming: Map<number, Unit[]> }
let places: Places = { of: null, here: new Map(), coming: new Map() };
function placesOf(units: readonly Unit[]): Places {
  if (places.of === units) return places;
  const here = new Map<number, Unit[]>(), coming = new Map<number, Unit[]>(), put = (m: Map<number, Unit[]>, pid: number, u: Unit) => { const l = m.get(pid); if (l) l.push(u); else m.set(pid, [u]); };
  for (const u of units) {
    put(here, u.location, u);
    const o = u.order, to = !o ? undefined : o.kind === 'TRANSFER' || o.kind === 'LANDING' ? o.dest : o.kind === 'SAIL' || o.kind === 'MOVE' ? o.path[o.path.length - 1] : undefined;
    if (to !== undefined && to !== u.location) put(coming, to, u);
  }
  return (places = { of: units, here, coming });
}
const NOBODY: readonly Unit[] = [];
let armies: { of: unknown; by: Map<string, Unit[]> } = { of: null, by: new Map() };
/** Every unit of one country, in the order of the list. */
export function unitsOf(nation: string): readonly Unit[] {
  const { units } = useUnitStore.getState();
  if (armies.of !== units) { const by = new Map<string, Unit[]>(); for (const u of units) { const l = by.get(u.nation); if (l) l.push(u); else by.set(u.nation, [u]); } armies = { of: units, by }; }
  return armies.by.get(nation) ?? NOBODY;
}
/** Every unit whose place is this one, in the order of the list. */
export const unitsIn = (pid: number): readonly Unit[] => placesOf(useUnitStore.getState().units).here.get(pid) ?? NOBODY;
/** Units on their way to this base: their berths are taken. */
const inbound = (units: readonly Unit[], inst: Installation, nation: string): number => {
  const dom = inst.kind === 'AIR_BASE' ? 'air' : inst.kind === 'NAVAL_YARD' ? 'naval' : 'land';
  return (placesOf(units).coming.get(inst.province) ?? NOBODY).filter((x) => (dom === 'air' ? flies(x.type) : domainOfType(x.type) === dom) && (x.nation === nation || (!inst.lease && leaveOf(controllerOf(inst.province), x.nation, inst.kind) !== undefined))).length;
};
/** Places left at a base for `nation`, those on the way counted in. */
export const berthsFree = (inst: Installation, nation: string): number => { const s = useUnitStore.getState(); return s.capacity(inst) - s.occupancy(inst) - inbound(s.units, inst, nation); };
/** Brigades at a leased army base are counted in places; at home only the ground limits them. */
const garrisonFull = (nation: string, pid: number): boolean => { const l = leaseAt(pid, nation, 'ACADEMY'), i = l && usableBases(nation, 'ACADEMY').find((x) => x.province === pid); return !!i && berthsFree(i, nation) <= 0; };

/** How far a unit moves in one hop when it changes base: aircraft on their own wings, batteries and drones in transport aircraft. */
const hopKm = (u: Unit): number => (RADIUS_KM[u.type] !== undefined && !u.type.startsWith('DRONE') ? RADIUS_KM[u.type]! * REBASE.ferry * rangeFactor(u) : AIRLIFT_KM);
export interface Move { province: number; name: string; /** The country it stands in, when that is not ours. */ host?: string; free: number; places: number; days?: number; reason?: string }
/** The hops to every air base of ours this unit could reach, over open skies: fewest first. */
export function hopsFrom(u: Unit): Map<number, number> {
  const all = usableBases(u.nation, 'AIR_BASE').map((i) => i.province), out = new Map<number, number>([[u.location, 0]]), km = hopKm(u);
  for (let edge = [u.location], n = 1; edge.length; n++) {
    const next: number[] = [];
    for (const from of edge) for (const to of all) if (!out.has(to) && distanceKm(from, to) <= km && !overflightBlocker(u.nation, from, to)) { out.set(to, n); next.push(to); }
    edge = next;
  }
  return out;
}
const hopDays = (hops: number) => REBASE.pack + REBASE.hop * hops;
/** Every base of its kind this unit could be sent to, and why not where it cannot (S7b: deploy to base). Changes nothing. */
export function movesFor(id: string): Move[] {
  const s = useUnitStore.getState(), u = s.units.find((x) => x.id === id);
  if (!u) return [];
  const dom = domainOfType(u.type), kind = RAISED_AT[dom], hops = drives(u.type) || dom === 'naval' ? null : hopsFrom(u);
  return usableBases(u.nation, kind).filter((i) => i.province !== u.location).map((i): Move => {
    const free = berthsFree(i, u.nation), base = { province: i.province, name: useWorldStore.getState().provinces.get(i.province)?.name ?? '', host: hostOf(i, u.nation), free, places: s.capacity(i) };
    const plan = planMove(u, i, hops);
    return 'reason' in plan ? { ...base, reason: plan.reason } : { ...base, days: plan.days };
  }).sort((a, b) => Number(!!a.reason) - Number(!!b.reason) || (a.days ?? 0) - (b.days ?? 0) || a.name.localeCompare(b.name));
}
/** The base with a free place a squadron gets to soonest, and in how many days: what `movesFor` puts first, without asking about all the others. */
export function soonestBase(u: Unit): { province: number; days: number } | null {
  if (u.order) return null;
  const hops = hopsFrom(u), name = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
  const near = usableBases(u.nation, 'AIR_BASE').filter((i) => i.province !== u.location && hops.has(i.province)).sort((a, b) => hops.get(a.province)! - hops.get(b.province)! || name(a.province).localeCompare(name(b.province)));
  const to = near.find((i) => berthsFree(i, u.nation) > 0);
  return to ? { province: to.province, days: hopDays(hops.get(to.province)!) } : null;
}
/** Can it go, how long, or why not. */
function planMove(u: Unit, i: Installation, hops: ReadonlyMap<number, number> | null): { days: number } | { reason: string } {
  const s = useUnitStore.getState(), dom = domainOfType(u.type), places = s.capacity(i);
  if (u.order) return { reason: 'Already under orders' };
  if ((i.lease || dom === 'naval' || flies(u.type)) && berthsFree(i, u.nation) <= 0) return { reason: `No free berth: ${places === 1 ? 'its one place is' : `all ${places} places are`} taken` };
  if (drives(u.type)) {
    const r = s.routeTo(u.id, i.province);
    if (r.route) return { days: r.route.hours / 24 };
    const ship = shipping(u, i.province);
    return 'reason' in ship ? { reason: portCell(i.province) === null ? r.reason ?? ship.reason : ship.reason } : { days: ship.hours / 24 };
  }
  if (dom === 'naval') { const c = plotCourse(u, i.province); return c ? { days: c.hours / 24 } : { reason: whyNoCourse(u, i.province) }; }
  const n = (hops ?? hopsFrom(u)).get(i.province);
  if (n !== undefined) return { days: hopDays(n) };
  const shut = distanceKm(u.location, i.province) <= hopKm(u) ? overflightBlocker(u.nation, u.location, i.province) : null;
  return { reason: shut ? `${nationName(shut)} will not let us fly over it` : 'Out of range, even landing at our own bases on the way. A base in between would bring it within reach.' };
}
/** Places left for one country's ships in a stretch of sea, those on their way there counted. */
export const seaRoom = (units: readonly Unit[], nation: string, cell: number, but?: string): number => AT_SEA.room - units.filter((x) => x.nation === nation && x.id !== but && domainOfType(x.type) === 'naval'
  && (x.order?.kind === 'SAIL' ? x.order.path[x.order.path.length - 1] === cell : x.location === cell)).length;
/** What hired merchant ships cost for one brigade, by the length of the way. */
export const hireCost = (km: number): number => HIRED.perBrigade + HIRED.perThousandKm * (km / 1000);
const hire = (nation: string, cost: number): string | null => {
  if (nation === playerActor()) { spendTreasury(cost, 'units'); return null; }
  return aiPay(nation, cost) ? null : 'We cannot pay for the ships';
};
/** The crossing for a brigade bound for ground that takes it in: a partner's port, our own land over the sea, or a base we lease. */
function shipping(u: Unit, dest: number): { hours: number; cost: number } | { reason: string } {
  const fromCell = portCell(u.location), toCell = portCell(dest), units = useUnitStore.getState().units;
  if (controllerOf(u.location) !== u.nation && !leaseAt(u.location, u.nation)) return { reason: 'It must embark from ground we hold' };
  if (fromCell === null) return { reason: 'It is inland: march it to the coast' };
  if (toCell === null) return { reason: 'That base is inland, and no road of ours leads there' };
  const lift = liftOf(units, u.nation);
  if (units.filter((x) => x.nation === u.nation && x.order?.kind === 'LANDING' && !x.order.air).length >= lift) return { reason: `Our shipping is all at sea: it carries ${lift} brigades at once. Each amphibious ship carries ${SEA_WAR.convoy.perShip} more.` };
  if (stackFull(units, u.nation, dest, u.id)) return { reason: NO_ROOM };
  if (!seaOpen(units, toCell, u.nation)) return { reason: 'The enemy holds the sea off that port' };
  const route = seaRoute(fromCell, toCell, courseFor(u.nation));
  if (!route) return { reason: 'No way there by sea: ice, or a strait or canal that is shut to us, lies between' };
  const km = distanceKm(u.location, fromCell) + route.km + distanceKm(toCell, dest);
  return { hours: (km / ((SAIL_KM_PER_DAY.FRIGATE ?? 600) * HIRED.speed)) * 24, cost: hireCost(km) };
}
/** The base a unit stood at is no longer ours to use (a lease ended): ships put to sea, aircraft make for the nearest base of ours in reach, with room if there is
 *  one, brigades are shipped home. `war`: brigades stay and fight, and aircraft that can reach nothing are lost. Null: it is lost. */
export function leaveBase(u: Unit, war: boolean): Unit | null {
  const dom = domainOfType(u.type), at = now();
  if (dom === 'naval') { const sea = portCell(u.location); return sea === null ? u : { ...u, location: sea, order: u.order?.kind === 'SAIL' ? u.order : undefined }; }
  if (dom === 'land') {
    if (war || marchable(u.nation)(u.location)) return u;
    const home = capitalProvinceOf(u.nation);
    return home === null ? u : { ...u, zone: undefined, order: { kind: 'TRANSFER', dest: home, until: at + TURN_DAYS * DAY, must: true } };
  }
  const hops = hopsFrom(u), bases = usableBases(u.nation, 'AIR_BASE').filter((i) => i.province !== u.location), room = (i: Installation) => berthsFree(i, u.nation) > 0;
  const near = (list: Installation[]) => list.sort((a, b) => (hops.get(a.province) ?? 99) - (hops.get(b.province) ?? 99) || distanceKm(u.location, a.province) - distanceKm(u.location, b.province) || a.province - b.province)[0];
  const reach = bases.filter((i) => hops.has(i.province)), to = near(reach.filter(room)) ?? near(reach) ?? (war ? undefined : near(bases));
  if (!to) return war ? null : u;
  return { ...u, order: { kind: 'TRANSFER', dest: to.province, until: at + hopDays(hops.get(to.province) ?? 3) * DAY, must: true } };
}

/** Do `a` and `b` share a land border? Cached until the map's owners change. */
const borderCache = new Map<string, boolean>();
let borderRev = -1, borderCount = -1;
/** Every nation `n` shares a land border with, in one walk of its provinces, kept until the map's owners change (S0: the monthly
 *  passes asked this of every pair of powers, 100x110 string-keyed lookups a nation). */
const neighbourCache = new Map<string, { rev: string; set: ReadonlySet<string> }>();
export function borderingNations(n: string): ReadonlySet<string> {
  const w = useWorldStore.getState();
  const rev = `${w.provinceCount}:${w.sovereigntyRev}`;
  const hit = neighbourCache.get(n);
  if (hit?.rev === rev) return hit.set;
  const set = new Set<string>();
  for (const pid of provincesOf(n)) for (const nb of neighbours(pid)) { const o = w.provinces.get(nb)?.nationId; if (o && o !== n) set.add(o); }
  neighbourCache.set(n, { rev, set });
  return set;
}

export function landBorder(a: string, b: string): boolean {
  if (a === b) return false;
  const w = useWorldStore.getState();
  if (w.sovereigntyRev !== borderRev || w.provinceCount !== borderCount) { borderCache.clear(); borderRev = w.sovereigntyRev; borderCount = w.provinceCount; }
  const k = pairKey(a, b);
  const hit = borderCache.get(k);
  if (hit !== undefined) return hit;
  const [x, y] = provincesOf(a).length <= provincesOf(b).length ? [a, b] : [b, a];
  let v = false;
  for (const pid of provincesOf(x)) {
    for (const nb of neighbours(pid)) {
      if (w.provinces.get(nb)?.nationId === y) {
        v = true;
        break;
      }
    }
    if (v) break;
  }
  borderCache.set(k, v);
  return v;
}

/** Does `nation` have a coast — somewhere a ship can load or unload? Cached
 *  until the map's owners change. */
const coastCache = new Map<string, { rev: string; v: boolean }>();
export function hasCoast(nation: string): boolean {
  const w = useWorldStore.getState();
  const rev = `${w.provinceCount}:${w.sovereigntyRev}`;
  const hit = coastCache.get(nation);
  if (hit?.rev === rev) return hit.v;
  const v = provincesOf(nation).some((pid) => portCell(pid) !== null);
  coastCache.set(nation, { rev, v });
  return v;
}

/** Who fights a war ON THE MAP (slice 8c): its two principals, and every
 *  co-belligerent whose army can reach the theatre — by land, sharing a
 *  border with either principal, or by sea (sealift): a coast of its own to
 *  sail from and its partner's to sail into. A landlocked ally from across
 *  the world still adds its strength, its exhaustion and its sanctions
 *  (sim/coalition); it puts no brigades on this map. */
export function mapSides(w: Pick<War, 'attacker' | 'defender' | 'attackerAllies' | 'defenderAllies'>): { attackers: string[]; defenders: string[] } {
  const reach = (id: string, partner: string) => landBorder(id, w.attacker) || landBorder(id, w.defender) || (hasCoast(id) && hasCoast(partner));
  return {
    attackers: [w.attacker, ...w.attackerAllies.filter((id) => id !== w.defender && reach(id, w.attacker))],
    defenders: [w.defender, ...w.defenderAllies.filter((id) => id !== w.attacker && reach(id, w.defender))],
  };
}

/** Enemies and friends on the map, rebuilt when the wars change. */
let warIndex: { wars: unknown; rev: string; enemies: Map<string, Set<string>>; friends: Map<string, Set<string>> } | null = null;
function index() {
  const wars = useDiplomacyStore.getState().wars;
  const w = useWorldStore.getState();
  const rev = `${w.provinceCount}:${w.sovereigntyRev}`;
  if (warIndex && warIndex.wars === wars && warIndex.rev === rev) return warIndex;
  const enemies = new Map<string, Set<string>>();
  const friends = new Map<string, Set<string>>();
  const add = (m: Map<string, Set<string>>, a: string, b: string) => {
    if (a === b) return;
    let s = m.get(a);
    if (!s) m.set(a, (s = new Set()));
    s.add(b);
  };
  for (const war of Object.values(wars)) {
    const { attackers, defenders } = mapSides(war);
    for (const a of attackers) {
      for (const d of defenders) {
        add(enemies, a, d);
        add(enemies, d, a);
      }
      for (const a2 of attackers) add(friends, a, a2);
    }
    for (const d of defenders) for (const d2 of defenders) add(friends, d, d2);
  }
  warIndex = { wars, rev, enemies, friends };
  return warIndex;
}

/** Are `a` and `b` on opposite sides of a war fought ON THE MAP — as its
 *  principals or as co-belligerents who can reach it (slice 8c)? */
export function mapEnemies(a: string, b: string): boolean {
  return a !== b && !!index().enemies.get(a)?.has(b);
}

/** Is a ceasefire holding in this war: talks past the first contact, or a treaty waiting to be ratified? */
export const talksHold = (pk: string): boolean => { const t = useDiplomacyStore.getState().peace[pk]; return !!t && t.stage !== 'CONTACT'; };
let quietIndex: { wars: unknown; peace: unknown; rev: string; pairs: Set<string> } | null = null;
/** Enemies whose guns are silent: every war they face each other in is under a ceasefire (GDD 28.4: "mechanically enforced"). Nobody shells, bombs, storms
 *  or takes ground until it is signed or somebody walks out (playtest 2026-12-24: the fighting went on after the treaty was signed). */
export function gunsQuiet(a: string, b: string): boolean {
  const { wars, peace } = useDiplomacyStore.getState(), rev = index().rev;
  if (!quietIndex || quietIndex.wars !== wars || quietIndex.peace !== peace || quietIndex.rev !== rev) {
    const pairs = new Set<string>(), loud = new Set<string>();
    if (Object.keys(wars).some(talksHold)) for (const [pk, w] of Object.entries(wars)) {
      const { attackers, defenders } = mapSides(w), into = talksHold(pk) ? pairs : loud;
      for (const x of attackers) for (const y of defenders) into.add(x < y ? `${x}|${y}` : `${y}|${x}`);
    }
    for (const k of loud) pairs.delete(k);
    quietIndex = { wars, peace, rev, pairs };
  }
  return quietIndex.pairs.size > 0 && quietIndex.pairs.has(a < b ? `${a}|${b}` : `${b}|${a}`);
}
/** What an attack order answers while a ceasefire holds. */
export const QUIET = 'A ceasefire holds: walk out of the talks to fight on';

/** Are `a` and `b` on the same side of a war on the map? */
/** Is it in a war fought on the map? */
export const onTheMap = (nation: string): boolean => index().enemies.has(nation);
export function coBelligerents(a: string, b: string): boolean {
  return a !== b && !!index().friends.get(a)?.has(b);
}

/** Whose war it is when `by` takes ground from `against`: the country that declared it or was declared on, never one that only helps (docs/SPEC_REALISM.md 15.5). */
export function warOwnerOf(by: string, against: string): string {
  let best: string | null = null, since = Infinity;
  for (const w of Object.values(useDiplomacyStore.getState().wars)) {
    if (by === w.attacker ? against === w.defender : by === w.defender && against === w.attacker) return by;
    const { attackers, defenders } = mapSides(w), own = attackers.includes(by) && defenders.includes(against) ? w.attacker : defenders.includes(by) && attackers.includes(against) ? w.defender : null;
    if (own && (w.since < since || (w.since === since && best !== null && own < best))) { best = own; since = w.since; }
  }
  return best ?? by;
}
/** Who gets ground of `owner` that `by` takes from `against`: its owner when he is on our side, else whoever's war it is. */
export const takesFor = (owner: string, by: string, against: string): string => (owner === by || coBelligerents(owner, by) ? owner : warOwnerOf(by, against));

/** Brigades `nation` can have at sea at once: pressed shipping, and its amphibious ships (sim/seaFight). */
/** Brigades its own landing ships carry against a beach at once. */
export const beachLift = (units: readonly Unit[], nation: string): number => liftOf(units, nation) - SEA_WAR.convoy.pressed;
export const liftOf = (units: readonly Unit[], nation: string): number => seaLift(units.filter((x) => x.nation === nation && x.type === 'AMPHIBIOUS' && isActive(x)));

/** Is the sea cell `cell` open to `nation`'s shipping — not held by its
 *  enemies' surface warships with none of its own side's there (the rule a
 *  blockade shuts a port by)? */
export function seaOpen(units: readonly Unit[], cell: number, nation: string): boolean {
  let foe = false;
  for (const x of units) {
    if (x.location !== cell || domainOfType(x.type) !== 'naval' || x.type === 'SUBMARINE' || x.strength < NAVAL.damagedAt) continue;
    if (x.nation === nation || coBelligerents(x.nation, nation)) return true;
    if (mapEnemies(x.nation, nation)) foe = true;
  }
  return !foe;
}

/** Where `nation`'s brigades may march: ground it holds, ground held by
 *  states bound to it (a defence pact or an alliance), and — at war — ground
 *  its enemy holds, which is how ground is taken. */
/** Routes that cannot exist, remembered until what decides them changes. A
 *  covering force asks for the same impossible march every day (a province
 *  across a neutral state), and each ask is a search of everything the nation
 *  may cross: measured, that was 98% of a campaign's routing. Whether a march
 *  is possible is a pure function of who holds what and who may cross whose
 *  ground, so the memo is exact — it only skips searches that would fail. */
const routed = { day: -1, n: 0 };
/** Ways the others found today: brigades of one kind at one place ask for the same way to the same place, and the ground has not changed hands since. */
const ways = { day: -1, found: new Map<string, Route | null>() };
function sameWay(key: string, day: number, search: () => Route | null): Route | null {
  if (ways.day !== day) { ways.day = day; ways.found.clear(); }
  const hit = ways.found.get(key); if (hit !== undefined) return hit;
  const r = search(); ways.found.set(key, r); return r;
}
const noRoute = new Map<string, Set<number>[]>();
/** Destinations a search gave up on (hit its node cap without proving there is
 *  no way): asked again for the same nation and destination within the same
 *  epoch, it would give up the same way after the same 80,000 nodes. One such
 *  failure per (nation, destination) per epoch is plenty — measured, six a day
 *  from the allies' reinforcement was 10 s of a game-day (slice 12 soak). */
const cappedOut = new Set<string>();
let noRouteEpoch: unknown[] = [];
/** Who fights whom, and whose treaties let soldiers through, as words. The records themselves are new objects every day of a war (weariness, fronts):
 *  kept by those, the memory of no way through was wiped daily, and every search that finds nothing was made again each day of a big war. */
let said: { wars: unknown; treaties: unknown; wars2: string; passage: string } = { wars: null, treaties: null, wars2: '', passage: '' };
function crossings(): string[] {
  const { wars, treaties } = useDiplomacyStore.getState();
  if (said.wars !== wars) said = { ...said, wars, wars2: Object.values(wars).map((w) => `${w.attacker}>${w.defender}:${w.attackerAllies.join()}/${w.defenderAllies.join()}`).join(';') };
  if (said.treaties !== treaties) said = { ...said, treaties, passage: Object.entries(treaties).filter(([, l]) => givesPassage(l)).map(([k]) => k).sort().join() };
  return [said.wars2, said.passage];
}
/** Is it known already that no way leads there? */
export function routeImpossible(nation: string, from: number, dest: number): boolean {
  const w = useWorldStore.getState();
  const epoch = [useUnitStore.getState().control, ...crossings(), w.provinceCount, w.sovereigntyRev, leaseRev(), orgPacts(), statecraft().demilNow()];
  if (epoch.some((x, i) => x !== noRouteEpoch[i])) {
    noRoute.clear();
    cappedOut.clear();
    ways.found.clear();
    noRouteEpoch = epoch;
  }
  if (cappedOut.has(`${nation}>${dest}`)) return true;
  // A search that ran dry explored everything its brigade can reach; another
  // brigade standing in that region cannot reach what it could not either.
  return noRoute.get(nation)?.some((region) => region.has(from) && !region.has(dest)) ?? false;
}
const rememberImpossible = (nation: string, region: Set<number>) => {
  const list = noRoute.get(nation) ?? [];
  if (list.length > 200) list.length = 0;
  list.push(region);
  noRoute.set(nation, list);
};
/** For the checks: what is remembered as impossible, and whether a search made now finds a way after all. */
export const routesHeld = (): { nation: string; region: ReadonlySet<number> }[] => { routeImpossible('', 0, 0); return [...noRoute].flatMap(([nation, l]) => l.map((region) => ({ nation, region }))); };
export const wayNow = (nation: string, type: UnitType, from: number, dest: number): boolean => !!findRoute(type, from, dest, marchable(nation), builtRoads(nation));
export const resetRouteMemo = () => {
  routed.day = -1;
  noRoute.clear();
  cappedOut.clear();
  ways.found.clear();
  noRouteEpoch = [];
};

/** May this country's forces enter a province in peace or war: its own, a partner's that gives passage, an enemy's? For rivers too (store/ways). */
export const mayPass = (nation: string): ((pid: number) => boolean) => marchable(nation);
function marchable(nation: string): (pid: number) => boolean {
  const d = useDiplomacyStore.getState();
  const ok = new Map<string, boolean>();
  return (pid) => {
    if (statecraft().demilitarised(pid, nation)) return false; // a treaty keeps our troops out of it (S7)
    const holder = controllerOf(pid);
    if (!holder) return false;
    if (holder === nation || leaseAt(pid, nation, 'ACADEMY')) return true; // (a base we lease is open to us whatever the host lets by elsewhere)
    let v = ok.get(holder);
    if (v === undefined) {
      v = ((inDefencePact(nation, holder) || givesPassage(d.pairMods(nation, holder).treaties)) && coldOf(holder, nation) < COLD.passage) || mapEnemies(nation, holder) || coBelligerents(nation, holder);
      ok.set(holder, v);
    }
    return v;
  };
}

/** The road tiers the player has built, for its own marches. */
/** Why nothing more can go to a province. */
/** Where it may go by road: a battery only over ground no enemy holds. */
const mayDrive = (u: Unit): ((pid: number) => boolean) => { const may = marchable(u.nation); return domainOfType(u.type) === 'missile' ? (pid) => may(pid) && !mapEnemies(controllerOf(pid), u.nation) : may; };
const NO_ROOM = `No room: a zone holds ${ZONE_CAP} units, and every zone there is taken`;
/** A brigade's pace on the march: its model, the fuel there is, and slower below half strength or with no supply (spec 16). */
export const marchPace = (u: Unit): number => effectiveSpeed(1, u.strength, (u.cutDays ?? 0) === 0) * paceOf(u) * oilPace(u.nation);
/* -- our own marches are made on our turn, the moment they are ordered: each unit has a week of marching to spend, and a longer way goes on when the next turn begins -- */
const WEEK = 168;
const turnOf = (h: number): number => Math.floor(h / WEEK + 1e-6);
/** The hours of marching a unit still has in this turn. */
/** A hair over the turn: whoever comes to a river with a whole turn left is across when the next one begins, never at once. */
const FORD_HOURS = WEEK + 0.01;
export const marchLeft = (u: Unit, at = now()): number => (u.moved?.w === turnOf(at) ? u.moved.left : WEEK);
const ourSide = (nation: string, pid: number): boolean => { const h = controllerOf(pid); return h === nation || coBelligerents(h, nation); };
/** Engineers of this country stand there: they bridge the rivers around it, clear and lay mines, dig and mend (config/unitJobs). */
let sappers: { of: readonly Unit[]; at: Set<string> } | null = null;
export function engineersAt(nation: string, pid: number): boolean {
  const { units } = useUnitStore.getState();
  if (sappers?.of !== units) sappers = { of: units, at: new Set(units.filter((u) => jobOf(u)?.engineers && u.strength > 0.2 && isActive(u)).map((u) => `${u.nation}|${u.location}`)) };
  return sappers.at.has(`${nation}|${pid}`);
}
/** A river on the way with no bridge over it takes a whole turn to cross (docs/SPEC_DOMINATION.md 3.3). A road laid over it is a bridge; inside our own land the country roads have theirs, but before an enemy's every small bridge is blown. */
export function fordAhead(u: Unit, a: number, b: number, roads = builtRoads(u.nation)): boolean {
  if (FORD.quick.includes(u.type) || jobOf(u)?.fords || linkTier(a, b) > 0 || engineersAt(u.nation, a) || engineersAt(u.nation, b)) return false;
  const river = borderOf(a, b).river; if (river !== 'river' && river !== 'great' && !reachBetween(a, b)) return false;
  return !(ourSide(u.nation, a) && ourSide(u.nation, b) && Math.min(roadTier(a, roads), roadTier(b, roads)) >= FORD.bridgedAt);
}
/** The hours after which a unit on its way into a province meets the enemy there: at the border, but behind a river only once it is over. */
const untilMet = (u: Unit, a: number, b: number, leg: number): number => (fordAhead(u, a, b) ? leg : Math.min(leg, CONTACT_HOURS));
/** The hours one stage takes this unit: its pace, the season, and twice as quick over ground of our own side, where it goes by road and rail. (On the enemy's land no trains run for us: his railway is a highway to us.) */
export const stageHours = (u: Unit, a: number, b: number, at: number, roads = builtRoads(u.nation)): number => Math.max(fordAhead(u, a, b, roads) ? FORD_HOURS : 0, (legHours(u.type, a, b, roads, u.model) * seasonLeg(b, at, !!jobOf(u)?.climbs)) / marchPace(u) / (ourSide(u.nation, a) && ourSide(u.nation, b) ? PACE.home : linkTier(a, b) === 3 ? (1 + LINKS[3].speed) / (1 + LINKS[2].speed) : 1));
/** The hours a whole way takes it: its own pace, the season and the roads. */
export const marchHours = (u: Unit, path: readonly number[], at = now()): number => { const roads = builtRoads(u.nation); let sum = 0; for (let i = 1; i < path.length; i++) sum += stageHours(u, path[i - 1], path[i], at, roads); return sum; };
/** How many times the turn is ended before a unit of ours has made a way of so many hours: 0 is at once. */
export const turnsAway = (u: Unit, hours: number, at = now()): number => { const left = marchLeft(u, at); return hours <= left + 1e-6 ? 0 : Math.ceil((hours - left) / WEEK - 1e-6); };
/** Enemy brigades bar the way: they hold the main zone of a province, where the roads meet, or the one we are sent to; at sea, enemy warships. */
export const foesIn = (nation: string, pid: number, zone?: number): boolean => { const { units } = useUnitStore.getState(); return useWorldStore.getState().provinces.get(pid)?.isSea ? units.some((x) => x.location === pid && x.strength > 0 && x.nation !== nation && domainOfType(x.type) === 'naval' && isActive(x) && mapEnemies(x.nation, nation)) : foesOn(units, nation, pid, zone ?? mainZone(pid)).length > 0; };
/** The hours before a unit is there or, where the enemy stands, before it is on him: he is met at the border, not in the middle of his land. */
export function hoursTo(u: Unit, path: readonly number[], at = now()): number {
  const roads = builtRoads(u.nation); let sum = 0;
  for (let i = 1; i < path.length; i++) { const leg = stageHours(u, path[i - 1], path[i], at, roads); if (foesIn(u.nation, path[i])) return sum + untilMet(u, path[i - 1], path[i], leg); sum += leg; }
  return sum;
}
/** Told of each march and sailing of ours as it is made, so that the map can show it (store/walks). */
type Walked = (before: Unit, order: Extract<Unit['order'], { kind: 'MOVE' | 'SAIL' }>, hours: number, after: Unit) => void;
let walked: Walked | null = null;
export const onWalk = (f: Walked | null): void => { walked = f; };
/** Spend what a unit of ours has left of this turn on a way: how far it gets, and what it meets. `first`: hours still to go to the next province. */
function setOut(u: Unit, kind: 'MOVE' | 'SAIL', path: number[], first: number, zone?: number): { unit: Unit; met: boolean } {
  const at = now(), land = kind === 'MOVE', roads = builtRoads(u.nation), leg = (a: number, b: number) => (land ? stageHours(u, a, b, at, roads) : legHoursAtSea(u, a, b, at));
  const whole = (p: readonly number[], r: number) => r + p.slice(2).reduce((t, b, i) => t + leg(p[i + 1], b), 0);
  const order = { kind, path, legEnd: at + first, arrive: at + whole(path, first), ...(zone === undefined ? {} : { zone }) } as Extract<Unit['order'], { kind: 'MOVE' | 'SAIL' }>;
  let left = marchLeft(u, at), go = path, rest = first, spent = 0, oil = 0, met = false, dry = false; const cut = cutOff(u);
  // on the enemy already: it goes on only when the battle is over, but it may always leave the field for ground of ours, and pays for it once shots were fired
  const foe0 = land && foesIn(u.nation, path[0]), back = foe0 && path.length > 1 && ourSide(u.nation, path[1]), held = foesIn(u.nation, path[0]) && !back;
  if (back && left > 1e-6 && at - (u.record.lastCombat ?? -Infinity) <= WEEK) { const loss = pursuitLoss(0.3, roadTier(path[1]) > 0, false, false); u = { ...u, strength: u.strength * (1 - loss), shaken: at + 96 }; }
  while (!held && go.length > 1 && left > 1e-6) {
    const foe = foesIn(u.nation, go[1], go.length === 2 ? zone : undefined), whole1 = leg(go[0], go[1]), need = foe && land ? Math.min(rest, Math.max(0, untilMet(u, go[0], go[1], whole1) - (whole1 - rest))) : rest;
    if (need > left) { rest -= left; spent += left; left = 0; break; }
    if (land) { const burn = legFuel(u.type, u.model, go[0], go[1], roads) * u.strength * tyres(u.nation); if (!canBurn(u, burn, oil)) { dry = true; break; } if (!cut) oil += burn; }
    spent += rest; left = foe ? 0 : left - need; go = go.slice(1); met = foe;
    if (go.length > 1) rest = leg(go[0], go[1]);
    if (foe) break;
  }
  const moved = { w: turnOf(at), left }, there = go.length < 2;
  const post = land && (there || met) ? arrive(useUnitStore.getState().units, u, go[0], there ? zone : undefined, capOn) : { zone: undefined, aim: undefined };
  if (dry && go.length > 1) { go = [go[0]]; notify('HIGH', `${unitName(u)} stops in ${useWorldStore.getState().provinces.get(go[0])?.name}`, 'There is no oil for the next stage of its way.'); }
  const after: Unit = { ...u, ...(land && spent > 0 ? { stoodSince: at } : {}), ...(land && cut && spent > 0 && needsFuel(u.type, u.model) ? { fuel: Math.max(0, (u.fuel ?? SUPPLY_OF.carries) - spent / WEEK) } : {}), location: go[0], zone: there ? post.zone : undefined, aim: post.aim, moved, order: there ? undefined : ({ ...order, path: go, legEnd: at + rest, arrive: at + whole(go, rest) } as Unit['order']) };
  useUnitStore.setState((s) => ({ units: s.units.map((x) => (x.id === u.id ? after : x)), rev: s.rev + 1 }));
  if (oil > 0) spendBag(u.nation, { OIL: oil }, 'Moving our units');
  if (spent > 0) walked?.(u, order, spent, after);
  return { unit: after, met };
}
/** Hours still to go to the next province on a new way: what it has walked of that stage already is not lost. */
const restOf = (u: Unit, path: readonly number[], leg: number): number => ((u.order?.kind === 'MOVE' || u.order?.kind === 'SAIL') && u.order.path[0] === path[0] && u.order.path[1] === path[1] ? Math.min(leg, Math.max(0, u.order.legEnd - now())) : leg);

/** Guns that fired this turn are not packed up to march in it (store/zoneStrike). */
const firedNow = (u: Unit): boolean => u.type === 'ARTILLERY' && u.struckAt !== undefined && Math.floor(u.struckAt / 168) === Math.floor(now() / 168);
/** What the way costs in oil, as hours, for the choice of a way. */
const dearFor = (u: Unit) => { const built = builtRoads(u.nation); return (a: number, b: number): number => legFuel(u.type, u.model, a, b, built) * u.strength * MARCH.hoursPerK + (fordAhead(u, a, b, built) ? WEEK / 2 : 0); };
/** Good tyres: rubber of our own (config/ores). */
const tyres = (nation: string): number => Math.max(0.4, 1 - oreOf(nation, 'rubber')) * (1 - stepGain(nation, 'fuel'));
/** What a march along `path` takes from the depot, paid leg by leg as it is made. */
export const marchFuel = (u: Unit, path: readonly number[]): { oil: number; way: Way } => { const f = pathFuel(u.type, u.model, path, builtRoads(u.nation)); return { ...f, oil: f.oil * u.strength * tyres(u.nation) }; };
/** Vehicles do not set out on a way they have no oil for; soldiers on foot always can. */
const marchLack = (u: Unit, path: readonly number[]): string | null => (needsFuel(u.type, u.model) && !cutOff(u) ? bagShort(u.nation, { OIL: marchFuel(u, path.slice(0, 2)).oil }) : null);
/** Nothing from home reaches it: it lives and drives on what it carries. */
export const cutOff = (u: Unit): boolean => (u.supply ?? 1) <= 0;
/** A brigade with vehicles that has burned the last oil it carried stands where it is. */
export const dryTanks = (u: Unit): boolean => u.fuel === 0 && needsFuel(u.type, u.model);
/** Can it make the next stage? A brigade with a line home burns what is in the country's store. */
const canBurn = (u: Unit, oil: number, spent: number): boolean => !needsFuel(u.type, u.model) || (cutOff(u) ? !dryTanks(u) : stockOf(u.nation, 'OIL') - spent >= oil - 1e-9);
/** It digs and carries for people in need (store/disasters): until then it stays. */
const helping = (u: Unit): string | null => { const x = helpingAt(u.id, now()), n = x ? Math.ceil((x.until - now()) / WEEK) : 0; return x ? `It helps the people of ${useWorldStore.getState().provinces.get(x.pid)?.name ?? 'a province'} for ${n} more turn${n === 1 ? '' : 's'}` : null; };
/** Why a march or a sailing would be refused, in words, or null: asked before the word is given. (move and sail refuse for the same reasons.) */
export function goWhyNot(id: string, dest: number): string | null {
  const st = useUnitStore.getState(), u = st.units.find((x) => x.id === id); if (!u) return 'No such unit';
  if (domainOfType(u.type) === 'naval') return sailWhyNot(u, dest);
  if (!drives(u.type)) return null;
  const r = st.routeTo(id, dest); if (!r.route) return r.reason ?? 'No way there by land';
  if (r.route.path.length < 2) return null;
  if (dryTanks(u)) return refusal('outOfSupply');
  const helps = helping(u); if (helps) return helps;
  if (firedNow(u)) return 'Its guns fired this turn: they march next turn';
  const lack = marchLack(u, r.route.path); if (lack) return `Not enough oil for the way. ${lack}`;
  const paid = payOrder(u, dest, { ask: true }); return paid.ok ? null : paid.reason ?? 'Cannot supply it';
}
function sailWhyNot(u: Unit, dest: number): string | null {
  const units = useUnitStore.getState().units, p = useWorldStore.getState().provinces.get(dest), dry = oilRefusal(u.nation);
  if (u.order && u.order.kind !== 'SAIL') return 'Already under orders';
  if (dry) return dry;
  if (!p) return 'Nowhere';
  if (!p.isSea && !usableBases(u.nation, 'NAVAL_YARD').some((i) => i.province === dest)) return 'Ships make port only at a naval base we hold';
  const from = u.order?.kind === 'SAIL' ? { ...u, location: u.order.path[0] } : u, course = plotCourse(from, dest);
  if (!course) return whyNoCourse(from, dest);
  if (p.isSea && seaRoom(units, u.nation, dest, u.id) <= 0) return `No more room: ${AT_SEA.room} ships of one country fill a stretch of sea. Send the rest to the water beside it.`;
  const paid = payOrder(u, dest, { ask: true }); return paid.ok || course.path.length < 2 ? null : paid.reason ?? 'Cannot supply it';
}
/** The oil our columns on the road burn by the end of this turn. */
export function marchOilDue(nation: string, until: number): number {
  let sum = 0;
  for (const u of useUnitStore.getState().units) {
    if (u.nation !== nation || u.order?.kind !== 'MOVE') continue;
    const roads = builtRoads(nation); let at = u.order.legEnd;
    for (let i = 1; i < u.order.path.length && at <= until; i++) { const [a, b, c] = [u.order.path[i - 1], u.order.path[i], u.order.path[i + 1]]; sum += legFuel(u.type, u.model, a, b, roads) * u.strength * tyres(u.nation); if (c !== undefined) at += stageHours(u, b, c, at, roads); }
  }
  return sum;
}
/** What our brigades in enemy land take from the stores at home in a turn. */
export function abroadDue(nation: string): { OIL: number; FOOD: number } {
  const out = { OIL: 0, FOOD: 0 };
  for (const u of unitsOf(nation)) { if (u.away === undefined || cutOff(u) || u.strength <= 0) continue; const b = abroadBag(specOf(u)?.mob ?? 'foot', u.strength, u.away); out.OIL += b.OIL; out.FOOD += b.FOOD; }
  return out;
}
/** Units of one country a province has room for: three on each zone of dry land. */
export const roomIn = (pid: number): number => ZONE_CAP * Math.max(1, landZones(pid).length);
/** One unit by its id. The first questions about a list walk it, which is quicker than making a table; after two dozen a table is ready (an army sent to the front asks for every brigade it has). */
let byId: { units: readonly Unit[]; table: Map<string, Unit> | null; asked: number } = { units: [], table: null, asked: 0 };
export function unitById(units: readonly Unit[], id: string): Unit | undefined {
  if (byId.units !== units) byId = { units, table: null, asked: 0 };
  if (!byId.table && byId.asked++ < 25) return units.find((x) => x.id === id);
  if (!byId.table) { byId.table = new Map(); for (const u of units) if (!byId.table.has(u.id)) byId.table.set(u.id, u); }
  return byId.table.get(id);
}

export function stackFull(units: readonly Unit[], nation: string, dest: number, except: string): boolean {
  let n = 0;
  for (const x of units === useUnitStore.getState().units ? unitsOf(nation) : units) {
    if (x.id === except || x.nation !== nation || x.strength <= 0 || !takesGround(x)) continue;
    if (x.order?.kind === 'MOVE' ? x.order.path[x.order.path.length - 1] === dest : x.location === dest) n++;
  }
  return n >= roomIn(dest);
}

/** Any province over its cap (a base that raised units, a conquest, an old save): the idle extras walk to the nearest own province with room. */
export function relieveOverflow(units: readonly Unit[]): Unit[] | null {
  const here = new Map<string, Unit[]>(), counts = new Map<string, number>();
  for (const u of units) if (u.strength > 0 && takesGround(u)) counts.set(`${u.nation}|${u.location}`, (counts.get(`${u.nation}|${u.location}`) ?? 0) + 1);
  for (const u of units) if (u.strength > 0 && domainOfType(u.type) === 'land' && !u.order) { const k = `${u.nation}|${u.location}`; (here.get(k) ?? here.set(k, []).get(k)!).push(u); }
  let out: Unit[] | null = null;
  for (const [k, list] of here) {
    const n = counts.get(k) ?? 0;
    const [nation, pidS] = k.split('|'), pid = Number(pidS), cap = roomIn(pid);
    let extra = n - cap;
    if (extra <= 0) continue;
    for (const u of list.slice(-extra)) {
      const cur: Unit[] = out ?? [...units];
      // nearest own, held province with room
      const seen = new Set([pid]); let ring = [pid], dest = -1;
      for (let hop = 0; hop < 6 && dest < 0 && ring.length; hop++) {
        const next: number[] = [];
        for (const a of ring) for (const b of neighbours(a)) {
          if (seen.has(b)) continue; seen.add(b);
          if (useWorldStore.getState().provinces.get(b)?.isSea || controllerOf(b) !== nation) continue;
          next.push(b);
          if (dest < 0 && (counts.get(`${nation}|${b}`) ?? 0) < roomIn(b)) dest = b;
        }
        ring = next;
      }
      if (dest < 0) continue;
      out = cur.map((x) => (x.id === u.id ? { ...x, location: dest, zone: undefined } : x));
      counts.set(`${nation}|${dest}`, (counts.get(`${nation}|${dest}`) ?? 0) + 1);
      extra--;
    }
  }
  return out;
}

/** Units standing on one zone (not marching). */
export const onZone = (units: readonly Unit[], nation: string, zone: number, except?: string) =>
  units.filter((x) => x.id !== except && x.nation === nation && x.strength > 0 && x.zone === zone && x.order?.kind !== 'MOVE').length;

export function builtRoads(nation: string): ((pid: number) => number) | undefined {
  if (nation !== playerActor()) return undefined;
  const built = useEconomyStore.getState().built;
  return (pid) => built[pid]?.infrastructure ?? 0;
}

/** What is knocked out where, for the systems that feel it. */
export function publishInfra(infra: Record<string, { health: number; until?: number; base?: true }>) {
  const m = new Map<number, Set<Knocked>>();
  for (const [k, v] of Object.entries(infra)) {
    if (v.until === undefined && !(v.base && v.health <= BASE.outAt)) continue;
    const [pid, what] = k.split(':');
    const set = m.get(Number(pid)) ?? new Set<Knocked>();
    set.add(what as Knocked);
    m.set(Number(pid), set);
  }
  publishDamage(m);
}

/** What raised units add, per nation and domain, published for sim/military. */
export function publishRaisedOf(units: readonly Unit[]) {
  const m = new Map<string, Raised>();
  for (const u of units) {
    if (!u.raised || u.strength <= 0) continue;
    const r = m.get(u.nation) ?? { land: 0, air: 0, naval: 0 };
    r[powerDomain(domainOfType(u.type))] += u.raised;
    m.set(u.nation, r);
  }
  publishRaised(m);
  invalidateForces();
}

export const useUnitStore = create<UnitState>()(
  persist(
    (set, get) => ({
      units: [],
      installations: [],
      building: {},
      makes: {},
      baseAt: {},
      control: {},
      infra: {},
      contest: {},
      mines: {},
      laying: {},
      disrupted: {},
      armed: {},
      works: {},
      rev: 0,

      ensureOrbat: (nation) => {
        if (get().units.some((u) => u.nation === nation)) { ensureArsenals(nation, get().installations); return; }
        // Raised at war (slice 8b): its covering force faces its rivals and
        // whoever it is fighting.
        const d = useDiplomacyStore.getState();
        const enemies = Object.values(d.wars).filter((w) => w.attacker === nation || w.defender === nation).map((w) => (w.attacker === nation ? w.defender : w.attacker));
        const old = rivalsOf(nation), foes = [...new Set([...old, ...enemies])].sort(), fresh = raisedAs(nation, foes);
        if (fresh.length) {
          // its army bases stand where the map has shown them all along, whoever it is fighting now (store/worldBases)
          const camps = foes.length === old.length ? null : seedInstallations(nation, raisedAs(nation, old)).filter((i) => i.kind === 'ACADEMY'), own = seedInstallations(nation, fresh), bases = camps ? [...own.filter((i) => i.kind !== 'ACADEMY'), ...camps] : own;
          set((s) => ({ units: [...s.units, ...fresh], installations: [...s.installations.filter((i) => i.nation !== nation || i.lease), ...bases], rev: s.rev + 1 }));
          ensureArsenals(nation, bases);
          ensureWorks();
          touchStockpiles(); // what was worked out before they stood (the first screen's stocks) is out of date
        }
      },

      capacity: (inst) => {
        const I = INSTALLATIONS;
        const leased = inst.lease ? leaseAt(inst.province, inst.nation, inst.kind) : undefined;
        if (leased) return BASES.lease.berths[inst.kind][leased.tier - 1];
        const full = inst.civil ? 1 : inst.kind === 'ACADEMY' ? ZONE_CAP + inst.level - 1 : I.berths;
        // A captured base takes fewer: the occupier never gets all of it.
        return controllerOf(inst.province) === inst.nation ? full : Math.max(1, Math.floor(full * OCCUPIED.yield)); // (its anger does not close it: soldiers live there)
      },

      occupancy: (inst, of = 'squadrons') => {
        const holder = inst.lease ? inst.nation : controllerOf(inst.province);
        // an ally's guests take places like anybody else
        const here = (placesOf(get().units).here.get(inst.province) ?? NOBODY).filter((x) => !x.carrier && (x.nation === holder || (!inst.lease && leaveOf(holder, x.nation, inst.kind) !== undefined)));
        if (inst.lease && inst.kind === 'ACADEMY') return here.filter((x) => domainOfType(x.type) === 'land').length;
        if (inst.kind === 'AIR_BASE') return here.filter((x) => (of === 'batteries' ? domainOfType(x.type) === 'missile' && standsAtBase(x, inst) : flies(x.type))).length;
        if (inst.kind === 'NAVAL_YARD') return here.filter((x) => domainOfType(x.type) === 'naval').length;
        return here.filter((x) => domainOfType(x.type) === 'land' && standsAtBase(x, inst)).length;
      },

      raiseCost: (type, model) => {
        const me = playerActor();
        return me ? priceOf(me, type, model) : 0;
      },

      raise: (type, province, model) => {
        const me = playerActor();
        if (!me || !isSovereign(me)) return { ok: false, reason: 'Only a free country can' };
        if (RAISE_TURNS[type] === undefined) return { ok: false, reason: 'Not yet raised in this model' };
        const paused = recruitRefusal(me);
        if (paused) return { ok: false, reason: paused };
        const made = unitOf(model ?? PLAIN[type]) ? (model ?? PLAIN[type])! : undefined; // comes out of a plant (A3)
        const x = model ? modelByCode.get(model) : undefined;
        if (isRetired(model ?? PLAIN[type] ?? '')) return { ok: false, reason: 'Retired from service' };
        if (model && x?.type !== type) return { ok: false, reason: 'No such model of that kind' };
        const battery = made ? batteryBill(me, made) : null; // its launchers are bought with it
        const why = made ? (madeOf(me, made) >= unitOf(made)!.size ? null : modelWhyNot(me, modelByCode.get(made)!) ?? (battery ? battery.why : notMade(me, made))) : x ? modelWhyNot(me, x) : null;
        const domain = domainOfType(type);
        const kind = RAISED_AT[domain];
        const inst = get().installations.find((i) => i.nation === me && i.province === province && i.kind === kind);
        if (inst && isKnockedOut(province, WORKS_AS[kind])) return { ok: false, reason: `The ${INSTALLATION_LABEL[kind].toLowerCase()} is out of work: repair it first` };
        if (inst?.lease) return { ok: false, reason: `We may station units at our base in ${nationName(inst.lease)}, not raise them there` };
        if (why) return { ok: false, reason: why };
        const people = poolShort(me, type); // somebody has to serve in it (S12)
        if (people) return { ok: false, reason: people };
        if (controllerOf(province) !== me) return { ok: false, reason: 'The enemy holds it' };
        if (!inst) return { ok: false, reason: `Needs a ${INSTALLATION_LABEL[kind].toLowerCase()} there` };
        if (get().occupancy(inst, placesFor(type)) >= get().capacity(inst)) {
          return { ok: false, reason: domain === 'missile' ? `The air base is full: ${INSTALLATIONS.berths} batteries stand on it. Move one away, or build another base`
            : flies(type) ? `The air base is full: ${INSTALLATIONS.berths} squadrons live there. Move one to another base, or build another`
            : domain === 'naval' ? `${INSTALLATIONS.berths} ships are berthed here. Send one to sea, or build another naval base`
              : `The army base is full: ${get().capacity(inst)} units stand on it. Move one away, or enlarge the base` };
        }
        if (!roomLeft(me, type)) { const p = landPlaces(me); return { ok: false, reason: `Our army bases are full: ${p.used} units live in ${p.all} places. Build another base, or enlarge one` }; }
                const cost = get().raiseCost(type, model);
        if (!Number.isFinite(cost)) return { ok: false, reason: NO_SEA };
        const crew = battery ?? (made ? crewOf(me, made) : undefined), charge = crew ? crew.money : cost;
        if (useSimStore.getState().treasury < charge) return { ok: false, reason: `It costs ${money(charge)}, more than we have` };
        // ...and stock: its recipe (config/stockpiles), out of the depot; what a plant made was paid for as it was made, and only its soldiers and trucks are still to find
        const bag = crew ? crew.bag : recipeOf(type);
        const lack = bagShort(me, bag);
        if (lack) return { ok: false, reason: lack };
        if (made && !battery) takeMade(me, made);
        if (charge > 0) spendTreasury(charge, 'units');
        spendBag(me, bag, 'Raising units');
        // ...and whole turns, more where the defence industry is idle
        const turns = made && !battery ? unitOf(made)!.turns : turnsFor(me, type, model);
        const unit: Unit = { ...formingUnit(me, type, model, province, turns, now(), get().units), upkeep: keepPerYear(me, type, model), ...(domain === 'naval' ? { home: province } : {}), ...(drives(type) ? { zone: zoneOfBase(inst) } : {}) }; // a brigade forms on the zone picked for it, or the one its army base stands on
        set((s) => ({ units: [...s.units, unit], rev: s.rev + 1 }));
        touchStockpiles();
        notify('INFO', `${unitName(unit)} begins forming`, `${x ? `${x.name}. ` : ''}${INSTALLATION_LABEL[kind]} in ${useWorldStore.getState().provinces.get(province)?.name}; ${turns === 1 ? 'it stands there next turn' : `ready in ${turns} turns`}.${charge > 0 || Object.keys(bag).length ? ` It took ${[charge > 0 ? money(charge) : '', Object.keys(bag).length ? bagText(bag) : ''].filter(Boolean).join(' and ')}.` : ''}`, true);
        return { ok: true };
      },

      rebase: (id, province, asAI) => {
        const u = get().units.find((x) => x.id === id);
        const me = asAI ? u?.nation : playerActor();
        if (!u || !me || u.nation !== me) return { ok: false, reason: 'Not one of ours' };
        const domain = domainOfType(u.type), kind = RAISED_AT[domain];
        const inst = usableBases(me, kind).find((i) => i.province === province);
        if (!inst) return { ok: false, reason: `No ${INSTALLATION_LABEL[kind].toLowerCase()} of ours there` };
        if (province === u.location && !u.carrier) return { ok: false, reason: 'It is based there already' };
        const plan = planMove(u, inst, null);
        if ('reason' in plan) return { ok: false, reason: plan.reason };
        if (domain === 'naval') return get().sail(id, province);
        if (drives(u.type)) return get().routeTo(id, province).route ? get().move(id, province, inst.zone) : get().land(id, province);
        if (stackFull(get().units, me, province, id)) return { ok: false, reason: NO_ROOM };
        const paid = payOrder(u, province, { turns: plan.days / TURN_DAYS, standing: false });
        if (!paid.ok) return { ok: false, reason: paid.reason };
        set((s) => ({ units: s.units.map((x) => (x.id === id ? { ...x, carrier: undefined, order: { kind: 'TRANSFER', dest: province, until: now() + plan.days * DAY } } : x)), rev: s.rev + 1 }));
        return { ok: true, days: plan.days };
      },

      setHome: (id, province) => {
        const u = get().units.find((x) => x.id === id);
        if (!u || u.nation !== playerActor() || domainOfType(u.type) !== 'naval') return { ok: false, reason: 'Only our ships have a home port' };
        if (!usableBases(u.nation, 'NAVAL_YARD').some((i) => i.province === province)) return { ok: false, reason: 'A home port is a naval base we hold' };
        set((s) => ({ units: s.units.map((x) => (x.id === id ? { ...x, home: province } : x)), rev: s.rev + 1 }));
        return { ok: true };
      },

      academyCost: (province) => {
        const p = useWorldStore.getState().provinces.get(province);
        if (!p) return Infinity;
        const level = homeBase(get().installations, province, 'ACADEMY')?.level ?? 0;
        return buildCost(p, 'fortification', level);
      },

      order: (id, dest) => {
        const u = unitById(get().units, id);
        if (!u || !drives(u.type) || (u.order && u.order.kind !== 'MOVE') || isShutIn(id)) return false;
        if (u.location !== dest && stackFull(get().units, u.nation, dest, id)) return false;
        // The player's brigade must be told to stand up; the AI's simply does.
        const rises = !!u.posture && !POSTURES[u.posture].mobile;
        if (rises && u.nation === playerActor()) return false;
        const from = u.order?.kind === 'MOVE' ? u.order.path[0] : u.location;
        if (dryTanks(u)) return false;
        // Across water there is no road: refused without a search (8d).
        if (landmass(from) !== landmass(dest)) return false;
        if (routeImpossible(u.nation, from, dest)) return false;
        // The AI shares a daily routing budget (config/combat ROUTING).
        const today = Math.floor(now() / DAY);
        if (routed.day !== today) {
          routed.day = today;
          routed.n = 0;
        }
        if (u.nation !== playerActor() && routed.n > ROUTING.dailyNodes) return false;
        if (firedNow(u)) return false;
        // (what a march costs does not hang on the way: a country with empty depots asks no way at all)
        if (u.nation !== playerActor() && !payOrder(u, dest, { ask: true }).ok) return false;
        const ran = new Set<number>();
        const work = { n: 0 }, ours = u.nation === playerActor();
        const search = () => findRoute(u.type, from, dest, mayDrive(u), builtRoads(u.nation), undefined, ran, work, ours, u.model, ours ? dearFor(u) : undefined);
        const route = ours ? search() : sameWay(`${u.nation}|${u.type}|${u.model ?? ''}|${from}|${dest}`, today, search);
        routed.n += work.n;
        if (!route && ran.size) rememberImpossible(u.nation, ran);
        else if (!route) cappedOut.add(`${u.nation}>${dest}`);
        if (!route || route.path.length < 2) return false;
        if (marchLack(u, route.path)) return false;
        if (!payOrder(u, dest).ok) return false;
        const at = now();
        const legEnd = at + stageHours(u, route.path[0], route.path[1], at);
        set((s) => ({
          units: s.units.map((x) => (x.id === id ? { ...x, ...(rises ? { posture: undefined } : {}), location: route.path[0], aim: undefined, order: { kind: 'MOVE', path: route.path, legEnd, arrive: at + marchHours(u, route.path, at) } } : x)),
          rev: s.rev + 1,
        }));
        return true;
      },

      load: (id, missile) => {
        const u = get().units.find((x) => x.id === id);
        if (!u || !loadable(u).includes(missile)) return { ok: false, reason: 'It cannot fire that type' };
        if (missileOf(u) === missile) return { ok: true };
        if (u.order?.kind === 'MISSION') return { ok: false, reason: 'It is on a mission. Call it off first' };
        set((s) => ({ units: s.units.map((x) => (x.id === id ? { ...x, missile } : x)), rev: s.rev + 1 }));
        return { ok: true };
      },

      fly: (id, mission, target, strike) => {
        const u = get().units.find((x) => x.id === id);
        if (!u) return { ok: false, reason: 'No such unit' };
        // a carrier sends what stands on its deck
        if (u.type === 'CARRIER') {
          const wing = withWings([id]), all = wing.map((w) => get().fly(w, mission, target, strike));
          return all.find((r) => r.ok) ?? all[0] ?? { ok: false, reason: 'There is no squadron aboard' };
        }
        const missile = MISSILE_RANGE_KM[u.type] !== undefined;
        const radius = RADIUS_KM[u.type] === undefined && !missile ? undefined : reachKm(u);
        if (radius === undefined) return { ok: false, reason: 'Only aircraft and missile batteries fly missions' };
        if (missile && mission !== 'STRIKE') return { ok: false, reason: 'A missile battery only strikes' };
        if (u.order && u.order.kind !== 'MISSION') return { ok: false, reason: 'Already under orders' };
        if (!missile && u.strength < AIR.groundAt) return { ok: false, reason: 'Too few aircraft left to fly' };
        const dry = oilRefusal(u.nation);
        if (dry) return { ok: false, reason: dry };
        if (mission === 'STRIKE' && !missile && !airRoleOf(u)?.airToGround) return { ok: false, reason: 'It carries nothing to drop' };
        if (mission === 'WATCH' && u.type !== 'DRONE_STRIKE') return { ok: false, reason: 'Fighters guard what is in their reach by themselves' };
        if (mission === 'ESCORT' && !airRoleOf(u)?.airToAir) return { ok: false, reason: 'It cannot fight other aircraft' };
        const why = strikeWhyNot(u, mission, target, strike);
        if (why) return { ok: false, reason: why };
        const paid = payOrder(u, target, { munitions: mission === 'STRIKE', standing: true });
        if (!paid.ok) return { ok: false, reason: paid.reason };
        set((s) => ({ units: s.units.map((x) => (x.id === id ? { ...x, order: { kind: 'MISSION', mission, target, strike } } : x)), rev: s.rev + 1 }));
        return { ok: true };
      },

      sail: (id, dest) => {
        const u = get().units.find((x) => x.id === id);
        if (!u || domainOfType(u.type) !== 'naval') return { ok: false, reason: 'Only ships sail' };
        if (u.order && u.order.kind !== 'SAIL') return { ok: false, reason: 'Already under orders' };
        const dry = oilRefusal(u.nation);
        if (dry) return { ok: false, reason: dry };
        const p = useWorldStore.getState().provinces.get(dest);
        if (!p) return { ok: false, reason: 'Nowhere' };
        const port = p.isSea ? undefined : usableBases(u.nation, 'NAVAL_YARD').find((i) => i.province === dest);
        if (!p.isSea && !port) return { ok: false, reason: 'Ships make port only at a naval base we hold' };
        if (port && u.location !== dest && (u.nation === playerActor() ? berthsFree(port, u.nation) + (u.order?.kind === 'SAIL' && u.order.path[u.order.path.length - 1] === dest ? 1 : 0) <= 0 : get().occupancy(port) >= get().capacity(port))) return { ok: false, reason: `No free berth: it has room for ${get().capacity(port)}` };
        const from = u.order?.kind === 'SAIL' ? { ...u, location: u.order.path[0] } : u;
        const course = plotCourse(from, dest);
        if (!course) return { ok: false, reason: whyNoCourse(from, dest) };
        if (p.isSea && seaRoom(get().units, u.nation, dest, id) <= 0) return { ok: false, reason: `No more room: ${AT_SEA.room} ships of one country fill a stretch of sea. Send the rest to the water beside it.` };
        if (course.path.length < 2) return { ok: true, days: 0 };
        const paid = payOrder(u, dest);
        if (!paid.ok) return { ok: false, reason: paid.reason };
        const at = now();
        if (u.nation === playerActor()) {
          const { unit, met } = setOut({ ...u, location: course.path[0] }, 'SAIL', course.path, restOf(u, course.path, legHoursAtSea(u, course.path[0], course.path[1], at)));
          return { ok: true, days: unit.order?.kind === 'SAIL' ? (unit.order.arrive - at) / 24 : 0, met };
        }
        set((s) => ({
          units: s.units.map((x) => (x.id === id ? { ...x, location: course.path[0], order: { kind: 'SAIL', path: course.path, legEnd: at + legHoursAtSea(x, course.path[0], course.path[1], at), arrive: at + course.hours } } : x)),
          rev: s.rev + 1,
        }));
        return { ok: true, days: course.hours / 24 };
      },

      // Paratroops, from an air base of ours to anywhere transport aircraft reach.
      drop: (id, dest, ask) => {
        const u = get().units.find((x) => x.id === id);
        if (!u || u.type !== 'AIRBORNE') return { ok: false, reason: 'Only airborne brigades jump' };
        if (u.order) return { ok: false, reason: 'Already under orders' };
        const to = useWorldStore.getState().provinces.get(dest);
        if (!to || to.isSea) return { ok: false, reason: 'Nowhere to land' };
        if (!usableBases(u.nation, 'AIR_BASE').some((i) => i.province === u.location)) return { ok: false, reason: 'It must take off from an air base we hold. March it to one first.' };
        const holder = controllerOf(dest);
        if (!mapEnemies(holder, u.nation) && holder !== u.nation && !coBelligerents(holder, u.nation)) return { ok: false, reason: 'Drop only on the enemy, or on ground our side holds' };
        if (distanceKm(u.location, dest) > AIRLIFT_KM) return { ok: false, reason: 'Too far for the transport aircraft. Pick a target nearer to an air base of ours.' };
        const blocker = overflightBlocker(u.nation, u.location, dest);
        if (blocker) return { ok: false, reason: `${useWorldStore.getState().nations.get(blocker)?.name ?? blocker} will not let us fly over it` };
        if (get().units.filter((x) => x.nation === u.nation && x.order?.kind === 'LANDING' && x.order.air).length >= SEA_WAR.drop.lift) return { ok: false, reason: `Our transport aircraft are all in the air: they carry ${SEA_WAR.drop.lift} brigades at once` };
        if (!mapEnemies(holder, u.nation) && stackFull(get().units, u.nation, dest, u.id)) return { ok: false, reason: NO_ROOM };
        if (ask) return { ok: true, days: 1 };
        const paid = payOrder(u, dest, { turns: 1 / TURN_DAYS, standing: false });
        if (!paid.ok) return { ok: false, reason: paid.reason };
        set((s) => ({ units: s.units.map((x) => (x.id === id ? { ...x, order: { kind: 'LANDING', dest, until: now() + 24, air: true } } : x)), rev: s.rev + 1 }));
        return { ok: true, days: 1 };
      },

      // An amphibious landing on an enemy coast, or sealift into a partner's port.
      land: (id, dest, ask) => {
        const u = get().units.find((x) => x.id === id);
        if (!u || domainOfType(u.type) !== 'land' || !ROLES[u.type]?.holds) return { ok: false, reason: 'Only a brigade that can hold ground lands' };
        if (u.order) return { ok: false, reason: 'Already under orders' };
        const world = useWorldStore.getState().provinces;
        const from = world.get(u.location);
        const to = world.get(dest);
        if (!from || !to || to.isSea) return { ok: false, reason: 'Nowhere to land' };
        if (controllerOf(u.location) !== u.nation && !leaseAt(u.location, u.nation)) return { ok: false, reason: 'It must embark from ground we hold' };
        // a base we lease, or our own land over the water: shipped in, not landed (S7b)
        const base = leaseAt(dest, u.nation, 'ACADEMY');
        if (base || (controllerOf(dest) === u.nation && landmass(dest) !== landmass(u.location))) {
          if (garrisonFull(u.nation, dest)) return { ok: false, reason: 'No free berth: every place at that base is taken' };
          const way = shipping(u, dest);
          if ('reason' in way) return { ok: false, reason: way.reason };
          if (ask) return { ok: true, days: way.hours / 24, cost: way.cost };
          const paid = payOrder(u, dest, { turns: Math.max(0.05, way.hours / 24 / TURN_DAYS), standing: false });
          if (!paid.ok) return { ok: false, reason: paid.reason };
          const poor = hire(u.nation, way.cost);
          if (poor) return { ok: false, reason: poor };
          set((s) => ({ units: s.units.map((x) => (x.id === id ? { ...x, order: { kind: 'LANDING', dest, until: now() + way.hours, days: way.hours / 24 } } : x)), rev: s.rev + 1 }));
          return { ok: true, days: way.hours / 24 };
        }
        const fromCell = portCell(u.location);
        const toCell = portCell(dest);
        if (fromCell === null) return { ok: false, reason: 'It is inland: march it to the coast' };
        if (toCell === null) return { ok: false, reason: 'There is no beach there: it is inland' };
        // An enemy coast is an assault; a co-belligerent's port is sealift —
        // the army shipped in to its partner, landing unopposed.
        const holder = controllerOf(dest);
        const sealift = coBelligerents(holder, u.nation);
        if (!sealift && !mapEnemies(holder, u.nation)) return { ok: false, reason: "Land only on an enemy coast, or ship into a co-belligerent's port" };
        const lift = sealift ? liftOf(get().units, u.nation) : beachLift(get().units, u.nation);
        if (!sealift && lift <= 0) return { ok: false, reason: 'A landing on an enemy beach needs landing ships of our own. Hired merchant ships only sail between friendly ports.' };
        if (get().units.filter((x) => x.nation === u.nation && x.order?.kind === 'LANDING' && !x.order.air && (sealift || mapEnemies(controllerOf(x.order.dest), u.nation))).length >= lift) {
          if (!sealift) return { ok: false, reason: `Our landing ships carry ${lift} ${lift === 1 ? 'brigade' : 'brigades'} at once, and all are at sea` };
          return { ok: false, reason: `Our shipping is all at sea: it carries ${lift} brigades at once. Each amphibious ship carries ${SEA_WAR.convoy.perShip} more.` };
        }
        if (sealift && stackFull(get().units, u.nation, dest, u.id)) return { ok: false, reason: NO_ROOM };
        if (sealift) {
          if (!seaOpen(get().units, toCell, u.nation)) return { ok: false, reason: 'The enemy holds the sea off that port' };
        } else {
          const ours = get().units.some((x) => x.nation === u.nation && x.location === toCell && domainOfType(x.type) === 'naval' && x.type !== 'SUBMARINE' && x.strength >= NAVAL.damagedAt);
          if (!ours) return { ok: false, reason: 'Our warships must hold the sea off the beach first' };
        }
        const route = seaRoute(fromCell, toCell, courseFor(u.nation));
        if (!route) return { ok: false, reason: 'No way there by sea: ice, or a strait or canal that is shut to us, lies between' };
        const km = distanceKm(u.location, fromCell) + route.km + distanceKm(toCell, dest), cost = sealift ? hireCost(km) : 0;
        const hours = (km / ((SAIL_KM_PER_DAY.FRIGATE ?? 600) * (sealift ? HIRED.speed : 1))) * 24;
        if (ask) return { ok: true, days: hours / 24, cost };
        const paid = payOrder(u, dest, { turns: Math.max(0.05, hours / 24 / TURN_DAYS), standing: false });
        if (!paid.ok) return { ok: false, reason: paid.reason };
        const poor = cost > 0 ? hire(u.nation, cost) : null;
        if (poor) return { ok: false, reason: poor };
        set((s) => ({ units: s.units.map((x) => (x.id === id ? { ...x, order: { kind: 'LANDING', dest, until: now() + hours, days: hours / 24 } } : x)), rev: s.rev + 1 }));
        return { ok: true, days: hours / 24 };
      },

      ground: (id) =>
        set((s) => ({
          units: s.units.map((x) => ((x.id === id || x.carrier === id) && x.order?.kind === 'MISSION' ? { ...x, order: undefined } : x)),
          rev: s.rev + 1,
        })),

      routeTo: (id, dest) => {
        const u = get().units.find((x) => x.id === id);
        const me = playerActor();
        if (!u || u.nation !== me) return { reason: 'Not one of ours' };
        if (!drives(u.type)) return { reason: 'Only land units march; squadrons and ships rebase' };
        if (u.order && u.order.kind !== 'MOVE') return { reason: 'Already under orders' };
        if (isShutIn(id)) return { reason: 'Surrounded: every road out of the city is watched. It can hold, break out, or wait for relief.' };
        if (u.posture && !POSTURES[u.posture].mobile) return { reason: 'It is dug in: lift the order to march' };
        if (u.location !== dest && stackFull(get().units, u.nation, dest, id)) return { reason: NO_ROOM };
        const access = mayDrive(u);
        if (u.location !== dest && garrisonFull(u.nation, dest) && controllerOf(dest) !== u.nation) return { reason: 'No free berth: every place at that base is taken' };
        if (!access(dest) && marchable(u.nation)(dest)) return { reason: 'A battery drives behind our own lines, not onto the enemy\'s ground' };
        if (!access(dest)) return { reason: "We may not march there: only on our own ground, an ally's, or an enemy's at war" };
        const from = u.order?.kind === 'MOVE' ? u.order.path[0] : u.location;
        const find = (may: (pid: number) => boolean) => findRoute(u.type, from, dest, may, builtRoads(u.nation), undefined, undefined, undefined, true, u.model, dearFor(u));
        const straight = find(access);
        // an attack over the border comes up on our own side of it, not through the enemy's land, unless that is far longer
        const theirs = (pid: number) => mapEnemies(controllerOf(pid), u.nation), side = straight && theirs(dest) && straight.path.slice(1, -1).some(theirs) && !theirs(from) && neighbours(dest).some((n) => access(n) && !theirs(n) && !useWorldStore.getState().provinces.get(n)?.isSea) ? find((pid) => pid === dest || (access(pid) && !theirs(pid))) : null;
        const route = side && side.hours <= straight!.hours * 2.5 ? side : straight;
        if (route) return { route: { ...route, hours: marchHours(u, route.path) } };
        const barred = asIfOpen(() => find(access));
        return { reason: (barred && wallWhy(u.type, barred.path)) ?? 'No way there by land' };
      },

      move: (id, dest, zone) => {
        if (zone !== undefined && zoneProvince(zone) !== dest) zone = undefined;
        const r = get().routeTo(id, dest);
        if (!r.route) return { ok: false, reason: r.reason };
        const u = get().units.find((x) => x.id === id)!;
        const at = now();
        const path = r.route.path;
        if (path.length < 2) {
          set((s) => ({ units: s.units.map((x) => (x.id === id ? { ...x, order: undefined } : x)), rev: s.rev + 1 }));
          return { ok: true, days: 0 };
        }
        if (dryTanks(u)) return { ok: false, reason: refusal('outOfSupply') };
        const helps = helping(u); if (helps) return { ok: false, reason: helps };
        if (firedNow(u)) return { ok: false, reason: 'Its guns fired this turn: they march next turn' };
        const lack = marchLack(u, path);
        if (lack) return { ok: false, reason: `Not enough oil for the way. ${lack}` };
        const paid = payOrder(u, dest);
        if (!paid.ok) return { ok: false, reason: paid.reason };
        const { unit, met } = setOut({ ...u, location: path[0] }, 'MOVE', path, restOf(u, path, stageHours(u, path[0], path[1], at)), zone);
        return { ok: true, days: unit.order?.kind === 'MOVE' ? (unit.order.arrive - at) / 24 : 0, met };
      },

      halt: (id) =>
        set((s) => ({
          units: s.units.map((x) => (x.id === id && (x.order?.kind === 'MOVE' || x.order?.kind === 'EXERCISE') ? { ...x, order: undefined } : x)),
          rev: s.rev + 1,
        })),

      setPosture: (id, posture) => {
        const u = get().units.find((x) => x.id === id);
        if (!u || domainOfType(u.type) !== 'land') return { ok: false, reason: 'Only brigades take a stance' };
        if (u.nation !== playerActor()) return { ok: false, reason: 'Not one of ours' };
        if (!POSTURES[posture]) return { ok: false, reason: 'No such stance' };
        if (!POSTURES[posture].mobile && u.order?.kind === 'MOVE') return { ok: false, reason: 'It is on the march: halt it first' };
        set((s) => ({ units: s.units.map((x) => (x.id === id ? { ...x, posture: posture === 'HOLD' ? undefined : posture } : x)), rev: s.rev + 1 }));
        return { ok: true };
      },

      layMines: (province, nation) => {
        const who = nation ?? playerActor();
        const p = useWorldStore.getState().provinces.get(province);
        if (!who || !p) return { ok: false, reason: 'No such province' };
        if (controllerOf(province) !== who) return { ok: false, reason: 'We do not hold it' };
        if (!get().units.some((u) => u.nation === who && u.location === province && domainOfType(u.type) === 'land' && (ROLES[u.type]?.holds ?? false) && u.strength > 0 && isActive(u))) return { ok: false, reason: 'Needs a brigade standing in the province' };
        const have = get().mines[province] ?? 0;
        const next = Math.floor(have + 1e-9) + 1;
        if (next > MINES.maxTier) return { ok: false, reason: 'As thick as a belt gets' };
        if (get().laying[province]) return { ok: false, reason: 'Already laying' };
        const km2 = (p.data.area ?? 0) * KM_PER_UNIT * KM_PER_UNIT;
        const cost = workCost(km2, next - 1);
        if (who === playerActor()) {
          if (useSimStore.getState().treasury < cost) return { ok: false, reason: `It costs ${money(cost)}, more than we have`, cost };
          spendTreasury(cost, 'units');
        }
        set((s) => ({ laying: { ...s.laying, [province]: { tier: next, until: now() + (engineersAt(who, province) ? MINES.days / 2 : MINES.days) * DAY } }, rev: s.rev + 1 }));
        return { ok: true, cost };
      },

      raid: (id, target, asAI) => {
        const u = get().units.find((x) => x.id === id);
        if (!u || domainOfType(u.type) !== 'land') return { ok: false, reason: 'Only brigades raid' };
        if (!asAI && u.nation !== playerActor()) return { ok: false, reason: 'Not one of ours' };
        const def = RAID_TYPES[u.type];
        if (!def) return { ok: false, reason: 'This kind of brigade does not raid' };
        if (u.order || !isActive(u)) return { ok: false, reason: 'Already under orders' };
        if (u.strength < RAID.minStrength) return { ok: false, reason: 'Too weak: it needs to be near full strength' };
        if (!mapEnemies(controllerOf(target), u.nation) && !get().units.some((x) => x.location === target && x.strength > 0 && mapEnemies(x.nation, u.nation))) return { ok: false, reason: 'There is no enemy there to raid' };
        if (gunsQuiet(controllerOf(target), u.nation)) return { ok: false, reason: QUIET };
        const km = distanceKm(u.location, target);
        if (km > def.reachKm) return { ok: false, reason: 'Out of range of ' + def.label.toLowerCase() + '. Pick a closer base or base it nearer first.' };
        const paid = payOrder(u, target, { turns: Math.max(0.05, def.days / TURN_DAYS), standing: false });
        if (!paid.ok) return { ok: false, reason: paid.reason };
        opsFlag = true;
        set((s) => ({ units: s.units.map((x) => (x.id === id ? { ...x, order: { kind: 'RAID', target, until: now() + def.days * DAY } } : x)), rev: s.rev + 1 }));
        return { ok: true, days: def.days };
      },

      fire: (id, target, asAI) => {
        const u = get().units.find((x) => x.id === id);
        const gunShip = !!u && GUN_SHIPS.includes(u.type);
        if (!u || (u.type !== 'ARTILLERY' && !gunShip)) return { ok: false, reason: 'Only artillery or a gun ship shells a province' };
        if (gunShip && !useWorldStore.getState().provinces.get(u.location)?.isSea) return { ok: false, reason: 'A ship shells from the sea: it is in port' };
        if (gunShip && useWorldStore.getState().provinces.get(target)?.isSea) return { ok: false, reason: 'A ship shells the coast, not the water' };
        if (!asAI && u.nation !== playerActor()) return { ok: false, reason: 'Not one of ours' };
        if (u.order && u.order.kind !== 'FIRE') return { ok: false, reason: 'Already under orders' };
        if (gunShip ? portCell(target) !== u.location : target !== u.location && !neighbours(u.location).includes(target)) return { ok: false, reason: gunShip ? 'Out of range: a ship shells the coast that opens onto its own sea cell' : 'Out of range: only the province it stands in and its neighbours' };
        if (!mapEnemies(controllerOf(target), u.nation) && !get().units.some((x) => x.location === target && mapEnemies(x.nation, u.nation))) return { ok: false, reason: 'Nothing hostile there' };
        if (gunsQuiet(controllerOf(target), u.nation)) return { ok: false, reason: QUIET };
        const paid = payOrder(u, target, { munitions: true, standing: true });
        if (!paid.ok) return { ok: false, reason: paid.reason };
        opsFlag = true;
        set((s) => ({ units: s.units.map((x) => (x.id === id ? { ...x, order: { kind: 'FIRE', target } } : x)), rev: s.rev + 1 }));
        return { ok: true };
      },

      knockOut: (pid, what, days) => {
        const k = `${pid}:${what}`;
        const infra = { ...get().infra, [k]: { health: 0, until: now() + days * DAY } };
        set((s) => ({ infra, rev: s.rev + 1 }));
        publishInfra(infra);
      },

      standDown: (id) => set((s) => ({ units: s.units.map((x) => (x.id === id && (x.order?.kind === 'FIRE' || x.order?.kind === 'RAID') ? { ...x, order: undefined } : x)), rev: s.rev + 1 })),

      buildAcademy: (province, zone) => {
        const me = playerActor();
        if (zone !== undefined && zoneProvince(zone) !== province) return { ok: false, reason: 'That zone is not in this province' };
        const p = useWorldStore.getState().provinces.get(province);
        if (!me || !p || p.nationId !== me) return { ok: false, reason: 'Not our province' };
        if (controllerOf(province) !== me) return { ok: false, reason: 'The enemy holds it' };
        if (get().building[province] !== undefined) return { ok: false, reason: 'Already building' };
        const ground = groundWhyNot(INSTALLATION_KIND.ACADEMY, p);
        if (ground) return { ok: false, reason: ground };
        const level = homeBase(get().installations, province, 'ACADEMY')?.level ?? 0;
        if (level >= INSTALLATIONS.maxLevel) return { ok: false, reason: 'As large as an academy gets' };
        const cost = get().academyCost(province);
        const days = buildTimeDays(p, 'fortification', level);
        const went = startWork({ id: `base:${province}`, kind: 'base', nation: me, cost, bag: stockToBuild(BASE_CODE.ACADEMY, level + 1), days, cause: 'units' });
        if (!went.ok) return went;
        set((s) => ({ building: { ...s.building, [province]: now() + days * DAY }, baseAt: zone === undefined ? s.baseAt : { ...s.baseAt, [province]: zone }, rev: s.rev + 1 }));
        return { ok: true };
      },

      baseCost: (province, kind) => {
        if (kind === 'ACADEMY') return get().academyCost(province);
        const p = useWorldStore.getState().provinces.get(province);
        const level = homeBase(get().installations, province, kind)?.level ?? 0;
        return p ? buildCost(p, kind === 'AIR_BASE' ? 'airfield' : 'port', level) : 0;
      },

      buildBase: (province, kind, zone) => {
        if (kind === 'ACADEMY') return get().buildAcademy(province, zone);
        if (zone !== undefined && zoneProvince(zone) !== province) return { ok: false, reason: 'That zone is not in this province' };
        const me = playerActor();
        const p = useWorldStore.getState().provinces.get(province);
        if (!me || !p || p.nationId !== me) return { ok: false, reason: 'Not our province' };
        if (controllerOf(province) !== me) return { ok: false, reason: 'The enemy holds it' };
        if (get().building[province] !== undefined) return { ok: false, reason: 'A base is already being built here' };
        if (kind === 'NAVAL_YARD' && !isCoastal(p)) return { ok: false, reason: 'Needs a coast' };
        const ground = groundWhyNot(INSTALLATION_KIND[kind], p);
        if (ground) return { ok: false, reason: ground };
        const level = homeBase(get().installations, province, kind)?.level ?? 0;
        if (level > 0) return { ok: false, reason: `Already here: it holds ${INSTALLATIONS.berths}. Build another one in a different province` };
        const cost = get().baseCost(province, kind);
        const days = buildTimeDays(p, kind === 'AIR_BASE' ? 'airfield' : 'port', level);
        const went = startWork({ id: `base:${province}`, kind: 'base', nation: me, cost, bag: stockToBuild(BASE_CODE[kind], level + 1), days, cause: 'units' });
        if (!went.ok) return went;
        set((s) => ({ building: { ...s.building, [province]: now() + days * DAY }, makes: { ...s.makes, [province]: kind }, baseAt: zone === undefined ? s.baseAt : { ...s.baseAt, [province]: zone }, rev: s.rev + 1 }));
        return { ok: true };
      },

      rename: (id, name) => {
        const u = get().units.find((x) => x.id === id);
        if (!u || u.nation !== playerActor()) return { ok: false, reason: 'Not one of ours' };
        const clean = name.trim().slice(0, 60);
        if (clean && get().units.some((x) => x.nation === u.nation && x.id !== id && (x.customName === clean || unitName(x) === clean))) return { ok: false, reason: 'Another unit of ours has that name' };
        if (clean === fullName(u.nation, u.type, genericName(u), u.title)) { set((s) => ({ units: s.units.map((x) => (x.id === id ? { ...x, customName: undefined } : x)), rev: s.rev + 1 })); return { ok: true }; }
        set((s) => ({ units: s.units.map((x) => (x.id === id ? { ...x, customName: clean || undefined } : x)), rev: s.rev + 1 }));
        return { ok: true };
      },

      retitle: (id, title) => { const u = get().units.find((x) => x.id === id); if (u && u.nation === playerActor()) set((s) => ({ units: s.units.map((x) => (x.id === id ? { ...x, title, customName: undefined } : x)), rev: s.rev + 1 })); },

      armLocal: (province, tier) => {
        const me = playerActor();
        const p = useWorldStore.getState().provinces.get(province);
        if (!me || !p || p.isSea || p.nationId !== me) return { ok: false, reason: 'Not our province' };
        if (controllerOf(province) !== me) return { ok: false, reason: 'The enemy holds it' };
        if ((get().armed[province] ?? 0) >= tier) return { ok: false, reason: tier === 1 ? 'Already armed' : 'Already an organised defence force' };
        if (tier === 2 && (get().armed[province] ?? 0) < 1) return { ok: false, reason: 'Arm a militia first' };
        const cost = armCost(province, tier);
        if (useSimStore.getState().treasury < cost) return { ok: false, reason: `It costs ${money(cost)}, more than we have` };
        spendTreasury(cost, 'units');
        set((s) => ({ armed: { ...s.armed, [province]: tier }, rev: s.rev + 1 }));
        pushUnrest(me, LOCAL.armUnrest[tier]);
        return { ok: true, cost };
      },

      placeOnZone: (id, zone) => {
        const u = get().units.find((x) => x.id === id);
        if (!u || u.nation !== playerActor()) return { ok: false, reason: 'Not one of ours' };
        if (zone !== null) {
          const z = zoneById(zone);
          if (!z) return { ok: false, reason: 'No such zone' };
          if (z.p !== u.location) return { ok: false, reason: 'That zone is not in the province it stands in' };
          if (isLake(z) && drives(u.type)) return { ok: false, reason: 'A lake: nobody can stand there' };
          if (isShutIn(id) && zone !== u.zone) return { ok: false, reason: 'Surrounded: it cannot leave the city' };
          if (!drives(u.type)) return { ok: false, reason: 'Only land units stand on a zone' };
          if (foesOn(get().units, u.nation, u.location, zone).length) {
            if (!ROLES[u.type]?.holds) return { ok: false, reason: 'It does not storm a zone: it fires from behind the others' };
            set((s) => ({ units: s.units.map((x) => (x.id === id ? { ...x, aim: zone } : x)), rev: s.rev + 1 }));
            return { ok: true };
          }
          if (onZone(get().units, u.nation, zone, u.id) >= capOn(zone)) return { ok: false, reason: `Full: this zone holds ${capOn(zone)} units` };
        }
        set((s) => ({ units: s.units.map((x) => (x.id === id ? { ...x, zone: zone ?? undefined, aim: undefined } : x)), rev: s.rev + 1 }));
        return { ok: true };
      },

      setInsignia: (id, insigniaId) => {
        const u = get().units.find((x) => x.id === id);
        if (!u || u.nation !== playerActor()) return { ok: false, reason: 'Not one of ours' };
        const clean = insigniaId?.trim().slice(0, 64) || undefined;
        set((s) => ({ units: s.units.map((x) => (x.id === id ? { ...x, insigniaId: clean } : x)), rev: s.rev + 1 }));
        return { ok: true };
      },

      confer: (id, award) => {
        const u = get().units.find((x) => x.id === id);
        if (!u || u.nation !== playerActor()) return { ok: false, reason: 'Not one of ours' };
        if (u.awards.includes(award)) return { ok: false, reason: 'Already conferred' };
        if (!earnedAwards(u).includes(award)) return { ok: false, reason: `Not earned: needs ${AWARDS[award].criteria}` };
        set((s) => ({ units: s.units.map((x) => (x.id === id ? { ...x, awards: [...x.awards, award] } : x)), rev: s.rev + 1 }));
        notify('INFO', `${AWARDS[award].label} conferred on ${unitName(u)}`, `For ${AWARDS[award].criteria}.`);
        return { ok: true };
      },

      exercisePartners: (unitId) => {
        const me = playerActor();
        if (!me) return [];
        const d = useDiplomacyStore.getState();
        const out: string[] = [];
        // a unit at a base we lease may always train with the host (S7b)
        const at = unitId === undefined ? undefined : get().units.find((x) => x.id === unitId)?.location, host = at === undefined ? undefined : leaseAt(at, me)?.host;
        useWorldStore.getState().nations.forEach((_n, id) => {
          if (id === me || !isSovereign(id) || d.pairMods(me, id).atWar) return;
          if (id === host) { out.push(id); return; }
          if (PARTNER_STANCES.has(stance(d.opinionOf(id, me)).id)) out.push(id);
        });
        return out.sort();
      },

      exerciseCost: (id) => { const u = get().units.find((x) => x.id === id); return u ? drillCost(u, get().units) : 0; },
      exercise: (id, partner, skill) => beginDrill(id, partner, skill),

      tickUnits: (gameHours) => {
        CLOCK.hours = gameHours;
        const day = Math.floor(gameHours / DAY);
        if (day === lastDay) return;
        const month = Math.floor(day / 30);
        const newMonth = lastDay >= 0 && month !== Math.floor(lastDay / 30);
        lastDay = day;
        const me = playerActor();
        if (newMonth) {
          aiRecruitMonth(gameHours, me);
          agingMonth(gameHours, me);
          aiDrillMonth(get().units, me);
          payUpkeepMonth(me);
        }

        if (day % 7 === 0) { const rel = relieveOverflow(get().units); if (rel) set((st) => ({ units: rel, rev: st.rev + 1 })); }
        // A unit that has left the province it was placed in is on no zone (P-050).
        if (get().units.some((u) => u.zone !== undefined && zoneProvince(u.zone) !== u.location)) {
          set((s) => ({ units: s.units.map((u) => (u.zone !== undefined && zoneProvince(u.zone) !== u.location ? { ...u, zone: undefined } : u)), rev: s.rev + 1 }));
        }

        /* -- academies finished ------------------------------------------------ */
        const builtNow = Object.entries(get().building).filter(([, until]) => gameHours >= until).map(([pid]) => Number(pid));
        if (builtNow.length) {
          const madeNow = new Map(builtNow.map((pid) => [pid, get().makes[pid]]));
          set((s) => {
            const building = { ...s.building };
            let installations = s.installations;
            const makes = { ...s.makes };
            const baseAt = { ...s.baseAt };
            for (const pid of builtNow) {
              delete building[pid];
              const at = baseAt[pid];
              delete baseAt[pid];
              const kind = makes[pid] ?? 'ACADEMY';
              delete makes[pid];
              const owner = useWorldStore.getState().provinces.get(pid)?.nationId ?? '';
              const cur = homeBase(installations, pid, kind);
              const paid = get().baseCost(pid, kind);
              installations = cur
                ? installations.map((i) => (i === cur ? { ...i, level: i.level + 1, added: (i.added ?? 0) + 1, since: gameHours, paid: (i.paid ?? 0) + paid } : i))
                : [...installations, { id: `${owner}:${kind}:${pid}`, nation: owner, province: pid, kind, level: 1, added: 1, since: gameHours, paid, ...(at === undefined ? {} : { zone: at }) }];
            }
            return { building, makes, baseAt, installations, rev: s.rev + 1 };
          });
          for (const pid of builtNow) notify('INFO', `New base ready in ${useWorldStore.getState().provinces.get(pid)?.name}`, 'You can recruit there now.', undefined, signOfBase(madeNow.get(pid) ?? 'ACADEMY'));
        }

        /* -- obstacles finished (slice 12a) ------------------------------------------ */
        const laid = Object.entries(get().laying).filter(([, l]) => gameHours >= l.until);
        if (laid.length) {
          set((s) => {
            const laying = { ...s.laying };
            const mines = { ...s.mines };
            for (const [pid, l] of laid) {
              delete laying[Number(pid)];
              // Only if we still hold the district: a belt laid under the enemy's feet is theirs to clear.
              if (controllerOf(Number(pid)) === (useWorldStore.getState().provinces.get(Number(pid))?.nationId ?? '')) mines[Number(pid)] = l.tier;
            }
            return { laying, mines, rev: s.rev + 1 };
          });
        }

        /* -- units changing base (S7b) ------------------------------------------------- */
        const landing = get().units.filter((u) => u.order?.kind === 'TRANSFER' && gameHours >= u.order.until);
        for (const u of landing) {
          const deck = u.order?.kind === 'TRANSFER' ? u.order.deck : undefined;
          if (deck) { const next = landOnDeck(u, deck); set((s) => ({ units: s.units.map((x) => (x.id === u.id ? next : x)), rev: s.rev + 1 })); continue; }
          const o = u.order as { dest: number; must?: true }, kind = RAISED_AT[domainOfType(u.type)], inst = usableBases(u.nation, kind).find((i) => i.province === o.dest);
          const in_ = inst ? !!o.must || !flies(u.type) || get().occupancy(inst) < get().capacity(inst) : domainOfType(u.type) === 'land' && controllerOf(o.dest) === u.nation;
          // turned back: it never left the base it stood at, unless that is gone too
          const next = in_ ? { ...u, location: o.dest, order: undefined } : usableBases(u.nation, kind).some((i) => i.province === u.location) || controllerOf(u.location) === u.nation ? { ...u, order: undefined } : leaveBase({ ...u, order: undefined }, false) ?? u;
          set((s) => ({ units: s.units.map((x) => (x.id === u.id ? next : x)), rev: s.rev + 1 }));
          if (u.nation !== me) continue;
          const name = useWorldStore.getState().provinces.get(o.dest)?.name;
          if (in_) notify('INFO', `${unitName(u)} is based in ${name}`, undefined, true); else notify('MEDIUM', `${unitName(u)} turns back`, inst ? `Every place in ${name} was taken before it landed.` : `The base in ${name} is no longer ours to use.`);
        }

        /* -- units formed ------------------------------------------------------- */
        const formed = get().units.filter((u) => u.order?.kind === 'FORMING' && gameHours >= u.order.until);
        if (formed.length) {
          // Each adds the average unit's share of its domain as it stood the
          // day before it joined — so the units still add up to the force.
          const add = new Map<string, number>();
          for (const u of formed) {
            add.set(u.id, joinPower(u.nation, u, get().units));
          }
          set((s) => ({
            units: s.units.map((u) => (add.has(u.id) ? { ...u, strength: (u.order?.kind === 'FORMING' && u.order.back) || 1, order: undefined, ...(u.order?.kind === 'FORMING' && u.order.refit ? {} : { raised: add.get(u.id) }) } : u)),
            rev: s.rev + 1,
          }));
          publishRaisedOf(get().units);
          for (const u of formed) if (u.nation === me && !(u.order?.kind === 'FORMING' && u.order.back && !u.order.refit)) notify('MEDIUM', `${unitName(u)} is ready`, u.order?.kind === 'FORMING' && u.order.refit ? (u.order.back ? 'Called up out of the reserve and in service.' : 'Back from the workshops and in service.') : 'Formed, equipped and in service.', undefined, signOfUnit(u.type));
        }

        /* -- marches ----------------------------------------------------------- */
        // an enemy in the next province is met at the border, a day after setting out (CONTACT_HOURS), not at its middle
        const held = new Map<number, Set<string>>();
        if (get().units.some((u) => u.order?.kind === 'MOVE')) for (const x of get().units) if (standsOn(x, mainZone(x.location))) (held.get(x.location) ?? held.set(x.location, new Set()).get(x.location)!).add(x.nation);
        const meets = (u: Unit): boolean => {
          if (u.order?.kind !== 'MOVE' || u.order.path.length < 2 || !drives(u.type)) return false;
          const [from, to] = u.order.path, there = held.get(to);
          if (!there || ![...there].some((n) => mapEnemies(n, u.nation))) return false;
          const at = u.order.legEnd - stageHours(u, from, to, gameHours);
          return gameHours >= (fordAhead(u, from, to) ? u.order.legEnd : at + CONTACT_HOURS);
        };
        // ours have made this turn's way already: they go on when the next turn begins
        const dawn = day % 7 === 0, waits = (u: Unit) => !dawn && u.nation === me;
        if (get().units.some((u) => u.order?.kind === 'MOVE' && !waits(u) && (gameHours >= u.order.legEnd || meets(u)))) {
          const arrived: Unit[] = [];
          // Where hostile brigades stand, by province: a march stops at the
          // first province where it meets them (slice 3: that is a battle).
          const standing = new Map<number, string[]>();
          for (const x of get().units) {
            if (!standsOn(x, mainZone(x.location))) continue;
            const list = standing.get(x.location);
            if (list) list.push(x.nation);
            else standing.set(x.location, [x.nation]);
          }
          // A march no longer takes ground in passing: a district is taken by
          // standing in it (landWar, slice 12a), so a column that moves on
          // leaves nothing behind it but a clock running back.
          const contact = (u: Unit, pid: number) => (standing.get(pid) ?? []).some((n) => mapEnemies(n, u.nation));
          const access = new Map<string, (pid: number) => boolean>();
          const was = new Map(get().units.map((x) => [x.id, x.location]));
          const burnt = new Map<string, number>(), stalled: Unit[] = []; // oil of the legs made now, and who has none for the next
          set((s) => ({
            units: s.units.map((u) => {
              if (u.order?.kind !== 'MOVE' || waits(u)) return u;
              if (gameHours < u.order.legEnd && !meets(u)) return u.nation === me ? { ...u, moved: { w: turnOf(gameHours), left: 0 } } : u;
              let { path, legEnd } = u.order;
              if (gameHours < legEnd) legEnd = gameHours;
              const roads = builtRoads(u.nation);
              // Every leg whose end has passed: step into it — taking it if
              // the enemy holds it and nobody is there to stop us, halting if
              // somebody is.
              const may = access.get(`${u.nation}${domainOfType(u.type)}`) ?? mayDrive(u);
              access.set(`${u.nation}${domainOfType(u.type)}`, may);
              while (path.length > 1 && gameHours >= legEnd) {
                if (contact(u, path[0]) && !((u.nation === me || u.lost === path[0]) && ourSide(u.nation, path[1]))) break;
                // The world may have changed since the order: a peace, a
                // broken alliance. A march stops at ground it may not enter.
                if (!may(path[1])) {
                  path = [path[0]];
                  break;
                }
                const burn = legFuel(u.type, u.model, path[0], path[1], roads) * u.strength * tyres(u.nation);
                if (!canBurn(u, burn, burnt.get(u.nation) ?? 0)) { path = [path[0]]; stalled.push(u); break; }
                if (!cutOff(u)) burnt.set(u.nation, (burnt.get(u.nation) ?? 0) + burn);
                path = path.slice(1);
                const pid = path[0];
                if (contact(u, pid)) break;
                if (path.length > 1) legEnd += stageHours(u, path[0], path[1], legEnd, roads);
              }
              if (path.length === 1) {
                const done: Unit = { ...u, location: path[0], order: undefined, ...arrive(s.units, u, path[0], u.order.zone, capOn), ...(u.nation === me ? { moved: { w: turnOf(gameHours), left: contact(u, path[0]) ? 0 : Math.max(0, Math.min(WEEK, gameHours - legEnd)) } } : {}) };
                arrived.push(done);
                return done;
              }
              // In contact: the march waits on the battle; the next leg starts
              // when it is over.
              if (contact(u, path[0])) legEnd = gameHours + stageHours(u, path[0], path[1], gameHours, roads);
              return { ...u, location: path[0], zone: undefined, aim: contact(u, path[0]) ? arrive(s.units, u, path[0], undefined, capOn).aim : undefined, order: { ...u.order, path, legEnd, ...(u.nation === me ? { arrive: legEnd + marchHours(u, path.slice(1), legEnd) } : {}) }, ...(u.nation === me ? { moved: { w: turnOf(gameHours), left: 0 } } : {}) };
            }),
            rev: s.rev + 1,
          }));
          for (const [n, oil] of burnt) spendBag(n, { OIL: oil }, 'Moving our units');
          // Two enemy columns that swapped ground on the same road met on it: the later-numbered one is stopped
          // where the other now stands, and the battle is fought there (they cannot march through each other).
          {
            const now_ = get().units;
            const moved = now_.filter((x) => domainOfType(x.type) === 'land' && x.strength > 0 && was.get(x.id) !== undefined && was.get(x.id) !== x.location);
            const stopped = new Map<string, number>();
            for (const a of moved) for (const b of moved) {
              if (a.id >= b.id || !mapEnemies(a.nation, b.nation) || gunsQuiet(a.nation, b.nation)) continue;
              if (was.get(a.id) === b.location && was.get(b.id) === a.location) stopped.set(b.id, a.location);
            }
            if (stopped.size) {
              set((s) => ({
                units: s.units.map((x) => {
                  const at = stopped.get(x.id);
                  return at === undefined || x.order?.kind !== 'MOVE' ? x : { ...x, location: at, order: { ...x.order, path: [at, ...x.order.path], legEnd: gameHours + 6 } };
                }),
                rev: s.rev + 1,
              }));
              for (const x of now_) if (stopped.has(x.id) && (x.nation === me || mapEnemies(x.nation, me ?? ''))) notify('HIGH', `Columns meet on the road: battle in ${useWorldStore.getState().provinces.get(stopped.get(x.id)!)?.name}`, `${unitName(x)} ran into the enemy on the march.`);
            }
          }
          for (const u of stalled) if (u.nation === me) notify('HIGH', `${unitName(u)} stops on its way`, 'There is no oil for the next stage. It stays where it is until we have some.');
          for (const u of arrived) {
            if (u.nation === me && !stalled.some((x) => x.id === u.id)) notify('INFO', `${unitName(u)} arrives in ${useWorldStore.getState().provinces.get(u.location)?.name}`, undefined, true);
          }
        }

        finishDrills(gameHours, (headline) => notify('INFO', headline, undefined, true));
      },

      reset: () => {
        lastDay = -1;
        set({ units: [], installations: [], building: {}, makes: {}, baseAt: {}, control: {}, infra: {}, contest: {}, mines: {}, laying: {}, disrupted: {}, works: {}, armed: {}, rev: 0 });
        publishInfra({}); publishRaisedOf([]); // first: what follows reckons the grids, and must not see the last game's dark stations
        useRoadStore.getState().reset(); useRoadCrew.getState().reset();
        useStatsStore.getState().reset();
        useEmblemStore.getState().reset();
        resetStrikes();
        usePeopleStore.getState().reset();
        resetCommand();
        useOverseasStore.getState().reset();
        useRefugeeStore.getState().reset();
        useTimeline.getState().reset();
        useTransition.getState().reset();
        useSecurity.getState().reset();
        useObjectives.getState().reset();
        useDilemmas.getState().reset();
        useReputation.getState().reset();
        resetPledges();
        resetBonds();
        resetStatecraft();
        resetBaseSight();
        resetDeals(); resetUsed();
        resetTradeState(); resetProducers(); resetWarFriends(); resetProxy(); resetFlashpoints(); resetPleas();
        resetTraining();
        resetAccount();
        resetPretexts();
        resetRelief();
        resetBoosts();
        resetAssaults();
        resetRecover();
        resetManpower();
        resetOccupation(); resetAssimilation(); resetDams(); resetCountries(); resetMarks();
        resetStanding();
        resetGoals(); resetAims(); resetAiPlans(); resetMoves(); resetAllies(); resetHappenings();
        resetProvinceLife(); forgetProvinceLife(); resetHome(); resetProjects(); resetVictories(); resetFilm(); resetStories(); resetWorldEvents();
        useReign.getState().reset();
        useLegacy.getState().reset();
        useRiverPorts.getState().reset();
        useBuildingStore.getState().reset(); damWork.first();
        useResearchStore.getState().reset();
        resetWarfare();
        resetStockpiles();
        resetAiTreasury();
        resetWarLedger(); resetWarLosses(); resetCensus(); resetPeoples(); resetAsks(); resetSeats(); resetOutrage(); resetRaze(); resetDisasters(); resetCamps();
        resetWays();
        const me = playerActor();
        if (me) get().ensureOrbat(me);
      },
    }),
    {
      name: 'aetherion-units',
      version: 5,
      // Written on the autosave, not on every order (lib/deferredStorage).
      storage: deferredStorage<Partial<UnitState>>(),
      partialize: (s) => ({ units: s.units, installations: s.installations, building: s.building, makes: s.makes, baseAt: s.baseAt, control: s.control, infra: s.infra, contest: s.contest, mines: s.mines, laying: s.laying, disrupted: s.disrupted, works: s.works, armed: s.armed }),
      migrate: (persisted, from) => {
        const p = (persisted ?? {}) as Partial<UnitState>;
        // Installations arrived with version 2: re-seed them from the units.
        if (from < 2) {
          const units = p.units ?? [];
          const nations = [...new Set(units.map((u) => u.nation))];
          return { ...p, installations: nations.flatMap((n) => seedInstallations(n, units.filter((u) => u.nation === n))), building: {}, control: {} };
        }
        if (from < 3) return { ...p, control: {}, infra: {} };
        if (from < 4) return { ...p, armed: {}, infra: {}, contest: {}, mines: {}, laying: {}, disrupted: {}, works: {} };
        if (from < 5) return { ...p, contest: {}, mines: {}, laying: {}, disrupted: {}, works: {} };
        return p;
      },
      onRehydrateStorage: () => (state) => {
        if (state) {
          publishRaisedOf(state.units);
          publishInfra(state.infra ?? {});
        }
      },
    },
  ),
);

let fighting: { wars: unknown; who: Set<string> } = { wars: null, who: new Set() };
/** Is this country in a war, its own or a friend's? */
export const fightsNow = (nation: string): boolean => {
  const { wars } = useDiplomacyStore.getState();
  if (fighting.wars !== wars) fighting = { wars, who: new Set(Object.values(wars).flatMap((w) => [w.attacker, w.defender, ...w.attackerAllies, ...w.defenderAllies])) };
  return fighting.who.has(nation);
};
/** A war begins: in every province the brigades standing in the fields take post in the town, as many as fit. Returns how many of `whose` did. */
export function takePosts(nations: ReadonlySet<string>, whose?: string): number {
  const s = useUnitStore.getState(), on = new Map<string, number>(), to = new Map<string, number>(), free: Unit[] = [];
  for (const u of s.units) {
    if (!nations.has(u.nation) || domainOfType(u.type) !== 'land' || u.strength <= 0 || !isActive(u) || u.order?.kind === 'MOVE' || controllerOf(u.location) !== u.nation) continue;
    if (u.zone === mainZone(u.location)) on.set(`${u.nation}|${u.location}`, (on.get(`${u.nation}|${u.location}`) ?? 0) + 1); else if (ROLES[u.type]?.holds) free.push(u);
  }
  for (const u of free.sort((a, b) => b.strength - a.strength || (a.id < b.id ? -1 : 1))) { const k = `${u.nation}|${u.location}`, n = on.get(k) ?? 0, z = mainZone(u.location); if (n >= ZONE_CAP || z < 0) continue; on.set(k, n + 1); to.set(u.id, z); }
  if (to.size) useUnitStore.setState({ units: s.units.map((u) => (to.has(u.id) ? { ...u, zone: to.get(u.id) } : u)), rev: s.rev + 1 });
  return whose ? free.filter((u) => u.nation === whose && to.has(u.id)).length : to.size;
}

// however a brigade got there (raised, marched, relieved, loaded), it ends up standing on a zone
export function settleUnits(where: ReadonlySet<number> | 'all' = 'all'): void {
  const s = useUnitStore.getState(), placed = settleOnZones(s.units, capOn, where, fightsNow);
  if (placed) useUnitStore.setState({ units: placed, rev: s.rev + 1 });
}
useUnitStore.subscribe((s, p) => {
  if (s.units === p.units) return;
  const where = changedGround(s.units, p.units);
  if (where === 'all' || where.size) settleUnits(where);
});

// the army of a country is raised when somebody needs to see it: when we are at war with it, that is at once
// (a moment later: this module and diplomacyStore need each other, as in economyStore)
queueMicrotask(() => useDiplomacyStore.subscribe((s, p) => {
  if (s.wars === p.wars) return;
  const was = new Set(Object.values(p.wars).flatMap((w) => [w.attacker, w.defender, ...w.attackerAllies, ...w.defenderAllies])), fresh = new Set(Object.values(s.wars).flatMap((w) => [w.attacker, w.defender, ...w.attackerAllies, ...w.defenderAllies]).filter((n) => !was.has(n)));
  if (fresh.size && useUnitStore.getState().units.length) { const n = takePosts(fresh, playerActor() ?? undefined); if (n && fresh.has(playerActor() ?? '')) notify('MEDIUM', `${n === 1 ? 'One of our brigades takes' : `${n} of our brigades take`} post in the towns`, 'Whoever holds the town of a province holds the province. Move them if you want them elsewhere.'); }
  const me = playerActor(), now = useSimStore.getState().gameHours; if (!me || !useUnitStore.getState().units.some((u) => u.nation === me)) return;
  for (const k in s.wars) { const w = s.wars[k]; if (!p.wars[k] && w.since === now && (w.attacker === me || w.defender === me)) useUnitStore.getState().ensureOrbat(w.attacker === me ? w.defender : w.attacker); }
}));

/** A unit at a base of its own kind in the province it stands in (an army base for brigades, an air base for squadrons, a naval base for ships). */
export function onBase(u: Pick<Unit, 'nation' | 'type' | 'location'>): boolean {
  const kind = RAISED_AT[domainOfType(u.type)];
  return useUnitStore.getState().installations.some((i) => i.nation === u.nation && i.province === u.location && i.kind === kind);
}
/** Strength a unit regains in a day standing idle on friendly ground (config/combat RECOVERY): faster on a base. */
export const recoveryPerDay = (u: Pick<Unit, 'nation' | 'type' | 'location'>): number => RECOVERY.idlePerDay * (domainOfType(u.type) === 'land' ? work.heal(u.nation, u.location) : 1) * (onBase(u) ? RECOVERY.onBase * (domainOfType(u.type) === 'naval' ? NAVAL.yardMend : 1) : 1);

/** The army a country would raise today, facing these. */
export const raisedAs = (nation: string, facing: readonly string[]): Unit[] => spreadStacks(asBooked(nation, buildOrbat(nation, now(), facing)), new Set(provincesOf(nation)), ZONE_CAP);

/** Why a squadron, battery or silo cannot go for this target, or null. */
export function strikeWhyNot(u: Unit, mission: MissionKind, target: number, strike?: StrikeTarget): string | null {
  const units = useUnitStore.getState().units, world = useWorldStore.getState();
  const type = MISSILE_RANGE_KM[u.type] === undefined ? undefined : MISSILES[missileOf(u)];
  if (type && !u.loaded && roundsOf(u.nation)[missileOf(u)] <= 0) return `We have none left: ${type.name.toLowerCase()}s. Load another type`;
  if (type && !type[strike === 'SHIPS' ? 'ships' : 'land']) return strike === 'SHIPS' ? 'It cannot be aimed at ships. Load another type' : 'It is made to hit ships. Load another type';
  if (distanceKm(u.location, target) > reachKm(u)) return type ? 'Out of range. Load a type that goes further, or move closer' : 'Out of range of its base. Pick a closer base or base it nearer first.';
  if (mission === 'STRIKE' && strike === 'PORT' && !provinceCoastal(world.provinces.get(target)!)) return 'No port there: it is inland';
  // Aircraft and cruise missiles need the air of every neutral on the way (a ballistic missile goes over it).
  const blocker = type?.as === 'BALLISTIC' ? null : overflightBlocker(u.nation, u.location, target);
  if (blocker) return `${world.nations.get(blocker)?.name ?? blocker} will not let us fly over it`;
  if (mission !== 'STRIKE') return null;
  if (gunsQuiet(controllerOf(target), u.nation)) return QUIET;
  if (strike === 'SHIPS') return units.some((x) => x.location === target && domainOfType(x.type) === 'naval' && x.type !== 'SUBMARINE' && mapEnemies(x.nation, u.nation)) ? null : 'No enemy warships there';
  const foe = (n: string | null | undefined) => !!n && mapEnemies(n, u.nation);
  return foe(controllerOf(target)) || units.some((x) => x.location === target && foe(x.nation)) || leasesAt(target).some((l) => foe(l.owner)) ? null : "Nothing of the enemy's there to strike";
}

jobKinds.base = {
  until: (id) => useUnitStore.getState().building[Number(id.slice(5))] ?? null, pid: (id) => Number(id.slice(5)),
  shift: (ids, h) => useUnitStore.setState((s) => { const building = { ...s.building }; for (const id of ids) { const pid = Number(id.slice(5)); if (building[pid] !== undefined) building[pid] += h; } return { building, rev: s.rev + 1 }; }),
  name: (id) => { const s = useUnitStore.getState(), pid = Number(id.slice(5)); return `${INSTALLATION_LABEL[s.makes[pid] ?? 'ACADEMY']} in ${useWorldStore.getState().provinces.get(pid)?.name ?? ''}`; },
};

/** What raising a base (or enlarging it) costs, a turn at a time. */
export const basePrice = (kind: InstallationKind, pid: number): Price => { const s = useUnitStore.getState(), p = useWorldStore.getState().provinces.get(pid)!, level = s.installations.find((i) => i.province === pid && i.kind === kind)?.level ?? 0; return priceEach(s.baseCost(pid, kind), stockToBuild(BASE_CODE[kind], level + 1), buildTimeDays(p, kind === 'ACADEMY' ? 'fortification' : kind === 'AIR_BASE' ? 'airfield' : 'port', level)); };
