/**
 * A COMBINED ASSAULT (play test 3: brigades ordered one by one walked into a defended district alone, lost half their
 * strength in five days and fell back; nine months of war took nothing).
 *
 * assaultPlan(ids, target)  - what it would take: the way there, how long, and the odds, which are the battle itself played forward (store/zoneFight).
 * launchAssault(ids, target) - every brigade sets out at once: those near enough stand in the province this turn, and the battle is fought
 *   when the turn ends; the others come up as they can. One the province has no room for yet waits for a place.
 * Groups are saved with the campaign (aetherion-assaults).
 */
import { stancesAhead } from '@/store/aiDoctrine';
import { cutsOut } from '@/store/aiCampaign';
import { roll } from '@/sim/luck';
import { breakoutOdds } from '@/sim/siege';
import { OFFENSIVE } from '@/config/combat';
import { create } from 'zustand';
import { turnWord, whenWord } from '@/lib/turnText';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { fordAhead, useUnitStore, controllerOf, hoursTo, mapEnemies, marchLeft, gunsQuiet, QUIET } from '@/store/unitStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { playerActor } from '@/store/diplomacyStore';
import { useWorldStore } from '@/store/worldStore';
import { daysToHold, fortOn, holdInput } from '@/store/landWar';
import { knownAt, seenAgo } from '@/store/sight';
import { aimOf, mainZone, settleOnZones, standsOn } from '@/store/zonePlace';
import { battlefield, playOut, type Around, type Battlefield, type Field, type PlayedOut, type Reckoned } from '@/store/zoneFight';
import { ringCloses, siegeAt } from '@/store/siegeWar';
import { commandSteadies } from '@/sim/commandChannel';
import { ZONE_WAR } from '@/config/zoneWar';
import { MORALE, ZONE_CAP } from '@/config/combatDictionary';
import { capOn } from '@/store/baseRoom';
import { genQuality } from '@/config/military';
import { fireFactor } from '@/sim/competence';
import { digIn, fatigueNow, stoodDays, tiredness } from '@/sim/hold';
import { neighbours } from '@/sim/graph';
import { supplyFactor } from '@/sim/supply';
import { gearOf, landWorth } from '@/sim/worth';
import { zoneProvince } from '@/sim/zones';
import { domainOfType, unitName, isActive, type Unit } from '@/sim/units';
import { ROLES, SUPPLY, TERRAIN_COMBAT } from '@/config/combat';

/** The words of the odds, by the share of the battles we win when the fight is played forward. */
export const ODDS = { strong: 'Good chance', fair: 'Even chance', thin: 'Poor chance', hopeless: 'Hardly any chance' } as const;
export const CHANCE = { strong: 0.65, fair: 0.4, thin: 0.12, sure: 0.97 };
export type Verdict = 'strong' | 'fair' | 'thin' | 'hopeless';
export const verdictOf = (win: number): Verdict => (win >= CHANCE.strong ? 'strong' : win >= CHANCE.fair ? 'fair' : win >= CHANCE.thin ? 'thin' : 'hopeless');
/** "Good chance: about 7 in 10". */
export function chanceWords(win: number): string {
  if (win >= CHANCE.sure) return 'Nearly certain'; if (win <= 1 - CHANCE.sure) return 'No chance';
  const n = Math.min(9, Math.max(1, Math.round(win * 10)));
  return `${ODDS[verdictOf(win)]}: about ${n} in 10`;
}
export const oddsWords = (p: Pick<AssaultPlan, 'win' | 'empty'> & { sure?: boolean }): string => (p.empty ? (p.sure === false ? 'Nobody we can see defends it' : 'Nobody defends it') : chanceWords(p.win));
const PARTS: [number, string][] = [[0.02, 'hardly any'], [0.05, '1 in 20'], [0.1, '1 in 10'], [0.143, '1 in 7'], [0.2, '1 in 5'], [0.25, '1 in 4'], [0.333, '1 in 3'], [0.4, '2 in 5'], [0.5, 'half'], [0.6, '3 in 5'], [0.667, '2 in 3'], [0.75, '3 in 4'], [0.88, 'most'], [1, 'all']];
/** A share in words people use: "1 in 5". */
export const partWords = (x: number): string => PARTS.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a))[1];
/** "1 in 5", or "1 in 10 to 1 in 3" where luck makes that much of a difference. */
export const lossRange = (l: { lo: number; hi: number }): string => { const a = partWords(l.lo), b = partWords(l.hi); return a === b ? a : `${a} to ${b}`; };
/** "Good chance: about 7 in 10. Likely loss: 1 in 5 of our strength, half of theirs." */
export function lossWords(p: Pick<AssaultPlan, 'win' | 'empty' | 'us' | 'them'> & { sure?: boolean }): string {
  return p.empty ? `${oddsWords(p)}: we walk in.` : `${oddsWords(p)}. Likely loss: ${partWords(p.us.mean)} of our strength, ${partWords(p.them.mean)} of theirs.`;
}

export interface AssaultPlan {
  ok: boolean; reason?: string;
  staging?: number; target: number;
  /** The zone it is for: the main zone of the province unless another was asked for. */
  zone: number;
  brigades: number;
  /** Whom it is against. */
  foe?: string;
  /** Days before the last of them is there, once this turn's way is made (0: all of them go in now). */
  etaDays?: number;
  /** How many of them go in this turn. */
  now?: number;
  /** The share of the battles we win, played forward by the war's own rules (store/zoneFight), and what each side loses of what it brings. */
  win: number; us: Loss; them: Loss;
  /** Nobody of theirs is seen on the zone. */
  empty: boolean;
  /** Days from the attack to the province being ours: 0 for a zone that is not the main one. */
  daysToTake: number;
  verdict: Verdict;
  /** The chance if as many more stand there as may: the same as `win` where we see everything. */
  worst: number;
  /** All of the zone is in our view; else when we last saw it, in turns (null: never). */
  sure: boolean; lastSeen: number | null;
  /** What we know stands there, in words. */
  facing: string;
  forUs: string[]; against: string[];
  says: string;
}
type Loss = PlayedOut['us'];
const NONE: Loss = { mean: 0, lo: 0, hi: 0 };
export interface AssaultGroup { id: string; units: { id: string; departAt: number }[]; staging: number; target: number; zone?: number; from: number; arriveAt: number; sent: string[] }
interface State { list: AssaultGroup[]; seq: number }
export const useAssaults = create<State>()(persist(() => ({ list: [], seq: 0 } as State), { name: 'aetherion-assaults', version: 1, storage: deferredStorage() as never }));
export const resetAssaults = () => useAssaults.setState({ list: [], seq: 0 });

/** What a brigade brings to an attack or a defence: what it is worth, times what its kind does. */
export function worth(u: Unit, key: 'attack' | 'defence'): number {
  const role = (ROLES as Record<string, { attack: number; defence: number; support?: boolean }>)[u.type];
  return landWorth(u) * supplyFactor(u.supply ?? 1, u.cutDays ?? 0) * (role ? (key === 'defence' ? role.defence + (role.support ? 0.5 * role.attack : 0) : role.attack) : 0.8);
}

const mean = (l: readonly number[]): number => l.reduce((n, x) => n + x, 0) / Math.max(1, l.length);
/** The day's view of the war, kept while nothing moves, no ground changes hands, nobody lays mines and no war or ceasefire begins. */
let field: { units: unknown; at: number; of: readonly unknown[]; b: Battlefield; plans: Map<string, AssaultPlan> } | null = null;
function today(): NonNullable<typeof field> {
  const { units, control, mines } = useUnitStore.getState(), { wars, peace } = useDiplomacyStore.getState(), at = useSimStore.getState().gameHours, of = [control, mines, wars, peace];
  if (!field || field.units !== units || field.at !== at || field.of.some((x, i) => x !== of[i])) field = { units, at, of, b: battlefield(units, at), plans: new Map() };
  return field;
}
/** What is for us and what is against us, from the first day of the fight, in words. */
function reasons(b: Battlefield, f: Field, mine: readonly Unit[], theirs: readonly Unit[], r: Reckoned, shut = false): { forUs: string[]; against: string[] } {
  const up: [number, string][] = [], down: [number, string][] = [], put = (ratio: number, good: string, bad: string, least = 1.08) => { if (ratio >= least) { if (good) up.push([ratio, good]); } else if (ratio <= 1 / least && bad) down.push([1 / ratio, bad]); };
  const mean = (l: readonly Unit[], g: (u: Unit) => number) => l.reduce((n, u) => n + g(u), 0) / Math.max(1, l.length), h = useSimStore.getState().gameHours;
  const men = (l: readonly Unit[]) => l.reduce((n, u) => n + u.strength, 0), n = men(mine) / Math.max(0.01, men(theirs));
  put(n, n >= 1.8 ? 'We are far more' : 'We are more', 'They are more', 1.15);
  put(mean(mine, (u) => genQuality(gearOf(u))) / mean(theirs, (u) => genQuality(gearOf(u))), 'Better equipment', 'Their equipment is better');
  put(fireFactor(r.compA) / fireFactor(r.compD), 'Better trained', 'They are better trained', 1.04);
  put(mean(mine, (u) => supplyFactor(u.supply ?? 1, u.cutDays ?? 0)) / Math.max(0.05, mean(theirs, (u) => supplyFactor(u.supply ?? 1, u.cutDays ?? 0))), shut ? '' : 'They are short of supplies', 'We are short of supplies');
  put(mean(mine, (u) => tiredness(fatigueNow(u, h))) / mean(theirs, (u) => tiredness(fatigueNow(u, h))), 'They are tired', 'Our troops are tired');
  put(r.mixA / r.mixD, 'Tanks, guns and infantry work together', 'Too much of one kind of unit');
  put(r.airA / r.airD, 'Our aircraft hold the sky', 'Their aircraft hold the sky', 1.03);
  put(r.flank, 'We come from several sides', '', 1.05);
  const ground = f.ground.offence / (TERRAIN_COMBAT[f.cls].defence * f.ground.defence), where = { OPEN: 'The ground helps whoever defends', DESERT: 'Open desert, no cover for us', JUNGLE: 'Thick forest hides them', URBAN: 'They fight from the streets of the town', MOUNTAIN: 'They hold the heights' }[f.cls];
  put(ground, 'Easy ground to attack over', where, 1.1);
  if (f.fort > 0.5) down.push([1 + 0.2 * f.fort, 'Bunkers and fortifications']);
  if (f.mines > 0) down.push([1 + 0.1 * f.mines, 'Minefields']);
  if (f.supportA.length) up.push([1.1 + 0.02 * f.supportA.length, f.supportA.length === 1 ? 'Our guns fire with us' : `${f.supportA.length} units of our guns fire with us`]);
  if (f.supportD.length) down.push([1.1 + 0.02 * f.supportD.length, 'Their guns fire from behind']);
  const dug = mean(theirs, (u) => digIn(stoodDays(u, h), u.posture, 0)); if (dug > 0.12) down.push([1 + dug, 'They have dug in']);
  if (shut) up.push([1.9, 'We surround the town']);
  if (f.ashore < 1) down.push([1 / f.ashore, 'We come ashore under fire']);
  if (mine.filter((u) => u.location !== f.pid && neighbours(u.location).includes(f.pid) && fordAhead(u, u.location, f.pid)).length * 2 > mine.length) down.push([1.4, 'We cross a river with no bridge']);
  if (f.snow < 0.97) down.push([1 / f.snow, 'Deep snow']);
  if (r.bad) down.push([1.02, 'Bad weather']);
  void b;
  const top = (l: [number, string][]) => l.sort((x, y) => y[0] - x[0]).slice(0, 3).map((x) => x[1]);
  return { forUs: top(up), against: top(down) };
}

function choose(ids: string[]) {
  const me = playerActor();
  return useUnitStore.getState().units.filter((u) => ids.includes(u.id) && u.nation === me && domainOfType(u.type) === 'land' && isActive(u));
}

/** What an attack by these brigades would be: on one zone, the main one unless another is asked for. `runs`: how many battles are played for the odds. */
export function assaultPlan(ids: string[], target: number, /** They come over the water or out of the sky: no road is asked for, and a beach costs them. */ over?: 'sea' | 'air', at?: number, runs: number = ZONE_WAR.quick): AssaultPlan {
  const me = playerActor() ?? '', zone = at !== undefined && zoneProvince(at) === target ? at : mainZone(target);
  const bad = (reason: string): AssaultPlan => ({ ok: false, reason, target, zone, brigades: 0, win: 0, us: NONE, them: NONE, empty: false, daysToTake: 0, verdict: 'hopeless', worst: 0, sure: true, lastSeen: null, facing: '', forUs: [], against: [], says: reason });
  const day = today(), key = `${[...ids].sort().join()}|${zone}|${over ?? ''}|${runs}`, had = day.plans.get(key); if (had) return had;
  const made = plan(); day.plans.set(key, made); return made;
  function plan(): AssaultPlan {
    const mine = choose(ids);
    if (!mine.length) return bad('No brigade of ours can march');
    const p = useWorldStore.getState().provinces.get(target);
    if (!p || p.isSea) return bad('Not land');
    const st = useUnitStore.getState(), known = knownAt(target, me), there = known.seen.filter((u) => standsOn(u, zone));
    const holder = controllerOf(target), foe = there[0]?.nation ?? holder;
    if (!mapEnemies(holder, me) && !there.length) return bad('Nobody we are at war with holds it');
    if (gunsQuiet(foe, me)) return bad(QUIET);
    // the way there, for each of them
    let staging = -1, eta = 0, atOnce = 0;
    for (const u of over ? [] : mine) {
      if (u.location === target) { atOnce++; if (staging < 0) staging = target; continue; }
      const r = st.routeTo(u.id, target).route;
      if (!r) return bad(`${unitName(u)} has no way there`);
      const path = r.path as number[];
      let s = path[0];
      for (const q of path) { if (q === target) break; if (controllerOf(q) === me) s = q; else break; }
      if (staging < 0) staging = s;
      const late = Math.max(0, hoursTo(u, path) - marchLeft(u)) / 24;
      if (late <= 0) atOnce++;
      eta = Math.max(eta, late);
    }
    // who goes in: those named, and whoever of ours is at it already; the guns fire from behind
    const line = [...mine, ...st.units.filter((u) => u.nation === me && u.location === target && aimOf(u) === zone && !ids.includes(u.id))].filter((u) => ROLES[u.type]?.holds), guns = mine.filter((u) => ROLES[u.type]?.support);
    if (!line.length) return bad('Guns do not take ground alone: send brigades with them');
    const main = zone === mainZone(target), take = main ? daysToHold(holdInput(target, Math.min(ZONE_WAR.moveIn, line.length), false)) : 0;
    const march = eta > 0 ? ` ${atOnce ? `${atOnce} of them go in now, the rest` : mine.length > 1 ? 'They' : 'It'} ${atOnce || mine.length > 1 ? 'arrive' : 'arrives'} ${whenWord(eta)}.` : '';
    const sure = known.sure, lastSeen = sure ? 0 : seenAgo(target), dark = sure ? '' : ` ${lastSeen === null ? 'We have never looked at it' : `Last seen ${lastSeen <= 1 ? 'last turn' : `${lastSeen} turns ago`}`}: there may be more.`;
    const base = { ok: true as const, foe, staging, target, zone, brigades: mine.length, etaDays: eta, now: over ? mine.length : atOnce, sure, lastSeen, facing: there.length ? `${sure ? '' : 'at least '}${there.length} ${there.length === 1 ? 'brigade' : 'brigades'}` : sure ? 'nobody' : 'nobody we can see' };
    if (!there.length) return { ...base, win: 1, us: NONE, them: NONE, empty: true, daysToTake: take, verdict: 'strong', worst: sure ? 1 : 0.5, forUs: sure ? ['Nobody defends it'] : [], against: sure ? [] : ['We do not see all of it'], says: `${main ? `The province is ours in about ${turnWord(take)}.` : 'We walk in.'}${march}${dark}` };
    const ground = new Set(over ? line.map((u) => u.id) : []), fieldAt = (city: boolean): Field => {
      const x = day.b.fieldOf(target, zone, line, there, fortOn(target, zone), { landed: ground, dropped: over === 'air' ? ground : undefined, city }), firing = new Set(x.supportA.map((s) => s.id));
      for (const g of guns) if (!firing.has(g.id)) x.supportA.push(day.b.fighter(g)); return x;
    };
    let f = fieldAt(siegeAt(target)?.zone === zone && !siegeAt(target)?.road);
    const nowhere = !neighbours(target).some((q) => controllerOf(q) === foe && !useWorldStore.getState().provinces.get(q)?.isSea);
    const into = new Set(mine.map((u) => u.id)), came = st.units.map((u) => (into.has(u.id) && u.location !== target ? { ...u, location: target, order: undefined, zone: undefined, aim: zone } : u));
    // how it will be once we are there: the stance their staff takes, and whether we stand on every road into the town
    const placed = settleOnZones(came, capOn, new Set([target]), (n) => n === me || n === foe) ?? came, stances = stancesAhead(placed, there, line, day.at, me);
    const shut = !siegeAt(target) && ringCloses(target, placed), inIt = shut ? there.map((u) => ({ ...u, supply: SUPPLY.partialFloor, morale: Math.max(0, day.b.heart(u) - MORALE.loss.encircled * (1 - commandSteadies(u.id))), moraleAt: day.at })) : there;
    const whole = f; if (shut) f = fieldAt(true);
    const stuck = nowhere || shut || (siegeAt(target)?.zone === zone && !siegeAt(target)!.road);
    // once a turn the staff of a surrounded garrison looks whether it can cut its way out; beaten brigades leave the ring, and it may open
    const posts = new Map(placed.map((u) => [u.id, u.zone ?? -1])), power = (l: readonly Unit[]) => l.reduce((n, u) => n + day.b.fighter(u, true).power, 0), rings = new Map<string, boolean>(), ours = new Set(line.map((u) => u.id));
    const ring: Around['ring'] = !shut ? undefined : {
      open: whole, supply: mean(there.map((u) => u.supply ?? 1)),
      closed: (A) => { const k = A.map((u) => u.id).join(); let v = rings.get(k); if (v === undefined) { const left = new Set(A.map((u) => u.id)); rings.set(k, (v = ringCloses(target, placed.filter((u) => !ours.has(u.id) || left.has(u.id))))); } return v; },
      resolves: (A, D, t) => foe !== me && Math.floor((t + 24) / 24) % OFFENSIVE.everyDays === 2 && cutsOut(D, A, new Set(A.map((u) => posts.get(u.id))).size),
      away: (A, D, seed) => !nowhere && roll(seed) < breakoutOdds(power(D), power(A), new Set(A.map((u) => posts.get(u.id))).size),
    }, around: Around = { stuck, staff: stances, ring };
    const out = playOut(day.b, f, line, inIt, day.at, runs, around);
    // where we do not see all of it, the zone may hold as many as fit
    const more = sure ? 0 : Math.max(0, Math.min(ZONE_CAP - there.length, Math.ceil(known.hidden)));
    const worst = more ? playOut(day.b, f, line, [...inIt, ...Array.from({ length: more }, (_, i) => ({ ...inIt[0], id: `?${i}`, strength: 1 }))], day.at, ZONE_WAR.quick, around).win : out.win;
    return { ...base, win: out.win, us: out.us, them: out.them, empty: false, daysToTake: out.days, verdict: verdictOf(out.win), worst, ...reasons(day.b, f, line, inIt, out.first, shut), says: `${main ? 'Win it and the province is ours.' : 'Win it and the zone is ours; the province stays theirs.'} The fight lasts about ${turnWord(Math.max(1, out.days))}.${march}${dark}` };
  }
}

/** Every brigade sets out now, on our turn: what is near stands before the enemy at once and fights when the turn ends. */
export function launchAssault(ids: string[], target: number, at?: number): { ok: boolean; reason?: string; plan?: AssaultPlan; /** Those who could not go, in words. */ stayed?: string } {
  const plan = assaultPlan(ids, target, undefined, at), zone = plan.zone;
  if (!plan.ok) return { ok: false, reason: plan.reason, plan };
  const mine = choose(ids);
  const now = useSimStore.getState().gameHours, go = mine.filter((u) => u.location !== target);
  // those in the province already only need the word
  const beside = mine.filter((u) => u.location === target).map((u) => useUnitStore.getState().placeOnZone(u.id, zone));
  if (!go.length) return beside.some((r) => r.ok) ? { ok: true, plan } : { ok: false, reason: beside[0]?.reason ?? 'No brigade could be ordered', plan };
  const s = useAssaults.getState();
  const list = s.list.filter((g) => g.target !== target || (g.zone ?? zone) !== zone);
  useAssaults.setState({ list: [...list, { zone, id: `as${s.seq}`, units: go.map((u) => ({ id: u.id, departAt: now })), staging: plan.staging ?? -1, target, from: now, arriveAt: now + (plan.etaDays ?? 0) * 24, sent: [] }], seq: s.seq + 1 });
  const why = tickAssaults(now);
  const out = useUnitStore.getState().units.filter((u) => go.some((g) => g.id === u.id) && (u.location === target || (u.order?.kind === 'MOVE' && u.order.path[u.order.path.length - 1] === target)));
  // nobody could set out, and nobody waits for a place: say why instead of calling it an attack
  if (!out.length && !useAssaults.getState().list.some((g) => g.target === target)) { useAssaults.setState(s, true); return { ok: false, reason: why ?? 'No brigade could be ordered', plan }; } // as if it had never been asked
  const left = go.length - out.length;
  return { ok: true, plan, stayed: left > 0 ? `${left === 1 ? 'One stays' : `${left} stay`} behind: ${(why ?? 'there is no room for them yet').replace(/^./, (c) => c.toLowerCase())}.` : undefined };
}

/** Daily: send each brigade that waits for a place. Returns why one could not go. */
export function tickAssaults(now: number): string | undefined {
  const s = useAssaults.getState(); let why: string | undefined;
  if (!s.list.length) return why;
  const me = playerActor() ?? '';
  const st = useUnitStore.getState();
  const keep: AssaultGroup[] = [];
  for (const g of s.list) {
    if (!mapEnemies(controllerOf(g.target), me) || gunsQuiet(controllerOf(g.target), me)) continue;
    const sent = [...g.sent];
    for (const u of g.units) {
      if (sent.includes(u.id) || now < u.departAt) continue;
      const live = st.units.find((x) => x.id === u.id);
      // a full province makes the brigade wait its turn: reinforcements go in as room opens up
      const r = live && live.strength > 0 && !live.order ? st.move(u.id, g.target, g.zone) : null;
      if (r && !r.ok && /^(Full|No room)/.test(r.reason ?? '')) continue;
      if (r && !r.ok) why ??= r.reason;
      sent.push(u.id);
    }
    if (sent.length < g.units.length) keep.push({ ...g, sent });
  }
  useAssaults.setState({ list: keep });
  return why;
}
