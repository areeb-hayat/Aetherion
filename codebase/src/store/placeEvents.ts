/**
 * THINGS THAT HAPPEN IN ONE PLACE (config/placeEvents, docs/SPEC_REALISM.md 18.5). Each has an address, is seen on the map there, and moves that province's own output and temper. What happens
 * to us is also a question on the desk (store/dilemmas); the others answer for themselves. A find is a new deposit: nothing comes of it until somebody builds works on it.
 */
import { PLACE, type PlaceKind } from '@/config/placeEvents';
import { resourceById } from '@/config/resources';
import { unit } from '@/sim/people';
import { hasNoGovernment, isSovereign } from '@/sim/sovereignty';
import { zonesOf } from '@/sim/zones';
import { wonderOn } from '@/config/landmarks';
import { isLake } from '@/sim/zones';
import { aiPay } from '@/store/aiTreasury';
import { useBuildingStore } from '@/store/buildings';
import { depositsOf, worksFor } from '@/store/deposits';
import { applyFx, choose, dilemmas, optionsOf, raise, useDilemmas } from '@/store/dilemmas';
import { useSimStore } from '@/store/simStore';
import { deskRoom, homePolitics } from '@/sim/homeChannel';
import { provinceCoastal } from '@/sim/geography';
import { useNotificationStore } from '@/store/notificationStore';
import { gameDate } from '@/lib/format';
import { playerActor } from '@/store/diplomacyStore';
import { placeHook, useHappenings, type Happening } from '@/store/placeState';
import { usePoliticsStore } from '@/store/politicsStore';
import { madeIn, shake } from '@/store/provinceLife';
import { useTimeline } from '@/store/timeline';
import { controllerOf } from '@/store/unitStore';
import { useWorldEvents } from '@/store/worldEvents';
import { provincesOf, useWorldStore } from '@/store/worldStore';

const WEEK = 168, S = () => useHappenings.getState(), get = (pid: number) => useWorldStore.getState().provinces.get(pid);
const name = (pid: number) => get(pid)?.name ?? 'a province';
const billOf = (pid: number, share: number): number => { const v = madeIn(pid) * share, step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, v))) - 1); return Math.round(v / step) * step; };

/* ---- where it can happen ------------------------------------------------------------------------------------------------------------------------- */

const water = (pid: number): boolean => zonesOf(pid).some((z) => z.g.includes('river') || z.g.includes('coast'));
const port = (pid: number): boolean => { const p = get(pid); return !!p && provinceCoastal(p) && p.data.population >= PLACE.strike.people && zonesOf(pid).some((z) => z.g.includes('urban')); };
const bigCity = (pid: number): boolean => (get(pid)?.data.population ?? 0) >= PLACE.fair.people && zonesOf(pid).some((z) => z.g.includes('urban'));
/** A free zone where works for it could stand, and what could be found there. */
function groundFor(pid: number, key: string): { zone: number; res: string } | null {
  const has = new Set(depositsOf(pid).map((d) => d.res)), taken = new Set(depositsOf(pid).map((d) => d.zone)), sites = new Set((useBuildingStore.getState().sites[pid] ?? []).map((s) => s.zone));
  const free = zonesOf(pid).filter((z) => !z.g.includes('urban') && !isLake(z) && !wonderOn(z.id) && !taken.has(z.id) && !sites.has(z.id)); if (!free.length || S().finds.some((f) => f.pid === pid)) return null;
  const res = PLACE.find.res.filter((r) => !has.has(r) && worksFor(r)); if (!res.length) return null;
  return { zone: free[Math.floor(unit(key, 'zone') * free.length)].id, res: res[Math.floor(unit(key, 'res') * res.length)] };
}
const FITS: Record<PlaceKind, (pid: number) => boolean> = { flood: water, strike: port, find: (p) => !!groundFor(p, 'any'), fair: bigCity };

/** Somewhere of theirs it can happen: the more people, the sooner. */
function placeFor(nation: string, kind: PlaceKind, key: string, h: number): number | null {
  const { list } = S(); if (kind === 'find' && list.some((x) => x.kind === 'find' && x.nation === nation && h - x.from < PLACE.findRest * WEEK)) return null;
  const own = provincesOf(nation).filter((p) => { const o = get(p); return !!o && !o.isSea && o.data.population > 0 && controllerOf(p) === nation; }), total = own.reduce((t, p) => t + get(p)!.data.population, 0); if (!total) return null;
  for (let tries = 0; tries < 12; tries++) {
    let at = unit(key, kind, tries) * (kind === 'find' ? own.length : total), pid = own[own.length - 1];
    for (const p of own) { at -= kind === 'find' ? 1 : get(p)!.data.population; if (at <= 0) { pid = p; break; } }
    if (FITS[kind](pid) && !list.some((x) => x.pid === pid && h - x.from < PLACE.rest * WEEK)) return pid;
  }
  return null;
}
function kindFor(key: string): PlaceKind { const all = Object.entries(PLACE.odds) as [PlaceKind, number][]; let at = unit(key, 'kind') * all.reduce((t, [, w]) => t + w, 0); for (const [k, w] of all) if ((at -= w) <= 0) return k; return 'flood'; }

/* ---- it happens ---------------------------------------------------------------------------------------------------------------------------------- */

const TPL: Record<Exclude<PlaceKind, 'find'>, string> = { flood: 'disaster', strike: 'dock-strike', fair: 'city-fair' };
const upset = (pid: number, by: number) => usePoliticsStore.getState().addResentment(pid, by);

/** Let it happen there now. */
export function happenAt(kind: PlaceKind, pid: number, h: number): Happening | null {
  const p = get(pid), n = p?.nationId, id = `${kind}${pid}@${Math.floor(h / WEEK)}`; if (!p || !n || S().list.some((x) => x.id === id)) return null;
  const found = kind === 'find' ? groundFor(pid, id) : null; if (kind === 'find' && !found) return null;
  const me = playerActor(), x: Happening = { id, kind, pid, nation: n, from: h, until: h + PLACE.turns[kind] * WEEK, ...(found ? { res: found.res } : {}) };
  useHappenings.setState((s) => ({ list: [...s.list.filter((y) => y.nation === me).slice(-60), ...s.list.filter((y) => y.nation !== me).slice(-90), x], ...(found ? { finds: [...s.finds, { pid, ...found, points: PLACE.find.points }] } : {}) }));
  if (kind === 'flood') { shake(pid, -PLACE.flood.takes); upset(pid, PLACE.flood.anger); }
  if (kind === 'strike') upset(pid, PLACE.strike.anger);
  if (kind === 'fair') shake(pid, PLACE.fair.leaves);
  if (n === me) {
    useTimeline.getState().record({ at: h, links: [], detail: '', category: kind === 'flood' ? 'disaster' : kind === 'strike' ? 'politics' : 'economy', name: titleOf(x), nations: [n], summary: wordsOf(x), importance: 1 });
    if (kind === 'find') useNotificationStore.getState().push({ id: `found:${id}`, gameDate: gameDate(h), category: 'ECONOMY', severity: 'MEDIUM', headline: titleOf(x), detail: wordsOf(x), provinceId: pid } as never);
    // asked on the desk when there is room on it; its answer always waits on the place's own card as well
    else if (dilemmas().length + homePolitics().asking() < deskRoom() - 1) raise({ tpl: TPL[kind], nation: n, slot: 'interior', title: titleOf(x), body: wordsOf(x), options: optionsOf(TPL[kind]).map((o) => ({ id: o.id, label: o.label, says: o.says })), default: 'leave', ctx: { place: id } }, h);
  } else if (!x.done && kind !== 'find' && unit(id, 'help') < 0.7) settle(id, n);
  return x;
}
export const titleOf = (x: Happening): string => ({ flood: `A flood in ${name(x.pid)}`, strike: `The port of ${name(x.pid)} stands still`, find: `${resourceById.get(x.res ?? '')?.name ?? 'Something'} found in ${name(x.pid)}`, fair: `A great fair in ${name(x.pid)}` })[x.kind];
export const wordsOf = (x: Happening): string => ({
  flood: `The water rose in the night. Towns in ${name(x.pid)} are under it, and one part in twenty of what the province makes is gone.`,
  strike: `The dockers of ${name(x.pid)} have put down their tools for better pay. Every turn it lasts, the province makes less.`,
  find: `Engineers drilling in ${name(x.pid)} have found ${(resourceById.get(x.res ?? '')?.name ?? 'something').toLowerCase()}. Nothing comes of it until works stand on that zone.`,
  fair: `Traders and visitors from everywhere fill ${name(x.pid)} for ${PLACE.turns.fair} turns.`,
})[x.kind];
/** What it costs to settle it. */
export const costOf = (x: Happening): number => (x.kind === 'find' ? 0 : billOf(x.pid, PLACE[x.kind].cost));

/** What the card's own button says and does. */
const WHAT = { flood: { id: 'relief', label: 'Send help' }, strike: { id: 'pay', label: 'Pay what they ask' }, fair: { id: 'great', label: 'Make it a great one' } } as const;
export function offerOf(x: Happening): { label: string; cost: number; run: () => { ok: boolean; reason?: string } } | null {
  const me = playerActor(); if (x.done || x.nation !== me || x.kind === 'find') return null;
  const { id, label } = WHAT[x.kind], cost = costOf(x);
  return { label, cost, run: () => {
    const asked = dilemmas().find((d) => d.ctx.place === x.id); if (asked) return choose(asked.id, id);
    if (useSimStore.getState().treasury < cost) return { ok: false, reason: 'The treasury cannot pay for it' };
    const o = optionsOf(TPL[x.kind as 'flood']).find((y) => y.id === id)!; applyFx(me!, o.fx(me!, { place: x.id }), useSimStore.getState().gameHours, titleOf(x), o.label); return { ok: true };
  } };
}
/** Help, pay, or make it great. The money of the others comes out of their own treasury; ours is taken by whoever asked us. */
export function settle(id: string, by: string): boolean {
  const x = S().list.find((y) => y.id === id); if (!x || x.done || x.kind === 'find') return false;
  if (by !== playerActor() && !aiPay(by, costOf(x))) return false;
  if (x.kind === 'flood') { shake(x.pid, PLACE.flood.helped); upset(x.pid, -PLACE.flood.anger); }
  if (x.kind === 'strike') upset(x.pid, -PLACE.strike.anger);
  if (x.kind === 'fair') shake(x.pid, PLACE.fair.great - PLACE.fair.leaves);
  const h = S().week * WEEK; if (by === playerActor()) useDilemmas.setState((s) => ({ list: s.list.map((d) => (d.ctx.place === id && d.state === 'open' ? { ...d, state: 'decided', chosen: WHAT[x.kind as 'flood'].id } : d)) }));
  useHappenings.setState((s) => ({ list: s.list.map((y) => (y.id === id ? { ...y, done: true, ...(y.kind === 'strike' ? { until: Math.max(y.from + 1, Math.min(y.until, h + 1)) } : {}) } : y)) }));
  return true;
}

/** Weekly: what goes on takes its part, and something may happen: to us, and somewhere in the world. */
export function happeningsWeek(h: number): void {
  const week = Math.floor(h / WEEK), had = S().week; if (had === week) return;
  useHappenings.setState({ week }); if (had < 0) return;
  for (const x of S().list) if (x.kind === 'strike' && !x.done && h < x.until) shake(x.pid, -PLACE.strike.takes);
  const luck = useWorldEvents.getState().luck, me = playerActor(), key = `place${luck}|${week}`;
  const roll = (nation: string, k: string) => { const kind = kindFor(k), pid = placeFor(nation, kind, k, h); if (pid !== null) happenAt(kind, pid, h); };
  if (me && week > 3 && unit(key, 'us') < PLACE.ours) roll(me, `${key}|us`);
  if (unit(key, 'them') < PLACE.others) {
    const all = [...useWorldStore.getState().nations.keys()].filter((n) => n !== me && isSovereign(n) && !hasNoGovernment(n)).sort(); if (all.length) roll(all[Math.floor(unit(key, 'who') * all.length)], `${key}|them`);
  }
}

placeHook.cost = (id) => { const x = S().list.find((y) => y.id === id); return x ? costOf(x) : 0; };
placeHook.settle = settle;
