/**
 * RAZING, DRIVING OUT, FOUNDING, NAMING (docs/SPEC_DOMINATION.md 14B.4, 14B.5). `razeOf` says before what would become of a town or of one people in a province, and `raze` does exactly that; the people are
 * moved, sent over the border or killed, and counted once (store/census). A free zone, or the ruins, can be settled with people from a place of ours, who bring their people, faith and names along.
 */
import { ruins } from '@/sim/zoneRules';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { compact, gameDate } from '@/lib/format';
import { DEEDS, NOT_TOWNS, RAZE, TOWN_ENDS, type DeedKind, type Fate } from '@/config/outrage';
import { OCCUPY } from '@/config/govern';
import { cultureOf } from '@/config/people';
import { NAME_POOLS } from '@/data/names';
import { neighbours } from '@/sim/graph';
import { roll } from '@/sim/luck';
import { homeless } from '@/sim/homeless';
import type { Group } from '@/sim/peoples';
import { isActive } from '@/sim/units';
import { capitalProvinceOf } from '@/sim/territory';
import { zoneById, zoneName, zonesOf, isLake, isTown, type Zone } from '@/sim/zones';
import { baseZones } from '@/store/baseZones';
import { build, developmentsAt, zoneChoices, siteById, tearSite } from '@/store/buildings';
import { die, zonePeople } from '@/store/census';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { pushUnrest } from '@/store/emblemStore';
import { deed } from '@/store/home';
import { useNotificationStore } from '@/store/notificationStore';
import { bumpAnger, useOccupation } from '@/store/occupation';
import { badOf, deedDone, mindsOf, type Mind } from '@/store/outrage';
import { nameZone } from '@/store/ownNames';
import { folkOf, grieve, isHarsh, mixOf, refugeFor, resettle, reweigh, saveMix, topOf, wishOf, type Target } from '@/store/peoples';
import { useAsks } from '@/store/peoplesTurn';
import { usePoliticsStore } from '@/store/politicsStore';
import { peopleOf } from '@/store/provinceLife';
import { useSimStore } from '@/store/simStore';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { civiliansKilled } from '@/store/warfare';
import { askMore } from '@/store/works';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { mainZone } from '@/store/zonePlace';

export interface Settlers { zone: number; from: number; n: number; name: string; by: string }
interface State { /** Towns that lie in ruins. */ razed: Record<number, { at: number; by: string; name: string }>; /** By building: who comes when it is finished. */ coming: Record<string, Settlers>; week: number }
const fresh = (): State => ({ razed: {}, coming: {}, week: -1 });
export const useRaze = create<State>()(persist(fresh, { name: 'aetherion-raze', version: 1, storage: deferredStorage<State>() }));
export const resetRaze = (): void => useRaze.setState(fresh(), true);
const S = () => useRaze.getState(), W = () => useWorldStore.getState(), now = () => useSimStore.getState().gameHours, me = () => playerActor() ?? '', pl = (p: number) => W().provinces.get(p)?.name ?? '', TURN = 168;
const news = (severity: 'HIGH' | 'MEDIUM' | 'LOW', headline: string, detail: string, pid: number) => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'DOMESTIC', severity, headline, detail, pid });
export const isRazed = (zone: number): boolean => !!S().razed[zone];
ruins.on = isRazed;

/* ---- a town, or a people ---------------------------------------------------------------------------------------------------------------------- */

export interface Razing { ok: boolean; reason?: string; pid: number; zone: number; /** The whole town goes. */ town: boolean; fate: Fate; kind: DeedKind; group: Group; /** On land that is another's. */ on: string | null; people: number; dead: number; /** Who lives on elsewhere, and where. */ gone: number; to: { pid: number; share: number }[]; buildings: string[]; support: number; unrest: number; anger: number; infamy: number; prestige: number; minds: Mind[] }
const inGroup = (g: Group, t: Target | null): boolean => !t || (t.startsWith('f:') ? `f:${g.f}` === t : g.c === t);
/** What would happen. `target`: one people or one faith of the province; left out, everybody in the town, and the town itself. */
export function razeOf(pid: number, fate: Fate, target: Target | null = null, by = me()): Razing {
  const p = W().provinces.get(pid), owner = p?.nationId ?? '', on = owner === by ? null : owner, zone = mainZone(pid) ?? -1, top = topOf(pid), mix = mixOf(pid).filter((x) => inGroup(x, target)), share = mix.reduce((t, x) => t + x.share, 0), best = mix[0] ?? { c: top?.c ?? '', f: top?.f ?? '' };
  const people = Math.round(target ? peopleOf(pid) * share : zonePeople(zone)), fallen = Math.round(people * RAZE.dead[fate]), kind: DeedKind = fate === 'kill' ? 'massacre' : fate === 'abroad' ? 'drive' : target ? 'shift' : 'raze', def = DEEDS[kind], bad = badOf({ kind, n: people, on }) / def.bad;
  const near = [...neighbours(pid)].filter((q) => W().provinces.get(q)?.nationId === owner && controllerOf(q) === (on ? owner : by) && peopleOf(q) > 0), all = near.reduce((t, q) => t + peopleOf(q), 0), far = fate === 'move' ? null : refugeFor(pid, best);
  const to = fate === 'move' && near.length ? near.map((q) => ({ pid: q, share: peopleOf(q) / all })).sort((a, b) => b.share - a.share).slice(0, 4) : far !== null ? [{ pid: far, share: 1 }] : [], sum = to.reduce((t, x) => t + x.share, 0) || 1; for (const x of to) x.share /= sum;
  const dead = fate === 'kill' && !target && !to.length ? people : fallen, gone = to.length ? people - dead : 0;
  const own = folkOf(by), ours = !!own && best.c === own.c && best.f === own.f, out: Razing = { ok: true, pid, zone, town: !target, fate, kind, group: { c: best.c, f: best.f }, on, people, dead, gone, to, buildings: target ? [] : developmentsAt(pid).filter((d) => d.id.includes('#') && (d.zone ?? zone) === zone && !d.gone).map((d) => d.kind), support: on ? Math.round(def.support * 0.4 * bad) : Math.round(def.support * bad * (ours ? 1.6 : isHarsh(by) ? 0.3 : 1)), unrest: on ? 0 : Math.round(def.unrest * bad * (ours ? 1.5 : 0.8)), anger: RAZE.anger[fate], infamy: Math.round(def.infamy * bad), prestige: Math.round(def.prestige * bad), minds: [] };
  const no = (reason: string): Razing => ({ ...out, ok: false, reason });
  if (!p || p.isSea || zone < 0) return no('Nobody lives here'); if (controllerOf(pid) !== by) return no(on ? 'Our army does not hold it' : 'The enemy holds it'); if (on && !useUnitStore.getState().units.some((u) => u.nation === by && u.location === pid && isActive(u))) return no('Soldiers of ours have to stand there');
  if (!target && isRazed(zone)) return no('It lies in ruins already'); if (!target && !on && capitalProvinceOf(by) === pid) return no('Not our own capital'); if (target && own && (target === own.c || target === `f:${own.f}`) && !on) return no('They are the greater part of our country'); if (people < RAZE.least) return no('Hardly anybody lives here');
  if (!to.length && fate !== 'kill') return no(fate === 'move' ? 'There is no place round about that could take them' : 'No country would take them'); out.minds = mindsOf({ by, kind, on, c: best.c, f: best.f, n: people }); return out;
}
export function raze(pid: number, fate: Fate, target: Target | null = null, by = me()): Razing {
  const r = razeOf(pid, fate, target, by); if (!r.ok) return r; const owner = W().provinces.get(pid)!.nationId, h = now(), mix = mixOf(pid).filter((x) => inGroup(x, target)), all = mix.reduce((t, x) => t + x.share, 0) || 1, zone = r.town ? r.zone : undefined;
  // those who get away first, each people to its place; then the dead
  let went = 0; for (const x of mix) for (const q of r.to) went += resettle(pid, q.pid, x, (r.gone * x.share * q.share) / all, zone);
  const before = peopleOf(pid), part = target ? mixShare(pid, target) : 1, dead = die(pid, r.dead, fate === 'kill' ? 'massacre' : 'war', zone); if (target && before > dead) reweigh(pid, (g, s) => (inGroup(g, target) ? Math.max(0, s - (dead / before) * (s / Math.max(1e-9, part))) : s)); saveMix(); r.dead = dead; r.gone = went; if (dead) civiliansKilled(by, owner, dead);
  if (r.town) { for (const d of developmentsAt(pid)) if (d.id.includes('#') && (d.zone ?? r.zone) === r.zone) tearSite(d.id); const z = zoneById(r.zone)!; useRaze.setState((s) => ({ razed: { ...s.razed, [r.zone]: { at: h, by, name: zoneName(z) ?? pl(pid) } } })); }
  if (fate === 'move') for (const q of r.to) homeless.lost({ pid: q.pid, n: went * q.share, cause: 'raze', from: pid });
  grieve(pid, RAZE.grief[fate]); for (const n of new Set([owner, by])) for (const q of provincesOf(n)) if (q !== pid && topOf(q)?.c === r.group.c && folkOf(by)?.c !== r.group.c) grieve(q, RAZE.grief.kin);
  if (r.on) bumpAnger(pid, by, r.anger); else { usePoliticsStore.getState().addResentment(pid, r.anger * 0.6); pushUnrest(by, r.unrest); } if (by === me() && r.support) deed(-r.support, `${r.town ? 'The razing of' : 'What was done in'} ${pl(pid)}`);
  deedDone({ by, kind: r.kind, on: r.on, c: r.group.c, f: r.group.f, n: r.people, dead, pid }); return r;
}
const mixShare = (pid: number, t: Target): number => mixOf(pid).filter((x) => inGroup(x, t)).reduce((a, x) => a + x.share, 0);

/* ---- a new town ----------------------------------------------------------------------------------------------------------------------------------- */

/** Names a people would give a town, none of them on the map yet. */
export function namesFor(by: string, zone: number, k = 4): string[] {
  const style = cultureOf(by), ends = TOWN_ENDS[style] ?? TOWN_ENDS.ANGLO, pool = (NAME_POOLS[style] ?? NAME_POOLS.ANGLO).family, out: string[] = [], used = new Set([...W().provinces.values()].map((p) => p.name));
  for (let i = 0; out.length < k && i < 40; i++) { const stem = pool[Math.floor(roll(`town|${by}|${zone}|${i}`) * pool.length)].split(/[\s-]/)[0], end = ends[Math.floor(roll(`end|${by}|${zone}|${i}`) * ends.length)], cut = /[aeiou]$/i.test(stem) && /^[aeiou]/i.test(end) ? stem.slice(0, -1) : stem, n = cut + end; if (NOT_TOWNS.has(stem)) continue; if (n.length <= 16 && !used.has(n) && !out.includes(n)) out.push(n); } return out;
}
/** What so many people make of a zone. */
export const cityWord = (n: number): string => (n < 30_000 ? 'a village' : n <= 60_000 ? 'a large village' : 'a town');
export interface Founding { ok: boolean; reason?: string; code: string; ruins: boolean; /** On land another country owns by right. */ violation: boolean; most: number; cost: number; minds: Mind[] }
/** Why this zone can take a new place, and what it would be. */
export function foundOf(zone: number, from: number | null, n: number, by = me()): Founding {
  const z = zoneById(zone), pid = z?.p ?? -1, ruins = isRazed(zone), taken = useDiplomacyStore.getState().annexations[pid], violation = !!taken && taken.to === by, code = n > 60_000 && (W().provinces.get(pid)?.data.population ?? 0) >= 100_000 ? 'SOC-02' : 'SOC-01', most = from === null ? RAZE.found.most : Math.floor(Math.min(RAZE.found.most, peopleOf(from) * RAZE.found.share)), out: Founding = { ok: true, code, ruins, violation, most, cost: n * RAZE.found.home, minds: [] }, no = (reason: string): Founding => ({ ...out, ok: false, reason });
  if (!z || isLake(z)) return no('Nobody can live here'); if (W().provinces.get(pid)?.nationId !== by || controllerOf(pid) !== by) return no('Only on land that is ours'); if (isTown(z) && !ruins) return no('A town stands here'); if (Object.values(S().coming).some((c) => c.zone === zone)) return no('People are on their way already');
  if (developmentsAt(pid).some((d) => d.zone === zone && !d.gone) || baseZones(pid).some((b) => b.zone === zone)) return no('Something stands here'); if (from !== null && (from === pid || W().provinces.get(from)?.nationId !== by)) return no('They have to come from another province of ours'); if (n < RAZE.found.least) return no(`At least ${compact(RAZE.found.least)} people`); if (from !== null && n > most) return no('So many will not leave there');
  const ground = zoneChoices(code, pid).find((c) => c.zone.id === zone); if (!ground || ground.reason) return no(ground?.reason ?? 'Nobody can live here');
  if (violation) { const own = folkOf(by); if (own) out.minds = mindsOf({ by, kind: 'settle', on: taken.from, c: topOf(pid)?.c ?? own.c, f: topOf(pid)?.f ?? own.f, n }); } return out;
}
export function found(zone: number, from: number, n: number, name: string, by = me()): { ok: boolean; reason?: string } {
  const f = foundOf(zone, from, n, by); if (!f.ok) return f; const pid = zoneById(zone)!.p, r = build(f.code, pid, by, zone); if (!r.ok || !r.id) return r; askMore(r.id, f.cost); useRaze.setState((s) => ({ coming: { ...s.coming, [r.id!]: { zone, from, n, name: name.trim(), by } } }));
  if (f.violation) deedDone({ by, kind: 'settle', on: useDiplomacyStore.getState().annexations[pid].from, c: topOf(pid)?.c ?? '', f: topOf(pid)?.f ?? '', n, dead: 0, pid }); return { ok: true };
}
/** Zones of a province that can be settled now. */
export const freeToSettle = (pid: number, by = me()): Zone[] => zonesOf(pid).filter((z) => foundOf(z.id, null, RAZE.found.least, by).ok);

/* ---- time ------------------------------------------------------------------------------------------------------------------------------------------------- */

export function razeTurn(h: number): void {
  const wk = Math.floor(h / TURN + 1e-6); if (S().week >= wk) return; const first = S().week < 0; useRaze.setState({ week: wk });
  for (const [id, c] of Object.entries(S().coming)) {
    const site = siteById(id); if (site && site.doneAt > h) continue; useRaze.setState((s) => { const coming = { ...s.coming }; delete coming[id]; return { coming }; }); if (!site) continue; const pid = zoneById(c.zone)!.p, mix = mixOf(c.from).slice(0, 4), all = mix.reduce((t, x) => t + x.share, 0) || 1; let n = 0;
    for (const x of mix) n += resettle(c.from, pid, x, (c.n * x.share) / all, undefined, c.zone); saveMix(); useRaze.setState((s) => { const razed = { ...s.razed }; delete razed[c.zone]; return { razed }; }); if (c.name) nameZone(c.zone, c.name);
    if (c.by === me()) news('MEDIUM', `${c.name || 'The new town'} is founded`, `${compact(n)} people from ${pl(c.from)} have moved in.`, pid);
  }
  if (!first) othersDo(h, wk);
}
/** The others: hard rulers, seldom, where they are hated most; and new names for what they have won. */
function othersDo(_h: number, wk: number): void {
  const us = me(), X = RAZE.others, r = (x: string) => roll(`raze|${wk}|${x}`);
  for (const [k, a] of Object.entries(useOccupation.getState().land)) { const pid = Number(k); if (a.by === us || a.anger < X.anger || !isHarsh(a.by) || r(k) > X.chance * (a.anger / OCCUPY.revoltFrom)) continue; raze(pid, r(`${k}kill`) < X.kill ? 'kill' : 'abroad', null, a.by); return; }
  for (const a of Object.values(useAsks.getState().asks)) { if (a.nation === us || a.stage !== 'rose' || !isHarsh(a.nation) || r(a.c + a.nation) > X.chance) continue; const pid = [...a.pids].sort((x, y) => wishOf(y) - wishOf(x))[0]; if (controllerOf(pid) === a.nation) { raze(pid, r(`${a.c}kill`) < X.kill ? 'kill' : 'abroad', a.c, a.nation); return; } }
  const won = Object.entries(useDiplomacyStore.getState().annexations).filter(([, a]) => a.to !== us); if (!won.length) return; const [k, a] = won[wk % won.length], pid = Number(k), z = mainZone(pid); if (z === undefined || z === null || W().provinces.get(pid)?.nationId !== a.to || folkOf(a.to)?.c === topOf(pid)?.c) return;
  if (r(`n${k}`) < X.rename && useAsks.getState().week > 0) nameZone(z, namesFor(a.to, z, 1)[0] ?? '', true);
  if (r(`f${k}`) < X.found) { const at = freeToSettle(pid, a.to)[0], from = provincesOf(a.to).filter((q) => q !== pid && topOf(q)?.c === folkOf(a.to)?.c).sort((x, y) => peopleOf(y) - peopleOf(x))[0]; if (at && from !== undefined) found(at.id, from, Math.min(40_000, Math.floor(peopleOf(from) * 0.05)), namesFor(a.to, at.id, 1)[0] ?? '', a.to); }
}
