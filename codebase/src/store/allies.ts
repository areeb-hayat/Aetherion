/**
 * ALLIES WHO FIGHT AS ONE (docs/SPEC_REALISM.md 15.5; numbers in config/allies). Allies here are countries on the same side of the same war. Places at each other's bases, by leave; one request at a time to
 * an ally the computer plays, and what became of it; what each helper sends, loses and gets for it; and when he has had enough. Whose the taken ground is: store/unitStore warOwnerOf.
 */
import { ALLIES, WISHES, type WishKind } from '@/config/allies';
import { AIR } from '@/config/air';
import { OFFENSIVE, ROLES } from '@/config/combat';
import { bindsToFight } from '@/config/diplomacy';
import { spendTreasury } from '@/engine/engineSingleton';
import { gameDate, money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { makeProposal, onProposal } from '@/sim/dialogueEngine';
import { whole, type Bits } from '@/sim/bits';
import { inDefencePact, pairKey } from '@/sim/diplomacy';
import { neighbours, landmass } from '@/sim/graph';
import { nationLedger } from '@/sim/nationLedger';
import { distanceKm } from '@/sim/movement';
import { isShutIn } from '@/sim/siegeChannel';
import { unit } from '@/sim/people';
import { capitalProvinceOf } from '@/sim/territory';
import { domainOfType, isActive, type Unit } from '@/sim/units';
import { sideOf, type War } from '@/sim/war';
import { inReach } from '@/store/airWar';
import { aiReceive } from '@/store/aiTreasury';
import { leaveOf, useAllies, wishOf, type Effort, type LeaveKind, type Wish } from '@/store/allyState';
import { moveTrust } from '@/store/bonds';
import { useDialogueStore } from '@/store/dialogueStore';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { activeBattles, frontierWith, seenBy } from '@/store/landWar';
import { useNotificationStore } from '@/store/notificationStore';
import { promise } from '@/store/pledges';
import { trustOf, useReputation } from '@/store/reputation';
import { useSimStore } from '@/store/simStore';
import { callAlly, callOdds } from '@/store/statecraft';
import { useStatsStore } from '@/store/statsStore';
import { berthsFree, coBelligerents, controllerOf, hopsFrom, leaveBase, mapEnemies, mapSides, usableBases, useUnitStore, warOwnerOf } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import type { Severity } from '@/types';

const TURN_H = 168, A = ALLIES;
const S = () => useAllies.getState(), D = () => useDiplomacyStore.getState(), U = () => useUnitStore.getState(), now = () => useSimStore.getState().gameHours, me = () => playerActor() ?? '';
const nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n, place = (p: number) => useWorldStore.getState().provinces.get(p)?.name ?? 'that place';
const tell = (id: string, severity: Severity, headline: string, detail: string, pid?: number) => useNotificationStore.getState().push({ id, gameDate: gameDate(now()), category: 'DIPLOMATIC', severity, headline, detail, ...(pid === undefined ? {} : { pid }) });
const resting = (k: string) => (S().rest[k] ?? 0) > now(), rest = (k: string, turns: number) => useAllies.setState((s) => ({ rest: { ...s.rest, [k]: now() + turns * TURN_H } }));
const sworn = (a: string, b: string) => inDefencePact(a, b) || bindsToFight(D().treaties[pairKey(a, b)] ?? []);
const brigade = (u: Unit) => domainOfType(u.type) === 'land' && !!ROLES[u.type]?.holds && isActive(u) && u.strength > 0;
export type Answer = { ok: boolean; says: string };

/* ---- places at an ally's base ------------------------------------------------------------------------------------------------------------- */

const KIND: Record<LeaveKind, { base: string; bases: string; units: string }> = { AIR_BASE: { base: 'air base', bases: 'air bases', units: 'squadrons' }, NAVAL_YARD: { base: 'port', bases: 'ports', units: 'warships' } };
/** Would `host` let `guest` in, and why, or why not. */
export function leaveOdds(host: string, guest: string, kind: LeaveKind): Answer {
  const K = KIND[kind];
  if (!coBelligerents(host, guest)) return { ok: false, says: 'We are not fighting on the same side of a war' };
  const l = leaveOf(host, guest, kind); if (l && l.until === undefined) return { ok: false, says: `They have opened their ${K.bases} to us` };
  const theirs = usableBases(host, kind).filter((i) => !i.lease && controllerOf(i.province) === host);
  if (!theirs.length) return { ok: false, says: `${nm(host)} has no ${K.base}` };
  const places = theirs.map((i) => berthsFree(i, host)), free = theirs.filter((_, k) => places[k] > 0), room = places.reduce((n, p) => n + Math.max(0, p), 0) - A.leave.keeps; if (room <= 0) return { ok: false, says: `Every place at its ${K.bases} is taken` };
  if (free.every((i) => neighbours(i.province).some((q) => mapEnemies(controllerOf(q), host)))) return { ok: false, says: `The enemy stands at the gates of its ${K.bases}: it needs them itself` };
  if (trustOf(host, guest) < A.leave.trust - (sworn(host, guest) ? A.leave.sworn : 0)) return { ok: false, says: `${nm(host)} does not trust us enough for that` };
  return { ok: true, says: `Room for ${room} of our ${K.units}` };
}
export function giveLeave(host: string, guest: string, kind: LeaveKind): void {
  useAllies.setState((s) => ({ leaves: [...s.leaves.filter((l) => !(l.host === host && l.guest === guest && l.kind === kind)), { host, guest, kind, at: now() }] }));
  useUnitStore.setState((s) => ({ rev: s.rev + 1 }));
}
/** We ask an ally for places. He answers at once, with the reason. */
export function askLeave(host: string, kind: LeaveKind, guest = me()): Answer {
  const k = `leave:${host}>${guest}:${kind}`, a = leaveOdds(host, guest, kind);
  if (a.ok && resting(k)) return { ok: false, says: 'We asked not long ago' };
  rest(k, A.leave.rest); if (!a.ok) return a;
  giveLeave(host, guest, kind);
  return { ok: true, says: `${nm(host)} opens its ${KIND[kind].bases} to our ${KIND[kind].units}` };
}
/** The leave ends (the war is over, or the host takes it back): the guests get time to go home. */
export function endLeave(host: string, guest: string, kind: LeaveKind, why: string): void {
  const l = leaveOf(host, guest, kind); if (!l || l.until !== undefined) return;
  useAllies.setState((s) => ({ leaves: s.leaves.map((x) => (x === l ? { ...x, until: now() + A.leave.home * TURN_H } : x)) }));
  if (guest === me()) tell(`leave:${host}:${kind}:${now()}`, 'MEDIUM', `${nm(host)} wants its ${KIND[kind].bases} back`, `${why} Our ${KIND[kind].units} have ${turnsText(A.leave.home)} to go home. Those still there then leave by themselves.`, capitalProvinceOf(host) ?? undefined);
}
function leavesTurn(h: number): void {
  for (const l of S().leaves) {
    if (l.until === undefined && !coBelligerents(l.host, l.guest)) endLeave(l.host, l.guest, l.kind, 'The war we fought together is over.');
    else if (l.until !== undefined && h >= l.until) {
      useAllies.setState((s) => ({ leaves: s.leaves.filter((x) => !(x.host === l.host && x.guest === l.guest && x.kind === l.kind)) }));
      const dom = l.kind === 'AIR_BASE' ? 'air' : 'naval';
      for (const { id } of U().units.filter((u) => u.nation === l.guest && !u.carrier && u.order?.kind !== 'TRANSFER' && domainOfType(u.type) === dom && controllerOf(u.location) === l.host && !useWorldStore.getState().provinces.get(u.location)?.isSea)) {
        const u = U().units.find((x) => x.id === id)!, next = leaveBase({ ...u, order: undefined }, false);
        if (next && next !== u) useUnitStore.setState((s) => ({ units: s.units.map((x) => (x.id === id ? next : x)), rev: s.rev + 1 }));
      }
    }
  }
}
onProposal('BASING', (p, yes) => { if (yes) { giveLeave(p.to, p.from, 'AIR_BASE'); moveTrust(p.from, p.to, 3); } else moveTrust(p.from, p.to, -2); });

/** The stretch of front where a country's side meets this foe: the fights first, else the middle of the line. */
function frontOf(n: string, foe: string): number | undefined {
  const fight = activeBattles().find((b) => (coBelligerents(b.attacker, n) || b.attacker === n) && b.defender === foe || (coBelligerents(b.defender, n) || b.defender === n) && b.attacker === foe); if (fight) return fight.pid;
  for (const x of [warOwnerOf(n, foe), n]) { const f = frontierWith(x, foe); if (f.length) return f[Math.floor(f.length / 2)]; }
  return capitalProvinceOf(foe) ?? undefined; // no front on land yet: a war over the sea
}
/** An ally the computer plays brings squadrons to a base nearer the front: its own if it has one, else a friend's, with leave. */
function bringAir(n: string, foe: string): void {
  if (resting(`air:${n}>${foe}`)) return;
  const front = frontOf(n, foe); if (front === undefined) return;
  const planes = U().units.filter((u) => u.nation === n && (u.type === 'FIGHTER' || u.type === 'STRIKE') && !u.carrier && isActive(u)), near = planes.filter((u) => distanceKm(u.location, front) <= A.comes.frontKm || u.order?.kind === 'TRANSFER').length;
  let need = Math.min(A.comes.squadrons, Math.floor(planes.length * (1 - A.comes.share))) - near; if (need <= 0) return;
  const w = Object.values(D().wars).find((x) => sideOf(x, n) && sideOf(x, foe) && sideOf(x, n) !== sideOf(x, foe)); if (!w) return;
  const side = sideOf(w, n)!, hosts = [side === 'attacker' ? w.attacker : w.defender, ...(side === 'attacker' ? w.attackerAllies : w.defenderAllies)].filter((x) => x !== n && coBelligerents(x, n));
  const near1 = new Map<string, ReturnType<typeof usableBases>>();
  const close = (x: string) => { let v = near1.get(x); if (!v) near1.set(x, (v = placesNear(x))); return v; };
  const placesNear = (x: string) => usableBases(x, 'AIR_BASE').filter((i) => controllerOf(i.province) === x && distanceKm(i.province, front) <= A.comes.frontKm && berthsFree(i, n) > 0);
  if (!close(n).length && !hosts.some((x) => leaveOf(x, n, 'AIR_BASE') && close(x).length)) {
    const host = hosts.find((x) => !resting(`leave:${x}>${n}:AIR_BASE`) && close(x).length); if (!host) return;
    if (host === me()) {
      const odds = leaveOdds(host, n, 'AIR_BASE'); rest(`leave:${host}>${n}:AIR_BASE`, A.leave.rest * 3); if (!odds.ok && !/trust/.test(odds.says)) return;
      useDialogueStore.getState().open(makeProposal({ kind: 'BASING', from: n, to: host, at: now(), headline: `${nm(n)} asks for places at our air bases`, detail: `It would send up to ${need} squadrons to fight ${nm(foe)} beside us. They take places our own squadrons could use, and they leave when the war ends or when we ask them to.`, consequence: 'Say no and its aircraft stay at home.' }));
      return;
    }
    if (!askLeave(host, 'AIR_BASE', n).ok) return;
  }
  const to = [...close(n), ...hosts.filter((x) => leaveOf(x, n, 'AIR_BASE') && leaveOf(x, n, 'AIR_BASE')!.until === undefined).flatMap(close)].sort((a, b) => distanceKm(a.province, front) - distanceKm(b.province, front) || a.province - b.province);
  const stuck = new Set<string>(); let moved = false;
  for (const u of planes.filter((x) => !x.order && distanceKm(x.location, front) > A.comes.frontKm).sort((a, b) => distanceKm(a.location, front) - distanceKm(b.location, front) || (a.id < b.id ? -1 : 1)).slice(0, need + 4)) {
    if (need <= 0) return;
    const like = `${u.type}@${u.location}`; if (stuck.has(like)) continue; // another like it, at the same base, found no way
    const ways = hopsFrom(u); // asked once, not once for every base
    if (to.some((i) => ways.has(i.province) && berthsFree(i, n) > 0 && U().rebase(u.id, i.province, true).ok)) { need--; moved = true; } else stuck.add(like);
  }
  if (!moved) rest(`air:${n}>${foe}`, A.comes.again); // no way there now: it looks again in some weeks
}

/* ---- one request at a time ------------------------------------------------------------------------------------------------------------------- */

const wishWords = (w: Pick<Wish, 'what' | 'pid'>) => WISHES[w.what].says.replace('{place}', place(w.pid));
/** Brigades of `n` that could go there on foot, the nearest first. */
const canGo = (n: string, pid: number, km = 3 * OFFENSIVE.reachKm): Unit[] => U().units.filter((u) => u.nation === n && brigade(u) && !isShutIn(u.id) && landmass(u.location) === landmass(pid) && distanceKm(u.location, pid) <= km && u.location !== capitalProvinceOf(n)).sort((a, b) => distanceKm(a.location, pid) - distanceKm(b.location, pid) || (a.id < b.id ? -1 : 1));
/** Would he do it, and why not. Changes nothing. */
export function wishOdds(to: string, what: WishKind, pid: number, from = me()): Answer {
  const no = (says: string): Answer => ({ ok: false, says }), p = useWorldStore.getState().provinces.get(pid), holder = controllerOf(pid);
  if (!coBelligerents(from, to)) return no(`${nm(to)} is not in a war beside us`);
  if (!p || p.isSea) return no('Only a place on land');
  const busy = wishOf(to); if (busy) return no(`It is still at what was asked last: it ${wishWords(busy)}`);
  if (resting(`wish:${to}>${from}`)) return no('We asked it not long ago');
  if (trustOf(to, from) < A.wish.trust) return no(`${nm(to)} does not trust us enough to take our advice`);
  if (what === 'cover') {
    const planes = U().units.filter((u) => u.nation === to && u.type === 'FIGHTER' && isActive(u) && u.strength >= AIR.groundAt);
    return !planes.length ? no('It has no fighters to send') : planes.some((u) => inReach(u, pid)) ? { ok: true, says: `Its fighters can reach ${p.name}` } : no(`${p.name} is out of reach of its fighters. A base nearer by would help: it may ask for places at ours`);
  }
  const could = canGo(to, pid);
  if (!could.length) return no(`It has no brigades that could get to ${p.name}`);
  if (what === 'hold') return holder === from || coBelligerents(holder, from) ? { ok: true, says: `It has ${could.length} brigades in reach` } : no('Only ground of our side can be held');
  if (!mapEnemies(holder, to)) return no(`${p.name} is not in the hands of an enemy of ${nm(to)}`);
  if (![...neighbours(pid)].some((q) => controllerOf(q) === to || coBelligerents(controllerOf(q), to))) return no(`Our side does not stand next to ${p.name} yet: there is no way in`);
  const view = seenBy(to), there = U().units.filter((u) => u.location === pid && brigade(u) && mapEnemies(u.nation, to) && (!view || view.has(u.id))).length;
  return could.length < there * 2 ? no(`Too strong for it: it counts ${there} enemy brigades there and could bring ${could.length}`) : { ok: true, says: `It could bring ${could.length} brigades` };
}
/** We ask an ally for one thing. He says yes and then does it, or says why not. */
export function askAlly(to: string, what: WishKind, pid: number, from = me()): Answer {
  const a = wishOdds(to, what, pid, from); if (!a.ok) return a;
  const h = now(), w: Wish = { id: `wish:${to}:${h}:${pid}`, from, to, what, pid, at: h, until: h + A.wish.turns * TURN_H, state: 'asked' };
  useAllies.setState((s) => ({ wishes: [w, ...s.wishes].slice(0, 30) })); work(w, h);
  return { ok: true, says: `${nm(to)} agrees. It ${wishWords(w)}` };
}
const put = (w: Wish, p: Partial<Wish>) => useAllies.setState((s) => ({ wishes: s.wishes.map((x) => (x.id === w.id ? { ...x, ...p } : x)) }));
function close(w: Wish, state: 'done' | 'late', says: string): void {
  put(w, { state, says }); rest(`wish:${w.to}>${w.from}`, A.wish.rest);
  if (state === 'late') moveTrust(w.from, w.to, -A.wish.brokenTrust);
  if (w.from === me()) tell(w.id, 'INFO', state === 'done' ? `${nm(w.to)} kept its word` : `${nm(w.to)} did not do what we asked`, says, w.pid);
}
/** He gets on with it: brigades and fighters are sent here, an attack is chosen by his own commander, who now looks at this place first (store/landWar). */
function work(w: Wish, h: number): void {
  const p = w.pid, mine = U().units.filter((u) => u.nation === w.to), bound = (u: Unit) => (u.order?.kind === 'MOVE' ? u.order.path[u.order.path.length - 1] : u.location) === p;
  if (!coBelligerents(w.from, w.to)) { put(w, { state: 'done', says: 'The war is over.' }); return; }
  if (w.what === 'attack') {
    if (!mapEnemies(controllerOf(p), w.to)) return close(w, 'done', `${place(p)} is taken.`);
    const began = mine.some((u) => brigade(u) && bound(u)) || activeBattles().some((b) => b.pid === p && b.attacker === w.to);
    if (began && w.state === 'asked') { put(w, { state: 'doing' }); if (w.from === me()) tell(`${w.id}:go`, 'INFO', `${nm(w.to)} attacks ${place(p)}`, 'As it promised.', p); }
    else if (!began && w.state === 'asked' && h - w.at >= A.wish.begins * TURN_H) return close(w, 'late', `It could not gather enough to attack ${place(p)}: what stands there is stronger than what it can bring.`);
    if (h >= w.until) close(w, 'done', `It attacked ${place(p)}, and did not take it.`);
    return;
  }
  if (h >= w.until) return close(w, 'done', w.what === 'hold' ? `It has held ${place(p)} for ${turnsText(A.wish.turns)}. Its brigades are free again.` : `It has covered ${place(p)} for ${turnsText(A.wish.turns)}.`);
  if (w.what === 'hold') {
    let need = A.wish.holders - mine.filter((u) => brigade(u) && bound(u)).length;
    for (const u of canGo(w.to, p)) { if (need <= 0) break; if (!u.order && !bound(u) && U().order(u.id, p)) need--; }
    const there = U().units.some((u) => u.nation === w.to && brigade(u) && bound(u));
    if (there && w.state === 'asked') put(w, { state: 'doing' }); else if (!there && h - w.at >= A.wish.begins * TURN_H) close(w, 'late', `None of its brigades found a way to ${place(p)}.`);
    return;
  }
  const over = (u: Unit) => u.order?.kind === 'MISSION' && u.order.mission === 'ESCORT' && u.order.target === p;
  if (mine.some(over)) { if (w.state === 'asked') put(w, { state: 'doing' }); return; }
  const f = mine.filter((u) => u.type === 'FIGHTER' && !u.order && isActive(u) && inReach(u, p)).sort((a, b) => b.strength - a.strength || (a.id < b.id ? -1 : 1)).find((u) => U().fly(u.id, 'ESCORT', p).ok);
  if (f) put(w, { state: 'doing' }); else if (h - w.at >= A.wish.begins * TURN_H && w.state === 'asked') close(w, 'late', `It had no fighters free for ${place(p)}.`);
}

/* ---- what a helper brings, what it costs him, and what he gets ----------------------------------------------------------------------------------------- */

const helpers = (w: War, side: 'attacker' | 'defender') => (side === 'attacker' ? w.attackerAllies : w.defenderAllies), key = (pk: string, n: string) => `${pk}>${n}`;
/** Units of a country that are at this war: outside its own land, or at its own edge with the enemy. */
function sentBy(n: string, foes: readonly string[]): { brigades: number; squadrons: number; ships: number } {
  const w = useWorldStore.getState().provinces, edge = new Set(foes.flatMap((f) => frontierWith(n, f))), out = { brigades: 0, squadrons: 0, ships: 0 };
  for (const u of U().units) {
    if (u.nation !== n || !isActive(u) || u.strength <= 0) continue;
    const d = domainOfType(u.type), p = w.get(u.location), away = p?.nationId !== n;
    if (d === 'land' ? (away && !p?.isSea) || edge.has(u.location) || u.order?.kind === 'LANDING' : d === 'air' ? away || u.order?.kind === 'MISSION' : d === 'naval' && !!p?.isSea && away) out[d === 'land' ? 'brigades' : d === 'air' ? 'squadrons' : 'ships']++;
  }
  return out;
}
function effortTurn(h: number): void {
  const next: Record<string, Effort> = {}, tally = useStatsStore.getState().tally, fights = activeBattles(), us = me();
  for (const [pk, w] of Object.entries(D().wars)) for (const side of ['attacker', 'defender'] as const) for (const n of helpers(w, side)) {
    const k = key(pk, n), old = S().effort[k], lost = tally[n]?.lost ?? 0, base = old ?? { owner: w[side], since: h, lost0: lost, lost: 0, fought: 0, sent: 0, worn: 0 };
    const foe = side === 'attacker' ? w.defender : w.attacker, sent = sentBy(n, [foe]), army = Math.max(4, U().units.filter((u) => u.nation === n && brigade(u)).length);
    const e: Effort = { ...base, lost: Math.max(0, lost - base.lost0), sent: Math.max(base.sent, sent.brigades + sent.squadrons + sent.ships), fought: base.fought + fights.filter((b) => U().units.some((u) => u.nation === n && u.location === b.pid)).length };
    e.worn = Math.min(1, Math.max(e.lost / (A.worn.losses * army), 0) + (h - e.since) / (A.worn.turns * TURN_H));
    const mine = us && sideOf(w, us) === side;
    if (n !== us) {
      if (e.toldAt === undefined && e.worn >= A.worn.says) { e.toldAt = h; if (mine) tell(`worn:${k}`, 'HIGH', `${nm(n)} is worn out`, `It has lost the strength of ${Math.max(1, Math.round(e.lost))} brigades beside us. If the war goes on it will go home in ${turnsText(A.worn.leaves)}.`, capitalProvinceOf(n) ?? undefined); }
      else if (e.toldAt !== undefined && h - e.toldAt >= A.worn.leaves * TURN_H) { goesHome(pk, n, side); if (mine) tell(`gone:${k}`, 'HIGH', `${nm(n)} leaves the war`, 'It said that it would. Its brigades and squadrons go home.', capitalProvinceOf(n) ?? undefined); continue; }
    }
    next[k] = e;
  }
  // wars that are over: thanks, by what each did
  const over = new Map<string, [string, Effort][]>();
  for (const [k, e] of Object.entries(S().effort)) { const [pk, n] = k.split('>'); if (!D().wars[pk]) over.set(pk, [...(over.get(pk) ?? []), [n, e]]); }
  useAllies.setState({ effort: next });
  for (const [pk, list] of over) thank(pk, list);
}
const goesHome = (pk: string, n: string, side: 'attacker' | 'defender') => D().bendWar(pk, (w) => (side === 'attacker' ? { ...w, attackerAllies: w.attackerAllies.filter((x) => x !== n) } : { ...w, defenderAllies: w.defenderAllies.filter((x) => x !== n) }));
/** How much a helper did, as one number. */
const deed = (e: Effort) => e.lost + 0.25 * e.fought + 0.1 * e.sent;
function thank(pk: string, list: [string, Effort][]): void {
  const pay = D().peace[pk]?.schedule, [a, b] = pk.split('|'), most = Math.max(...list.map(([, e]) => deed(e))), us = me(); if (!(most > 0)) return;
  for (const owner of [a, b]) {
    const his = list.filter(([, e]) => e.owner === owner && deed(e) > 0); if (!his.length) continue;
    const sum = his.reduce((t, [, e]) => t + deed(e), 0), won = pay?.payee === owner, keeps = won && !!S().keep[pk];
    for (const [n, e] of his) {
      const part = deed(e) / most;
      moveTrust(n, owner, A.thanks.trust * part + (keeps ? A.thanks.kept / 2 : 0)); moveTrust(owner, n, A.thanks.trust * part);
      D().applyDelta(owner, n, A.thanks.regard * part); D().applyDelta(n, owner, keeps ? A.thanks.kept : A.thanks.regard * part);
    }
    if (won && !keeps) useAllies.setState((s) => ({ shares: { ...s.shares, [pk]: Object.fromEntries(his.map(([n, e]) => [n, (A.share * deed(e)) / sum])) } }));
    if (owner === us || his.some(([n]) => n === us)) tell(`thanks:${pk}:${now()}`, 'MEDIUM', owner === us ? `We thank ${his.map(([n]) => nm(n)).join(', ')}` : `${nm(owner)} thanks us`,
      [owner === us ? 'They fought beside us and kept none of the land.' : 'We fought beside it and kept none of the land.', won && !keeps ? `${Math.round(A.share * 100)}% of the war money goes to those who helped.` : '', keeps && owner === us ? 'We kept all of the war money. They will remember that.' : ''].filter(Boolean).join(' '));
  }
}
/** Keep the war money to ourselves, or share it. */
export const keepAll = (pk: string, yes: boolean): void => useAllies.setState((s) => { const keep = { ...s.keep }; if (yes) keep[pk] = true; else delete keep[pk]; return { keep }; });

/* ---- what he wants before he joins ------------------------------------------------------------------------------------------------------------------------- */

export interface Price { kind: 'money' | 'word'; amount?: number; says: string }
/** One thing a friend asks before it joins our war; nothing when it owes it to us, or loves us. */
export function priceOf(pk: string, friend: string, us = me()): Price | null {
  const w = D().wars[pk]; if (!w) return null;
  const o = callOdds(pk, friend, us); if (!o.join || (sideOf(w, us) === 'defender' && sworn(friend, us)) || o.score >= A.price.free + 40) return null;
  const amount = Math.round(((nationLedger(us)?.gdp ?? 0) * A.price.money) / 1e6) * 1e6;
  if (unit(friend, pk, 'price') < 0.5 && !useReputation.getState().pledges.some((p) => p.by === us && p.to === friend && p.kind === 'defend' && p.state === 'pending')) return { kind: 'word', says: 'wants our word that we will defend it for five years' };
  return amount >= 1e6 ? { kind: 'money', amount, says: `wants ${money(amount)} for its army first` } : null;
}
/** Pay what it asks and call it in. */
export function askIn(pk: string, friend: string): Answer {
  const o = callOdds(pk, friend), p = o.join ? priceOf(pk, friend) : null, us = me();
  if (p?.kind === 'money' && useSimStore.getState().treasury < p.amount!) return { ok: false, says: `It ${p.says}, more than we have` };
  const r = callAlly(pk, friend, 'join'); if (!r.ok) return { ok: false, says: r.reason ?? 'It will not come' };
  if (p?.kind === 'money') { spendTreasury(p.amount!, 'diplomacy'); aiReceive(friend, p.amount!); }
  if (p?.kind === 'word') promise('defend', friend, us);
  return { ok: true, says: `${nm(friend)} joins us` };
}

/* ---- the war sheet -------------------------------------------------------------------------------------------------------------------------------------------- */

export interface AllyRow { id: string; owner: boolean; sent: { brigades: number; squadrons: number; ships: number }; doing: string; lost: number; worn: number; says?: string; wish?: Wish }
/** Everyone on our side of a war, ourselves left out: what each has sent, does this week, and lost. */
export function alliesIn(pk: string, us = me()): AllyRow[] {
  const w = D().wars[pk], side = w && sideOf(w, us); if (!w || !side) return [];
  const owner = side === 'attacker' ? w.attacker : w.defender, foe = side === 'attacker' ? w.defender : w.attacker, onMap = new Set(mapSides(w)[side === 'attacker' ? 'attackers' : 'defenders']);
  return [owner, ...helpers(w, side)].filter((n) => n !== us).map((id) => {
    const sent = sentBy(id, [foe]), e = S().effort[key(pk, id)], units = U().units.filter((u) => u.nation === id && brigade(u)), wish = wishOf(id);
    const fight = activeBattles().find((b) => units.some((u) => u.location === b.pid || (u.order?.kind === 'MOVE' && u.order.path[u.order.path.length - 1] === b.pid))), going = units.filter((u) => u.order?.kind === 'MOVE' || u.order?.kind === 'LANDING').length;
    const total = sent.brigades + sent.squadrons + sent.ships;
    const doing = fight ? `Fights at ${place(fight.pid)}` : wish ? `It ${wishWords(wish)}` : !onMap.has(id) ? 'Too far away to send an army. It helps with what it has at home' : going ? `${going} ${going === 1 ? 'brigade is' : 'brigades are'} on the march` : sent.brigades ? 'Stands at the front' : sent.ships ? (sent.squadrons ? 'Its ships and aircraft are in the war' : 'Its ships are at sea against the enemy') : total ? 'Its aircraft are in the war' : 'Has sent nothing yet';
    return { id, owner: id === owner, sent, doing, lost: Math.round(e?.lost ?? 0), worn: e?.worn ?? 0, says: e?.toldAt === undefined ? undefined : `Worn out: it goes home in ${turnsText(Math.max(0, Math.ceil((e.toldAt + A.worn.leaves * TURN_H - now()) / TURN_H)))} if the war goes on`, wish };
  });
}

/** Once a turn. */
/** Once a turn, country by country, so the map can draw in between. */
export function* alliesSteps(h: number): Bits {
  const turn = Math.floor(h / TURN_H); if (turn === S().turn) return;
  useAllies.setState({ turn }); effortTurn(h); leavesTurn(h);
  for (const w of S().wishes) if (w.state === 'asked' || w.state === 'doing') work(w, h);
  const us = me();
  for (const w of Object.values(D().wars)) for (const [list, foe] of [[w.attackerAllies, w.defender], [w.defenderAllies, w.attacker]] as const) for (const n of list) if (n !== us) { bringAir(n, foe); yield; }
}
export const alliesWeek = (h: number): void => whole(alliesSteps(h));
