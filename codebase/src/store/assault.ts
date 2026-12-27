/**
 * A COMBINED ASSAULT (play test 3: brigades ordered one by one walked into a defended district alone, lost half their
 * strength in five days and fell back; nine months of war took nothing).
 *
 * assaultPlan(ids, target)  - what it would take: the staging district, how long, the odds in plain words.
 * launchAssault(ids, target) - every brigade sets out at once: those near enough stand in the province this turn, and the battle is fought
 *   when the turn ends; the others come up as they can. One the province has no room for yet waits for a place.
 * Groups are saved with the campaign (aetherion-assaults).
 */
import { create } from 'zustand';
import { turnWord, whenWord } from '@/lib/turnText';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { useUnitStore, controllerOf, hoursTo, mapEnemies, marchLeft, gunsQuiet, QUIET } from '@/store/unitStore';
import { useSimStore } from '@/store/simStore';
import { playerActor } from '@/store/diplomacyStore';
import { useWorldStore } from '@/store/worldStore';
import { holdInput } from '@/store/landWar';
import { knownAt, strengthSays } from '@/store/sight';
import { captureDays } from '@/sim/hold';
import { fightOut } from '@/sim/skirmish';
import { effectOf } from '@/sim/terrain';
import { AMPHIBIOUS } from '@/config/naval';
import { domainOfType, unitName, isActive, domainWeight, fightPower, type Unit } from '@/sim/units';
import { forcesOf } from '@/sim/military';
import { ROLES } from '@/config/combat';

export const ASSAULT = {
  /** Days past the slowest brigade's arrival at the staging district that the rest will wait. */
  patienceDays: 3,
  /** The share of the enemy's brigades next door that will have joined the defence by the time we go in. */
  reserveShare: 0.7,
  /** Our power over theirs, by verdict. */
  strong: 2.2,
  fair: 1.3,
  thin: 0.8,
};

export const ODDS = { strong: 'Good odds', fair: 'Even odds', thin: 'Poor odds', hopeless: 'Hopeless' } as const;

export type Verdict = 'strong' | 'fair' | 'thin' | 'hopeless';
const verdictOf = (ratio: number): Verdict => (ratio >= ASSAULT.strong ? 'strong' : ratio >= ASSAULT.fair ? 'fair' : ratio >= ASSAULT.thin ? 'thin' : 'hopeless');
/** "Even odds", or a range where some of them may hide: "Poor to good odds". */
export function oddsWords(p: Pick<AssaultPlan, 'verdict' | 'best' | 'worst'>): string {
  if (p.best === p.worst) return ODDS[p.verdict];
  const lo = p.worst === 'hopeless' ? 'Hopeless' : ODDS[p.worst].replace(' odds', ''), hi = ODDS[p.best].toLowerCase();
  return `${lo} to ${hi}`;
}

const likely = new Map<number, [number, number]>();
export const LOSS = { breaks: 0.6 };
/** What a fight at this ratio costs each side, as shares of what it brings: played forward by the war's own daily rules (sim/skirmish) until one side breaks, which in the field is
 *  well before the last man (LOSS.breaks: measured in real battles, scripts/check/warMapChecks "likely losses"). */
export function likelyLosses(ratio: number): [number, number] {
  const key = Math.round(Math.log(Math.min(12, Math.max(0.1, ratio))) * 10);
  let got = likely.get(key);
  if (!got) {
    const r = Math.exp(key / 10), A = ROLES.INFANTRY!, power = A.attack / A.defence / r;
    const out = fightOut({ attackers: [0, 1, 2, 3].map((i) => ({ id: `a${i}`, type: 'INFANTRY' as const, power: 1 })), defenders: [0, 1, 2, 3].map((i) => ({ id: `d${i}`, type: 'INFANTRY' as const, power })), terrain: 'OPEN', maxDays: 60 });
    const end = out.curve.find((c) => Math.min(c.attacker, c.defender) <= LOSS.breaks) ?? out.curve.at(-1) ?? { attacker: 1, defender: 1 };
    likely.set(key, (got = [1 - end.attacker, 1 - end.defender]));
  }
  return got;
}
const share = (x: number) => `${Math.max(5, Math.round((x * 100) / 5) * 5)}%`;
/** "Even odds. We may lose about 20% of what we send, they about 35%." */
export function lossWords(p: Pick<AssaultPlan, 'verdict' | 'best' | 'worst' | 'ratio' | 'theirs'>): string {
  if (p.theirs <= 0.2) return `${oddsWords(p)}. Hardly anybody stands there.`;
  const [us, them] = likelyLosses(p.ratio);
  return `${oddsWords(p)}. We may lose about ${share(us)} of what we send, they about ${share(them)}.`;
}

export interface AssaultPlan {
  ok: boolean; reason?: string;
  staging?: number; target: number; brigades: number;
  /** Days before the last of them is there, once this turn's way is made (0: all of them go in now). */
  etaDays?: number;
  /** How many of them go in this turn. */
  now?: number;
  ours: number; theirs: number; ratio: number;
  /** About how many days the district takes once the assault goes in (hold model, with this many brigades). */
  daysToTake: number;
  verdict: Verdict;
  /** The odds if none of them hide there, and if as many do as an army of that size may keep out of our sight. The same when all is in view. */
  best: Verdict; worst: Verdict;
  /** What we know stands there, in words: "at least 2 brigades". */
  facing: string;
  says: string;
}
export interface AssaultGroup { id: string; units: { id: string; departAt: number }[]; staging: number; target: number; from: number; arriveAt: number; sent: string[] }
interface State { list: AssaultGroup[]; seq: number }
export const useAssaults = create<State>()(persist(() => ({ list: [], seq: 0 } as State), { name: 'aetherion-assaults', version: 1, storage: deferredStorage() as never }));
export const resetAssaults = () => useAssaults.setState({ list: [], seq: 0 });

/** A brigade's worth at the front: the same figure the battle model uses (its share of its nation's land power), times what its role does. */
const perCache = new Map<string, number>();
let perDay = -1;
export function worth(u: Unit, key: 'attack' | 'defence'): number {
  const day = Math.floor(useSimStore.getState().gameHours / 24);
  if (day !== perDay) { perDay = day; perCache.clear(); }
  let p = perCache.get(u.nation);
  if (p === undefined) { const w = domainWeight(useUnitStore.getState().units, u.nation, 'land'); p = w > 0 ? forcesOf(u.nation).land / w : 0; perCache.set(u.nation, p); }
  const role = (ROLES as Record<string, { attack: number; defence: number; support?: boolean }>)[u.type];
  const r = role ? (key === 'defence' ? role.defence + (role.support ? 0.5 * role.attack : 0) : role.attack) : 0.8;
  return fightPower(u, p, 1) * r;
}

/** What one brigade of theirs is worth in defence, on average. */
function meanWorth(nation: string): number {
  let sum = 0, n = 0; for (const u of useUnitStore.getState().units) if (u.nation === nation && u.strength > 0 && domainOfType(u.type) === 'land') { sum += worth(u, 'defence'); n++; }
  return n ? sum / n : 0;
}

function choose(ids: string[]) {
  const me = playerActor();
  return useUnitStore.getState().units.filter((u) => ids.includes(u.id) && u.nation === me && domainOfType(u.type) === 'land' && isActive(u));
}

/** What an assault on `target` by these brigades would be. */
export function assaultPlan(ids: string[], target: number, /** They come over the water or out of the sky: no road is asked for, and a beach costs them. */ over?: 'sea' | 'air'): AssaultPlan {
  const me = playerActor() ?? '';
  const bad = (reason: string): AssaultPlan => ({ ok: false, reason, target, brigades: 0, ours: 0, theirs: 0, ratio: 0, daysToTake: 0, verdict: 'hopeless', best: 'hopeless', worst: 'hopeless', facing: '', says: reason });
  const mine = choose(ids);
  if (!mine.length) return bad('No brigade of ours can march');
  const p = useWorldStore.getState().provinces.get(target);
  if (!p || p.isSea) return bad('Not land');
  if (!mapEnemies(controllerOf(target), me)) return bad('That province is not held by an enemy at war with us');
  if (gunsQuiet(controllerOf(target), me)) return bad(QUIET);
  const st = useUnitStore.getState();
  // only what we know of: brigades out of our sight are guessed at from the size of their army, never read off (store/sight)
  const known = knownAt(target, me), defenders = known.seen, reserves = known.near;
  const terrain = effectOf(target, 'defence') || 1;
  // what can be rushed in: enemy brigades in the neighbouring districts arrive within days (play test: 8 brigades met 6, then 10)
  const garrison = holdInput(target, mine.length, false);
  const days = captureDays(garrison);
  const ours = mine.reduce((a, u) => a + worth(u, 'attack'), 0) * (over === 'sea' && defenders.length ? 1 - AMPHIBIOUS.assaultPenalty : 1);
  const foe = controllerOf(target), one = known.hidden > 0 ? meanWorth(foe) : 0;
  const facing = (hidden: number) => (defenders.reduce((a, u) => a + worth(u, 'defence'), 0) + ASSAULT.reserveShare * (reserves.reduce((a, u) => a + worth(u, 'defence'), 0) + hidden * one)) * terrain + 0.35 * Math.min(1, days / 20);
  const theirs = facing(known.hidden), odds = (t: number) => ours / Math.max(0.2, t), ratio = odds(theirs);
  // staging: the last district of ours before the enemy's, along the slowest brigade's route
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
  const verdict = verdictOf(ratio), best = verdictOf(odds(facing(0))), worst = verdictOf(odds(facing(known.hidden * 2)));
  const march = eta > 0 ? ` ${atOnce ? `${atOnce} of them go in now, the rest` : mine.length > 1 ? 'They' : 'It'} ${atOnce || mine.length > 1 ? 'arrive' : 'arrives'} ${whenWord(eta)}, and more of theirs may come in that time.` : known.hidden > 0 ? ' We do not see all they have near it.' : '';
  const says = verdict === 'strong' ? `${mine.length === 1 ? 'One brigade' : `${mine.length} brigades`} should take it in about ${turnWord(days)} of fighting and holding.${march}`
    : verdict === 'fair' ? `An even fight: expect losses. More brigades, or artillery, would help.${march}`
      : verdict === 'thin' ? 'Too few: they will be thrown back. Bring more or soften it up with strikes first.' : 'These would be destroyed.';
  return { ok: true, staging, target, brigades: mine.length, etaDays: eta, now: over ? mine.length : atOnce, ours, theirs, ratio, daysToTake: days, verdict, best, worst, facing: strengthSays(target, me) + (reserves.length ? `, ${reserves.length} more next door who will come` : ''), says };
}

/** Every brigade sets out now, on our turn: what is near stands before the enemy at once and fights when the turn ends. */
export function launchAssault(ids: string[], target: number): { ok: boolean; reason?: string; plan?: AssaultPlan; /** Those who could not go, in words. */ stayed?: string } {
  const plan = assaultPlan(ids, target);
  if (!plan.ok) return { ok: false, reason: plan.reason, plan };
  const mine = choose(ids);
  const now = useSimStore.getState().gameHours, go = mine.filter((u) => u.location !== target);
  if (!go.length) return { ok: false, reason: 'They stand there already. They fight when the turn ends', plan };
  const s = useAssaults.getState();
  const list = s.list.filter((g) => g.target !== target);
  useAssaults.setState({ list: [...list, { id: `as${s.seq}`, units: go.map((u) => ({ id: u.id, departAt: now })), staging: plan.staging ?? -1, target, from: now, arriveAt: now + (plan.etaDays ?? 0) * 24, sent: [] }], seq: s.seq + 1 });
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
      const r = live && live.strength > 0 && !live.order ? st.move(u.id, g.target) : null;
      if (r && !r.ok && /^(Full|No room)/.test(r.reason ?? '')) continue;
      if (r && !r.ok) why ??= r.reason;
      sent.push(u.id);
    }
    if (sent.length < g.units.length) keep.push({ ...g, sent });
  }
  useAssaults.setState({ list: keep });
  return why;
}
