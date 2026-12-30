/**
 * ============================================================================
 *  AETHERION — THE LAND WAR, DAY BY DAY  (WAR_MODEL slice 3)
 * ============================================================================
 *  Once a game-day, for every war on the map — the player's, and since
 *  slice 8b every war between two AI powers too:
 *
 *    1  both sides' orders of battle are on the map (raised the day it starts)
 *    2  every province with both sides' brigades in it is a battle: one day of
 *       sim/combat, losses applied, artillery firing in from next door
 *    3  a brigade broken below half strength falls back to an adjacent
 *       province its side holds — or, with nowhere to go, surrenders
 *    4  a battle with one side left is over: the attacker takes the province,
 *       or the defender has held it — and every unit in it has it on its record
 *    5  units out of contact on their own ground take replacements
 *    6  every side the player does not command has the AI commander: it
 *       counter-marches on incursions, mans its frontier (the covering
 *       force), and attacks weekly where it can bring 3:1
 *    7  peace: what was occupied and not transferred goes back, and every
 *       unit standing on foreign ground goes home
 *    8  each war's front is published from the provinces held (controlChannel)
 *
 *  Deterministic throughout: provinces in id order, units by id.
 */
import { SNOW } from '@/config/seasons';
import { snowIn } from '@/sim/seasons';
import { die, zonePeople } from '@/store/census';
import { civiliansKilled } from '@/store/warfare';
import { jobOf, roleOf } from '@/config/unitJobs';
import { whole, type Bits } from '@/sim/bits';
import { angryYield } from '@/sim/homeChannel';
import { givesPassage, type TreatyType } from '@/config/diplomacy';
import { PRESTIGE, gainPrestige, losePrestige } from '@/store/prestige';
import { turnWord } from '@/lib/turnText';
import { phaseOf, pursuitLoss, retreatMorale, formClusters, clusterCap, stalemate, type Phase } from '@/sim/battle';
import { abroadBag, carriedAfter, hunger, seasonOf, type SupplyMob } from '@/sim/zoneMove';
import { specOf } from '@/config/unitSpecs';
import { shellsBag, spendBags, stockOf } from '@/store/stockpiles';
import { SEASON_MOVE, WEATHER, SUPPLY as CARRIED, WAR_SCORE, SEA_WAR } from '@/config/combatDictionary';
import { BATTLE, MORALE, COMPETENCE, UNIT_STATE } from '@/config/combatDictionary';
import { SCORE } from '@/config/diplomacyDictionary';
import { engagementSeed } from '@/sim/luck';
import { fireFactor, moraleOf, learn } from '@/sim/competence';
import { siegeEffects, isShutIn } from '@/sim/siegeChannel';
import { leaseAt, leaseRev, leasesOf } from '@/sim/leaseChannel';
import { ringsDay, siegeDay, siegeAt, rationOf, stormedToday, cityFell, dropSettled, onSiegeScore, resetSieges } from '@/store/siegeWar';
import { onBattlesLoaded, saveBattles, type Battle } from '@/store/landBattles';
import { useWarLedger, type ScoreKind } from '@/store/warLedger';
import { gloried } from '@/store/warMood';
import { SPACE } from '@/config/warfare';
import { PLAIN } from '@/config/models';
import { DESIGNS, pieces, unitOf } from '@/config/armsDictionary';
import { addMade } from '@/store/plants';
import { leaveFallen } from '@/store/leaveFallen';
import { recordStrike } from '@/store/strikeStore';
import { work } from '@/sim/buildingChannel';
import { commandSteadies, commandSupply } from '@/sim/commandChannel';
import { recordBattle } from '@/store/timeline';
import { note, noteTurn, weigh, type Side, type StoryKey } from '@/sim/battleReport';
import { menLost, ourSide, reportOf, tellBattle } from '@/store/battleNews';
import { leaderOf } from '@/store/command';
import { generalsFought } from '@/store/training';
import { TIMELINE } from '@/config/timeline';
import { localForceOf } from '@/store/localDefence';
import { reachesAt } from '@/sim/reaches';
import { REACH as RIVER_REACH } from '@/config/reaches';
import { COMBAT, ROLES, SUPPLY, DETECTION, TERRAIN_COMBAT, OFFENSIVE, COVER, URBAN_DENSITY, ROUTING } from '@/config/combat';
import { POSTURES, MINES, FATIGUE, CENTRE, OCCUPIED } from '@/config/hardWar';
import { centreOf, centreWeight, centreResistance } from '@/sim/centre';
import { publishOccupation } from '@/sim/occupationChannel';
import { pushUnrest } from '@/store/emblemStore';
import { skyReader } from '@/store/sky';
import { KM_PER_UNIT, EXPERIENCE } from '@/config/units';
import { operationsDay } from '@/store/operations';
import { useStatsStore } from '@/store/statsStore';
import type { WarTally } from '@/config/stats';
import { aiDoctrineDay, resetAiDoctrine } from '@/store/aiDoctrine';
import { fromAllSides, garrisonCities, inCity, objectiveOf, planWorth, reliefReady, resetAiCampaign, siegeWeek } from '@/store/aiCampaign';
import { AI_CAMPAIGN } from '@/config/aiDictionary';
import { resetTemper } from '@/store/aiTemper';
import { RAID, LOCAL } from '@/config/hardWar';
import { captureDays, stepGrip, wearOn, type HoldInput } from '@/sim/hold';
import { NAVAL } from '@/config/naval';
import { portCell } from '@/sim/naval';
import { DEV_SLOTS } from '@/config/infrastructure';
import { WAR_RULES } from '@/config/war';
import { seenSet } from '@/sim/detection';
import { agentsSee } from '@/store/agentState';
import { tiesFrom, coverage } from '@/sim/intelligence';
import { yearsElapsed } from '@/sim/growth';
import { supplyField, supplyLevel, supplyFactor, reachFrom, type SupplyLines } from '@/sim/supply';
import { isKnockedOut, knockedOut } from '@/sim/damageChannel';
import { bunkerOn, bunkerTier } from '@/store/bunkers';
import { BUNKER } from '@/config/levels';
import { ZONE_WAR } from '@/config/zoneWar';
import { aimOf, arrive, mainZone, standsOn } from '@/store/zonePlace';
import { townUnderFire } from '@/store/townHealth';
import { isLake, zoneById, zoneProvince, zonesOf } from '@/sim/zones';
import { battlefield, breaks, givesGround, hides, hurtBy, reckon } from '@/store/zoneFight';
import { landWorth } from '@/sim/worth';
import { RAIL_SEVERED_SUPPLY, SAM_RANGE_KM } from '@/config/air';
import { TERRITORY } from '@/config/territory';
import { attritionOf, effectOf, crossingSpeed } from '@/sim/terrain';
import { TERRAIN_EFFECTS } from '@/config/terrain';
import { CLOCK, withBond, domainOfType, isActive, isIdle, unitName, type Unit } from '@/sim/units';
import { neighbours, landmass } from '@/sim/graph';
import { distanceKm, roadTier, latitudeOf } from '@/sim/movement';
import { inDefencePact, pactPartnersOf } from '@/sim/diplomacy';
import { publishControl } from '@/sim/controlChannel';
import { capitalProvinceOf } from '@/sim/territory';
import { baseInfra } from '@/sim/infrastructure';
import { devIndex } from '@/config/economy';
import { perCapitaFor } from '@/sim/economy';
import { ALLIES } from '@/config/allies';
import { wishOf } from '@/store/allyState';
import { capOn } from '@/store/baseRoom';
import { warOwnerOf, resetRouteMemo, dryTanks, unitsOf, useUnitStore, recoveryPerDay, mapEnemies, gunsQuiet, talksHold, controllerOf, coBelligerents, mapSides, landBorder, seaOpen, stackFull, routeImpossible } from '@/store/unitStore';
import { takeApart } from '@/store/research';
import { pairKey } from '@/sim/diplomacy';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { useEconomyStore } from '@/store/economyStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { hard } from '@/store/hardness';
import { gameDate } from '@/lib/format';
import type { Severity } from '@/types';

const DAY = 24;
let lastDay = -1;
/** Who has fought in each battle so far, for the records when it ends. */
/** Each side's supply field, until control or the alliances change. */
const fieldCache = new Map<string, { key: string; field: SupplyLines; day: number }>();
/** The same lines round the severed railways, kept while neither the lines nor the railways change. */
const clearCache = new Map<string, { key: string; field: SupplyLines }>();
/** What `n`'s supply field depends on: the states whose ground it may cross
 *  (itself, pact mates, alliance partners) and every occupation of ground one
 *  of them owns or holds. */
const supplyKeys = new Map<string, { treaties: unknown; control: unknown; wars: string; rev: string; key: string }>();
/** Who is at war with whom, as a string: the `wars` OBJECT is replaced every
 *  game-day as fronts and exhaustion move, so keying a cache on its identity
 *  retraced every belligerent's supply lines daily (a 60-nation coalition war
 *  spent 12 s of a game-day there). Its MEMBERSHIP is what a line depends on. */
let warsSig = '';
let warsSigDay = -1;
function currentWarsSig(): string {
  const day = Math.floor(useSimStore.getState().gameHours / 24);
  if (day !== warsSigDay) {
    warsSigDay = day;
    warsSig = mapWars().map((w) => `${w.attackers.join('+')}>${w.defenders.join('+')}`).join(',');
  }
  return warsSig;
}
function supplyKey(n: string, treaties: Record<string, readonly TreatyType[]>, control: Record<number, string>): string {
  const w = useWorldStore.getState();
  const rev = `${w.provinceCount}:${w.sovereigntyRev}:${leaseRev()}`;
  const hit = supplyKeys.get(n);
  const wars = currentWarsSig();
  if (hit && hit.treaties === treaties && hit.control === control && hit.wars === wars && hit.rev === rev) return hit.key;
  const key = buildSupplyKey(n, treaties, control);
  supplyKeys.set(n, { treaties, control, wars, rev, key });
  return key;
}
function buildSupplyKey(n: string, treaties: Record<string, readonly TreatyType[]>, control: Record<number, string>): string {
  const bound = new Set<string>([n, ...pactPartnersOf(n)]);
  // ...and whoever fights on its side of a war on the map (slice 8c).
  for (const w of mapWars()) {
    if (w.attackers.includes(n)) w.attackers.forEach((x) => bound.add(x));
    else if (w.defenders.includes(n)) w.defenders.forEach((x) => bound.add(x));
  }
  for (const [pk, list] of Object.entries(treaties)) {
    if (!givesPassage(list)) continue;
    const [a, b] = pk.split('|');
    if (a === n) bound.add(b);
    else if (b === n) bound.add(a);
  }
  const owners = useWorldStore.getState().provinces;
  let occ = '';
  for (const [pid, holder] of Object.entries(control)) {
    if (bound.has(holder) || bound.has(owners.get(Number(pid))?.nationId ?? '')) occ += `${pid}:${holder},`;
  }
  return `${[...bound].sort().join(',')}|${occ}|${leasesOf(n).map((l) => `${l.province}${l.kind}`).join(',')}`;
}
/** GEOINT coverage per observer>foe, read monthly (see the seen pass). */
const geointCache = new Map<string, { month: number; treaties: unknown; severed: unknown; value: number }>();
/** What each side saw at the last pass: observer -> enemy unit ids. */
let seen = new Map<string, Set<string>>();
/** Has `observer` seen enemy unit `id`? Before any pass: no. */
export function seenBy(observer: string): ReadonlySet<string> | undefined {
  // The look round is taken once a day. We, who sit at the map between two days, also see what we face the moment a war begins and when a saved game is opened:
  // a plan made then would else count nobody in our way. The same state always gives the same view.
  if (observer !== playerActor()) return seen.get(observer);
  const wars = mapWars(), sig = foesSig(wars, observer);
  if (!sig || sig === lookedAt.get(observer)) return seen.get(observer);
  const { units } = useUnitStore.getState(), { gameHours } = useSimStore.getState();
  if (fresh?.units !== units || fresh.sig !== sig || fresh.at !== gameHours) fresh = { units, sig, at: gameHours, seen: lookAround(units, wars, gameHours, observer).get(observer) };
  return fresh.seen;
}
let fresh: { units: readonly Unit[]; sig: string; at: number; seen: ReadonlySet<string> | undefined } | null = null;
/** Whom each side faced when the last look round was taken. */
let lookedAt = new Map<string, string>();
const foesSig = (wars: ReturnType<typeof mapWars>, n: string): string => wars.flatMap((w) => (w.attackers.includes(n) ? w.defenders : w.defenders.includes(n) ? w.attackers : [])).sort().join();

/** What each side at war sees of the other (sim/detection), or only what `only` sees. */
function lookAround(units: readonly Unit[], wars: ReturnType<typeof mapWars>, gameHours: number, only?: string): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const ds = useDiplomacyStore.getState();
  // Satellite coverage moves with budgets over years and with alliances —
  // read once a month per pair, or when the treaties change.
  const month = Math.floor(gameHours / (30 * DAY));
  let ties: ReturnType<typeof tiesFrom> | null = null;
  const geoint = (obs: string, foe: string, by: 'GEOINT' | 'HUMINT' = 'GEOINT') => {
    const k = `${obs}>${foe}${by === 'GEOINT' ? '' : '|spies'}`;
    const hit = geointCache.get(k);
    if (hit && hit.month === month && hit.treaties === ds.treaties && hit.severed === ds.severed) return hit.value;
    ties ??= tiesFrom(ds);
    // Read at the month's first hour, so the figure is the same whether or
    // not it was cached — a reloaded save must see what the running one did.
    const value = coverage(obs, foe, by, yearsElapsed(month * 30 * DAY), ties);
    geointCache.set(k, { month, treaties: ds.treaties, severed: ds.severed, value });
    return value;
  };
  const landOf = new Map<string, Unit[]>();
  const orbitsOf = new Map<string, number[]>(), radarsOf = new Map<string, { at: number; km: number }[]>();
  const atWar = new Set(wars.flatMap((w) => [...w.attackers, ...w.defenders]));
  for (const u of units) {
    const km = u.strength > 0 && isActive(u) && atWar.has(u.nation) ? (domainOfType(u.type) === 'naval' && u.type !== 'SUBMARINE' ? DETECTION.shipRadiusKm : SAM_RANGE_KM[u.type] ? DETECTION.radarRadiusKm : 0) : 0;
    if (km) (radarsOf.get(u.nation) ?? radarsOf.set(u.nation, []).get(u.nation)!).push({ at: u.location, km });
    if (domainOfType(u.type) === 'land' && isActive(u) && u.strength > 0) {
      const list = landOf.get(u.nation);
      if (list) list.push(u);
      else landOf.set(u.nation, [u]);
    } else if (u.order?.kind === 'MISSION' && u.order.mission === 'WATCH') {
      const list = orbitsOf.get(u.nation);
      if (list) list.push(u.order.target);
      else orbitsOf.set(u.nation, [u.order.target]);
    }
  }
  for (const w of wars) {
    for (const [mine, theirs, principal] of [[w.attackers, w.defenders, w.defender], [w.defenders, w.attackers, w.attacker]] as const) {
      const foes = theirs.flatMap((f) => landOf.get(f) ?? []);
      for (const obs of mine) {
        if (only && obs !== only) continue;
        const set = seenSet(foes, landOf.get(obs) ?? [], (pid) => controllerOf(pid) === obs, orbitsOf.get(obs) ?? [], Math.min(SPACE.seenCap, geoint(obs, principal)), radarsOf.get(obs) ?? [], agentsSee(obs, principal) ?? geoint(obs, principal, 'HUMINT') * DETECTION.spyShare);
        const prev = out.get(obs);
        out.set(obs, prev ? new Set([...prev, ...set]) : set);
      }
    }
  }
  return out;
}
/** The fight going on in a province, if any (for the battle panel). */
export const battleAt = (pid: number): Battle | undefined => { const main = battles.get(mainZone(pid)); if (main) return main; for (const b of battles.values()) if (b.pid === pid) return b; return undefined; };
/** Every fight in a province, zone by zone; and the fight for one zone. */
export const battlesIn = (pid: number): Battle[] => [...battles.values()].filter((b) => b.pid === pid);
export const battleOn = (zone: number): Battle | undefined => battles.get(zone);
export const battleList = (): Battle[] => [...battles.values()];
export const battlePids = (): number[] => [...new Set([...battles.values()].map((b) => b.pid))];
let battles = new Map<number, Battle>();
/** People of the zone who died while it was fought over: gone from it for good, and on the account of whoever came there. */
function battleDead(b: Battle, zone: number, days: number): number {
  const owner = useWorldStore.getState().provinces.get(b.pid)?.nationId ?? '', n = die(b.pid, Math.min(TIMELINE.civilianMost, zonePeople(zone) * TIMELINE.civilianPerDay * days), 'war', zone);
  if (n > 0) civiliansKilled(b.attacker === owner ? b.defender : b.attacker, owner, n);
  return n;
}
onBattlesLoaded((b) => { battles = b; });

function notify(severity: Severity, headline: string, detail?: string) {
  useNotificationStore.getState().push({
    id: crypto.randomUUID(),
    gameDate: gameDate(useSimStore.getState().gameHours),
    category: 'MILITARY',
    severity,
    headline,
    detail,
  });
}

const provinceName = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '?';
const nationName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;

/** The wars fought on the map: every war (slice 8b), each side its
 *  principal and the co-belligerents that can reach it, by land (8c) or by
 *  sea (sealift) — unitStore.mapSides. */
export interface MapWar { pk: string; attacker: string; defender: string; attackers: string[]; defenders: string[] }
export function mapWars(): MapWar[] {
  const out: MapWar[] = [];
  for (const [pk, w] of Object.entries(useDiplomacyStore.getState().wars)) out.push({ pk, attacker: w.attacker, defender: w.defender, ...mapSides(w) });
  return out.sort((a, b) => (a.pk < b.pk ? -1 : 1));
}

/** Write `winner`'s score over `loser` into the record of the war they fight (store/warLedger): battles, ground, sieges and losses, each by name. */
export function score(winner: string, loser: string, kind: ScoreKind, amount: number): void {
  if (amount <= 0) return;
  gloried(winner, loser, amount);
  for (const w of mapWars()) {
    const side = w.attackers.includes(winner) && w.defenders.includes(loser) ? 'attacker' : w.defenders.includes(winner) && w.attackers.includes(loser) ? 'defender' : null;
    if (side) return useWarLedger.getState().addScore(w.pk, side, kind, amount);
  }
}
onSiegeScore((winner, loser, what, weight) => score(winner, loser, 'siege', (what === 'fell' ? WAR_SCORE.siegeFell : WAR_SCORE.siegeBroken) * weight));

/** The other principal of `w`, seen from `side`'s side. */
export const foeIn = (w: MapWar, side: string): string => (w.attackers.includes(side) ? w.defender : w.attacker);

/** Who `nation` is fighting on the map, principals and co-belligerents. */
export function mapFoesOf(nation: string): string[] {
  const out = new Set<string>();
  for (const w of mapWars()) {
    if (talksHold(w.pk)) continue; // a ceasefire: nobody to shoot at
    if (w.attackers.includes(nation)) w.defenders.forEach((f) => out.add(f));
    else if (w.defenders.includes(nation)) w.attackers.forEach((f) => out.add(f));
  }
  return [...out].sort();
}

/** Every (side, foe) pair a commander takes on: the opposing principal
 *  always, and any opposing co-belligerent it shares a border with (8c). */
function commandPairs(wars: MapWar[], me: string | null): [string, string][] {
  const out = new Map<string, [string, string]>();
  for (const w of wars) {
    if (talksHold(w.pk)) continue;
    for (const [mine, theirs, principal] of [[w.attackers, w.defenders, w.defender], [w.defenders, w.attackers, w.attacker]] as const) {
      for (const s of mine) {
        if (s === me) continue;
        for (const f of theirs) if (f === principal || landBorder(s, f)) out.set(`${s}>${f}`, [s, f]);
      }
    }
  }
  return [...out.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([, v]) => v);
}

/** The ground the wars left behind (slice 8c, replacing the per-war peace
 *  step): whenever the wars change, occupation by anyone no longer at war
 *  with the owner goes back, and brigades stranded on ground they may not
 *  stand on — a former enemy's, now at peace — go home. One rule for a
 *  peace, an ally dropping out and a coalition dissolving. */
let settledWars: unknown = null;
function settle() {
  // Keyed on who is at war with whom, not on the wars object — that is
  // replaced every day as fronts and exhaustion move.
  const sig = mapWars().map((w) => `${w.attackers.join('+')}>${w.defenders.join('+')}`).join(',');
  if (sig === settledWars) return;
  settledWars = sig;
  const provinces = useWorldStore.getState().provinces;
  const d = useDiplomacyStore.getState();
  useUnitStore.setState((s) => {
    let control = s.control;
    for (const [pidS, occ] of Object.entries(s.control)) {
      const owner = provinces.get(Number(pidS))?.nationId ?? '';
      if (occ === owner || !mapEnemies(occ, owner)) {
        if (control === s.control) control = { ...s.control };
        delete control[Number(pidS)];
      } else {
        // his own war is over and he only helps in another: what he holds belongs to whoever's war that is (spec 15.5)
        const whose = warOwnerOf(occ, owner);
        if (whose !== occ) { if (control === s.control) control = { ...s.control }; control[Number(pidS)] = whose; }
      }
    }
    // A clock only runs against someone we are at war with.
    let contest = s.contest;
    for (const [pidS, g] of Object.entries(s.contest)) {
      const holder = control[Number(pidS)] ?? provinces.get(Number(pidS))?.nationId ?? '';
      if (!mapEnemies(g.by, holder)) {
        if (contest === s.contest) contest = { ...s.contest };
        delete contest[Number(pidS)];
      }
    }
    const holderOf = (pid: number) => control[pid] ?? provinces.get(pid)?.nationId ?? '';
    const mayStand = (n: string, holder: string) =>
      holder === n || mapEnemies(n, holder) || coBelligerents(n, holder) || inDefencePact(n, holder) || givesPassage(d.pairMods(n, holder).treaties);
    let moved = false;
    const units = s.units.map((u) => {
      if (domainOfType(u.type) !== 'land') return u;
      const holder = holderOf(u.location);
      if (!holder || mayStand(u.nation, holder) || leaseAt(u.location, u.nation)?.host === holder) return u; // (a base leased from the holder is theirs to stand in, S7b)
      const home = provincesOf(u.nation);
      if (!home.length) return u;
      moved = true;
      const nearest = home.reduce((best, p) => (distanceKm(u.location, p) < distanceKm(u.location, best) ? p : best), home[0]);
      return { ...u, location: nearest, order: undefined };
    });
    return control === s.control && contest === s.contest && !moved ? s : { control, contest, units, rev: s.rev + 1 };
  });
  for (const [pid, bt] of [...battles]) if (!mapEnemies(bt.attacker, bt.defender)) battles.delete(pid);
  publishFronts();
}

/** Where `n`'s supply starts (GDD 18.2's domestic hub): its capital, if it
 *  holds it — with it lost, all the home ground it still holds — and the home
 *  ground it holds on every OTHER landmass, its own depot. Hawaii and Kyushu
 *  are not cut off from Washington and Tokyo for want of a road; a pocket
 *  encircled on the capital's own landmass still is. `ok`: a hub must pass
 *  it (a severed rail line). */
/** Large pieces of the home ground that no longer join the capital's: each feeds itself, from its largest town. */
function cutOffCentres(capital: number, held: readonly number[]): number[] {
  const left = new Set(held), out: number[] = [], W = useWorldStore.getState().provinces;
  for (const start of [capital, ...held]) {
    if (!left.delete(start)) continue;
    const piece = [start];
    for (let i = 0; i < piece.length; i++) for (const nb of neighbours(piece[i])) if (left.delete(nb)) piece.push(nb);
    if (start !== capital && piece.length >= held.length * SUPPLY.feedsItself) out.push(piece.reduce((a, b) => ((W.get(b)?.data.population ?? 0) > (W.get(a)?.data.population ?? 0) ? b : a)));
  }
  return out;
}
function hubs(n: string, ok: (pid: number) => boolean): number[] {
  const capital = capitalProvinceOf(n);
  const held = provincesOf(n).filter((pid) => controllerOf(pid) === n && ok(pid));
  // ...and every base it leases abroad (S7b)
  const abroad = leasesOf(n).filter((l) => controllerOf(l.province) === l.host && ok(l.province)).map((l) => l.province);
  if (capital === null || controllerOf(capital) !== n || !ok(capital)) return [...held, ...abroad];
  const mass = landmass(capital), near = held.filter((pid) => landmass(pid) === mass);
  return [capital, ...cutOffCentres(capital, near), ...held.filter((pid) => landmass(pid) !== mass), ...abroad];
}
/** Whether a province is joined to a country's supply, over its own ground and its friends'. */
export function supplyReach(n: string): (pid: number) => boolean {
  const d = useDiplomacyStore.getState(), friends = new Map<string, boolean>(), owners = useWorldStore.getState().provinces;
  const pass = (pid: number) => { const h = controllerOf(pid); if (h === n) return true; let v = friends.get(h); if (v === undefined) friends.set(h, (v = !!h && (inDefencePact(n, h) || givesPassage(d.pairMods(n, h).treaties) || coBelligerents(n, h)))); return v; };
  const f = supplyField(hubs(n, () => true), pass, (pid) => owners.get(pid)?.nationId === n && controllerOf(pid) === n, hubHead(n));
  return (pid) => supplyLevel(f.get(pid)) > 0;
}
/** A garrison and logistics hub feeds further than an ordinary depot. */
const hubHead = (n: string) => (pid: number): number => (leaseAt(pid, n, 'ACADEMY') ? CARRIED.reach.leased - CARRIED.reach.depot : 0);

/** What the ground has been made into, in fort levels: the forts, the field works, and the bunkers (store/bunkers). Battles, sieges and raids read it. */
function fortTier(pid: number): number {
  const p = useWorldStore.getState().provinces.get(pid);
  if (!p) return 0;
  const built = p.nationId === playerActor() ? (useEconomyStore.getState().built[pid]?.fortification ?? 0) : 0;
  return baseInfra(p, devIndex(perCapitaFor(p.nationId))).fortification + built + (useUnitStore.getState().works[pid] ?? 0) + bunkerTier(pid);
}

export const fortTierOf = (pid: number): number => fortTier(pid);
/** What the ground of one zone was made into: the province's works, and the bunkers that stand on it. */
export const fortOn = (pid: number, zone: number): number => { const n = bunkerOn(zone); return fortTier(pid) - bunkerTier(pid) + (n ? BUNKER.levels[n - 1].fort : 0); };
/** Days before whoever stands on the main zone, with nobody of theirs on it, has the province: its police and militia hold out no longer than this. */
export const daysToHold = (i: HoldInput): number => Math.min(ZONE_WAR.walkInDays, captureDays(i));

/** What a district's resistance is made of, for `garrison` brigades of the
 *  taker standing in it (slice 12a). One place, so the clock and the panel's
 *  forecast read the same figure. */
/** Weight of a province's urban centre (P-050): its people, and the seat of government. */
const weightMemo = new Map<number, number>();
export function centreWeightOf(pid: number): number {
  const hit = weightMemo.get(pid);
  if (hit !== undefined) return hit;
  const p = useWorldStore.getState().provinces.get(pid);
  const w = centreWeight(p?.data.population ?? 0, !!p && capitalProvinceOf(p.nationId) === pid);
  weightMemo.set(pid, w);
  return w;
}
const gdpTotals = new Map<string, number>();
/** Totals of a country hold only while its borders do: land that changes owner counts from that hour, in a running game as in a loaded one. */
let totalsRev = -1;
function freshTotals(): void { const rev = useWorldStore.getState().sovereigntyRev; if (rev !== totalsRev) { totalsRev = rev; weightMemo.clear(); gdpTotals.clear(); weightTotals.clear(); } }
const gdpTotalOf = (owner: string): number => { freshTotals(); let t = gdpTotals.get(owner); if (t === undefined) { t = provincesOf(owner).reduce((n, pid) => n + owners_gdp(pid), 0); gdpTotals.set(owner, t); } return t; };
/** What a province is worth in a war (S7, D2 SCORE): its city and whether it is the capital, its coast, and what it earns of its country's output. */
export function valueOf(pid: number): number {
  const owner = useWorldStore.getState().provinces.get(pid)?.nationId ?? '';
  return centreWeightOf(pid) + (portCell(pid) !== null ? SCORE.port : 0) + Math.min(SCORE.outputMost, SCORE.output * owners_gdp(pid) / Math.max(1, gdpTotalOf(owner)));
}
/** Brigades of the holder standing ON the centre zone (a unit placed there garrisons the city). */
function mannedOnCentre(pid: number): number {
  const p = useWorldStore.getState().provinces.get(pid);
  const z = centreOf(pid, p?.centroid);
  if (!z) return 0;
  const holder = controllerOf(pid);
  return useUnitStore.getState().units.filter((u) => u.zone === z.id && u.location === pid && u.nation === holder && u.strength > 0 && domainOfType(u.type) === 'land').length;
}

export function holdInput(pid: number, garrison: number, liberation: boolean): HoldInput {
  const p = useWorldStore.getState().provinces.get(pid);
  const areaKm2 = (p?.data.area ?? 0) * KM_PER_UNIT * KM_PER_UNIT;
  const st = useUnitStore.getState();
  return {
    areaKm2,
    density: areaKm2 > 0 && p ? p.data.population / areaKm2 : 0,
    urbanLine: URBAN_DENSITY,
    fortTier: fortTier(pid),
    groundDefence: effectOf(pid, 'defence'),
    mines: st.mines[pid] ?? 0,
    capital: !!p && capitalProvinceOf(p.nationId) === pid,
    unrest: 0,
    population: p?.data.population ?? 0,
    development: p ? devIndex(perCapitaFor(p.nationId)) : 0,
    local: localForceOf(pid).base,
    river: Math.min(RIVER_REACH.maxReaches, reachesAt(pid).length),
    centre: centreResistance(centreWeightOf(pid), mannedOnCentre(pid)),
    roadTier: roadTier(pid),
    garrison,
    liberation,
  };
}

/** The front a map-fought war stands at: the existing settlement rule
 *  (config/territory) read backwards. Holding a share `s` of the enemy's
 *  provinces is worth the front that would transfer that share at a peace —
 *  nothing below `minFront`, all of `maxShare` at 100. Each side's holdings
 *  push the front its own way. */
export function frontFromHoldings(attackerShare: number, defenderShare: number): number {
  const f = (s: number) => (s > 0 ? TERRITORY.minFront + (100 - TERRITORY.minFront) * Math.min(1, s / TERRITORY.maxShare) : 0);
  return Math.max(-100, Math.min(100, f(attackerShare) - f(defenderShare)));
}

export function publishFronts() {
  freshTotals();
  const control = useUnitStore.getState().control;
  const owners = useWorldStore.getState().provinces;
  const occupied = new Map<string, number[]>();
  for (const [pidS, occupier] of Object.entries(control)) {
    const pid = Number(pidS);
    const owner = owners.get(pid)?.nationId;
    if (!owner) continue;
    const k = `${occupier}>${owner}`;
    const list = occupied.get(k);
    if (list) list.push(pid);
    else occupied.set(k, [pid]);
  }
  const fronts = new Map<string, number>();
  // A province counts for more when its urban centre is big (P-050): the war score weighs cities, not just districts.
  const weight = (pid: number) => 1 + CENTRE.front * centreWeightOf(pid);
  const totalOf = (owner: string) => { let t = weightTotals.get(owner); if (t === undefined) { t = provincesOf(owner).reduce((n, pid) => n + weight(pid), 0); weightTotals.set(owner, t); } return t; };
  for (const w of mapWars()) {
    // What a whole side holds of the other principal's ground: an ally's
    // gains push the front as the principal's do.
    const share = (side: string[], owner: string) => side.reduce((n, o) => n + (occupied.get(`${o}>${owner}`) ?? []).reduce((m, pid) => m + weight(pid), 0), 0) / Math.max(1, totalOf(owner));
    fronts.set(w.pk, frontFromHoldings(share(w.attackers, w.defender), share(w.defenders, w.attacker)));
  }
  publishControl(fronts, occupied);
  // ...and the output occupation takes from the owner.
  const lostShare = new Map<string, number>();
  // a besieged city earns nothing for whoever holds it (S4)
  const shutOut = new Map<string, number>();
  for (const [pid, e] of siegeEffects()) { const h = controllerOf(pid), own = owners.get(pid)?.nationId === h; shutOut.set(h, (shutOut.get(h) ?? 0) + owners_gdp(pid) * (1 + CENTRE.income * centreWeightOf(pid)) * e.share * (own ? 1 : OCCUPIED.yield * angryYield(pid))); }
  const victims = new Set([...[...occupied.keys()].map((k) => k.split('>')[1]), ...shutOut.keys()]);
  for (const owner of victims) {
    const gdp = (pid: number) => owners_gdp(pid);
    const all = gdpTotalOf(owner);
    let taken = shutOut.get(owner) ?? 0;
    for (const [k, pids] of occupied) if (k.split('>')[1] === owner) for (const pid of pids) taken += gdp(pid) * (1 + CENTRE.income * centreWeightOf(pid));
    if (all > 0) lostShare.set(owner, Math.min(0.9, taken / all));
  }
  // ...and what the occupier gets back out of it, degraded.
  const gainShare = new Map<string, number>();
  for (const [k, pids] of occupied) {
    const holder = k.split('>')[0];
    const own = gdpTotalOf(holder);
    if (own <= 0) continue;
    const worth = pids.reduce((n, pid) => n + owners_gdp(pid) * (1 + CENTRE.income * centreWeightOf(pid)) * angryYield(pid), 0);
    gainShare.set(holder, Math.min(1, (gainShare.get(holder) ?? 0) + (worth * OCCUPIED.yield) / own));
  }
  publishOccupation(lostShare, gainShare);
}
const owners_gdp = (pid: number): number => useWorldStore.getState().provinces.get(pid)?.data.economy.gdp ?? 0;

/** Units shaken by a city falling: fatigue to take on the next day's pass (P-050). */
const shaken = new Map<string, number>();

/** A province's urban centre has fallen: the loser's streets and army feel it, scaled by what the city weighed. */
function centreFell(pid: number, loser: string, winner: string, gameHours: number): void {
  const w = centreWeightOf(pid);
  pushUnrest(loser, CENTRE.unrest * w);
  for (const u of useUnitStore.getState().units) {
    if (u.nation !== loser || domainOfType(u.type) !== 'land' || u.strength <= 0) continue;
    if (distanceKm(u.location, pid) <= CENTRE.shockKm) shaken.set(u.id, (shaken.get(u.id) ?? 0) + CENTRE.shock * w);
  }
  const me = playerActor();
  if (loser === me) losePrestige(PRESTIGE.loss.province, `${provinceName(pid)} fell`);
  else if (winner === me) gainPrestige(1, `took ${provinceName(pid)}`);
  void gameHours;
}

const weightTotals = new Map<string, number>();
export function resetLandWar() {
  resetAiCampaign();
  resetTemper();
  weightMemo.clear();
  gdpTotals.clear();
  weightTotals.clear();
  resetAiDoctrine();
  resetRouteMemo();
  lastDay = -1;
  frontiers.clear();
  ownerBorders.clear();
  geointCache.clear();
  supplyKeys.clear();
  warsSigDay = -1;
  seen = new Map();
  lookedAt = new Map();
  fresh = null;
  fieldCache.clear();
  clearCache.clear();
  settledWars = null;
  shaken.clear();
  battles = new Map();
  saveBattles(battles);
  resetSieges();
  publishFronts();
}

/** With no war on the map nothing contests a crossing: a brigade shipped to a base of ours docks when it is due (S7b), and one bound for a beach we have no quarrel with now stays home. */
function dockInPeace(gameHours: number) {
  const due = useUnitStore.getState().units.filter((u) => u.order?.kind === 'LANDING' && gameHours >= u.order.until);
  if (!due.length) return;
  const me = playerActor(), to = new Map<string, number | null>();
  for (const u of due) {
    const dest = (u.order as { dest: number }).dest, holder = controllerOf(dest);
    to.set(u.id, holder === u.nation || leaseAt(dest, u.nation, 'ACADEMY')?.host === holder ? dest : null);
  }
  useUnitStore.setState((s) => ({ rev: s.rev + 1, units: s.units.map((u) => { const at = to.get(u.id); return at === undefined ? u : at === null ? { ...u, order: undefined } : { ...u, location: at, order: undefined, zone: leaseAt(at, u.nation, 'ACADEMY')?.zone }; }) }));
  for (const u of due) if (u.nation === me) { const at = to.get(u.id); notify(at === null ? 'MEDIUM' : 'INFO', at === null ? `${unitName(u)} turns back` : `${unitName(u)} docks at ${provinceName(at!)}`, at === null ? 'We have no right to land there any more.' : 'It is at our base there.'); }
}

/** A day of the war on land. The countries think one after another, each in a bite of its own: nothing is held in hand between two of them. */
export function landWarDay(gameHours: number): void { whole(landWarSteps(gameHours)); }
export function* landWarSteps(gameHours: number): Bits {
  const day = Math.floor(gameHours / DAY);
  if (day === lastDay) return;
  lastDay = day;
  CLOCK.hours = gameHours;
  const wars = mapWars();
  const store = useUnitStore.getState();
  const me = playerActor();

  /* -- 7. peace: what the wars that changed left behind ---------------------- */
  settle();
  dropSettled();
  if (wars.length === 0) {
    if (battles.size) battles = new Map();
    saveBattles(battles);
    dockInPeace(gameHours);
    // Peace is when a power prepares (slice 12d): the monthly works pass.
    if (day % 30 === 0) aiDoctrineDay(gameHours, []);
    return;
  }

  /* -- 1. the enemy on the map ------------------------------------------------ */
  {
    const present = new Set(store.units.map((u) => u.nation));
    // Principals first, then allies — and only a few a day: raising an army is
    // the dear step (a coalition of sixty was 3 s on the day it formed), and an
    // ally that arrives next week is still an ally.
    const missing: string[] = [];
    for (const w of wars) for (const n of [w.attacker, w.defender, ...w.attackers, ...w.defenders]) if (!present.has(n) && !missing.includes(n)) missing.push(n);
    for (const n of missing.slice(0, ROUTING.armiesPerDay)) store.ensureOrbat(n);
  }

  /* -- the rings round the cities (S4), from last night's ground: what a garrison eats is decided before supply is traced ------------------------ */
  {
    const taken = ringsDay({ gameHours, units: useUnitStore.getState().units, me, weightOf: centreWeightOf, fortOf: fortTier, capital: (pid) => capitalProvinceOf(useWorldStore.getState().provinces.get(pid)?.nationId ?? '') === pid });
    if (taken.size) useUnitStore.setState((s) => ({ units: s.units.map((u) => (taken.has(u.id) ? { ...u, zone: taken.get(u.id) } : u)), rev: s.rev + 1 }));
  }

  /* -- supply (slice 4): every side's lines, traced from home ------------------ */
  const sides = new Set<string>();
  for (const w of wars) for (const n of [...w.attackers, ...w.defenders]) sides.add(n);
  const d = useDiplomacyStore.getState();
  // At most ROUTING.supplyRetraces lines are retraced a game-day — the stalest
  // first. In a coalition war of sixty nations nearly every side's line changes
  // every day, and retracing them all was 12 s; a line a few days out of date
  // is still a line, and every side is served in turn.
  const retrace = new Set(
    [...sides]
      .filter((n) => fieldCache.get(n)?.key !== supplyKey(n, d.treaties, useUnitStore.getState().control))
      .sort((a, b) => (fieldCache.get(a)?.day ?? -1) - (fieldCache.get(b)?.day ?? -1) || (a < b ? -1 : 1))
      .slice(0, ROUTING.supplyRetraces),
  );
  const roadsOf = (n: string) => {
    const allied = new Map<string, boolean>();
    const passable = (pid: number) => {
      const holder = controllerOf(pid);
      if (holder === n) return true;
      let v = allied.get(holder);
      if (v === undefined) {
        v = !!holder && (inDefencePact(n, holder) || givesPassage(d.pairMods(n, holder).treaties) || coBelligerents(n, holder));
        allied.set(holder, v);
      }
      return v;
    };
    return passable;
  };
  const trace = (n: string) => {
    const owners = useWorldStore.getState().provinces, key = supplyKey(n, d.treaties, useUnitStore.getState().control);
    const field = supplyField(hubs(n, () => true), roadsOf(n), (pid) => owners.get(pid)?.nationId === n && controllerOf(pid) === n, hubHead(n));
    fieldCache.set(n, { key, field, day });
    return field;
  };
  for (const n of [...sides].sort()) if (retrace.has(n) || !fieldCache.has(n)) { yield; trace(n); }
  const cuts = knockedOut('RAIL');
  /** The lines of one side: from home, and past the railways that are cut. */
  const linesOf = (n: string) => {
    const passable = roadsOf(n);
    // The domestic hub is the capital; with it lost, whatever home ground is
    // still held. Reused until THIS side's lines can have changed: its allies,
    // or who holds ground that it or an ally owns or occupies. A province
    // changing hands between two other countries cannot touch them — with
    // every war on the map (slice 8b), retracing every side whenever anything
    // anywhere moved was most of a game-day.
    const key = supplyKey(n, d.treaties, useUnitStore.getState().control);
    const had = fieldCache.get(n);
    let field = had?.key === key ? had.field : undefined;
    // Out of date and not this day's turn: keep the old line (but never go without one).
    if (!field) field = had?.field ?? trace(n);

    // GDD 18.3: a severed rail line cuts the supply that must pass it by 70%.
    // Traced again around every severed province; a unit only reachable
    // through one gets 30% of its line.
    let clear: SupplyLines | null = null;
    // (only a line on ground its own side may use: a railway cut in a war of others changes nothing for it)
    const railsOut = cuts.filter(passable).join();
    if (railsOut) {
      const owners = useWorldStore.getState().provinces, kept = clearCache.get(n), k = `${fieldCache.get(n)!.key}#${railsOut}`; // (as old as the line it is compared with)
      clear = kept?.key === k ? kept.field : supplyField(hubs(n, (pid) => !isKnockedOut(pid, 'RAIL')), (pid) => passable(pid) && !isKnockedOut(pid, 'RAIL'), (pid) => owners.get(pid)?.nationId === n && controllerOf(pid) === n, hubHead(n));
      if (kept?.key !== k) clearCache.set(n, { key: k, field: clear });
    }
    // On ground its side does not hold a force is fed from the supplied ground beside it; with none beside it, it is encircled.
    const world = useWorldStore.getState().provinces;
    const isHome = (pid: number) => world.get(pid)?.nationId === n && controllerOf(pid) === n;
    const legs = new Map<number, number | undefined>(), legsClear = new Map<number, number | undefined>();
    const lineTo = (f: SupplyLines, pid: number): number | undefined => {
      if (f.has(pid) || passable(pid)) return f.get(pid);
      const kept = f === field ? legs : legsClear;
      if (!kept.has(pid)) kept.set(pid, reachFrom(f, pid, isHome));
      return kept.get(pid);
    };
    return { field: field!, clear, lineTo };
  };
  /** Whose lines a force without its own may draw on: whose ground it is comes first, and when his line serves it in full nobody else needs to be asked. */
  const hostsFirst = (n: string, pid: number): string[] => { const host = controllerOf(pid); return [...sides].filter((c) => coBelligerents(c, n)).sort((a, b) => Number(b === host) - Number(a === host)); };
  /** What another side's lines bring to a place. On land none of them starts from they bring nothing, and that is known without a search of all it holds. */
  const starts = new Map<string, Set<number>>();
  const theirLine = (c: string, pid: number) => { let r = starts.get(c); if (!r) starts.set(c, (r = new Set(hubs(c, () => true).map(landmass)))); return r.has(landmass(pid)) ? fieldCache.get(c)?.field.get(pid) : undefined; };
  // Asked ahead for every place where a side has brigades, side by side, so that the map can draw in between; below the answers are at hand.
  const lines = new Map<string, ReturnType<typeof linesOf>>();
  for (const n of [...sides].sort()) {
    yield;
    const l = linesOf(n); lines.set(n, l);
    for (const pid of new Set(unitsOf(n).flatMap((u) => (domainOfType(u.type) === 'land' && isActive(u) ? [u.location] : [])))) {
      if (supplyLevel(l.lineTo(l.field, pid)) > 0) { if (l.clear) l.lineTo(l.clear, pid); }
      else for (const c of hostsFirst(n, pid)) { yield; if (supplyLevel(theirLine(c, pid)) >= 1) break; }
    }
  }
  yield; // (what follows holds the day's brigades in hand until they are put back)
  const units0 = useUnitStore.getState().units;
  // Each side's brigades, gathered once rather than searched for per side.
  const landBy = new Map<string, Unit[]>();
  for (const u of units0) {
    if (domainOfType(u.type) !== 'land' || !isActive(u)) continue;
    const list = landBy.get(u.nation);
    if (list) list.push(u);
    else landBy.set(u.nation, [u]);
  }
  const supplyOf = new Map<string, { level: number; /** Shut in a town: the town's own stores feed it, and it carries nothing beside them. */ town?: true; away?: number }>();
  // Who has surface warships on station where, for supply over the beach.
  const fleets = new Map<number, Set<string>>();
  for (const u of units0) {
    if (domainOfType(u.type) !== 'naval' || u.type === 'SUBMARINE' || u.strength < NAVAL.damagedAt || !isActive(u)) continue;
    const set = fleets.get(u.location) ?? new Set<string>();
    set.add(u.nation);
    fleets.set(u.location, set);
  }
  const seaHeld = (pid: number, n: string) => {
    const cell = portCell(pid);
    const there = cell === null ? undefined : fleets.get(cell);
    if (!there) return false;
    const friend = (x: string) => x === n || coBelligerents(x, n);
    return [...there].some(friend) && ![...there].some((x) => mapEnemies(x, n));
  };
  const dis = useUnitStore.getState().disrupted;
  const anyDisrupted = Object.keys(dis).length > 0;
  const disruptedNear = (pid: number) => (dis[pid] ?? 0) > gameHours || [...neighbours(pid)].some((nb) => (dis[nb] ?? 0) > gameHours);
  const newlyCut: Unit[] = [];
  const stranded: Unit[] = [];
  for (const n of [...sides].sort()) {
    const { field, clear, lineTo } = lines.get(n)!;
    for (const u of landBy.get(n) ?? []) {
      if (u.rebel) { supplyOf.set(u.id, { level: SUPPLY.partialFloor, town: true }); continue; }
      // the town of its province has fallen: nothing reaches it any more
      if (u.lost === u.location && mapEnemies(controllerOf(u.location), n)) { supplyOf.set(u.id, { level: 0 }); if ((u.supply ?? 1) > 0) newlyCut.push(u); continue; }
      // shut in a surrounded city it lives on the city's stores, and on nothing once they are gone (S4)
      const ration = rationOf(u.id);
      if (ration !== undefined) { supplyOf.set(u.id, { level: ration, town: true }); continue; }
      const km = lineTo(field, u.location);
      let level = supplyLevel(km && Math.max(0, km - work.closer(n, u.location)));
      // A logistician's lines hold a thinner line up (store/command).
      if (level > 0 && level < 1) level = Math.min(1, level * (1 + commandSupply(u.id)));
      // A beachhead is supplied over the beach while our side's warships
      // hold the sea off it and the enemy's do not (slice 8d) — as thin as
      // the thinnest land line, the bottom of GDD 18.2's partial band.
      if (level === 0 && seaHeld(u.location, n)) level = SUPPLY.partialFloor;
      if (clear && level > 0 && lineTo(clear, u.location) === undefined) level *= RAIL_SEVERED_SUPPLY;
      // A raid on the depots in or beside it has cut what reaches it (slice 12c).
      if (level > 0 && anyDisrupted && disruptedNear(u.location)) level *= RAID.supplyHit;
      if (level === 0) stranded.push(u);
      else supplyOf.set(u.id, { level, away: Math.round(km ?? 0) });
    }
  }
  // No line home: a force shipped in to a partner (sealift) draws on its
  // host's lines — the best line of any co-belligerent that reaches it.
  for (const u of stranded) {
    let level = 0;
    for (const c of hostsFirst(u.nation, u.location)) { level = Math.max(level, supplyLevel(theirLine(c, u.location))); if (level >= 1) break; }
    supplyOf.set(u.id, { level });
    if (level === 0 && (u.supply ?? 1) > 0) newlyCut.push(u);
  }
  // Copied only where the line changed: most days, for most brigades, it has not.
  // What a brigade needs in enemy land leaves the stores at home every day the line holds; with the line cut, or the stores empty, it lives on what it carries (docs/SPEC_DOMINATION.md 5.1).
  const dried: Unit[] = [], hungryNow: Unit[] = [], bills = new Map<string, { OIL: number; FOOD: number }>(), stores = new Map<string, { OIL: number; FOOD: number }>(), provs = useWorldStore.getState().provinces;
  const snows = new Map<number, number>(), snowNow = (pid: number) => { let v = snows.get(pid); if (v === undefined) snows.set(pid, (v = snowIn(pid, gameHours))); return v; };
  const units = units0.map((u) => {
    const sp = supplyOf.get(u.id); if (!sp || domainOfType(u.type) !== 'land') return u;
    const mob = specOf(u)?.mob ?? 'foot', foreign = mapEnemies(provs.get(u.location)?.nationId ?? '', u.nation), line = sp.level > 0;
    let food = line, oil = line;
    if (line && foreign && !sp.town) {
      const need = abroadBag(mob, u.strength, sp.away ?? 0, snowNow(u.location)), bill = bills.get(u.nation) ?? { OIL: 0, FOOD: 0 }; let had = stores.get(u.nation); if (!had) stores.set(u.nation, (had = { OIL: stockOf(u.nation, 'OIL'), FOOD: stockOf(u.nation, 'FOOD') }));
      oil = bill.OIL + need.OIL / 7 <= had.OIL; food = bill.FOOD + need.FOOD / 7 <= had.FOOD;
      bills.set(u.nation, { OIL: bill.OIL + (oil ? need.OIL / 7 : 0), FOOD: bill.FOOD + (food ? need.FOOD / 7 : 0) });
    }
    const left = { food: sp.town ? (line ? undefined : 0) : carriedAfter(u.food, 1, food), fuel: carriedAfter(u.fuel, 1, oil) }, cutDays = left.food === 0 ? (u.cutDays ?? 0) + 1 : 0, away = foreign ? sp.away : undefined;
    let v = u.supply === sp.level && u.food === left.food && u.fuel === left.fuel && (u.cutDays ?? 0) === cutDays && u.away === away ? u : { ...u, supply: sp.level, cutDays, away, ...left };
    if (dryTanks(v)) { if (!dryTanks(u)) dried.push(v); if (v.order?.kind === 'MOVE') v = { ...v, order: undefined }; }
    if (!cutDays || sp.town) return v; // (a garrison's hunger is its siege's: sim/siege)
    if (cutDays === 1) hungryNow.push(v);
    const st = hunger(mob as SupplyMob, cutDays / 7), cold = st.bleed && snowNow(u.location) >= SNOW.bleeds && !jobOf(u)?.climbs ? WEATHER.coldBleedPerTurn : 0;
    return { ...v, strength: Math.max(0.01, v.strength * (1 - (st.bleed + cold) / 7)), morale: Math.max(0, moraleOf(v, gameHours, 0) - st.morale / 7), moraleAt: gameHours };
  });
  if (bills.size) spendBags([...bills], 'Supplies for our troops in enemy land');
  const many = (l: readonly Unit[], one: string, more: string) => (l.length === 1 ? `${unitName(l[0])} ${one}` : `${l.length} of our brigades ${more}`);
  const driedMine = dried.filter((u) => u.nation === me), hungryMine = hungryNow.filter((u) => u.nation === me);
  if (driedMine.length) notify('HIGH', many(driedMine, 'has no oil left', 'have no oil left'), 'They hold their ground but cannot move until a supply line reaches them.');
  if (hungryMine.length) notify('CRITICAL', many(hungryMine, 'has nothing left to eat', 'have nothing left to eat'), `They lose heart at once and men from the third turn. In ${turnWord(SUPPLY.surrenderDays)} they surrender.`);
  const cutMine = newlyCut.filter((u) => u.nation === me);
  if (cutMine.length) notify('CRITICAL', `${cutMine.length === 1 ? unitName(cutMine[0]) + ' is' : `${cutMine.length} of our brigades are`} cut off`, `No line home through ground we hold. They carry food and oil for ${CARRIED.carries} turns. After that they starve, and surrender ${turnWord(SUPPLY.surrenderDays)} later unless the line is open again.`);
  const cutTheirs = newlyCut.filter((u) => !!me && mapEnemies(u.nation, me));
  if (cutTheirs.length) notify('HIGH', `We have cut off ${cutTheirs.length} enemy brigade${cutTheirs.length === 1 ? '' : 's'}`, `They carry food and oil for ${CARRIED.carries} turns. Hold the ring and they starve.`);

  /* -- landings (slice 7d) ------------------------------------------------------------- */
  // A brigade at sea comes ashore when it is due — if our warships still hold
  // the sea off the beach and the enemy's do not; otherwise it is turned back.
  const landedToday = new Set<string>(), dropped = new Set<string>();
  const skyThen = skyReader(units);
  {
    const due = units.filter((u) => u.order?.kind === 'LANDING' && gameHours >= u.order.until);
    if (due.length) {
      const surfaceAt = (cell: number, nation: string) => units.some((x) => x.nation === nation && x.location === cell && domainOfType(x.type) === 'naval' && x.type !== 'SUBMARINE' && x.strength >= NAVAL.damagedAt);
      const outcome = new Map<string, number | null>();
      for (const u of due) {
        const { dest, air } = u.order as { dest: number; air?: true };
        const cell = portCell(dest);
        const holder = controllerOf(dest);
        // Sealift into a co-belligerent's port (still ours or a partner's on
        // arrival) docks unless the enemy holds the sea off it; anything else
        // is an assault and needs our own warships there.
        const berth = leaseAt(dest, u.nation, 'ACADEMY');
        const sealift = holder === u.nation || coBelligerents(holder, u.nation) || berth !== undefined;
        // a drop is turned back only where the enemy alone holds the sky
        const held = air ? !(skyThen(dest, (n) => mapEnemies(n, u.nation)) > 0 && skyThen(dest, (n) => n === u.nation || coBelligerents(n, u.nation)) <= 0) : cell !== null && (sealift || !mapEnemies(holder, u.nation) ? sealift && seaOpen(units, cell, u.nation) : surfaceAt(cell, u.nation) && !surfaceAt(cell, holder));
        outcome.set(u.id, held ? dest : null);
        if (held && !sealift) landedToday.add(u.id);
        if (held && air) dropped.add(u.id);
        if (u.nation === me && air) notify(held ? 'HIGH' : 'CRITICAL', held ? `${unitName(u)} jumps over ${provinceName(dest)}` : `The drop on ${provinceName(dest)} is called off`, held ? `It carries supplies for ${turnWord(SEA_WAR.drop.carries * 7)}. Reach it before they run out.` : 'Enemy fighters hold the sky there.');
        else if (u.nation === me) {
          notify(held ? 'HIGH' : 'CRITICAL',
            held ? `${unitName(u)} ${sealift ? 'docks' : 'lands'} at ${provinceName(dest)}` : `The ${sealift ? 'convoy to' : 'landing at'} ${provinceName(dest)} is turned back`,
            held ? (berth ? 'It is at our base there.' : sealift ? 'Shipped in by sea.' : 'Ashore under the guns of our ships.') : sealift ? 'The enemy holds the sea off the port.' : !mapEnemies(holder, u.nation) ? 'We have no right to land there any more.' : 'We no longer hold the sea off the beach.');
        }
      }
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (!outcome.has(u.id)) continue;
        const to = outcome.get(u.id);
        units[i] = to === null ? { ...u, order: undefined } : { ...u, location: to!, order: undefined, ...(leaseAt(to!, u.nation, 'ACADEMY') ? { zone: leaseAt(to!, u.nation, 'ACADEMY')?.zone, aim: undefined } : arrive(units, u, to!, undefined, capOn)), ...(dropped.has(u.id) ? { supply: 0, food: SEA_WAR.drop.carries, fuel: SEA_WAR.drop.carries } : {}) };
      }
    }
  }

  /* -- what each side sees (slice 7b) ---------------------------------------------- */
  // Yesterday's view decides an ambush: by the time a battle starts the
  // attacker is in contact, and contact sees everything.
  const sawYesterday = seen;
  seen = lookAround(units, wars, gameHours);
  lookedAt = new Map([...new Set(wars.flatMap((w) => [...w.attackers, ...w.defenders]))].map((n) => [n, foesSig(wars, n)]));

  /* -- 2–4. battles ------------------------------------------------------------- */
  const at = new Map<number, Unit[]>();
  for (const u of units) {
    if (domainOfType(u.type) !== 'land' || u.strength <= 0 || !isActive(u)) continue;
    const list = at.get(u.location);
    if (list) list.push(u);
    else at.set(u.location, [u]);
  }
  // Who goes for what: a zone nobody defends is walked into; the staffs of the others send theirs at the town, and against whoever stands in their own province.
  const holdsLand = (u: Unit) => !!ROLES[u.type]?.holds, friends = (a: string, b: string) => a === b || coBelligerents(a, b);
  for (const [pid, here] of at) {
    const holder = controllerOf(pid);
    if (!here.some((u) => u.aim !== undefined || (u.nation !== holder && mapEnemies(u.nation, holder)))) continue;
    const main = mainZone(pid), power = (l: readonly Unit[], k: 'attack' | 'defence') => l.reduce((n, u) => n + landWorth(u) * (roleOf(u)?.[k] ?? 0), 0);
    const put = (u: Unit, p: Partial<Unit>) => { const v = { ...u, ...p }; units[units.indexOf(u)] = v; here[here.indexOf(u)] = v; return v; };
    const foes = (u: Unit, zone: number) => here.filter((x) => standsOn(x, zone) && mapEnemies(x.nation, u.nation));
    /** Where the enemy stands beside the town, the thinnest first. */
    const weakest = (u: Unit) => [...new Set(here.filter((x) => mapEnemies(x.nation, u.nation) && !gunsQuiet(x.nation, u.nation)).map((x) => x.zone ?? main))].map((z) => ({ z, d: power(foes(u, z), 'defence') })).filter((x) => x.d > 0).sort((a, b) => a.d - b.d || a.z - b.z);
    // A garrison shut in goes out against the thinnest part of the ring when it is clearly the stronger there; one brigade minds the town.
    const shutIn = here.filter((u) => u.nation === holder && u.nation !== me && isShutIn(u.id) && holdsLand(u) && !u.order && u.posture !== 'WITHDRAW' && standsOn(u, main)).sort((a, b) => a.strength - b.strength || (a.id < b.id ? -1 : 1)), sally = shutIn.slice(1);
    // (it takes a week to make ready, and nobody goes out while the town itself is being stormed)
    const ring = siegeAt(pid);
    if (sally.length && ring && !ring.breakout && gameHours - ring.since >= AI_CAMPAIGN.sallyAfterDays * 24 && !battles.has(main)) { const thin = weakest(sally[0])[0]; if (thin && power(sally, 'attack') >= AI_CAMPAIGN.counter * thin.d) for (const u of sally) put(u, { aim: thin.z }); }
    for (const u0 of [...here].sort((a, b) => (a.id < b.id ? -1 : 1))) {
      let u = u0; const aim = aimOf(u);
      if (aim === undefined && u.aim !== undefined) u = put(u, { aim: undefined });
      if (aim === undefined && u.nation !== me && holdsLand(u) && !u.order && u.posture !== 'WITHDRAW' && !isShutIn(u.id) && !standsOn(u, main)) {
        const theirs = mapEnemies(u.nation, holder), there = here.filter((x) => standsOn(x, main));
        if (theirs && gunsQuiet(u.nation, holder)) continue;
        const against = there.filter((x) => mapEnemies(x.nation, u.nation)), group = (to: number) => here.filter((x) => friends(x.nation, u.nation) && holdsLand(x) && !standsOn(x, main) && (aimOf(x) ?? to) === to && !x.order);
        if (against.length) { if (u.lost !== pid || power(group(main), 'attack') >= power(against, 'defence')) u = put(u, { aim: main }); }
        else if (there.filter((x) => x.nation === u.nation).length < capOn(main)) u = put(u, { aim: main });
        else if (!theirs) {
          // the town is held: those in the fields go for the enemy beside it, the weakest first, when they are the stronger
          const zones = weakest(u);
          if (zones.length && power(group(zones[0].z), 'attack') >= AI_CAMPAIGN.counter * zones[0].d) u = put(u, { aim: zones[0].z });
        }
      }
      const goes = aimOf(u);
      if (goes !== undefined && !u.order && !foes(u, goes).length) put(u, { aim: undefined, ...(goes >= 0 && here.filter((x) => x.nation === u.nation && x.zone === goes && x.id !== u.id).length < capOn(goes) ? { zone: goes } : {}) });
    }
  }
  const bf = battlefield(units, gameHours);
  const value = landWorth, heart = bf.heart, fighter = bf.fighter;
  /** Battles whose elastic defenders mean to give the ground (outmatched). */
  const yielding = new Set<string>();
  /** A muddy season where the retreat is (spring, autumn): the road back costs more. */
  const rainyAt = (pid: number) => SEASON_MOVE[seasonOf(latitudeOf(pid), gameHours)].mud >= 1.3;

  const losses = new Map<string, number>(), hurt = (id: string, l: number) => losses.set(id, 1 - (1 - (losses.get(id) ?? 0)) * (1 - l));
  const engagedToday = new Set<string>();
  /** The day's war counters (store/statsStore): written once at the end. */
  const tally: Record<string, Partial<WarTally>> = {};
  const lostByType: Record<string, number> = {};
  const tl = (n: string, k: keyof WarTally, v = 1) => {
    const t = (tally[n] ??= {});
    t[k] = (t[k] ?? 0) + v;
  };
  /** Prisoners: counted for the captor, and remembered by whose they are (they go home at the peace table). */
  const taken = (captor: string, owner: string, men: number) => { tl(captor, 'prisoners', men); useWarLedger.getState().addCaptives(captor, owner, men); };
  const attackedToday = new Set<string>();
  /** Cities being stormed today (S4). */
  const stormed = new Set<number>();
  /** The fight a unit is in, on either side. */
  const fightOf = (u: Unit): Battle | undefined => { for (const b of battles.values()) if (b.pid === u.location && (b.attackers.has(u.id) || b.defenders.has(u.id))) return b; return undefined; };
  /** A line in the story of the fight a unit is in, if that fight is one of ours (S10). */
  const chronicle = (u: Unit, k: StoryKey, to?: string, lost = 0, gone = false) => {
    const t = fightOf(u)?.tale, s = t?.units[u.id];
    if (!t || !s) return;
    s.lost += lost;
    if (gone) s.gone = true;
    note(t, { at: gameHours, k, side: s.side, name: s.nation === me ? s.name : `${s.name} (${nationName(s.nation)})`, to });
  };
  /** Its tanks and guns: what still runs goes into the winner's store, to field or to sell (22.8, A6). */
  const spoils = (captor: string, u: Unit) => {
    const code = u.model ?? PLAIN[u.type] ?? '', n = DESIGNS[code]?.kind === 'VEHICLE' ? Math.floor(unitOf(code)!.size * u.strength * BATTLE.captured) : 0;
    if (n <= 0) return;
    addMade(captor, code, n);
    if (captor === me) notify('MEDIUM', `We took ${pieces(n, code)}`, `${unitName(u)} left them behind. They are in our store.`);
  };
  const alive = (u: Unit, men: number) => { const t = fightOf(u)?.tale, s = t?.units[u.id]; if (t && s) t.prisoners[s.side] += men; };
  /** The ring has closed and nobody storms the city: the battle for the province gives way to the siege. */
  const giveWay = (zone: number) => {
    const b = battles.get(zone);
    if (!b) return;
    const pid = b.pid;
    battles.delete(zone);
    const days = Math.max(1, Math.round((gameHours - b.since) / 24)), us = ourSide(b, me), civilian = battleDead(b, zone, days);
    const report = us ? reportOf(b, pid, us, { won: us === 'a', days, civilians: civilian, leaders: { a: undefined, d: undefined }, after: us === 'a' ? 'The defenders are shut up in the city. The siege goes on.' : 'Our troops are shut up in the city. The siege goes on.' }) : undefined;
    const entry = recordBattle({ at: gameHours, pid, attacker: b.attacker, defender: b.defender, attackers: b.attackers.size, defenders: b.defenders.size, commanders: {}, days,
      casualties: { attackerMilitary: us ? menLost(b, 'a') : Math.round(b.lostA * TIMELINE.menPerBrigade), defenderMilitary: us ? menLost(b, 'd') : Math.round(b.lostD * TIMELINE.menPerBrigade), civilian },
      resolution: 'the defenders are shut up in the city and the siege goes on', districtChanged: false, report });
    if (report) tellBattle(entry, pid, `${provinceName(pid)}: the fight for the open ground is over`, us === 'd', report, gameHours);
    score(b.attacker, b.defender, 'losses', b.lostD * WAR_SCORE.perBrigade);
    score(b.defender, b.attacker, 'losses', b.lostA * WAR_SCORE.perBrigade);
  };
  // One fight for each zone that somebody goes for: only what stands on it defends (docs/SPEC_CLEAR_PLAY.md 6).
  const fights: { zone: number; pid: number; attackers: Unit[]; holders: Unit[]; city: boolean }[] = [];
  for (const [pid, here] of at) {
    const holder = controllerOf(pid), siege = siegeAt(pid), shut = siege && !siege.road ? siege.zone : undefined, by = new Map<number, Unit[]>();
    if (here.length < 2) continue;
    for (const u of here) {
      // (guns fire from behind the others; round a surrounded city the whole ring storms or waits)
      if (u.posture === 'WITHDRAW' || ROLES[u.type]?.support) continue;
      const zone = shut !== undefined && mapEnemies(u.nation, holder) ? shut : aimOf(u);
      if (zone !== undefined) (by.get(zone) ?? by.set(zone, []).get(zone)!).push(u);
    }
    for (const [zone, all] of by) {
      const first = [...all].sort((a, b) => Number(b.nation === warOwnerOf(b.nation, holder)) - Number(a.nation === warOwnerOf(a.nation, holder)) || (a.id < b.id ? -1 : 1))[0], attackers = all.filter((u) => friends(u.nation, first.nation));
      const holders = here.filter((u) => u.posture !== 'WITHDRAW' && standsOn(u, zone) && mapEnemies(u.nation, first.nation) && !gunsQuiet(u.nation, first.nation)).sort((a, b) => Number(b.nation === holder) - Number(a.nation === holder));
      if (holders.length) fights.push({ zone, pid, attackers, holders, city: zone === shut });
    }
  }
  // Shells are paid for at the start of every turn a battle goes on (the first volley of an attack with its order). With none left there is no attack, and a defender fights much worse.
  const newTurn = Math.floor(gameHours / 24) % 7 === 0, spentShells = new Map<string, number>(), silent = new Set<string>();
  const shell = (list: readonly Unit[], must: boolean): boolean => {
    const by = new Map<string, number>(); for (const u of list) by.set(u.nation, (by.get(u.nation) ?? 0) + (shellsBag(u).AMMO ?? 0));
    const lacks = [...by].filter(([n, v]) => stockOf(n, 'AMMO') - (spentShells.get(n) ?? 0) < v); if (must && lacks.some(([n]) => n === list[0].nation)) return false;
    for (const [n, v] of by) spentShells.set(n, Math.min(stockOf(n, 'AMMO'), (spentShells.get(n) ?? 0) + v)); return true;
  };
  for (const { zone, pid, attackers, holders, city: inCity } of fights.sort((a, b) => a.pid - b.pid || a.zone - b.zone)) {
    const attNation = attackers[0].nation, holder = holders[0].nation;
    // A surrounded city is not fought over every day: the ring does the work unless the besieger storms it (S4).
    if (inCity) {
      const fire = (list: Unit[], k: 'attack' | 'defence') => list.reduce((n, u) => n + value(u) * (roleOf(u)?.[k] ?? 0), 0);
      if (!stormedToday(siegeAt(pid)!, fire(attackers, 'attack'), fire(holders, 'defence'), me, attackers)) { giveWay(zone); continue; }
      stormed.add(pid);
    }
    if (newTurn && battles.has(zone) && !shell(attackers, true)) { for (const u of attackers) silent.add(u.id); giveWay(zone); if (attNation === me) notify('CRITICAL', `The attack in ${provinceName(pid)} stops`, 'We have no ammunition left for another turn of it.'); continue; }
    if (newTurn || !battles.has(zone)) shell(holders, false);
    // An ambush: the first day of a battle in ground that hides a force, against defenders the attacker had not seen.
    const fresh = !battles.has(zone), unseen = holders.every((h) => !(sawYesterday.get(attNation)?.has(h.id) ?? false));
    const f = bf.fieldOf(pid, zone, attackers, holders, fortOn(pid, zone), { ambush: fresh && unseen && hides(pid, zone, TERRAIN_EFFECTS.ambushConcealment), landed: fresh ? landedToday : undefined, dropped, city: inCity });
    const old = battles.get(zone), since = old?.since ?? gameHours, dayN = Math.floor((gameHours - since) / 24) + 1;
    const r = reckon(bf, f, attackers, holders, old, gameHours, engagementSeed(Math.floor(gameHours / 168), `${zone}|${since}`, dayN), `${zone}|${since}`), day = r.day, { ambush, bad } = r, assault = r.ashore < 1;
    for (const u of holders) if (givesGround(u, r)) yielding.add(u.id);
    const where = zone === mainZone(pid) ? provinceName(pid) : `a zone of ${provinceName(pid)}`;
    if (ambush && (attNation === me || holder === me)) {
      notify('HIGH', attNation === me ? `Ambush at ${provinceName(pid)}` : `Our brigades ambush the enemy at ${provinceName(pid)}`,
        attNation === me ? 'We walked into defenders we had not found.' : 'They came on without seeing us.');
    }
    // Counters: strength lost on each side, in brigade-equivalents of their worth.
    {
      const sum = (ids: string[]) => ids.reduce((n, id) => n + (day.lossBy.get(id) ?? 0), 0);
      const a = sum(day.engagedAttackers);
      const d = sum(day.engagedDefenders);
      tl(attNation, 'lost', a);
      tl(holder, 'lost', d);
      tl(attNation, 'inflicted', d);
      tl(holder, 'inflicted', a);
    }
    for (const id of day.engagedAttackers) {
      hurt(id, day.lossBy.get(id) ?? day.attackerLoss);
      engagedToday.add(id);
      attackedToday.add(id);
    }
    for (const id of day.engagedDefenders) {
      hurt(id, day.lossBy.get(id) ?? day.defenderLoss);
      engagedToday.add(id);
    }
    const b: Battle = old ?? { pid, zone, attackers: new Set(), defenders: new Set(), attacker: attNation, defender: holder, lostA: 0, lostD: 0, since: gameHours, phase: 'approach' as Phase, reserves: 0, stalemate: false, start: attackers.reduce((n, u) => n + u.strength, 0), startD: holders.reduce((n, u) => n + u.strength, 0), resA: 0, resD: 0, badDays: 0 };
    if (bad) b.badDays++;
    {
      const sumL = (ids: string[]) => ids.reduce((n, id) => n + (day.lossBy.get(id) ?? 0), 0);
      b.lostA += sumL(day.engagedAttackers);
      b.lostD += sumL(day.engagedDefenders);
    }
    if (!old) {
      battles.set(zone, b);
      tl(attNation, 'battles');
      tl(holder, 'battles');
      if (attNation === me || holder === me) {
        notify('HIGH', `Battle for ${where}`, `${nationName(attNation)} attacks; ${nationName(holder)} holds. ${f.cls[0]}${f.cls.slice(1).toLowerCase()} ground${f.fort ? `, fortified (tier ${f.fort})` : ''}.`);
      }
    }
    if (me && (b.tale || attNation === me || holder === me || attackers.some((u) => u.nation === me) || holders.some((u) => u.nation === me))) {
      // what the report will tell (S10): the very multipliers of this day, who lost what, and what changed
      const fed = (list: Unit[]) => list.reduce((n, u) => n + supplyFactor(u.supply ?? 1, u.cutDays ?? 0), 0) / list.length, strong = (list: Unit[]) => list.reduce((n, u) => n + t.units[u.id].worth, 0);
      const fedA = fed(attackers), fedD = fed(holders), skySide: Side | null = r.airA > r.airD ? 'a' : r.airD > r.airA ? 'd' : null;
      const t = (b.tale ??= { before: { odds: day.attackerFire / Math.max(1e-9, day.defenderFire), ground: f.cls.toLowerCase(), fort: f.fort, supply: { a: fedA, d: fedD }, sky: skySide, shield: { a: f.shieldA, d: f.shieldD }, rain: bad }, days: 0, spent: 0, why: {}, story: [], units: {}, prisoners: { a: 0, d: 0 } });
      for (const [side, list] of [['a', attackers], ['d', holders]] as [Side, Unit[]][]) for (const u of list) (t.units[u.id] ??= { name: unitName(u), type: u.type, nation: u.nation, side, lost: 0, worth: value(u) }).lost += (day.lossBy.get(u.id) ?? 0) * u.strength;
      weigh(t, [...attackers, ...holders].reduce((n, u) => n + (day.lossBy.get(u.id) ?? 0) * u.strength, 0), {
        numbers: strong(attackers) / Math.max(1e-9, strong(holders)), supply: fedD > 0 ? Math.max(0.05, fedA) / fedD : 1, skill: fireFactor(r.compA) / fireFactor(r.compD), arms: r.mixA / r.mixD, air: r.airA / r.airD, flank: r.flank,
        reserves: r.freshA / r.freshD, surprise: ambush ? 1 / DETECTION.ambush : 1, landing: r.ashore, ground: f.ground.offence / (TERRAIN_COMBAT[f.cls].defence * f.ground.defence),
        works: 1 / (1 + (DEV_SLOTS.fortification.effect.defensePerTier ?? 0) * f.fort), mines: 1 / (1 + MINES.attackerLoss * f.mines), streets: f.streets, snow: f.snow, luck: r.luckA / r.luckD, upset: r.up === 1 ? 1 : r.weakIsAtt ? r.up : 1 / r.up,
      });
      const at = gameHours;
      if (ambush) note(t, { at, k: 'ambush', side: 'd' });
      if (assault) note(t, { at, k: attackers.some((a) => dropped.has(a.id)) ? 'drop' : 'landing', side: 'a' });
      if (inCity) noteTurn(t, { at, k: 'storm', side: 'a' });
      if (bad) noteTurn(t, { at, k: 'rain' }); else if (t.story.some((x) => x.k === 'rain')) noteTurn(t, { at, k: 'clear' });
      if (skySide) noteTurn(t, { at, k: 'sky', side: skySide });
      if (r.freshA > 1) noteTurn(t, { at, k: 'reserves', side: 'a' });
      if (r.freshD > 1) noteTurn(t, { at, k: 'reserves', side: 'd' });
      if (r.up > 1) noteTurn(t, { at, k: 'upset', side: r.weakIsAtt ? 'a' : 'd' });
      if (Math.abs(b.lostA - b.lostD) > 0.2 * Math.max(b.lostA, b.lostD)) noteTurn(t, { at, k: 'tide', side: b.lostA < b.lostD ? 'a' : 'd' });
      if (stalemate(Math.floor((gameHours - b.since) / 24) + 1, b.lostA, b.lostD)) noteTurn(t, { at, k: 'stalemate' });
    }
    b.resA = Math.max(0, attackers.length - day.engagedAttackers.length);
    b.resD = Math.max(0, holders.length - day.engagedDefenders.length);
    b.reserves = b.resA + b.resD;
    b.stalemate = stalemate(Math.floor((gameHours - b.since) / 24) + 1, b.lostA, b.lostD);
    b.phase = phaseOf(Math.floor((gameHours - b.since) / 24) + 1, 'none', false);
    day.engagedAttackers.forEach((id) => b.attackers.add(id));
    day.engagedDefenders.forEach((id) => b.defenders.add(id));
  }

  if (spentShells.size) spendBags([...spentShells].map(([n, v]) => [n, { AMMO: v }] as const), 'Battles');
  // Apply the losses; find who breaks.
  const broken: Unit[] = [];
  let next = units.map((u) => {
    const l = losses.get(u.id);
    if (l === undefined) return u;
    const { strength, morale } = hurtBy(bf, u, l, gameHours);
    // what the day did to the unit's state (S1): it learns in the skills it used, wears, and its morale takes the losses and the supply it had
    const lessons = learn(u, attackedToday.has(u.id) ? ['assault', 'armour', 'artillery', 'night', ...(stormed.has(u.location) ? ['siege' as const] : []), ...(landedToday.has(u.id) ? ['amphibious' as const] : [])] : ['defence', 'artillery', 'night'], COMPETENCE.perBattleDay, gameHours);
    // the enemy is on it: the exercise is over, and has taught nothing
    const v = { ...u, ...(u.order?.kind === 'EXERCISE' ? { order: undefined } : {}), strength, morale, moraleAt: gameHours, ...lessons, wear: (u.wear ?? 0) + UNIT_STATE.wearPerBattleDay };
    if (u.nation === me) lostByType[u.type] = (lostByType[u.type] ?? 0) + (u.strength - strength);
    // Each stance has its own breaking point; an elastic defence also gives the
    // ground the moment it is outmatched, long before it is hurt (slice 12a).
    // veterans hold longer (they break at a lower strength); any unit under the rout point breaks
    if (breaks(u, strength, morale, gameHours) || yielding.has(u.id)) {
      broken.push(v);
      const bt = fightOf(u);
      if (bt) bt.phase = 'decision';
    }
    return v;
  });

  // no shells, no attack: back to where they came from
  for (const u of next) if (silent.has(u.id) && !broken.some((x) => x.id === u.id)) broken.push(u);
  // a unit ordered to fall back leaves at once where an enemy stands (it did not fight today); it pays the pursuit like any retreat
  for (const u of next) if (u.posture === 'WITHDRAW' && !isShutIn(u.id) && domainOfType(u.type) === 'land' && (at.get(u.location) ?? []).some((v) => mapEnemies(v.nation, u.nation)) && !broken.some((x) => x.id === u.id)) broken.push(u);
  const surrendered = new Set<string>();
  // Guns and staffs do not stand in a line: with the enemy on them and nobody of theirs left to hold one, they pull back or are taken.
  const behind = (u: Unit) => next.some((x) => x.location === u.location && x.strength > 0 && ROLES[x.type]?.holds && !surrendered.has(x.id) && (x.nation === u.nation || coBelligerents(x.nation, u.nation)));
  for (const u of next) if (ROLES[u.type]?.support && domainOfType(u.type) === 'land' && u.strength > 0 && (!isShutIn(u.id) || stormed.has(u.location)) && (at.get(u.location) ?? []).some((v) => ROLES[v.type]?.holds && mapEnemies(v.nation, u.nation)) && !broken.some((x) => x.id === u.id) && !behind(u)) broken.push(u);

  // 3. Fall back, or surrender.
  const fellBack = new Map<string, number>();
  /** The zone beside its own that a beaten unit goes back to (docs/SPEC_DOMINATION.md 5): held by its side, no enemy on it, and with room. */
  const backTo = new Map<string, number>();
  const zoneBehind = (u: Unit): number | undefined => {
    const z = zoneById(u.zone ?? mainZone(u.location)); if (!z) return undefined;
    const ours = (n: string) => n === u.nation || coBelligerents(n, u.nation);
    const free = (n: ReturnType<typeof zoneById>): n is NonNullable<typeof n> => {
      if (!n || isLake(n) || !ours(controllerOf(n.p))) return false;
      const there = (at.get(n.p) ?? []).filter((x) => standsOn(x, n.id) && !surrendered.has(x.id));
      return !there.some((x) => mapEnemies(x.nation, u.nation)) && ![...battles.keys()].includes(n.id) && there.filter((x) => x.nation === u.nation).length + [...backTo.values()].filter((q) => q === n.id).length < capOn(n.id);
    };
    const next1 = z.nb.map((id) => zoneById(id)).filter(free).sort((a, b) => Number(b.p === u.location) - Number(a.p === u.location) || a.id - b.id)[0];
    if (next1 || aimOf(u) === undefined) return next1?.id;
    // thrown back from an attack: to the nearest ground it came from
    const far = (n: { c: readonly number[] }) => Math.hypot(n.c[0] - z.c[0], n.c[1] - z.c[1]);
    return [...neighbours(u.location)].filter((p) => ours(controllerOf(p)) && !useWorldStore.getState().provinces.get(p)?.isSea).flatMap((p) => zonesOf(p)).filter(free).sort((a, b) => far(a) - far(b) || a.id - b.id)[0]?.id;
  };
  // GDD 18.2: "mass surrender ... within 21 Daily Ticks" without supply.
  // A garrison is not counted here: its city gives up, or does not, by the rules of its siege.
  const starved = next.filter((u) => (u.cutDays ?? 0) >= SUPPLY.surrenderDays && !isShutIn(u.id));
  for (const u of starved) surrendered.add(u.id);
  const starvedMine = starved.filter((u) => u.nation === me);
  if (starvedMine.length) notify('CRITICAL', `${starvedMine.length} cut-off brigade${starvedMine.length === 1 ? '' : 's'} surrender${starvedMine.length === 1 ? 's' : ''}`, `${turnWord(SUPPLY.surrenderDays)} with nothing to eat.`);
  const starvedTheirs = starved.filter((u) => !!me && mapEnemies(u.nation, me));
  if (starvedTheirs.length) notify('HIGH', `${starvedTheirs.length} encircled enemy brigade${starvedTheirs.length === 1 ? '' : 's'} surrender${starvedTheirs.length === 1 ? 's' : ''}`);
  // beaten to nothing: what is left is no brigade, and does not stand on the map as one
  const wrecked = new Set<string>();
  for (const u of next) if (domainOfType(u.type) === 'land' && isActive(u) && u.strength < COMBAT.wreckAt && !surrendered.has(u.id) && ((losses.get(u.id) ?? 0) > 0 || u.strength < 0.01)) { wrecked.add(u.id); surrendered.add(u.id); }
  for (const u of broken.sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (surrendered.has(u.id)) continue;
    const shut = isShutIn(u.id), beside = shut ? undefined : zoneBehind(u);
    if (beside !== undefined) { backTo.set(u.id, beside); fellBack.set(u.id, zoneProvince(beside)); continue; }
    // no free zone behind it: one that is only giving ground stands where it is, one that is beaten surrenders
    // healthy, it stands where it is; guns and staffs only behind somebody who can hold the line for them
    if ((ROLES[u.type]?.holds || behind(u)) && u.strength > COMBAT.breakAt && moraleOf(u, gameHours) >= MORALE.rout) continue;
    surrendered.add(u.id);
  }
  // the sieges' day (S4): food, deaths and hearts; a garrison that gives up, or cuts its way out
  const siege = siegeDay({
    gameHours, me, units: next, gone: new Set([...surrendered, ...fellBack.keys()]), value: (u) => fighter(u, true).power, stormed,
  });
  for (const id of siege.surrender) surrendered.add(id);
  next = next
    .filter((u) => !surrendered.has(u.id))
    .map((u) => {
      if (!fellBack.has(u.id)) return u;
      // the retreat is paid for: more if the winner has armour to pursue, there is no road, or it was caught on the road
      const foes = (at.get(u.location) ?? []).filter((v) => mapEnemies(v.nation, u.nation));
      const mobile = foes.length ? foes.filter((v) => v.type === 'ARMOURED' || v.type === 'MECHANISED').length / foes.length : 0;
      const to = fellBack.get(u.id)!;
      const loss = pursuitLoss(mobile, roadTier(to) > 0, rainyAt(u.location), false);
      const b = fightOf(u);
      if (b) b.phase = 'pursuit';
      // a share of what a broken line loses is taken alive
      if (b) { const men = Math.round(BATTLE.prisoners * (u.strength * loss + Math.max(0, (units.find((x) => x.id === u.id)?.strength ?? u.strength) - u.strength)) * TIMELINE.menPerBrigade); taken(b.attackers.has(u.id) ? b.defender : b.attacker, u.nation, men); alive(u, men); }
      chronicle(u, yielding.has(u.id) || u.posture === 'WITHDRAW' ? 'yields' : 'breaks', provinceName(to), u.strength * loss);
      return { ...u, location: to, zone: backTo.get(u.id), aim: undefined, order: undefined, shaken: gameHours + 96, strength: u.strength * (1 - loss), morale: Math.max(0, moraleOf(u, gameHours) - retreatMorale(mobile > 0)), moraleAt: gameHours };
    })
    .map((u) => {
      const to = siege.out.get(u.id);
      const cost = siege.cost.get(u.id) ?? 0;
      const sad = siege.morale.get(u.id) ?? 0;
      if (to === undefined && !cost && !sad) return u;
      const v = { ...u, strength: u.strength * (1 - cost), morale: Math.max(0, moraleOf(u, gameHours) - sad - (cost ? retreatMorale(true) : 0)), moraleAt: gameHours };
      if (to !== undefined) return { ...v, location: to, zone: undefined, aim: undefined, order: undefined, shaken: gameHours + 96 };
      return v;
    });

  // Kills: credited to the strongest unit still standing on the other side.
  const credit = new Map<string, Partial<Unit['record']>>();
  const bump = (id: string, k: keyof Unit['record'], n = 1) => {
    const c = credit.get(id) ?? {};
    c[k] = ((c[k] as number) ?? 0) + n;
    credit.set(id, c);
  };
  for (const id of surrendered) {
    const u = units.find((x) => x.id === id)!;
    chronicle(u, wrecked.has(id) ? 'destroyed' : 'surrenders', undefined, u.strength * (1 - (losses.get(id) ?? 0)), true);
    if (starved.some((x) => x.id === id) || siege.surrender.includes(id)) { // a surrender to hunger, not to a unit: whoever is around it takes the prisoners
      const holder = controllerOf(u.location);
      const captor = siege.fell.get(u.location)?.by ?? (mapEnemies(holder, u.nation) ? holder : [u.location, ...neighbours(u.location)].flatMap((p) => at.get(p) ?? []).find((v) => mapEnemies(v.nation, u.nation))?.nation);
      if (captor) { if (takeApart(captor, u.model) && captor === me) notify('INFO', `We take apart what is left of ${unitName(u)}`, 'It is of a kind we do not know: our engineers learn from it.'); taken(captor, u.nation, Math.round(u.strength * TIMELINE.menPerBrigade)); spoils(captor, u); }
      continue;
    }
    const b = fightOf(u);
    const foes = b ? [...(b.attackers.has(id) ? b.defenders : b.attackers)] : [];
    const best = foes.filter((f) => !surrendered.has(f)).sort()[0];
    if (best) bump(best, 'kills');
    // the winner takes prisoners (22.8): the men of the unit that gave up
    if (wrecked.has(id)) {
      if (u.nation === me) notify('CRITICAL', `${unitName(u)} is destroyed in ${provinceName(u.location)}`, 'Nothing is left of it to fight with.');
      else if (b && (b.attacker === me || b.defender === me)) notify('MEDIUM', `${unitName(u)} (${nationName(u.nation)}) is destroyed in ${provinceName(u.location)}`);
      continue;
    }
    if (b) { spoils(b.attackers.has(id) ? b.defender : b.attacker, u); taken(b.attackers.has(id) ? b.defender : b.attacker, u.nation, Math.round(u.strength * TIMELINE.menPerBrigade)); alive(u, Math.round(u.strength * TIMELINE.menPerBrigade)); }
    if (u.nation === me) notify('CRITICAL', `${unitName(u)} surrenders in ${provinceName(u.location)}`, 'Broken, with no friendly ground to fall back to.');
    else if (b && (b.attacker === me || b.defender === me)) notify('MEDIUM', `${unitName(u)} (${nationName(u.nation)}) surrenders in ${provinceName(u.location)}`);
  }
  // ours that go the same way are one piece of news
  const roads = new Map<string, { list: Unit[]; to: number }>();
  for (const [id, to] of fellBack) {
    const u = units.find((x) => x.id === id)!, k = `${u.location}>${to}`;
    if (u.nation === me) roads.set(k, { list: [...(roads.get(k)?.list ?? []), u], to });
  }
  for (const { list, to } of roads.values()) notify('HIGH', list.length === 1 ? `${unitName(list[0])} falls back to ${provinceName(to)}` : `${list.length} of our units fall back to ${provinceName(to)}`, `Broken at ${provinceName(list[0].location)}. Shaken for a turn.`);

  // 4. Battles that are over.
  // Copied only if something changes hands: the supply cache keys on its
  // identity.
  const control0 = useUnitStore.getState().control;
  let control = control0;
  const mutable = () => (control === control0 ? (control = { ...control0 }) : control);
  const standing = new Map<number, Unit[]>();
  for (const u of next) {
    if (domainOfType(u.type) !== 'land' || u.strength <= 0 || !isActive(u)) continue;
    const list = standing.get(u.location);
    if (list) list.push(u);
    else standing.set(u.location, [u]);
  }
  for (const [zone, b] of [...battles]) {
    const pid = b.pid, here = standing.get(pid) ?? [], main = zone === mainZone(pid), round = siegeAt(pid)?.zone === zone;
    const att = here.filter((u) => (u.nation === b.attacker || mapEnemies(u.nation, b.defender)) && ROLES[u.type]?.holds && (round || aimOf(u) === zone));
    const def = here.filter((u) => standsOn(u, zone) && (u.nation === b.defender || (coBelligerents(u.nation, b.defender) && mapEnemies(u.nation, b.attacker))));
    if (gunsQuiet(b.attacker, b.defender)) { battles.delete(zone); continue; } // the ceasefire stops it: nobody won
    if (att.length && def.length) continue; // still fighting
    battles.delete(zone);
    const us = ourSide(b, me);
    // whoever won it moves in, as many as a zone holds, the strongest first; the others stay where they were
    if (att.length) {
      const crew = new Map<string, number>(), into = new Set<string>();
      for (const u of [...att].sort((x, y) => y.strength - x.strength || (x.id < y.id ? -1 : 1))) { const n = crew.get(u.nation) ?? here.filter((x) => x.nation === u.nation && standsOn(x, zone)).length; if (n < ZONE_WAR.moveIn && zone >= 0) { into.add(u.id); crew.set(u.nation, n + 1); } }
      const ids = new Set(att.map((u) => u.id)), step = (u: Unit): Unit => (ids.has(u.id) ? { ...u, aim: undefined, ...(into.has(u.id) ? { zone } : {}) } : u);
      next = next.map(step); standing.set(pid, here.map(step));
    }
    {
      const days = Math.max(1, Math.round((gameHours - b.since) / 24));
      const led = (ids: Set<string>) => leaderOf(units.filter((x) => ids.has(x.id))), ledA = led(b.attackers), ledD = led(b.defenders);
      const civilian = battleDead(b, zone, days), won = us === 'a' ? att.length > 0 : att.length === 0;
      const report = us ? reportOf(b, pid, us, { won, days, civilians: civilian, leaders: { a: ledA?.name, d: ledD?.name },
        after: us === 'a' ? (won ? (main ? `The defenders of ${provinceName(pid)} are beaten. It is ours when nothing is left of the town's health.` : `The zone is ours. ${provinceName(pid)} is ours when we take its main zone.`) : 'We gained no ground.') : won ? `We still hold ${main ? provinceName(pid) : 'the zone'}.` : main ? `They stand in ${provinceName(pid)}. It is lost when nothing is left of the town's health: drive them out before that.` : `They hold a zone of ${provinceName(pid)}. The province is still ours.` }) : undefined;
      const entry = recordBattle({ at: gameHours, pid, attacker: b.attacker, defender: b.defender, attackers: b.attackers.size, defenders: b.defenders.size, commanders: { attacker: ledA?.name, defender: ledD?.name }, days,
        casualties: { attackerMilitary: us ? menLost(b, 'a') : Math.round(b.lostA * TIMELINE.menPerBrigade), defenderMilitary: us ? menLost(b, 'd') : Math.round(b.lostD * TIMELINE.menPerBrigade), civilian },
        resolution: att.length ? (days > 5 ? 'a hard-won victory for the attacker' : 'a marginal victory for the attacker') : (days > 5 ? 'a costly defence that held' : 'the attack was repulsed'), districtChanged: att.length > 0, report });
      // the report to the commander: before, the story, the losses and why (S10)
      if (report) tellBattle(entry, pid, `${won ? 'Victory' : 'Defeat'} at ${provinceName(pid)}`, !won, report, gameHours);
      generalsFought(`${Math.floor(gameHours / 24)}|${pid}`, provinceName(pid), [{ led: ledA, won: att.length > 0 }, { led: ledD, won: att.length === 0 }]);
    }
    score(att.length ? b.attacker : b.defender, att.length ? b.defender : b.attacker, 'battle', WAR_SCORE.battleWon);
    score(b.attacker, b.defender, 'losses', b.lostD * WAR_SCORE.perBrigade);
    score(b.defender, b.attacker, 'losses', b.lostA * WAR_SCORE.perBrigade);
    if (b.attacker === me || b.defender === me) {
      if ((b.attacker === me) === att.length > 0) gainPrestige(PRESTIGE.gain.battleWon, `won at ${provinceName(pid)}`); else losePrestige(PRESTIGE.loss.battleLost, `lost at ${provinceName(pid)}`);
    }
    for (const id of [...b.attackers, ...b.defenders]) bump(id, 'engagements');
    recordStrike({ kind: 'ground', side: b.attacker, against: b.defender, targetPid: pid, unitType: next.find((x) => x.id === [...b.attackers][0])?.type ?? 'INFANTRY', at: useSimStore.getState().gameHours, outcome: att.length ? 'hit' : 'repelled', note: att.length ? `The defenders of ${provinceName(pid)} are broken` : `The attack on ${provinceName(pid)} is thrown back` });
    if (att.length) {
      // The defenders are broken or gone — but the district is not yet taken:
      // the clock below runs while the attackers hold it (slice 12a).
      for (const id of b.attackers) bump(id, 'won');

    } else {
      for (const id of b.defenders) {
        bump(id, 'won');
        bump(id, 'provincesHeld');
      }

    }
  }

  // 4b. The hold (slice 12a). A district is taken by standing in it with nobody
  // to stop you, for as long as its resistance asks (sim/hold). The clock runs
  // while the taker holds it, stands still while a battle is fought for it, and
  // runs back when the taker leaves or the rightful holder returns.
  const contest0 = useUnitStore.getState().contest;
  const mines0 = useUnitStore.getState().mines;
  let contest = contest0;
  let mines = mines0;
  const editContest = () => (contest === contest0 ? (contest = { ...contest0 }) : contest);
  const editMines = () => (mines === mines0 ? (mines = { ...mines0 }) : mines);
  const owners = useWorldStore.getState().provinces;
  const localHurt = new Map<string, number>(), lostNow = new Map<string, number>();
  for (const pid of [...new Set([...standing.keys(), ...Object.keys(contest0).map(Number), ...siege.fell.keys()])].sort((a, b) => a - b)) {
    const won = siege.fell.get(pid), main = mainZone(pid);
    // a garrison in the city: the province is not taken by standing in its fields (S4)
    if (!won && siegeAt(pid)?.manned) continue;
    const ownerHere = owners.get(pid)?.nationId ?? '';
    const holder = control[pid] ?? ownerHere;
    const here = standing.get(pid) ?? [];
    // whoever stands on the main zone takes the province; the rest of it follows
    const takers = here.filter((u) => ROLES[u.type]?.holds && mapEnemies(u.nation, holder) && (won || standsOn(u, main)));
    // under a ceasefire the line stays where it is
    if (!won && (takers.length ? takers.every((u) => gunsQuiet(u.nation, holder)) : !!contest[pid] && gunsQuiet(contest[pid].by, holder))) continue;
    // Whoever is standing on a laid field clears it, a little a day.
    if (takers.length && (mines[pid] ?? 0) > 0) {
      const left = Math.max(0, mines[pid] - MINES.clearPerDay * (takers.some((u) => jobOf(u)?.engineers) ? 4 : 1));
      if (left > 0) editMines()[pid] = left;
      else delete editMines()[pid];
    }
    const prev = contest[pid], street = won ? undefined : battles.get(main);
    // fought over in its streets: its health goes, but it does not fall while it is defended
    if (street) {
      const n = here.filter((u) => street.attackers.has(u.id) && ROLES[u.type]?.holds).length, days = daysToHold(holdInput(pid, Math.max(1, n), ownerHere === street.attacker));
      if (mapEnemies(street.attacker, holder)) editContest()[pid] = { by: warOwnerOf(street.attacker, holder), p: Math.min(1, (prev?.p ?? 0) + ZONE_WAR.town.battleDay / Math.max(1, days)), at: gameHours };
      continue;
    }
    if (!takers.length && (!prev || won)) continue;
    const present = takers.length ? takers.sort((a, b) => (a.id < b.id ? -1 : 1)) : [];
    // whoever stands there, the ground is taken for the country whose war it is: helpers never keep it, and the order of the units says nothing
    const by = won ? warOwnerOf(won.by, holder) : present.length ? warOwnerOf(present[0].nation, holder) : prev!.by;
    const backHome = here.some((u) => standsOn(u, main) && (u.nation === holder || (coBelligerents(u.nation, holder) && present.some((t) => mapEnemies(t.nation, u.nation)))));
    const liberation = ownerHere === by || coBelligerents(ownerHere, by) || present.some((t) => t.nation === ownerHere || coBelligerents(ownerHere, t.nation));
    const days = daysToHold(holdInput(pid, Math.max(1, present.length), liberation));
    const step: ReturnType<typeof stepGrip> = won ? { grip: null, fell: true } : stepGrip(prev, by, present.length > 0, backHome, days, townUnderFire(prev?.at, gameHours));
    // The local force fights the occupier a little every day until the clock overruns it (P-016).
    if (present.length > 0 && !backHome && !step.fell) {
      const lf = localForceOf(pid);
      const bleed = lf.strength > 0 ? Math.min(0.3, (LOCAL.lossPerDay * lf.strength) / present.length) : 0;
      if (bleed > 0) for (const t of present) localHurt.set(t.id, bleed);
    }
    if (step.fell) {
      delete editContest()[pid];
      if (liberation) delete mutable()[pid];
      else mutable()[pid] = by;
      // A taken district loses its laid field; ours is not the enemy's to keep.
      if (MINES.survivesConquest === false && (mines[pid] ?? 0) > 0) delete editMines()[pid];
      // those who did it: the country's own brigades first
      const taker = [...present].sort((a, b) => Number(b.nation === by) - Number(a.nation === by)), hand = taker[0]?.nation ?? won?.by ?? by, goes = liberation ? ownerHere : by;
      // whatever of theirs is still in its other zones is cut off
      const cut = here.filter((u) => mapEnemies(u.nation, by) && !standsOn(u, main));
      for (const u of cut) lostNow.set(u.id, pid);
      const mine = cut.filter((u) => u.nation === me);
      if (mine.length) notify('CRITICAL', `${mine.length === 1 ? unitName(mine[0]) + ' is' : `${mine.length} of our units are`} cut off in ${provinceName(pid)}`, `The town has fallen, and nothing reaches them any more. March them out or take the town back within ${turnWord(ZONE_WAR.cutOffDays)}, or they lay down their arms.`);
      centreFell(pid, holder, by, gameHours);
      cityFell(pid, by, won?.how, { gameHours, me });
      score(by, holder, 'zone', WAR_SCORE.zone * valueOf(pid));
      recordStrike({ kind: 'ground', side: hand, against: holder, targetPid: pid, unitType: taker[0]?.type ?? 'INFANTRY', model: taker[0]?.model, at: gameHours, outcome: 'taken', note: `${provinceName(pid)} falls to ${nationName(goes)}` });
      for (const t of taker) bump(t.id, 'provincesTaken');
      tl(hand, 'provincesTaken');
      tl(holder, 'provincesLost');
      if (taker.some((t) => t.nation === me)) notify('HIGH', goes === me ? `We take ${provinceName(pid)}` : `We take ${provinceName(pid)} for ${nationName(goes)}`, goes === me ? `${unitName(taker.find((t) => t.nation === me)!)}: the occupation is complete.` : liberation ? 'It was theirs, and it is theirs again.' : 'It is their war, so it is their ground. They will not forget who took it.');
      else if (by === me) notify('HIGH', hand === me ? `We take ${provinceName(pid)}` : `${nationName(hand)} takes ${provinceName(pid)}${goes === me ? ' for us' : ''}`, hand === me ? undefined : goes === me ? 'It is our war, so it is our ground.' : 'It goes back to its owner.');
      else if (holder === me) notify('CRITICAL', `${provinceName(pid)} falls to ${nationName(hand)}`, 'The occupation is complete.');
    } else if (step.grip) {
      if (!prev && present.length) {
        if (holder === me) notify('HIGH', `The enemy is taking ${provinceName(pid)}`, `About ${turnWord(days)} unless they are driven out.`);
        else if (by === me || present.some((t) => t.nation === me)) notify('MEDIUM', `We are taking ${provinceName(pid)}`, `About ${turnWord(days)} to secure it.`);
      }
      if (!prev || prev.by !== step.grip.by || Math.abs(prev.p - step.grip.p) > 1e-12) editContest()[pid] = step.grip;
    } else if (prev) delete editContest()[pid];
  }

  /* -- 5. replacements -------------------------------------------------------- */
  const provinces = useWorldStore.getState().provinces;
  next = next.map((u) => {
    const c = credit.get(u.id);
    let v = u;
    const sk = shaken.get(u.id);
    if (sk !== undefined) { shaken.delete(u.id); v = { ...v, ...wearOn(v, Math.min(1, sk), gameHours), morale: Math.max(0, heart(v) - MORALE.loss.badNews * (1 - commandSteadies(v.id))), moraleAt: gameHours }; }
    const lh = localHurt.get(u.id);
    if (lostNow.has(u.id)) v = { ...v, lost: lostNow.get(u.id), aim: undefined }; else if (v.lost !== undefined && (v.lost !== v.location || !mapEnemies(control[v.location] ?? provinces.get(v.location)?.nationId ?? '', v.nation))) v = { ...v, lost: undefined, ...(v.cutDays ? { cutDays: 0 } : {}) };
    if (lh) v = { ...v, strength: Math.max(0.05, v.strength * (1 - lh)) };
    // Dig-in and fatigue (slice 12a): a unit that stands still digs in, one that
    // marches or attacks does not; fighting tires, quiet rests.
    if (domainOfType(v.type) === 'land' && isActive(v)) {
      const moving = v.order?.kind === 'MOVE';
      // Only units that moved, attacked or fought are rewritten: for everyone
      // else the days they have stood and the rest they have had are DATES.
      if (moving || attackedToday.has(v.id) || fellBack.has(v.id)) v = { ...v, stoodSince: gameHours };
      if (engagedToday.has(v.id)) v = { ...v, ...wearOn(v, (attackedToday.has(v.id) ? FATIGUE.attack : FATIGUE.defend) * POSTURES[v.posture ?? 'HOLD'].fatigue, gameHours) };
      // Fighting beside the same army builds cohesion (slice 12).
      if (engagedToday.has(v.id)) v = { ...v, ...withBond(v, EXPERIENCE.cohesion.perDay, gameHours) };
    }
    // A foreign army wears down on bad ground: cold, heat, fever, bog — less
    // what its supply line brings, and none at home (it is used to it).
    if (domainOfType(v.type) === 'land' && v.strength > 0 && provinces.get(v.location)?.nationId !== v.nation) {
      const worn = attritionOf(v.location, v.supply ?? 1);
      if (worn > 0) v = { ...v, strength: Math.max(TERRAIN_EFFECTS.attritionFloor, v.strength - worn) };
    }
    if (c) {
      const record = { ...u.record, lastCombat: gameHours };
      for (const [k, n] of Object.entries(c)) (record as Record<string, number>)[k] += n as number;
      v = { ...v, record };
    }
    if (domainOfType(v.type) === 'land' && v.strength > 0 && v.strength < 1 && !engagedToday.has(v.id) && isActive(v)
      && provinces.get(v.location)?.nationId === v.nation && (control[v.location] ?? v.nation) === v.nation && isIdle(v)) {
      const add = Math.min(recoveryPerDay(v), 1 - v.strength);
      v = { ...v, strength: v.strength + add, record: { ...v.record, replaced: v.record.replaced + add } };
    }
    return v;
  });

  for (const id of surrendered) {
    const u = units.find((x) => x.id === id);
    if (u) tl(u.nation, 'surrendered');
  }
  useStatsStore.getState().addMany(tally, lostByType);
  useUnitStore.setState((s) => ({ units: next, control, contest, mines, rev: s.rev + 1 }));
  saveBattles(battles);
  leaveFallen(gameHours);
  yield;

  // Raids resolve and batteries shell (slice 12c), then the day's orders.
  operationsDay(gameHours, seenBy);

  /* -- 6. every AI side defends, covers its frontier, and attacks ------------------ */
  // The player commands its own side; every other principal of every war —
  // the player's enemy and both sides of a war between two AI powers — has
  // the commander (slice 8a, generalised in 8b).
  yield;
  const commanded = commandPairs(wars, me);
  for (const [side, foe] of commanded) { enemyDefends(side, foe); yield; }
  aiDoctrineDay(gameHours, commanded);
  yield;
  // what is cut off marches out while a road is open
  for (const u of useUnitStore.getState().units) if (u.lost === u.location && u.nation !== me && !u.order && aimOf(u) === undefined && u.strength > 0 && isActive(u)) { const out = [...neighbours(u.location)].filter((q) => !provinces.get(q)?.isSea && (controllerOf(q) === u.nation || coBelligerents(controllerOf(q), u.nation))).sort((a, b) => a - b)[0]; if (out !== undefined) useUnitStore.getState().order(u.id, out); }
  // The first days of a war an AI side musters on the frontier; after that it is marched there a few brigades a day.
  for (const [side, foe] of commanded) {
    const w = useDiplomacyStore.getState().wars[pairKey(side, foe)];
    coverFrontier(side, foe, side !== me && !!w && gameHours - w.since < COVER.musterDays * 24);
    yield;
  }
  for (const [side, foe] of commanded) { yield* reinforce(side, foe); yield; }
  if (day % OFFENSIVE.everyDays === 0) for (const [side, foe] of commanded) { yield* attackSteps(side, foe); yield; }
  if (day % OFFENSIVE.everyDays === 1) for (const [side, foe] of commanded) { garrisonCities(side, foe); yield; }
  if (day % OFFENSIVE.everyDays === 2) siegeWeek(me);
  yield;

  /* -- 8. the fronts ------------------------------------------------------------ */
  publishFronts();
}

/** Idle brigades of `side` march on `foe`'s units, or its gains, inside
 *  `side`'s country — the nearest first, a handful a day. */
function enemyDefends(side: string, foe: string) {
  const store = useUnitStore.getState();
  const provinces = useWorldStore.getState().provinces;
  const targets = new Set<number>();
  for (const u of store.units) {
    if (u.nation === foe && domainOfType(u.type) === 'land' && provinces.get(u.location)?.nationId === side) targets.add(u.location);
  }
  for (const [pid, occ] of Object.entries(store.control)) if (occ === foe && provinces.get(Number(pid))?.nationId === side) targets.add(Number(pid));
  // a surrounded city is relieved by an army, not by one brigade at a time
  for (const pid of [...targets]) { const s = siegeAt(pid); if (s && s.holder === side && s.manned && !reliefReady(side, s)) targets.delete(pid); }
  if (targets.size === 0) return;
  const list = [...targets].sort((a, b) => a - b);
  const idle = store.units
    .filter((u) => u.nation === side && domainOfType(u.type) === 'land' && !u.order && isActive(u) && u.strength > COMBAT.breakAt && ROLES[u.type]?.holds && !isShutIn(u.id) && !inCity(u))
    .map((u) => {
      // The nearest target it can march to, and how near — each distance
      // measured once; a target across water is not one (8d).
      const mass = landmass(u.location);
      let to = -1;
      let km = Infinity;
      for (const t of list) {
        if (landmass(t) !== mass) continue;
        const d = distanceKm(u.location, t);
        if (d < km) {
          km = d;
          to = t;
        }
      }
      return { u, to, km };
    })
    .filter((x) => x.to >= 0)
    .sort((a, b) => a.km - b.km || (a.u.id < b.u.id ? -1 : 1))
    .slice(0, ENEMY_ORDERS_PER_DAY);
  for (const { u, to } of idle) store.order(u.id, to);
}

/** The covering force (slice 8b): `side`'s frontier with `foe` — ground it
 *  holds next to ground the foe holds — gets a brigade in every province that
 *  has none standing or marching to it, the most valuable first, from the
 *  nearest idle brigade in the interior. Never more than `COVER.maxShare` of
 *  the army, never the capital's garrison, a few orders a day. */
export function coverFrontier(side: string, foe: string, muster = false) {
  const store = useUnitStore.getState();
  const provinces = useWorldStore.getState().provinces;
  const frontier = frontierWith(side, foe);
  if (!frontier.length) return;
  const onFrontier = new Set(frontier);
  const covered = new Set<number>();
  let brigades = 0;
  let covering = 0;
  const capital = capitalProvinceOf(side);
  const idle: Unit[] = [];
  // (whoever has the enemy in his own province has his hands full there)
  const met = new Set(store.units.filter((u) => domainOfType(u.type) === 'land' && u.strength > 0 && mapEnemies(u.nation, side)).map((u) => u.location));
  for (const u of store.units) {
    if (u.nation !== side || domainOfType(u.type) !== 'land' || !ROLES[u.type]?.holds || !isActive(u)) continue;
    brigades++;
    const at = u.order?.kind === 'MOVE' ? u.order.path[u.order.path.length - 1] : u.location;
    if (onFrontier.has(at)) {
      covered.add(at);
      covering++;
    } else if (!u.order && !isShutIn(u.id) && !inCity(u) && !met.has(u.location) && u.strength > COMBAT.breakAt && u.location !== capital && controllerOf(u.location) === side) idle.push(u);
  }
  let room = Math.min(muster ? 1e9 : COVER.ordersPerDay, Math.floor(brigades * COVER.maxShare) - covering);
  const placed = new Map<string, number>();
  if (room <= 0 || !idle.length) return;
  const open = frontier.filter((pid) => !covered.has(pid))
    .sort((a, b) => (provinces.get(b)?.data.value ?? 0) - (provinces.get(a)?.data.value ?? 0) || a - b);
  for (const pid of open) {
    if (room <= 0 || !idle.length) break;
    // Only a brigade on the same landmass can march there (8d).
    const mass = landmass(pid);
    let bi = -1;
    for (let i = 0; i < idle.length; i++) {
      if (landmass(idle[i].location) !== mass) continue;
      if (bi < 0) {
        bi = i;
        continue;
      }
      const d = distanceKm(idle[i].location, pid) - distanceKm(idle[bi].location, pid);
      if (d < 0 || (d === 0 && idle[i].id < idle[bi].id)) bi = i;
    }
    if (bi < 0) continue;
    // A government that has been readying for war has its army at the frontier on the first day: muster puts it there at once.
    if (muster) { placed.set(idle[bi].id, pid); room--; } else if (store.order(idle[bi].id, pid)) room--;
    idle.splice(bi, 1);
  }
  if (placed.size) useUnitStore.setState((st) => ({ units: st.units.map((u) => (placed.has(u.id) ? { ...u, location: placed.get(u.id)!, zone: undefined, order: undefined } : u)) }));
}

/** The map's sovereignty revision — what a transfer of provinces bumps. */
const worldRev = () => {
  const w = useWorldStore.getState();
  return `${w.provinceCount}:${w.sovereigntyRev}`;
};

/** `n`'s co-belligerents on the map, across every war it fights. */
export function sideOf(n: string): string[] {
  const out = new Set<string>();
  for (const w of mapWars()) {
    if (w.attackers.includes(n)) w.attackers.forEach((x) => out.add(x));
    else if (w.defenders.includes(n)) w.defenders.forEach((x) => out.add(x));
  }
  out.delete(n);
  return [...out].sort();
}

/** An ally with no front of its own against `foe` (slice 8e) marches its
 *  spare brigades through its partners' ground to THEIR front with it — the
 *  nearest first, a few orders a day, no more than the covering force's
 *  share of its army, never the capital's garrison. From there it defends
 *  beside them and attacks (planOffensive counts the partners' front). A
 *  brigade already in a partner's country short of the front — shipped in
 *  to its port (navalWar.sealift) — marches on too. */
export function* reinforce(side: string, foe: string): Bits {
  if (frontierWith(side, foe).length) return;
  const targets = [...new Set(sideOf(side).flatMap((c) => frontierWith(c, foe)))].sort((a, b) => a - b);
  if (!targets.length) return;
  const store = useUnitStore.getState();
  const onTarget = new Set(targets), fights = friendsFight(side, foe), hot = new Set(targets.filter((t) => [...neighbours(t)].some((q) => fights.has(q))));
  const partners = new Set(sideOf(side));
  const capital = capitalProvinceOf(side);
  let brigades = 0;
  let forward = 0;
  const idle: Unit[] = [];
  // Already in a partner's country but short of the front — shipped in to
  // its port: already counted forward, so it moves on without using room.
  const onward: Unit[] = [];
  for (const u of store.units) {
    if (u.nation !== side || domainOfType(u.type) !== 'land' || !ROLES[u.type]?.holds || !isActive(u)) continue;
    brigades++;
    const at = u.order?.kind === 'MOVE' ? u.order.path[u.order.path.length - 1] : u.location;
    const free = !u.order && !isShutIn(u.id) && u.strength > COMBAT.breakAt;
    if (onTarget.has(at) || provincesOfOwner(at) !== side) {
      forward++;
      if (free && !onTarget.has(at) && partners.has(provincesOfOwner(at))) onward.push(u);
    } else if (u.order?.kind === 'LANDING') forward++;
    else if (free && u.location !== capital) idle.push(u);
  }
  // a province with no room today has none for the next brigade either: it is asked about once
  const full = new Set<number>();
  const toFront = function* (list: Unit[], room: number): Bits {
    for (const u of list.sort((a, b) => (a.id < b.id ? -1 : 1))) {
      if (room <= 0) break;
      const best = nearestTarget(u);
      if (best < 0 || full.has(best)) continue;
      if ((!u.posture || POSTURES[u.posture].mobile) && routeImpossible(side, u.location, best)) continue;
      if (stackFull(useUnitStore.getState().units, side, best, u.id)) { full.add(best); continue; }
      yield; // a way across a continent takes a while to find
      if (store.order(u.id, best)) room--;
    }
  };
  yield* toFront(onward, COVER.ordersPerDay);
  yield* toFront(idle, Math.min(COVER.ordersPerDay, Math.floor(brigades * COVER.maxShare) - forward));
  function nearestTarget(u: Unit): number {
    const mass = landmass(u.location);
    let best = -1;
    let km = Infinity;
    for (const t of targets) {
      if (landmass(t) !== mass) continue;
      // he comes to where his friends are fighting, not only to the nearest quiet stretch
      const d = distanceKm(u.location, t) * (hot.has(t) ? 0.5 : 1);
      if (d < km) {
        km = d;
        best = t;
      }
    }
    return best;
  }
}
const provincesOfOwner = (pid: number) => useWorldStore.getState().provinces.get(pid)?.nationId ?? '';

/** Provinces of `a` next to a province of `b`, by OWNER — the border on the
 *  map, which only a transfer of provinces changes. */
const ownerBorders = new Map<string, { rev: string; list: number[] }>();
function ownerBorder(a: string, b: string): number[] {
  const world = useWorldStore.getState().provinces;
  const k = `${a}>${b}`;
  const rev = worldRev();
  const hit = ownerBorders.get(k);
  if (hit && hit.rev === rev) return hit.list;
  const list = provincesOf(a).filter((pid) => [...neighbours(pid)].some((nb) => world.get(nb)?.nationId === b));
  ownerBorders.set(k, { rev, list });
  return list;
}

const frontiers = new Map<string, { control: unknown; rev: string; list: number[] }>();
/** Provinces `side` holds next to ground `foe` holds, in id order. Only the
 *  owners' common border and the ground the occupation has touched can be a
 *  frontier, so nothing else is looked at; cached until control changes. */
export function frontierWith(side: string, foe: string): number[] {
  const control = useUnitStore.getState().control;
  const k = `${side}|${foe}`;
  const rev = worldRev();
  const hit = frontiers.get(k);
  if (hit && hit.control === control && hit.rev === rev) return hit.list;
  const cand = new Set<number>([...ownerBorder(side, foe), ...ownerBorder(foe, side)]);
  for (const [pidS, o] of Object.entries(control)) {
    if (o !== side && o !== foe) continue;
    const pid = Number(pidS);
    cand.add(pid);
    for (const nb of neighbours(pid)) cand.add(nb);
  }
  const out: number[] = [];
  for (const pid of cand) {
    if (controllerOf(pid) !== side) continue;
    for (const nb of neighbours(pid)) {
      if (controllerOf(nb) === foe) {
        out.push(pid);
        break;
      }
    }
  }
  out.sort((a, b) => a - b);
  frontiers.set(k, { control, rev, list: out });
  return out;
}

/** The enemy's offensive, weekly: of our frontier provinces (held by us,
 *  next to ground it holds), it attacks where its idle brigades within
 *  reach can bring three times what it sees holding the line there — the
 *  doctrinal 3:1 (config/combat OFFENSIVE). Undefended ground first goes to
 *  the most valuable. It never strips its capital's garrison. */
export const enemyAttacks = (side: string, foe: string): void => whole(attackSteps(side, foe));
function* attackSteps(side: string, foe: string): Bits {
  const store = useUnitStore.getState();
  const wants: Want[] = [];
  for (const plan of planOffensive(side, foe, wants)) { yield; for (const id of plan.units) store.order(id, plan.target); }
  // where it could not bring enough, it gathers on its own side of the line for another week: at the place worth most for what is still missing there, so that one week's gathering is built on by the next
  const w = wants.sort((a, b) => b.worth - a.worth || a.target - b.target)[0];
  if (!w) return;
  yield;
  const posts = [...neighbours(w.target)].filter((p) => controllerOf(p) === side || coBelligerents(controllerOf(p), side)).sort((a, b) => a - b);
  let sent = 0;
  for (const u of w.short) {
    if (sent >= hard().gathers || !posts.length) break;
    if (!posts.includes(u.location) && store.order(u.id, posts[sent % posts.length])) sent++;
  }
}

/** A place it would attack if it had more there: what it is worth against what is missing, and who could come. */
export interface Want { target: number; short: Unit[]; worth: number }

export interface Thrust {
  target: number;
  units: string[];
  /** The fire the group brings, and the holding fire it expects to meet. */
  fire: number;
  defence: number;
}

/** Enemy ground a friend of `side` is fighting for or marching on, and what lies next to it. */
function friendsFight(side: string, foe: string): ReadonlySet<number> {
  const friends = new Set(sideOf(side)), out = new Set<number>();
  if (!friends.size) return out;
  const at = (pid: number) => { if (controllerOf(pid) !== foe) return; out.add(pid); for (const q of neighbours(pid)) if (controllerOf(q) === foe) out.add(q); };
  for (const b of battles.values()) if (friends.has(b.attacker)) at(b.pid);
  for (const u of useUnitStore.getState().units) if (friends.has(u.nation) && u.order?.kind === 'MOVE') at(u.order.path[u.order.path.length - 1]);
  return out;
}
const worthNow = (u: Unit) => landWorth(u) * supplyFactor(u.supply ?? 1, u.cutDays ?? 0);
/** The fire these would hold a zone with, their advantages counted: what an attack is measured against (OFFENSIVE.ratio), by the enemy's staff and by ours. */
export const holdingFire = (pid: number, holders: readonly Unit[], zone: number): number =>
  holders.reduce((n, u) => n + worthNow(u) * (roleOf(u)?.defence ?? 0), 0) * effectOf(pid, 'defence') * (1 + (DEV_SLOTS.fortification.effect.defensePerTier ?? 0) * fortOn(pid, zone)) * WAR_RULES.defenderEdge;
/** What `enemy` would attack this week, and with what — nothing ordered. */
export function planOffensive(enemy: string, me: string, wants: Want[] = [], only?: (u: Unit) => boolean): Thrust[] {
  const store = useUnitStore.getState();
  const plans: Thrust[] = [];
  const provinces = useWorldStore.getState().provinces;
  const view = seenBy(enemy);
  const units = store.units;
  const worth = worthNow;
  // Our frontier, as the enemy sees it.
  const mineAt = new Map<number, Unit[]>();
  for (const u of units) {
    if (u.nation !== me || domainOfType(u.type) !== 'land' || u.strength <= 0 || !isActive(u)) continue;
    if (view && !view.has(u.id)) continue;
    if (!standsOn(u, mainZone(u.location))) continue; // only what stands on the zone it goes for defends it
    const list = mineAt.get(u.location);
    if (list) list.push(u);
    else mineAt.set(u.location, [u]);
  }
  // ...including where it touches the attacker's co-belligerents: an ally
  // that marched in through its partner's ground attacks from there (8e).
  const frontier = [...new Set([enemy, ...sideOf(enemy)].flatMap((x) => frontierWith(me, x)))].sort((a, b) => a - b);
  if (!frontier.length) return plans;
  const holding = (pid: number) => holdingFire(pid, mineAt.get(pid) ?? [], mainZone(pid));
  const capital = capitalProvinceOf(enemy), asked = wishOf(enemy);
  let idle = units.filter((u) => u.nation === enemy && domainOfType(u.type) === 'land' && !u.order && !isShutIn(u.id) && isActive(u) && !inCity(u) && u.posture !== 'WITHDRAW'
    && u.strength >= OFFENSIVE.minStrength && ROLES[u.type]?.holds && !ROLES[u.type]?.support && u.location !== capital && !(asked?.what === 'hold' && u.location === asked.pid) && (controllerOf(u.location) === enemy || coBelligerents(controllerOf(u.location), enemy)) && (!only || only(u)));
  // What it is after decides the order: ground on the way there, ground that cuts others off, then the weakest and the richest. Each counts for less the harder it is held.
  const goal = objectiveOf(enemy, me, frontier), seen = (pid: number) => mineAt.get(pid)?.length ?? 0;
  const raw = frontier.map((pid) => ({ pid, def: holding(pid), value: (provinces.get(pid)?.data.value ?? 0) * (1 + CENTRE.ai * centreWeightOf(pid)) }));
  const top = Math.max(1e-9, ...raw.map((t) => t.value)), one = idle.length ? idle.reduce((n, u) => n + worth(u) * (roleOf(u)?.attack ?? 0), 0) / idle.length : 1;
  // allies fight as one: the place a friend asked us to attack first, and the ground beside where a friend is fighting (store/allies)
  const wish = asked?.what === 'attack' ? asked.pid : -1, beside = friendsFight(enemy, me);
  const targets = raw.map((t) => ({ ...t, plan: (t.value / top + planWorth(t.pid, me, goal?.away ?? null, seen) + (t.pid === wish ? ALLIES.wish.weighs : 0) + (beside.has(t.pid) ? ALLIES.joint : 0)) / (1 + t.def / Math.max(1e-9, one)) }))
    .sort((a, b) => b.plan - a.plan || a.def - b.def || b.value - a.value || a.pid - b.pid);
  let committed = 0;
  for (const t of targets) {
    if (committed >= OFFENSIVE.maxCommit || !idle.length) break;
    const near = idle.filter((u) => distanceKm(u.location, t.pid) <= OFFENSIVE.reachKm && landmass(u.location) === landmass(t.pid))
      .sort((a, b) => distanceKm(a.location, t.pid) - distanceKm(b.location, t.pid) || (a.id < b.id ? -1 : 1));
    const need = Math.max(t.def * OFFENSIVE.ratio * (t.pid === wish ? ALLIES.wish.edge : 1), 1e-9);
    const group: Unit[] = [];
    let fire = 0;
    for (const u of fromAllSides(near, t.pid)) {
      if (fire >= need || committed + group.length >= OFFENSIVE.maxCommit) break;
      group.push(u);
      fire += worth(u) * (roleOf(u)?.attack ?? 0);
    }
    if (fire < need || !group.length) {
      const short = idle.filter((u) => (controllerOf(u.location) === enemy || coBelligerents(controllerOf(u.location), enemy)) && landmass(u.location) === landmass(t.pid) && distanceKm(u.location, t.pid) <= 3 * OFFENSIVE.reachKm).sort((a, b) => distanceKm(a.location, t.pid) - distanceKm(b.location, t.pid) || (a.id < b.id ? -1 : 1));
      if (short.reduce((n, u) => n + worth(u) * (roleOf(u)?.attack ?? 0), 0) >= need) wants.push({ target: t.pid, short, worth: t.plan / (1 + (need - near.reduce((n, u) => n + worth(u) * (roleOf(u)?.attack ?? 0), 0)) / Math.max(1e-9, one)) });
      continue;
    }
    plans.push({ target: t.pid, units: group.map((u) => u.id), fire, defence: t.def });
    committed += group.length;
    const ids = new Set(group.map((u) => u.id));
    idle = idle.filter((u) => !ids.has(u.id));
  }
  return plans;
}

/** How many enemy brigades are given orders a day — the cost of routing is
 *  paid a few at a time. */
const ENEMY_ORDERS_PER_DAY = 6;


/** Battles being fought right now, for the map's effects (P-035 ask). */
/** The fights now going, merged into clusters (spec 17): neighbouring provinces join unless a river, range, strait or coast bars the way, up to a cap by nation size. One cluster is one mark and one card. */
export function battleClusters(): { pids: number[]; attacker: string; defender: string; phase: Phase }[] {
  const world = useWorldStore.getState().provinces;
  const blocked = (a: number, b: number) => crossingSpeed(a, b, roadTier(a), roadTier(b)) < BATTLE.barrierBelow;
  const capOf = (pid: number) => clusterCap(provincesOf(world.get(pid)?.nationId ?? '').length);
  return formClusters(battlePids(), neighbours, blocked, capOf).map((pids) => {
    const b = battleAt(pids[0])!;
    return { pids, attacker: b.attacker, defender: b.defender, phase: pids.some((p) => battleAt(p)?.phase === 'pursuit') ? 'pursuit' : b.phase };
  });
}

/** Who holds a province and how firmly (spec 16): "held" (no fight, nobody taking it), "contested" (a battle, or an enemy standing in it and taking it), "cut off" (held, but the units there have no line home: encircled). Read from last turn's state. */
export function controlState(pid: number): { holder: string; state: 'held' | 'contested' | 'cut off' } {
  const holder = controllerOf(pid);
  if (battleAt(pid) || useUnitStore.getState().contest[pid]) return { holder, state: 'contested' };
  const units = useUnitStore.getState().units;
  const here = units.filter((u) => u.location === pid && u.nation === holder && u.strength > 0 && domainOfType(u.type) === 'land');
  return { holder, state: here.length > 0 && here.every((u) => (u.supply ?? 1) <= 0) ? 'cut off' : 'held' };
}

export const activeBattles = (): { pid: number; attacker: string; defender: string }[] =>
  [...battles.values()].map((b) => ({ pid: b.pid, attacker: b.attacker, defender: b.defender }));
