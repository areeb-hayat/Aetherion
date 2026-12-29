/**
 * ============================================================================
 *  AETHERION — SHIELD SITES  (the air defence, as buildings)
 * ============================================================================
 *  The air-defence batteries were units. They are a building now, raised level by level (config/levels): guns over their own province, a Shield
 *  site (about 30 km), a Large shield site (about 150 km). It shares its zone (store/buildings, config/buildings MIL-04 / MIL-07 / MIL-08). The air war
 *  (store/airWar), the land war's reading of the sky (store/landWar) and the arms mix (features/units/ArmsMix) read the sites here.
 *
 *  Each site has its own HEALTH (share of whole, 0..1) and EFFECTIVENESS (what it does today):
 *    effectiveness = health x (1 - shock), where a hit shakes it by `SHIELD.shock` and the shock fades over `SHIELD.shockDays`.
 *  A strike that reaches it takes health off, as it would from a battery (the site stands in the air war as a stand-in battery, `shieldUnits`).
 *  It mends `SHIELD.healPerTurn` a turn once a turn has passed without a hit, and at or below `SHIELD.destroyedAt` it is destroyed: the
 *  site is gone and has to be built again. Money upkeep is the building's (the spec's `upkeep.money` share a year); the stock it burns a
 *  turn is the spec's row, at its health (store/stockpiles reads `shieldBurn`).
 *
 *  Starting nations still field some old battery units (SAM_MEDIUM / SAM_LONG): they keep working until they are lost or replaced
 *  (docs/DECISIONS_WHILE_AWAY.md). The air war reads both.
 */
import { poweredShare } from '@/sim/powerChannel';
import { whole, type Bits } from '@/sim/bits';
import { SAM_RANGE_KM, SHIELD } from '@/config/air';
import { rangeFactor } from '@/config/models';
import { levelOf } from '@/config/levels';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { SPEC_BY_CODE } from '@/config/unitSpecs';
import { gameDate } from '@/lib/format';
import { BUILD_RULES_OF } from '@/config/buildings';
import { freshRecord, isActive, type Unit } from '@/sim/units';
import { kmApart } from '@/sim/reach';
import { isLake, landZones, zoneById } from '@/sim/zones';
import { distanceKm } from '@/sim/movement';
import { nationLedger } from '@/sim/nationLedger';
import { isSovereign } from '@/sim/sovereignty';
import { build, publish, upgrade, useBuildingStore } from '@/store/buildings';
import { aiBunkers } from '@/store/bunkers';
import { playerActor } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useSimStore } from '@/store/simStore';
import { controllerOf } from '@/store/unitStore';
import { getProvince, provincesOf, useWorldStore } from '@/store/worldStore';

const DAY = 24;
const now = () => useSimStore.getState().gameHours;
export type ShieldTier = 'guns' | 'small' | 'large' | 'laser';

export interface Shield {
  /** The site's id in store/buildings. */
  id: string;
  pid: number;
  zone?: number;
  nation: string;
  tier: ShieldTier;
  name: string;
  /** Radius, km, from the middle of its province. */
  km: number;
  /** 0..1 of whole. */
  health: number;
  /** 0..1: what it does today (health, less the shock of a recent hit). */
  effectiveness: number;
  /** Whole days since it was last hit, or null if it has never been (or has mended). */
  hitDaysAgo: number | null;
  /** The spec row it takes its figures from (ADA-02 / ADA-03). */
  spec: string;
  type: typeof SHIELD.small.type | typeof SHIELD.large.type;
  /** What it does against a battery of its kind. */
  power: number;
}

const TIERS = [['guns', SHIELD.guns], ['small', SHIELD.small], ['large', SHIELD.large], ['laser', SHIELD.laser]] as const;
const tierOfCode = (code: string): ShieldTier | null => TIERS.find(([, t]) => t.code === code)?.[0] ?? null;
export const isShieldCode = (code: string) => tierOfCode(code) !== null;
/** How far a building of this code covers, km; undefined when it is no air defence. */
export const shieldKm = (code: string): number | undefined => TIERS.find(([, t]) => t.code === code)?.[1].km;

/** Effectiveness of a site of this health, `hours` after it was last hit (null: never). */
export function effectivenessOf(health: number, hitAt: number | null, t: number): number {
  const fade = hitAt === null ? 0 : Math.max(0, 1 - (t - hitAt) / (SHIELD.shockDays * DAY));
  return Math.max(0, health * (1 - SHIELD.shock * fade));
}

type Sites = ReturnType<typeof useBuildingStore.getState>['sites'];
const picked = new WeakMap<Sites, Map<string, Sites[number]>>();
/** The sites with one of these codes, out of every building in the world: picked out again only when a building has changed. */
export function sitesCalled(sites: Sites, ...codes: string[]): Sites[number] {
  let of = picked.get(sites);
  if (!of) picked.set(sites, (of = new Map()));
  const k = codes.join();
  let list = of.get(k);
  if (!list) of.set(k, (list = Object.values(sites).flatMap((l) => l.filter((x) => codes.includes(x.code)))));
  return list;
}

/** Every finished site that still stands, of one nation or all. Sites in a province its builder no longer holds are dark. */
export function shields(nation?: string): Shield[] {
  const t = now();
  const s = useBuildingStore.getState();
  const out: Shield[] = [];
  for (const x of sitesCalled(s.sites, SHIELD.guns.code, SHIELD.small.code, SHIELD.large.code, SHIELD.laser.code)) {
    const tier = tierOfCode(x.code);
    if (!tier || t < x.doneAt || s.hurt[x.id] || (nation !== undefined && x.nation !== nation)) continue;
    const rec = s.shieldHp[x.id];
    const health = rec?.hp ?? 1;
    if (health <= 0) continue;
    const t0 = TIERS.find(([k]) => k === tier)![1];
    out.push({
      id: x.id, pid: x.pid, zone: x.zone, nation: x.nation, tier, name: BUILDING_BY_CODE.get(x.code)?.name ?? t0.name, km: t0.km, health,
      effectiveness: effectivenessOf(health, rec?.hitAt ?? null, t), hitDaysAgo: rec ? Math.floor((t - rec.hitAt) / DAY) : null, spec: t0.spec, type: t0.type, power: t0.power * poweredShare(x.nation, x.code),
    });
  }
  return out;
}

/** The sites that are working: finished, standing, and in ground their builder holds. */
export const workingShields = (nation?: string): Shield[] => shields(nation).filter((x) => controllerOf(x.pid) === x.nation);

/** The site standing on this zone, if any. */
export const shieldOnZone = (pid: number, zone: number): Shield | undefined => shields().find((x) => x.pid === pid && x.zone === zone);

const coverCache = new Map<string, number[]>();
/** The land provinces inside the radius (distance between province centres, km), the site's own first. */
export function coverOf(pid: number, km: number): number[] {
  const k = `${pid}:${km}`;
  let out = coverCache.get(k);
  if (!out) {
    out = [pid];
    for (const p of useWorldStore.getState().provinces.values()) if (!p.isSea && p.id !== pid && distanceKm(pid, p.id) <= km) out.push(p.id);
    coverCache.set(k, out);
  }
  return out;
}

/** How many other provinces lie inside a radius: how a reach is told to the player. */
export const provincesReached = (pid: number, km: number): number => coverOf(pid, Math.round(km)).length - 1;

const zoneCache = new Map<string, number[]>();
/** The zones an air defence standing on a zone covers: its own, those beside it, and every one whose middle is inside its reach. Counted in zones, never a circle. */
export function coverZones(zone: number, km: number): readonly number[] {
  const k = `${zone}:${Math.round(km)}`; let out = zoneCache.get(k);
  if (!out) {
    const at = zoneById(zone); if (!at) return [];
    const beside = new Set([zone, ...at.nb]); out = [...beside].filter((z) => { const x = zoneById(z); return !!x && !isLake(x) && !useWorldStore.getState().provinces.get(x.p)?.isSea; });
    // (a province's middle may lie farther off than its nearest zone: 300 km is more than any province is wide but the emptiest)
    for (const p of useWorldStore.getState().provinces.values()) if (!p.isSea && distanceKm(at.p, p.id) <= km + 300) for (const z of landZones(p.id)) if (!beside.has(z.id) && kmApart(at.c, z.c) <= km) out.push(z.id);
    zoneCache.set(k, out);
  }
  return out;
}
const coverSets = new WeakMap<readonly number[], Set<number>>();
/** Is it able to cover anything now: standing, whole enough, and not on the march. */
export const covering = (u: Unit): boolean => samKm(u) !== undefined && isActive(u) && u.strength > 0 && u.order?.kind !== 'MOVE' && u.order?.kind !== 'SAIL';
/** Does this battery or site cover a zone (or, where no zone is meant, a province)? */
export function covers(u: Unit, pid: number, zone?: number): boolean {
  if (!covering(u)) return false;
  if (zone === undefined || u.zone === undefined) return distanceKm(u.location, pid) <= samKm(u)!;
  const l = coverZones(u.zone, samKm(u)!); let set = coverSets.get(l); if (!set) coverSets.set(l, (set = new Set(l)));
  return set.has(zone);
}

/** A site as the air war sees it; `km` is how far it reaches, which its kind of battery alone does not say. */
type StandIn = Unit & { km: number };
/** How far an air-defence battery or site reaches, km; undefined for a unit that is neither. */
export const samKm = (u: Unit): number | undefined => (u as StandIn).km ?? (SAM_RANGE_KM[u.type] === undefined ? undefined : SAM_RANGE_KM[u.type]! * rangeFactor(u));
/** The shield as a stand-in battery unit, for the air war to count like any other (`strength` is what it does today). */
export function shieldUnits(): StandIn[] {
  return workingShields().filter((x) => x.effectiveness > 0).map((x) => ({
    id: `${SHIELD_ID}${x.id}`, nation: x.nation, type: x.type, model: x.spec, number: 1, location: x.pid, zone: x.zone, km: x.km,
    strength: x.effectiveness * x.power, record: freshRecord(0), awards: [],
  }));
}
export const SHIELD_ID = 'shield:';
export const isShieldUnit = (u: { id: string }) => u.id.startsWith(SHIELD_ID);
/** How many of these fired rockets: a laser site needs only power. */
export const rocketsFired = (ids: Iterable<string>): number => { let n = 0; for (const id of ids) if (!id.startsWith(SHIELD_ID) || !id.includes(`:${SHIELD.laser.code}#`)) n++; return n; };

/** The provinces each nation's working sites cover (with the old battery units' provinces added by the caller). */
export function coveredBy(nation: string): Set<number> {
  const out = new Set<number>();
  for (const x of workingShields(nation)) if (x.effectiveness > 0) for (const p of coverOf(x.pid, x.km)) out.add(p);
  return out;
}

/** Stock the sites burn a turn (their spec row, at their health): the same shape store/stockpiles adds up for units. */
export function shieldBurn(): Map<string, { oil: number; ammo: number; food: number; metal: number; rare: number }> {
  const out = new Map<string, { oil: number; ammo: number; food: number; metal: number; rare: number }>();
  // the player's stock only: a computer-controlled nation's depot is its baseline (as its starting forces are), and its sites are free like its other buildings
  for (const x of shields(playerActor() ?? undefined)) {
    const u = SPEC_BY_CODE.get(x.spec)?.upkeep;
    if (!u) continue;
    const row = out.get(x.nation) ?? { oil: 0, ammo: 0, food: 0, metal: 0, rare: 0 };
    const k = x.health * x.power;
    row.oil += u.oil * k; row.ammo += u.ammo * k; row.food += u.food * k; row.metal += u.metal * k; row.rare += u.rare * k;
    out.set(x.nation, row);
  }
  return out;
}

/* -- damage and recovery ------------------------------------------------------------------------------------------------ */

const note = (severity: 'INFO' | 'HIGH' | 'CRITICAL', headline: string, detail = '') =>
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'MILITARY', severity, headline, detail });
const pct = (x: number) => `${Math.round(x * 100)}%`;

/** A strike took `loss` (0..1) of what this site had left. Returns true if it was destroyed. */
export function hitShield(id: string, loss: number, t: number = now()): boolean {
  if (!(loss > 0)) return false;
  const s = useBuildingStore.getState();
  const site = Object.values(s.sites).flat().find((x) => x.id === id);
  if (!site) return false;
  const hp = (s.shieldHp[id]?.hp ?? 1) * (1 - Math.min(1, loss));
  const place = getProvince(site.pid)?.name ?? 'the province';
  const name = BUILDING_BY_CODE.get(site.code)?.name ?? 'Shield site';
  const mine = site.nation === playerActor();
  if (hp <= SHIELD.destroyedAt) {
    useBuildingStore.setState((st) => {
      const shieldHp = { ...st.shieldHp }; delete shieldHp[id];
      return { shieldHp, sites: { ...st.sites, [site.pid]: (st.sites[site.pid] ?? []).filter((x) => x.id !== id) } };
    });
    publish(t);
    if (mine) note('CRITICAL', `${name} destroyed in ${place}`, 'The region it covered is open to the sky again. It has to be built again.');
    return true;
  }
  useBuildingStore.setState((st) => ({ shieldHp: { ...st.shieldHp, [id]: { hp, hitAt: t } } }));
  if (mine && loss >= 0.03) note('HIGH', `${name} hit in ${place}`, `It is down to ${pct(hp)} health and works at ${pct(effectivenessOf(hp, t, t))} until it mends.`);
  return false;
}

/** Daily: sites mend, and the records of sites that are gone are dropped. Once a month a computer-controlled nation starts one. */
let lastDay = -1;
let lastMonth = -1;
export const tickShields = (t: number): void => whole(shieldsDay(t));
export function* shieldsDay(t: number): Bits {
  const day = Math.floor(t / DAY);
  if (day === lastDay) return;
  if (day < lastDay) lastMonth = -1; // a new campaign starts its own months
  lastDay = day;
  const s = useBuildingStore.getState();
  let next: Record<string, { hp: number; hitAt: number }> | null = null;
  for (const [id, r] of Object.entries(s.shieldHp)) {
    const pid = Number(id.split(':')[0]);
    const site = s.sites[pid]?.find((x) => x.id === id);
    if (!site) { (next ??= { ...s.shieldHp }); delete next[id]; continue; }
    // mends a turn after the last hit, in ground it holds
    if (t - r.hitAt < 7 * DAY || controllerOf(pid) !== site.nation) continue;
    const hp = Math.min(1, r.hp + SHIELD.healPerTurn / 7);
    (next ??= { ...s.shieldHp });
    // whole again and the shock has gone: nothing left to remember
    if (hp >= 1 && t - r.hitAt >= SHIELD.shockDays * DAY) delete next[id];
    else next[id] = { hp, hitAt: r.hitAt };
  }
  if (next) useBuildingStore.setState({ shieldHp: next });
  const month = Math.floor(day / 30);
  if (month !== lastMonth) { lastMonth = month; yield; yield* aiShields(); yield; aiBunkers(); }
}
/** A new campaign starts its own days. */
export function resetShields(): void { lastDay = -1; lastMonth = -1; coverCache.clear(); }

/* -- the computer-controlled nations build them too ----------------------------------------------------------------------- */

/** How many sites a nation of this output wants. */
export const aiWants = (gdp: number): number => Math.min(SHIELD.aiMaxSites, 1 + Math.floor((gdp / 1e12) * SHIELD.aiSitesPerTrillion));

/** Once a month: raise one it has, start one it lacks. The rich raise every other one to the long-range level. */
function* aiShields(): Bits {
  const player = playerActor();
  const world = useWorldStore.getState();
  const mine = new Map<string, { id: string; level: number }[]>();
  const stands = new Set<number>();
  for (const x of sitesCalled(useBuildingStore.getState().sites, SHIELD.guns.code, SHIELD.small.code, SHIELD.large.code, SHIELD.laser.code)) { (mine.get(x.nation) ?? mine.set(x.nation, []).get(x.nation)!).push({ id: x.id, level: levelOf(x.code) }); stands.add(x.pid); }
  for (const n of world.nations.keys()) {
    if (n === player || !isSovereign(n)) continue;
    const gdp = nationLedger(n)?.gdp ?? 0;
    if (gdp < BUILD_RULES_OF.aiMinGdp) continue;
    yield;
    const have = mine.get(n) ?? [];
    have.some((x, i) => x.level < (gdp >= SHIELD.largeGdp && i % 2 === 0 ? 3 : 2) && upgrade(x.id, n).ok);
    if (have.length >= aiWants(gdp)) continue;
    // its most populous district that holds none yet
    const held = provincesOf(n).map((pid) => world.provinces.get(pid)!).filter((p) => !p.isSea && controllerOf(p.id) === n && !stands.has(p.id)).sort((a, b) => b.data.population - a.data.population || a.id - b.id);
    for (const p of held.slice(0, 6)) if (build(SHIELD.guns.code, p.id, n).ok) break;
  }
}

/** What a site is doing, in plain business words (the zone card). */
export function conditionWords(x: Shield): { health: string; works: string; note: string } {
  const works = pct(x.effectiveness);
  const note = x.hitDaysAgo === null ? 'Undamaged.'
    : x.health >= 0.995 && x.effectiveness >= 0.995 ? 'Back to full strength.'
    : x.hitDaysAgo < 7 ? `Hit this turn: no repair work until the attacks stop for a turn.`
    : 'Being repaired: it mends a little each turn.';
  return { health: pct(x.health), works, note };
}

/** The name of the site a stand-in battery stands for ("Large shield site, Karachi"). */
export function shieldLabel(u: { id: string; location: number }): string {
  const site = Object.values(useBuildingStore.getState().sites).flat().find((x) => x.id === u.id.slice(SHIELD_ID.length));
  return `${BUILDING_BY_CODE.get(site?.code ?? '')?.name ?? 'Shield site'} in ${getProvince(u.location)?.name ?? 'the province'}`;
}
