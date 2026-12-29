/**
 * Everything of ours that is being built, repaired, made or studied, as the tags on the map show it (docs/SPEC_CLEAR_PLAY.md 9c): its sign, its name, how much of it is done, the turns left, and
 * what holds it up. The works of others stand among them only where we look upon their ground. store/warMap lays the tags out, features/war/WorkTag draws them.
 */
import { BUILDING_BY_CODE, SLOT_KIND } from '@/config/buildings';
import { DESIGNS, PLANTS } from '@/config/armsDictionary';
import { YEAR_HOURS } from '@/config/economy';
import { poweredShare } from '@/sim/powerChannel';
import { domainOfType, unitName } from '@/sim/units';
import { CROSSINGS } from '@/config/crossings';
import { INSTALLATION_LABEL, WORKS_AS, type InstallationKind } from '@/config/installations';
import { DEV_SLOTS, type DevSlotId } from '@/config/infrastructure';
import { TECHS } from '@/config/research';
import { resourceById } from '@/config/resources';
import { LINKS } from '@/config/roads';
import { BOMB_SIGN, BRIDGE_SIGN, signOfBase, signOfBuilding, signOfDesign, signOfKind, signOfRaw, signOfRoad, signOfSlot, signOfStudy, signOfUnit } from '@/config/signs';
import { STOCKS, type StockId } from '@/config/stockpiles';
import { capitalProvinceOf } from '@/sim/territory';
import { jobKinds } from '@/sim/worksChannel';
import { zoneById, zoneProvince } from '@/sim/zones';
import { baseZones } from '@/store/baseZones';
import { siteById } from '@/store/buildings';
import { depositOn } from '@/store/deposits';
import { playerActor } from '@/store/diplomacyStore';
import { plantsOf, plantView, usePlants } from '@/store/plants';
import { techTree, useResearchStore } from '@/store/research';
import { useRoadStore } from '@/store/roadStore';
import { inView } from '@/store/sight';
import { useSimStore } from '@/store/simStore';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { useWorks, type Job } from '@/store/works';
import { useWorldStore } from '@/store/worldStore';
import type { PaintedName } from '@/ui/icons/Painted';

const TURN = 168;
export interface WorkTag {
  key: string; nation: string; own: boolean;
  /** Told apart by the sign: a study has a flask at its corner. */
  kind: 'build' | 'unit' | 'study';
  sign: PaintedName; name: string; pid: number; zone?: number; /** Where no zone is its own: a road, a bridge. */ at?: readonly [number, number];
  /** Share done, and whole turns left. */ part: number; turns: number;
  /** It stands still: "No steel". */ stop: string | null;
  /** The card behind it. */ opens: 'works' | 'factory' | 'base' | 'unit' | 'research' | 'place'; ref: string;
}
const now = () => useSimStore.getState().gameHours;
const short = (why: string) => (why === 'money' ? 'No money' : `No ${STOCKS[why as StockId]?.label.toLowerCase() ?? why}`);
const placeName = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
const between = (a: number, b: number): readonly [number, number] | undefined => { const w = useWorldStore.getState().provinces, p = w.get(a)?.centroid, q = w.get(b)?.centroid; return p && q && Math.abs(p[0] - q[0]) < 3 ? [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] : (p as readonly [number, number] | undefined); };

/** Why a job stands still, in two words, or null. */
export const haltOf = (id: string): string | null => { const w = useWorks.getState().waits[id]; return w ? short(w.why) : null; };
type Face = Pick<WorkTag, 'sign' | 'name' | 'pid' | 'zone' | 'at' | 'opens' | 'ref'>;
const ofSite = (id: string, repair = false): Face | null => {
  const s = siteById(id); if (!s) return null;
  const code = s.up?.code ?? s.code, n = BUILDING_BY_CODE.get(code)?.name ?? 'Building';
  return { sign: signOfBuilding(code) ?? 'build', name: repair ? `Repair: ${n.toLowerCase()}` : n, pid: s.pid, zone: s.zone, opens: 'works', ref: id };
};
const ofBase = (pid: number, kind: InstallationKind, repair: boolean): Face => ({
  sign: signOfBase(kind), name: repair ? `Repair: ${INSTALLATION_LABEL[kind].toLowerCase()}` : INSTALLATION_LABEL[kind], pid, opens: repair ? 'base' : 'place', ref: kind,
  zone: useUnitStore.getState().baseAt[pid] ?? baseZones(pid).find((b) => b.kind === kind)?.zone,
});
/** What each kind of job looks like. A great project has its own mark on the map, and the change of a factory shows on the factory's tag. */
const FACE: Record<string, (id: string) => Face | null> = {
  site: (id) => ofSite(id), raise: (id) => ofSite(id.slice(3)),
  fix: (id) => {
    const k = id.slice(4); if (k.includes('#')) return ofSite(k, true);
    const [pid, kind] = k.split(':'), n = kind[0] + kind.slice(1).toLowerCase(), slot = (Object.keys(SLOT_KIND) as DevSlotId[]).find((s) => SLOT_KIND[s].toLowerCase() === kind.toLowerCase());
    return { sign: (slot && signOfSlot(slot)) ?? signOfKind(n) ?? 'build', name: `Repair: ${n.toLowerCase()}`, pid: Number(pid), opens: 'works', ref: k };
  },
  mend: (id) => { const [, pid, works] = id.split(':'), kind = (Object.keys(WORKS_AS) as InstallationKind[]).find((k) => WORKS_AS[k] === works); return kind ? ofBase(Number(pid), kind, true) : null; },
  base: (id) => { const pid = Number(id.slice(5)); return ofBase(pid, useUnitStore.getState().makes[pid] ?? 'ACADEMY', false); },
  slot: (id) => { const [, pid, slot] = id.split(':'); return { sign: signOfSlot(slot as DevSlotId) ?? 'build', name: DEV_SLOTS[slot as DevSlotId].name, pid: Number(pid), opens: 'place', ref: slot }; },
  ground: (id) => { const z = Number(id.slice(7)), pid = zoneProvince(z), res = depositOn(pid, z)?.res; return { sign: (res && signOfRaw(res)) || 'build', name: `Repair: ${(res && resourceById.get(res)?.name.toLowerCase()) || 'raw ground'}`, pid, zone: z, opens: 'place', ref: id }; },
  grow: (id) => { const f = ofSite(id.slice(5)); return f && { ...f, name: `Another line: ${f.name.toLowerCase()}`, opens: 'factory' }; },
  road: (id) => { const p = useRoadStore.getState().projects.find((x) => x.key === id.slice(5)); return p ? { sign: signOfRoad(p.tier) ?? 'build', name: `${LINKS[p.tier].label} to ${placeName(p.b)}`, pid: p.a, at: between(p.a, p.b), opens: 'place', ref: id } : null; },
  way: (id) => { const c = CROSSINGS.find((x) => x.id === id.slice(4)); return c ? { sign: BRIDGE_SIGN, name: `Again: ${c.name}`, pid: c.a, at: between(c.a, c.b), opens: 'place', ref: id } : null; },
};
/** The kinds of job that have a tag of their own here. */
export const TAGGED = Object.keys(FACE);

function ofJob(j: Job, me: string, t: number): WorkTag | null {
  const face = FACE[j.kind]?.(j.id), until = face && jobKinds[j.kind].until(j.id); if (!face || until == null || until <= t) return null;
  const own = j.nation === me, wait = useWorks.getState().waits[j.id], cut = j.kind !== 'way' && controllerOf(face.pid) !== j.nation, all = Math.max(TURN, j.days * 24);
  return { key: `w${j.id}`, nation: j.nation, own, kind: 'build', ...face, part: Math.max(0, Math.min(1, 1 - (until - t) / all)), turns: Math.max(1, Math.ceil((until - t) / TURN - 1e-6)), stop: cut ? 'The enemy holds it' : wait ? short(wait.why) : null };
}
const techBy = new Map(TECHS.map((x) => [x.id, x]));
const WAITS: Record<string, string> = { hurt: 'Damaged', held: 'The enemy holds it', siege: 'Under siege', home: 'No base for it' };
function ofFactory(id: string, me: string): WorkTag | null {
  const v = plantView(id); if (!v || !v.bar || v.level === 0) return null;
  const word = v.rest, wait = useWorks.getState().waits[`line:${id}`], study = v.studyId ? techBy.get(v.studyId) : undefined;
  const stop = wait ? short(wait.why) : word && WAITS[word] ? WAITS[word] : poweredShare(me, PLANTS[v.kind].code) <= 0 ? 'No Power' : null;
  return { key: `f${id}`, nation: me, own: true, kind: study ? 'study' : 'unit', sign: study ? signOfStudy(study.id, study.unlocks) : v.bomb?.on ? BOMB_SIGN : signOfDesign(v.design) ?? 'machines', name: study?.name ?? DESIGNS[v.design].name,
    pid: v.pid, zone: v.zone, part: v.bar.share, turns: Math.max(1, v.bar.left), stop, opens: 'factory', ref: id };
}

let kept: { of: unknown[]; list: WorkTag[] } = { of: [], list: [] };
/** All of it, ours first. Worked out again only when something of it has changed. */
export function workTags(): WorkTag[] {
  const me = playerActor(); if (!me) return [];
  const w = useWorks.getState(), u = useUnitStore.getState(), p = usePlants.getState(), r = useResearchStore.getState(), t = now(), of = [me, w.jobs, w.waits, u.units, u.control, u.rev, p.lines, p.studies, r.current, t];
  if (kept.of.length === of.length && of.every((x, i) => x === kept.of[i])) return kept.list;
  const list: WorkTag[] = [], see = new Map<number, boolean>();
  const add = (x: WorkTag | null) => { if (!x) return; if (!x.own) { let v = see.get(x.pid); if (v === undefined) see.set(x.pid, (v = inView(x.pid, me))); if (!v) return; } list.push(x); };
  for (const j of Object.values(w.jobs)) add(ofJob(j, me, t));
  for (const s of plantsOf(me)) add(ofFactory(s.id, me));
  for (const x of u.units) if (x.nation === me && x.order?.kind === 'FORMING' && !x.order.rest && x.order.until > t) {
    const from = x.order.since ?? (x.order.refit || x.order.back ? t : x.born ?? t), left = x.order.until - t, d = x.type, by = domainOfType(d), kind: InstallationKind = by === 'naval' ? 'NAVAL_YARD' : by === 'land' ? 'ACADEMY' : 'AIR_BASE';
    add({ key: `u${x.id}`, nation: me, own: true, kind: 'unit', sign: signOfUnit(d) ?? 'infantry', name: unitName(x), pid: x.location, zone: x.zone ?? baseZones(x.location).find((b) => b.kind === kind)?.zone, part: Math.max(0, Math.min(1, (t - from) / Math.max(1, x.order.until - from))), turns: Math.max(1, Math.ceil(left / TURN - 1e-6)), stop: null, opens: 'unit', ref: x.id });
  }
  const cur = r.current[me], cap = cur && capitalProvinceOf(me);
  if (cur && cap != null) { const x = techTree(me).find((y) => y.id === cur.id); if (x) { const left = Math.max(1, Math.ceil(((x.years ?? 0) * YEAR_HOURS) / TURN - 1e-6)); list.push({ key: `study${x.id}`, nation: me, own: true, kind: 'study', sign: signOfStudy(x.id, x.unlocks), name: x.name, pid: cap, part: Math.max(0, Math.min(1, x.progress)), turns: left, stop: null, opens: 'research', ref: x.id }); } }
  kept = { of, list };
  return list;
}
/** "3 turns", or what it lacks. */
export const leftSays = (x: Pick<WorkTag, 'turns' | 'stop'>): string => x.stop ?? `${x.turns} turn${x.turns === 1 ? '' : 's'}`;
export const tagPlace = (x: WorkTag): readonly [number, number] | undefined => x.at ?? (x.zone === undefined ? undefined : (zoneById(x.zone)?.c as readonly [number, number] | undefined)) ?? (useWorldStore.getState().provinces.get(x.pid)?.centroid as readonly [number, number] | undefined);
