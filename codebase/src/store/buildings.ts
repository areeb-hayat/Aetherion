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
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { BUILDINGS, BUILDING_BY_CODE, BUILD_RULES_OF, DAMAGE, SLOT_KIND, type BuildingDef } from '@/config/buildings';
import { DEV_SLOT_ORDER } from '@/config/infrastructure';
import { buildingCost, buildingDays, damagedOutput, groundWhyNot, powerRatio, repairCost, repairDays } from '@/sim/buildings';
import { NO_EFFECTS, effectsOf, onPillage, publishEffects, publishHurt, type NationEffects, type PillageCause } from '@/sim/buildingChannel';
import { baseInfra, mergeLevels } from '@/sim/infrastructure';
import { provinceGdp, perCapitaFor } from '@/sim/economy';
import { devIndex } from '@/config/economy';
import { nationLedger } from '@/sim/nationLedger';
import { spendTreasury } from '@/engine/engineSingleton';
import { deferredStorage } from '@/lib/deferredStorage';
import { gameDate, money } from '@/lib/format';
import { playerActor } from '@/store/diplomacyStore';
import { controllerOf } from '@/store/unitStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore, getProvince } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useEconomyStore } from '@/store/economyStore';
import { knows } from '@/store/research';
import { pushUnrest } from '@/store/emblemStore';
import { isSovereign } from '@/sim/sovereignty';

export type SiteState = 'building' | 'intact' | 'pillaged' | 'repairing';

export interface Site {
  id: string;
  code: string;
  pid: number;
  nation: string;
  /** gameHours it was started, and when it is (or was) finished. */
  since: number;
  doneAt: number;
  cost: number;
  days: number;
}
export interface Hurt {
  state: 'pillaged' | 'repairing';
  /** gameHours it was damaged, repair started, and repair completes (repairing only). */
  since: number;
  repairFrom?: number;
  until?: number;
  cause: PillageCause;
  /** What putting it right costs and how long it takes. */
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
  /** Days until it is finished or put right. */
  daysLeft?: number;
  says: string;
}

interface State {
  sites: Record<number, Site[]>;
  hurt: Record<string, Hurt>;
  seq: number;
  reset: () => void;
}

const DAY = 24;
const now = () => useSimStore.getState().gameHours;
const note = (severity: 'INFO' | 'HIGH', headline: string, detail?: string) =>
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'ECONOMIC', severity, headline, detail: detail ?? '' });
const nationOf = (pid: number) => getProvince(pid)?.nationId ?? '';

export const useBuildingStore = create<State>()(
  persist(
    () => ({ sites: {}, hurt: {}, seq: 0, reset: () => reset() }),
    {
      name: 'aetherion-buildings',
      version: 1,
      storage: deferredStorage<Partial<State>>(),
      partialize: (s) => ({ sites: s.sites, hurt: s.hurt, seq: s.seq }),
      onRehydrateStorage: () => () => publish(now()),
    },
  ),
);
const st = () => useBuildingStore.getState();
function reset() {
  useBuildingStore.setState({ sites: {}, hurt: {}, seq: 0 });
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
  const h = st().hurt[s.id];
  return hurtState(h, t);
}
function hurtState(h: Hurt | undefined, t: number): { state: SiteState; progress: number; output: number; h?: Hurt } {
  if (!h) return { state: 'intact', progress: 1, output: 1 };
  if (h.state === 'pillaged') return { state: 'pillaged', progress: 0, output: damagedOutput('pillaged', 0), h };
  const p = Math.max(0, Math.min(1, (t - (h.repairFrom ?? h.since)) / Math.max(1, (h.until ?? t + 1) - (h.repairFrom ?? h.since))));
  return { state: 'repairing', progress: p, output: damagedOutput('repairing', p), h };
}

function viewOf(id: string, pid: number, code: string | null, kind: string, says: string, v: ReturnType<typeof stateOf>, t: number): DevelopmentView {
  return {
    id, pid, code, kind, says, state: v.state, progress: v.progress, output: v.output, cause: v.h?.cause,
    repairCost: v.h && v.state === 'pillaged' ? repairCost(v.h.cost) : undefined,
    repairDays: v.h && v.state === 'pillaged' ? repairDays(v.h.days) : undefined,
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
    out.push(view);
  }
  for (const [kind, level] of Object.entries(slotLevels(pid))) {
    if (level <= 0) continue;
    const id = `${pid}:${kind}`;
    const hurtV = hurtState(st().hurt[id], t);
    const h = st().hurt[id];
    out.push(viewOf(id, pid, null, kind, `${kind}, tier ${level}`, hurtV, t));
    if (h && h.state === 'pillaged') out[out.length - 1].repairCost = repairCost(h.cost);
  }
  return out;
}

/** The building kinds that can be started in this province now, with a plain reason when not. */
export interface BuildOption { code: string; name: string; group: string; cost: number; days: number; ok: boolean; reason?: string; says: string; tech?: string }
export function buildOptions(pid: number, nation?: string): BuildOption[] {
  const p = getProvince(pid);
  const who = nation ?? playerActor() ?? '';
  return BUILDINGS.map((def) => {
    const base = { code: def.code, name: def.name, group: def.group, says: def.says, tech: def.tech };
    if (!p || p.isSea) return { ...base, cost: def.cost, days: def.days, ok: false, reason: 'Not land' };
    const cost = buildingCost(def, p);
    const days = buildingDays(def, p);
    const why = whyNot(def, pid, who);
    return { ...base, cost, days, ok: !why, reason: why ?? undefined };
  });
}

function whyNot(def: BuildingDef, pid: number, nation: string): string | null {
  const p = getProvince(pid);
  if (!p || p.isSea) return 'Not land';
  if (p.nationId !== nation) return 'Not our territory';
  if (controllerOf(pid) !== nation) return 'The enemy holds it';
  const g = groundWhyNot(def.name, p);
  if (g) return g;
  if (def.tech && !knows(nation, def.tech)) return `Needs research: ${def.tech}`;
  if ((st().sites[pid] ?? []).filter((s) => s.code === def.code).length >= def.max) return `At most ${def.max} here`;
  return null;
}

/* -- actions ---------------------------------------------------------------- */

export function build(code: string, pid: number, nation?: string): { ok: boolean; reason?: string; cost?: number; days?: number; id?: string } {
  const who = nation ?? playerActor() ?? '';
  const def = BUILDING_BY_CODE.get(code);
  const p = getProvince(pid);
  if (!def) return { ok: false, reason: 'Unknown building' };
  if (!who || !p) return { ok: false, reason: 'Unknown province' };
  const why = whyNot(def, pid, who);
  if (why) return { ok: false, reason: why };
  const cost = buildingCost(def, p);
  const days = buildingDays(def, p);
  const isPlayer = who === playerActor();
  if (isPlayer) {
    if (useSimStore.getState().treasury < cost) return { ok: false, reason: `Needs ${money(cost)} — treasury short`, cost };
    spendTreasury(cost);
  }
  const t = now();
  const seq = st().seq + 1;
  const id = `${pid}:${code}#${seq}`;
  useBuildingStore.setState((s) => ({ seq, sites: { ...s.sites, [pid]: [...(s.sites[pid] ?? []), { id, code, pid, nation: who, since: t, doneAt: t + days * DAY, cost, days }] } }));
  if (isPlayer) note('INFO', `${def.name} started in ${p.name}`, `${money(cost)}; done ${gameDate(t + days * DAY)}.`);
  return { ok: true, cost, days, id };
}

/** Put a pillaged development right. `id` is DevelopmentView.id. */
export function repair(id: string, nation?: string): { ok: boolean; reason?: string; cost?: number; days?: number } {
  const who = nation ?? playerActor() ?? '';
  const h = st().hurt[id];
  if (!h) return { ok: false, reason: 'Nothing to repair' };
  if (h.state === 'repairing') return { ok: false, reason: 'Already being repaired' };
  const pid = Number(id.split(':')[0]);
  if (nationOf(pid) !== who || controllerOf(pid) !== who) return { ok: false, reason: 'We do not hold it' };
  const cost = repairCost(h.cost);
  const days = repairDays(h.days);
  if (who === playerActor()) {
    if (useSimStore.getState().treasury < cost) return { ok: false, reason: `Needs ${money(cost)} — treasury short`, cost };
    spendTreasury(cost);
  }
  const t = now();
  useBuildingStore.setState((s) => ({ hurt: { ...s.hurt, [id]: { ...h, state: 'repairing', repairFrom: t, until: t + days * DAY } } }));
  publish(t);
  return { ok: true, cost, days };
}

const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 100000) / 100000;
};

/** War damage: a district taken loots a share of what stands in it; a raid or a strike hits one. */
export function pillageAt(pid: number, cause: PillageCause, t: number): number {
  const cands: { id: string; cost: number; days: number }[] = [];
  for (const s of st().sites[pid] ?? []) if (t >= s.doneAt && !st().hurt[s.id]) cands.push({ id: s.id, cost: s.cost, days: s.days });
  const p = getProvince(pid);
  if (p?.nationId) {
    const pop = p.data.population;
    for (const [kind, level] of Object.entries(slotLevels(pid))) {
      const id = `${pid}:${kind}`;
      if (level > 0 && kind !== 'Fortification' && !st().hurt[id]) cands.push({ id, cost: level * 0.6e9 * Math.max(0.5, Math.log10(Math.max(1, pop / 200_000)) + 0.5), days: 120 });
    }
  }
  if (!cands.length) return 0;
  const day = Math.floor(t / DAY);
  const picked = cause === 'capture'
    ? cands.filter((c) => hash(`${c.id}@${day}`) < DAMAGE.captureShare)
    : [cands[Math.floor(hash(`${pid}:${cause}@${day}`) * cands.length)]];
  if (!picked.length) return 0;
  const add: Record<string, Hurt> = {};
  for (const c of picked) add[c.id] = { state: 'pillaged', since: t, cause, cost: c.cost, days: c.days };
  useBuildingStore.setState((s) => ({ hurt: { ...s.hurt, ...add } }));
  const owner = nationOf(pid);
  if (owner === playerActor()) note('HIGH', `${picked.length === 1 ? 'A development' : `${picked.length} developments`} pillaged in ${p?.name}`, `${cause === 'capture' ? 'The occupier looted the district' : cause === 'raid' ? 'Raiders burned works' : 'A strike hit the works'}; repair when we hold it again.`);
  publish(t);
  return picked.length;
}
onPillage(pillageAt);

/* -- the daily and monthly passes ------------------------------------------- */

let lastDay = -1;
let lastMonth = -1;
export function tickBuildings(t: number): boolean {
  const day = Math.floor(t / DAY);
  if (day === lastDay) return false;
  lastDay = day;
  const s = st();
  let changed = false;
  const hurt = { ...s.hurt };
  const sites = { ...s.sites };
  const player = playerActor();
  for (const [id, h] of Object.entries(s.hurt)) {
    const pid = Number(id.split(':')[0]);
    if (h.state === 'repairing' && t >= (h.until ?? Infinity)) { delete hurt[id]; changed = true; }
    else if (h.state === 'pillaged') {
      const owner = nationOf(pid);
      if (owner && owner !== player && controllerOf(pid) === owner && t - h.since >= DAMAGE.aiRepairDays * DAY) { delete hurt[id]; changed = true; }
      else if (t - h.since >= DAMAGE.ruinAfterDays * DAY && id.includes('#')) {
        delete hurt[id];
        sites[pid] = (sites[pid] ?? []).filter((x) => x.id !== id);
        changed = true;
      }
    }
  }
  // A finished site's first day: tell the player.
  if (player) for (const list of Object.values(s.sites)) for (const x of list) if (x.nation === player && t >= x.doneAt && t - x.doneAt < DAY) note('INFO', `${BUILDING_BY_CODE.get(x.code)?.name} ready in ${getProvince(x.pid)?.name}`, BUILDING_BY_CODE.get(x.code)?.says);
  if (changed) useBuildingStore.setState({ hurt, sites });
  const month = Math.floor(day / 30);
  if (month !== lastMonth) {
    lastMonth = month;
    publish(t);
    monthly(month);
    return true;
  }
  if (changed) publish(t);
  return changed;
}

/** Add up every nation's standing buildings and publish them. */
export function publish(t: number): void {
  const s = st();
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

  const people = (n: string) => Math.max(1, nationLedger(n)?.population ?? 1);
  const acc = new Map<string, NationEffects>();
  for (const [pidS, list] of Object.entries(s.sites)) {
    const pid = Number(pidS);
    const p = getProvince(pid);
    if (!p || !p.nationId) continue;
    const n = p.nationId;
    const e = acc.get(n) ?? { ...NO_EFFECTS };
    // What an occupier holds produces nothing for the owner.
    const held = controllerOf(pid) === n;
    for (const x of list) {
      const def = BUILDING_BY_CODE.get(x.code);
      if (!def) continue;
      const v = stateOf(x, t);
      e.upkeep += x.cost * def.upkeep * (v.state === 'building' ? 0 : 1);
      if (v.state === 'building' || !held) continue;
      // Output ramps in over a couple of months after the doors open.
      const ramp = Math.min(1, (t - x.doneAt) / (BUILD_RULES_OF.rampDays * DAY));
      const out = v.output * ramp;
      const f = def.eff;
      const share = Math.min(1, (def.covers ?? 1e6) / people(n));
      if (f.power) { if (f.power > 0) e.powerSupply += f.power * out; else e.powerDraw += -f.power * (v.state === 'intact' ? 1 : 0.5); }
      e.living += (f.living ?? 0) * share * out;
      e.stability += (f.stability ?? 0) * share * out;
      e.legitimacy += (f.legitimacy ?? 0) * share * out;
      e.security += (f.security ?? 0) * share * out;
      e.pollution += (f.pollution ?? 0) * share * (f.pollution! < 0 ? out : Math.max(out, 0.2));
      e.research += (f.research ?? 0) * out;
      if (f.gdp || f.trade) {
        const g = provinceGdp(n, p.data.population, p.data.economy.resourceOutput, 1);
        e.gdp += g * (f.gdp ?? 0) * out;
        e.trade += g * (f.trade ?? 0) * out;
      }
    }
    acc.set(n, e);
  }
  for (const [n, e] of acc) {
    const spare = (people(n) / 1e6) * BUILD_RULES_OF.spareGwPerMillion;
    e.powerRatio = powerRatio(e.powerSupply, e.powerDraw, spare);
    // A starved grid starves what draws on it: living and growth slip with it.
    if (e.powerRatio < 1) { e.living *= 0.5 + 0.5 * e.powerRatio; e.gdp *= 0.5 + 0.5 * e.powerRatio; }
  }
  publishEffects(acc);
}

function monthly(month: number): void {
  // Stability is steady calm: a little unrest taken off each month; it fades like any pulse.
  const nations = new Set<string>();
  for (const list of Object.values(st().sites)) for (const x of list) nations.add(x.nation);
  for (const n of nations) {
    const e = effectsOf(n);
    if (Math.abs(e.stability) > 1e-3) pushUnrest(n, e.stability * BUILD_RULES_OF.unrestPerStability);
  }
  aiBuild(month);
}

/** What the player's buildings add up to (for a panel): the same numbers the sim uses. */
export function buildingEffectsView(nation: string) {
  const e = effectsOf(nation);
  const sites = Object.values(st().sites).flat().filter((x) => x.nation === nation);
  const damaged = developmentsAtNation(nation).filter((d) => d.state === 'pillaged' || d.state === 'repairing').length;
  return {
    nation, count: sites.length, damaged,
    living: e.living, stability: e.stability, legitimacy: e.legitimacy, pollution: e.pollution, security: e.security, research: e.research,
    power: { supply: e.powerSupply, draw: e.powerDraw, ratio: e.powerRatio, says: e.powerRatio < 1 ? 'The grid cannot feed what is built: output slips.' : 'The grid feeds everything built.' },
    gdp: e.gdp, trade: e.trade, upkeepPerYear: e.upkeep,
  };
}

const developmentsAtNation = (nation: string): DevelopmentView[] =>
  Object.keys(st().sites).map(Number).filter((pid) => nationOf(pid) === nation).flatMap(developmentsAt);

/* -- a light AI: rich nations build something now and then -------------------- */
const AI_WANTS = ['PWR-01', 'PWR-03', 'CIV-01', 'LIF-01', 'CIV-02', 'SOC-02', 'PWR-04', 'LIF-02', 'GOV-03', 'MIL-05', 'NXT-06', 'LIF-05'];
function aiBuild(month: number): void {
  const player = playerActor();
  const nations = [...useWorldStore.getState().nations.keys()].filter((n) => n !== player && isSovereign(n));
  for (const n of nations) {
    if (hash(`${n}:build:${month}`) * BUILD_RULES_OF.aiEveryMonths >= 1) continue;
    if ((nationLedger(n)?.gdp ?? 0) < BUILD_RULES_OF.aiMinGdp) continue;
    // Its biggest district it holds, the first thing on the list it can build there.
    let best: number | null = null;
    let bestPop = -1;
    for (const p of useWorldStore.getState().provinces.values()) {
      if (p.nationId !== n || p.isSea || p.data.population <= bestPop || controllerOf(p.id) !== n) continue;
      bestPop = p.data.population;
      best = p.id;
    }
    if (best === null) continue;
    for (const code of AI_WANTS) if (build(code, best, n).ok) break;
  }
}
