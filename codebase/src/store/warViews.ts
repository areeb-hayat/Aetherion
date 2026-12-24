/**
 * ============================================================================
 *  AETHERION — WAR VIEWS FOR THE SCREENS  (pinboard P-011; read-only)
 * ============================================================================
 *  The UI never computes game maths: it reads these. Every string is plain
 *  words from the registry (config/hardWar labels and reasons), never an
 *  identifier; every number is already in the unit the screen shows.
 */
import { POSTURES, POSTURE_ORDER, RAID_TYPES, PHASE_LABEL, MINES, DIG, type Posture, type Phase } from '@/config/hardWar';
import { UNIT_TYPES } from '@/config/units';
import { LINKS, LINK_TIERS } from '@/config/roads';
import { captureDays, resistanceOf, digIn, stoodDays, fatigueNow } from '@/sim/hold';
import { experienceOf, bondOf, domainOfType, unitName, type Unit } from '@/sim/units';
import { neighbours } from '@/sim/graph';
import { groundOf, effectOf, terrainWords, terrainName, legReason } from '@/sim/terrain';
import { legHours } from '@/sim/movement';
import { useUnitStore, controllerOf } from '@/store/unitStore';
import { useRoadStore, linkAt } from '@/store/roadStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { playerActor } from '@/store/diplomacyStore';
import { localForceOf, armCost } from '@/store/localDefence';
import { LOCAL } from '@/config/hardWar';
import { holdInput, fortTierOf, mapWars, centreWeightOf } from '@/store/landWar';
import { centreOf } from '@/sim/centre';

export interface DistrictWarView {
  /** The province's urban centre (P-050): its zone, weight, resistance and who holds it. Null when zones are not loaded. */
  centre: { zone: number; weight: number; resistance: number; manned: number; held: boolean; says: string } | null;
  id: number;
  name: string;
  phase: Phase;
  phaseLabel: string;
  owner: string;
  holder: string;
  /** Who is taking it and how far along, 0..1 (null: nobody). */
  takenBy: string | null;
  progress: number;
  /** Days one brigade / four brigades would need; null when it is not ours to forecast. */
  daysOneBrigade: number;
  daysFourBrigades: number;
  /** Plain-words reasons it is hard to take, strongest first. */
  resistance: { label: string; value: number }[];
  isCapital: boolean;
  works: number;
  fortTier: number;
  obstacles: number;
  obstaclesMax: number;
  laying: boolean;
  /** Local forces with no army in the district: militia, police, reservists (P-016). strength is brigade-equivalents still standing, morale 0..1. */
  localForces: { label: string; strength: number; morale: number; armed: 0 | 1 | 2 }[];
  /** Our own district: what arming it would cost and cannot (action useUnitStore.armLocal). */
  armOptions: { tier: 1 | 2; label: string; cost: number; unrest: number; ok: boolean; reason?: string }[];
  /** Ground it stands on, in words (config/terrain labels). */
  groundNotes: string[];
  /** Supply to units here is cut by a raid until this gameHours (0 = no). */
  supplyCutUntil: number;
  /** Roads and highways to neighbours we hold: tier 0 = none. */
  links: { to: number; name: string; tier: 0 | 1 | 2 | 3; tierLabel: string; building: boolean; options: { tier: 1 | 2 | 3; label: string; cost: number; days: number; ok: boolean; reason?: string }[]; canal: { have: boolean; building: boolean; option: { label: string; cost: number; days: number; ok: boolean; reason?: string } } }[];
  /** Our brigades here and theirs. */
  ours: number;
  theirs: number;
}

const LABELS: Record<string, string> = {
  urban: 'a dense city: street fighting favours the defender',
  city: 'a large city: house-to-house, rubble and civilians',
  local: 'local militia and police',
  river: 'a navigable river guards the approach',
  works: 'fortifications',
  ground: 'hard ground',
  mines: 'laid obstacles',
  capital: 'the seat of government',
  centre: 'the urban centre: the hardest ground in the province',
  unrest: 'a hostile population',
};

export function districtWar(pid: number): DistrictWarView | null {
  const w = useWorldStore.getState();
  const p = w.provinces.get(pid);
  if (!p || p.isSea || !p.nationId) return null;
  const st = useUnitStore.getState();
  const me = playerActor();
  const holder = controllerOf(pid);
  const grip = st.contest[pid];
  const here = st.units.filter((u) => u.location === pid && domainOfType(u.type) === 'land' && u.strength > 0);
  const ours = here.filter((u) => u.nation === me).length;
  const theirs = here.length - ours;
  const input1 = holdInput(pid, 1, false);
  const parts = resistanceOf(input1).parts;
  const phase: Phase = st.units.some((u) => u.location === pid) && ours > 0 && theirs > 0 ? 'battle' : grip ? 'siege' : holder !== p.nationId ? 'recovering' : 'quiet';
  const ground = groundOf(pid);
  const owned = p.nationId === me && holder === me;
  const links: DistrictWarView['links'] = [];
  if (owned) {
    const road = useRoadStore.getState();
    for (const nb of [...neighbours(pid)].sort((a, b) => a - b)) {
      const n = w.provinces.get(nb);
      if (!n || n.isSea || n.nationId !== me || controllerOf(nb) !== me) continue;
      const have = (linkAt(pid, nb)?.tier ?? 0) as 0 | 1 | 2 | 3;
      links.push({
        to: nb,
        name: n.name,
        tier: have,
        tierLabel: have ? LINKS[have].label : 'No road',
        canal: (() => {
          const q = road.quote(pid, nb, 4);
          return { have: !!road.canals[pid < nb ? `${pid}|${nb}` : `${nb}|${pid}`], building: road.projects.some((r) => r.key === `${pid < nb ? `${pid}|${nb}` : `${nb}|${pid}`}~`), option: { label: LINKS[4].label, cost: q.cost ?? 0, days: q.days ?? 0, ok: q.ok, reason: q.reason } };
        })(),
        building: road.projects.some((q) => q.key === (pid < nb ? `${pid}|${nb}` : `${nb}|${pid}`)),
        options: LINK_TIERS.filter((t) => t > have).map((t) => {
          const q = road.quote(pid, nb, t);
          return { tier: t, label: LINKS[t].label, cost: q.cost ?? 0, days: q.days ?? 0, ok: q.ok, reason: q.reason };
        }),
      });
    }
  }
  return {
    id: pid,
    name: p.name,
    phase,
    phaseLabel: PHASE_LABEL[phase],
    owner: p.nationId,
    holder,
    takenBy: grip?.by ?? null,
    progress: grip?.p ?? 0,
    daysOneBrigade: captureDays(input1),
    daysFourBrigades: captureDays(holdInput(pid, 4, false)),
    resistance: Object.entries(parts)
      .filter(([, v]) => v > 0.05)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => ({ label: k === 'ground' ? `hard ground (${terrainName(pid)}: defenders fight at ${Math.round(effectOf(pid, 'defence') * 100)}%)` : LABELS[k] ?? k, value: v })),
    centre: (() => {
      const z = centreOf(pid, p.centroid);
      if (!z) return null;
      const weight = centreWeightOf(pid);
      return { zone: z.id, weight, resistance: parts.centre, manned: mannedCount(pid, z.id), held: holder === p.nationId, says: `${weight >= 1.35 ? 'A great city' : weight >= 0.8 ? 'A city' : 'A town'}: ${holder === p.nationId ? 'holding it holds the province' : 'it has fallen; the province is occupied'}.` };
    })(),
    isCapital: parts.capital > 0,
    works: st.works[pid] ?? 0,
    fortTier: fortTierOf(pid),
    obstacles: st.mines[pid] ?? 0,
    obstaclesMax: MINES.maxTier,
    laying: !!st.laying[pid],
    localForces: (() => { const l = localForceOf(pid); return l.base > 0.02 ? [{ label: l.label, strength: l.strength, morale: l.morale, armed: l.armed }] : []; })(),
    armOptions: owned ? ([1, 2] as const).map((tier) => {
      const cost = armCost(pid, tier);
      const have = st.armed[pid] ?? 0;
      const reason = have >= tier ? 'Already done' : tier === 2 && have < 1 ? 'Arm a militia first' : useSimStore.getState().treasury < cost ? 'Treasury short' : undefined;
      return { tier, label: tier === 1 ? 'Arm a local militia' : 'Raise a defence force', cost, unrest: LOCAL.armUnrest[tier], ok: !reason, reason };
    }) : [],
    groundNotes: [...terrainWords(pid), ground.navigableRiver ? 'a navigable river runs through it' : ''].filter(Boolean),
    supplyCutUntil: st.disrupted[pid] ?? 0,
    links,
    ours,
    theirs,
  };
}

export interface UnitWarView {
  id: string;
  name: string;
  kindLabel: string;
  icon: string;
  strength: number;
  supply: number;
  /** Earned experience now (fades with age; glory stays), 0..1. */
  experience: number;
  /** Cohesion with the army it has served beside, 0..1. */
  cohesion: number;
  fatigue: number;
  /** How dug in it is, as a share of the most it can be, 0..1. */
  dugIn: number;
  posture: Posture;
  postureLabel: string;
  postureReason: string;
  postures: { id: Posture; label: string; reason: string; allowed: boolean }[];
  raidLabel: string | null;
  canShell: boolean;
  orderText: string;
}

export function unitWar(u: Unit): UnitWarView {
  const now = useSimStore.getState().gameHours;
  const posture = u.posture ?? 'HOLD';
  const moving = u.order?.kind === 'MOVE';
  return {
    id: u.id,
    name: unitName(u),
    kindLabel: UNIT_TYPES[u.type].label,
    icon: UNIT_TYPES[u.type].icon,
    strength: u.strength,
    supply: u.supply ?? 1,
    experience: experienceOf(u.record, now),
    cohesion: bondOf(u, now),
    fatigue: fatigueNow(u, now),
    dugIn: DIG.max > 0 ? digIn(stoodDays(u, now), u.posture, groundOf(u.location).scores.building) / DIG.max : 0,
    posture,
    postureLabel: POSTURES[posture].label,
    postureReason: POSTURES[posture].reason,
    postures: POSTURE_ORDER.map((p) => ({ id: p, label: POSTURES[p].label, reason: POSTURES[p].reason, allowed: POSTURES[p].mobile || !moving })),
    raidLabel: RAID_TYPES[u.type]?.label ?? null,
    canShell: u.type === 'ARTILLERY',
    orderText: u.order?.kind === 'RAID' ? 'On a raid' : u.order?.kind === 'FIRE' ? 'Shelling' : u.order?.kind === 'MOVE' ? 'Marching' : u.order ? 'Under orders' : 'Standing',
  };
}

/** The player's wars on the map, in one cheap list for a war screen. */
export const warsOnMap = () => mapWars();

/** A march, leg by leg, with the ground's reason for each (P-013). null: no way. */
export interface RoutePlanView {
  ok: boolean;
  reason?: string;
  days: number;
  legs: { to: number; name: string; terrain: string; days: number; reason: string | null }[];
}
export function routePlan(unitId: string, dest: number): RoutePlanView {
  const st = useUnitStore.getState();
  const u = st.units.find((x) => x.id === unitId);
  if (!u) return { ok: false, reason: 'No such unit', days: 0, legs: [] };
  const r = st.routeTo(unitId, dest);
  if (!r.route) return { ok: false, reason: r.reason, days: 0, legs: [] };
  const w = useWorldStore.getState().provinces;
  const path = r.route.path;
  const legs = path.slice(1).map((to, i) => ({
    to,
    name: w.get(to)?.name ?? '',
    terrain: terrainName(to),
    days: legHours(u.type, path[i], to, undefined, u.model),
    reason: legReason(u.type, path[i], to),
  }));
  // Legs are priced without roads; scale them to the route's own total (which has them).
  const sum = legs.reduce((t, l) => t + l.days, 0) || 1;
  for (const l of legs) l.days = (l.days / sum) * (r.route.hours / 24);
  return { ok: true, days: r.route.hours / 24, legs };
}

/** Brigades standing on a zone of a province (garrisoning its centre). */
function mannedCount(pid: number, zone: number): number {
  return useUnitStore.getState().units.filter((u) => u.zone === zone && u.location === pid && u.strength > 0 && domainOfType(u.type) === 'land').length;
}
