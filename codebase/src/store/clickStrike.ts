/**
 * Strikes by click. Pick a squadron, a silo, a battery or guns: the zones in reach light up (features/map/StrikeZones). Click one that is the enemy's, read what it would do, confirm, and it
 * strikes at once (store/zoneStrike). A click anywhere else is the old click: it selects that province.
 */
import { foesOn, mainZone } from '@/store/zonePlace';
import { weSee } from '@/store/sight';
import { useUnitStore, hoursTo, mapEnemies, marchLeft, controllerOf, usableBases } from '@/store/unitStore';
import { leaseAt, leasesAt } from '@/sim/leaseChannel';
import { turnWord, whenWord } from '@/lib/turnText';
import { useUnitMarkerStore } from '@/store/unitMarkerStore';
import { shiftHeld, addStop, useQueue } from '@/store/queue';
import { useUIStore, setMapClickHook } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { playerActor } from '@/store/diplomacyStore';
import { bestZone, knownOn, strikerOf, strikerWhyNot, strikeZone, struckThisTurn, waves, zonesFor, zoneWords } from '@/store/zoneStrike';
import { useZoneSelect } from '@/features/units3d/zoneSelect';
import { isLake, zoneById, type Zone } from '@/sim/zones';
import { unitName, type Unit } from '@/sim/units';
import { airRoleOf } from '@/config/unitJobs';
import type { UnitType } from '@/config/units';
import { MISSILE_RANGE_KM, RADIUS_KM } from '@/config/air';
import { gameDate } from '@/lib/format';
import { assaultPlan, launchAssault, oddsWords } from '@/store/assault';
import { moveGroup } from '@/store/groupOrders';
import { domainOfType, drives } from '@/sim/units';
import { GUN_SHIPS } from '@/config/naval';
import { deckWhyNot, deploy, withWings } from '@/store/carriers';
import { launcherById } from '@/store/silos';
import { planSea, strikeSea } from '@/store/seaStrike';

const say = (severity: 'INFO' | 'HIGH', headline: string, detail?: string) =>
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(useSimStore.getState().gameHours), category: 'MILITARY', severity, headline, detail, quiet: severity === 'INFO' });

/** What came of a march or a sailing the moment it was ordered. */
const went = (r: { days?: number; met?: boolean }): string => (r.met ? 'It has met the enemy on the way. They fight when you end the turn.' : r.days ? `It has gone as far as it can this turn, and is there ${whenWord(r.days)}.` : 'It is there.');
/** Can this unit strike a province by click at all? */
export const strikesByClick = ({ type, model }: { type: string; model?: string }): boolean =>
  (RADIUS_KM[type as keyof typeof RADIUS_KM] !== undefined && !!airRoleOf({ type: type as UnitType, model })?.airToGround) || MISSILE_RANGE_KM[type as keyof typeof MISSILE_RANGE_KM] !== undefined;

/** A gun ship at sea shells the enemy coast beside it by click. */
export const shellsByClick = (type: string): boolean => GUN_SHIPS.includes(type);

/** Everything of ours that is picked and strikes (one unit, a silo, or a group of nothing but strikers), if it can today. */
export function strikersPicked(): string[] {
  const { selectedUnit, group } = useUnitMarkerStore.getState(), me = playerActor();
  const ids = withWings(group.length > 1 ? group : selectedUnit ? [selectedUnit] : []), us = ids.map((id) => launcherById(id));
  return us.length && us.every((u) => u && u.nation === me && strikerOf(u)) && us.some((u) => !strikerWhyNot(u!)) ? [...ids] : [];
}
export interface LitZone { zone: Zone; /** Something of theirs is known to stand there. */ something: boolean }
/** The zones of a province these could be aimed at. */
export function litZones(ids: readonly string[], pid: number): LitZone[] {
  const us = ids.map((id) => launcherById(id)).filter((u): u is Unit => !!u && !strikerWhyNot(u));
  const out = new Map<number, LitZone>();
  for (const u of us) for (const zone of zonesFor(u, pid)) if (!out.has(zone.id)) out.set(zone.id, { zone, something: knownOn(zone, u.nation) });
  return [...out.values()];
}
/** The place that is meant: the one under the cursor while it only points (previewOrder), else the one that was clicked. */
let aim: { pid: number; zone: number | null } | null = null;
const pointed = () => aim ?? useZoneSelect.getState();
/** The zone a click on this province means: the one under the click if it can be struck, else the one most worth it. */
export function aimedZone(ids: readonly string[], pid: number): Zone | null {
  const picked = pointed(), us = ids.map((id) => launcherById(id)).filter((u): u is Unit => !!u);
  const lit = us.flatMap((u) => zonesFor(u, pid));
  if (picked.pid === pid && picked.zone !== null) return lit.find((z) => z.id === picked.zone) ?? null;
  for (const u of us) { const z = bestZone(u, pid); if (z) return z; }
  return lit[0] ?? null;
}
const theirs = (pid: number, me: string) => mapEnemies(controllerOf(pid), me) || useUnitStore.getState().units.some((x) => x.location === pid && mapEnemies(x.nation, me)) || leasesAt(pid).some((l) => mapEnemies(l.owner, me));

/** The zone a click on this province means for an attack: the enemy can be hit wherever he stands, on his ground, on ours or on a friend's. Null: nothing to attack there. */
export function attackZone(pid: number, me: string): number | null {
  const picked = pointed(), z = picked.pid === pid ? picked.zone : null, held = mapEnemies(controllerOf(pid), me);
  if (z !== null) return held || foesOn(useUnitStore.getState().units, me, pid, z).some((x) => weSee(x, me)) ? z : null;
  if (held) return mainZone(pid);
  const there = useUnitStore.getState().units.filter((x) => x.location === pid && x.strength > 0 && x.zone !== undefined && domainOfType(x.type) === 'land' && mapEnemies(x.nation, me) && weSee(x, me)).map((x) => x.zone!);
  return there.includes(mainZone(pid)) ? mainZone(pid) : there[0] ?? null;
}

/** Aircraft and missiles picked that have all struck already: they have nothing more to do this turn. */
export const allSpent = (ids: readonly string[]): boolean => ids.length > 0 && ids.every((id) => { const u = launcherById(id), k = u && strikerOf(u); return !!u && !!k && k !== 'guns' && struckThisTurn(u); });
/** Strike with these at a place: a zone on land, at once; the ships at sea there, as a task for the turn. */
export function clickStrike(which: string | readonly string[], pid: number, zone?: number): { handled: boolean; ok?: boolean; reason?: string } {
  const ids = withWings(typeof which === 'string' ? [which] : which), me = playerActor();
  const u = launcherById(ids[0]), p = useWorldStore.getState().provinces.get(pid);
  if (!u || u.nation !== me || !p || !strikerOf(u) || !theirs(pid, me)) return { handled: false };
  if (p.isSea) {
    // a warship that cannot strike there sails there instead
    if (!planSea(ids, pid).ok && domainOfType(u.type) === 'naval') return { handled: false };
    const all = waves(ids).map((w) => strikeSea(w, pid)), r = all.find((x) => x.ok) ?? all[0];
    if (!r.ok) say('HIGH', `${unitName(u)} cannot strike the ships there`, r.reason);
    return { handled: true, ok: r.ok, reason: r.reason };
  }
  const z = zone === undefined ? aimedZone(ids, pid) : zoneById(zone) ?? null;
  // no zone of it in range: brigades of guns may still march, ships still sail
  if (!z) { if (!strikesByClick(u)) return { handled: false }; const why = strikerWhyNot(u) ?? 'Out of range. Pick a lit zone'; say('HIGH', `${unitName(u)} cannot strike there`, why); return { handled: true, ok: false, reason: why }; }
  // each kind in its turn; what the first left nothing of needs no second
  const all = waves(ids).map((w) => strikeZone(w, z.id)), r = all.find((x) => x.ok) ?? all[0];
  if (!r.ok) say('HIGH', `${unitName(u)} cannot strike ${zoneWords(z)}`, r.reason);
  return { handled: true, ok: r.ok, reason: r.reason };
}

/** A fleet picked with a box sails together. */
function sailAll(ids: readonly string[], pid: number): boolean {
  const st = useUnitStore.getState(), ships = ids.map((id) => st.units.find((x) => x.id === id)).filter((x): x is Unit => !!x && domainOfType(x.type) === 'naval');
  if (!ships.length) return false;
  const all = ships.map((x) => useUnitStore.getState().sail(x.id, pid)), go = all.filter((x) => x.ok), met = go.some((x) => x.met), last = Math.max(0, ...go.map((x) => x.days ?? 0)), name = useWorldStore.getState().provinces.get(pid)?.name ?? 'there';
  say(go.length ? 'INFO' : 'HIGH', go.length ? `${go.length} ${go.length === 1 ? 'ship sails' : 'ships sail'} for ${name}` : 'They cannot sail there', go.length ? `${met ? 'They have met the enemy. They fight when you end the turn.' : last ? `The last is there ${whenWord(last)}.` : 'They are there.'}${go.length < all.length ? ` ${all.length - go.length} could not go: ${all.find((x) => !x.ok)?.reason}.` : ''}` : all[0].reason);
  return true;
}
/** The zone clicked in the province he stands in, when it is another one than his: he can step over to it. */
const stepZone = (u: Unit): number | null => { const s = pointed(), z = s.pid === u.location && s.zone !== null ? zoneById(s.zone) : undefined; return z && z.p === u.location && !isLake(z) && (u.zone ?? mainZone(u.location)) !== z.id ? z.id : null; };
/**
 * One click, one order, for whatever is picked (a unit, or a group picked with a box):
 *   strikers and guns       an enemy zone in reach: strike it (clickStrike)
 *   land units              an enemy province beside them: assault (odds in the notice); one of ours: march there
 *   ships                   a sea cell, or a port of ours: sail
 *   aircraft                an air base of ours: move there
 * Nothing that fits: the click is the ordinary one (it selects the province).
 */
export function mapClick(pid: number): boolean {
  const me = playerActor();
  const store = useUnitStore.getState();
  const marker = useUnitMarkerStore.getState();
  const p = useWorldStore.getState().provinces.get(pid);
  if (!me || !p) return false;
  const at = p.isSea ? null : attackZone(pid, me), enemy = at !== null;
  // a box-picked group: strikers strike together, brigades attack or march
  if (marker.group.length > 1) {
    if (strikersPicked().length) { const r = clickStrike(strikersPicked(), pid); if (r.handled) return true; }
    if (p.isSea) return sailAll(marker.group, pid);
    if (enemy) {
      const plan = assaultPlan(marker.group, pid, undefined, at);
      if (!plan.ok) { say('HIGH', 'No assault there', plan.reason); return true; }
      const r = launchAssault(marker.group, pid, at);
      if (r.ok) { say('INFO', `${plan.brigades} brigades attack ${p.name}: ${oddsWords(plan).toLowerCase()}`, `${plan.now ? 'The battle is fought when you end the turn. ' : ''}${r.stayed ? `${r.stayed} ` : ''}${plan.says}`); marker.setGroup([]); } else say('HIGH', 'Assault refused', r.reason);
      return true;
    }
    if (controllerOf(pid) === me) { const r = moveGroup(marker.group, pid); say(r.ok ? 'INFO' : 'HIGH', r.ok ? `${r.done} brigades march to ${p.name}` : 'They cannot march there', r.ok ? (r.failed ? `${r.failed} could not go.` : r.days ? `The last is there ${whenWord(r.days)}.` : 'They are there.') : r.reason); return true; }
    return false;
  }
  const sel = marker.selectedUnit;
  if (!sel) return false;
  if (clickStrike(sel, pid).handled) return true;
  const u = store.units.find((x) => x.id === sel);
  if (!u || u.nation !== me) return false;
  const dom = domainOfType(u.type);
  if (drives(u.type)) {
    if (p.isSea) return false;
    if (enemy) {
      const plan = assaultPlan([u.id], pid, undefined, at);
      if (!plan.ok) { say('HIGH', `${unitName(u)} cannot assault ${p.name}`, plan.reason); return true; }
      const r = launchAssault([u.id], pid, at);
      say(r.ok ? 'INFO' : 'HIGH', r.ok ? `${unitName(u)} attacks ${p.name}: ${oddsWords(plan).toLowerCase()}` : `${unitName(u)} cannot attack ${p.name}`, r.ok ? `${plan.now ? 'The battle is fought when you end the turn. ' : ''}${plan.says}` : r.reason);
      return true;
    }
    if (pid === u.location) { const z = stepZone(u); if (z === null) return false; const r = store.placeOnZone(u.id, z); say(r.ok ? 'INFO' : 'HIGH', r.ok ? `${unitName(u)} moves over there` : `${unitName(u)} cannot stand there`, r.ok ? 'It is still in the same province: it is there at once.' : r.reason); return true; }
    if (controllerOf(pid) !== me && !leaseAt(pid, me, 'ACADEMY')) return false;
    if (shiftHeld && u.order?.kind === 'MOVE') { addStop(u.id, pid); say('INFO', `${unitName(u)}: then ${p.name}`, `Stop ${(useQueue.getState().stops[u.id] ?? []).length} queued.`); return true; }
    const spot = pointed(), r = store.move(u.id, pid, (spot.pid === pid ? spot.zone : null) ?? undefined);
    say(r.ok ? 'INFO' : 'HIGH', r.ok ? `${unitName(u)} marches to ${p.name}` : `${unitName(u)} cannot march to ${p.name}`, r.ok ? went(r) : r.reason);
    return true;
  }
  if (dom === 'naval') {
    const r = store.sail(u.id, pid);
    say(r.ok ? 'INFO' : 'HIGH', r.ok ? `${unitName(u)} sails for ${p.name}` : `${unitName(u)} cannot sail there`, r.ok ? went(r) : r.reason);
    return true;
  }
  // an air squadron clicked onto a province (sea or port) where one of our carriers lies: it embarks, then strikes from the deck like any squadron
  if ((dom === 'air' || dom === 'drone') && pid !== u.location) {
    const decks = store.units.filter((x) => x.type === 'CARRIER' && x.nation === me && x.location === pid && x.strength > 0);
    if (decks.length) {
      let why = '';
      for (const cv of decks) { const d = deploy(u.id, cv.id); if (d.ok) { say('INFO', `${unitName(u)} flies to ${unitName(cv)}`, 'It is aboard by the end of the turn.'); return true; } why = d.reason ?? why; }
      say('HIGH', `${unitName(u)} cannot land on the carrier`, why);
      return true;
    }
  }
  if (dom === 'air' && !p.isSea && pid !== u.location && (controllerOf(pid) === me || leaseAt(pid, me, 'AIR_BASE'))) {
    const r = store.rebase(u.id, pid);
    if (r.ok) { say('INFO', `${unitName(u)} moves to ${p.name}`, r.days ? `It lands in ${turnWord(Math.ceil(r.days))}.` : undefined); return true; }
    if (!usableBases(me, 'AIR_BASE').some((i) => i.province === pid)) return false;
    say('HIGH', `${unitName(u)} cannot move to ${p.name}`, r.reason);
    return true;
  }
  return false;
}

// a click on the map while something is picked gives it an order; anything else falls through to selecting the province
setMapClickHook(mapClick);
void useUIStore;

/** What a click on province `pid` would do with what is picked, in two or three words (the hint that follows the cursor); `zone`: the one pointed at. No side effects. */
export function previewOrder(pid: number, zone?: number | null): string | null {
  if (zone === undefined) return preview(pid);
  aim = { pid, zone };
  try { return preview(pid); } finally { aim = null; }
}
function preview(pid: number): string | null {
  const me = playerActor();
  const store = useUnitStore.getState();
  const marker = useUnitMarkerStore.getState();
  const p = useWorldStore.getState().provinces.get(pid);
  if (!p || !me) return null;
  const at = p.isSea ? null : attackZone(pid, me), enemy = at !== null;
  if (strikersPicked().length > 1 && theirs(pid, me) && (p.isSea ? planSea(strikersPicked(), pid).ok : aimedZone(strikersPicked(), pid))) return 'Strike';
  if (marker.group.length && p.isSea) return marker.group.some((id) => { const x = store.units.find((q) => q.id === id); return !!x && domainOfType(x.type) === 'naval'; }) ? 'Sail' : null;
  if (marker.group.length) return at !== null ? (assaultPlan(marker.group, pid, undefined, at).ok ? 'Assault with all' : null) : controllerOf(pid) === me && !p.isSea ? `March ${marker.group.length} units` : null;
  const u = launcherById(marker.selectedUnit);
  if (!u || u.nation !== me) return null;
  const dom = domainOfType(u.type);
  const foe = enemy || store.units.some((x) => x.location === pid && mapEnemies(x.nation, me)) || leasesAt(pid).some((l) => mapEnemies(l.owner, me));
  if (foe && strikerOf(u) && !strikerWhyNot(u)) {
    if (p.isSea) { if (planSea([u.id], pid).ok) return 'Strike'; }
    else if (aimedZone([u.id], pid)) return 'Strike';
  }
  if (pid === u.location && !enemy) return drives(u.type) && stepZone(u) !== null ? 'Move to this zone' : null;
  if (drives(u.type) && !p.isSea) {
    if (at !== null) { const plan = assaultPlan([u.id], pid, undefined, at); return plan.ok ? `Assault · ${plan.verdict}` : null; }
    if (controllerOf(pid) !== me && !leaseAt(pid, me, 'ACADEMY')) return null;
    const d = store.routeTo(u.id, pid)?.route;
    return d ? `March · ${whenWord(Math.max(0, hoursTo(u, d.path) - marchLeft(u)) / 24)}` : null;
  }
  if (dom === 'naval') return p.isSea || foe || usableBases(me, 'NAVAL_YARD').some((i) => i.province === pid) ? 'Sail' : null;
  if (dom === 'air' || dom === 'drone') {
    const decks = store.units.filter((x) => x.type === 'CARRIER' && x.nation === me && x.location === pid && x.strength > 0);
    if (decks.length) return decks.some((x) => !deckWhyNot(u, x)) ? 'Land on carrier' : null;
    if (dom === 'drone') return null;
    return !p.isSea && (controllerOf(pid) === me || leaseAt(pid, me, 'AIR_BASE')) ? 'Move here' : null;
  }
  return null;
}
