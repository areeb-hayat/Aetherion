/**
 * Politics at home (docs/SPEC_SHIP.md 10), for the country we play. Support fades by itself; it is earned by giving people what they ask for. Groups come with named
 * wishes read off the real state of the country. A wish can be met, promised (it then falls due) or left lying. Losing a vote, or the struggle at the top where nobody
 * votes, does not end the game: we govern on under somebody else's programme, with fewer choices, until it runs out.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { GROUPS, GROUP_IDS, HOME, type GroupId } from '@/config/home';
import type { TopicId } from '@/config/hud';
import { DIALS, type PolicyId } from '@/config/policy';
import { POPS } from '@/config/pops';
import { gameDate } from '@/lib/format';
import { dilemmas } from '@/store/dilemmas';
import { turnsText } from '@/lib/turnText';
import { ORES } from '@/config/ores';
import { deskRoom, setHomePolitics, type Fall } from '@/sim/homeChannel';
import { governmentFor } from '@/sim/economy';
import { unit } from '@/sim/people';
import { cloutMilitancy } from '@/sim/pops';
import { popsFor, resetPops } from '@/sim/popsView';
import { electionResult, familyOf, legitimacyOf } from '@/sim/regime';
import { useBuildingStore } from '@/store/buildings';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { holderOf } from '@/store/peopleStore';
import { usePolicyStore } from '@/store/policyStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { fallAtTop, useRegimeStore } from '@/store/regimeStore';
import { useResearchStore } from '@/store/research';
import { useSimStore } from '@/store/simStore';
import { deals, stockView } from '@/store/stockpiles';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import type { Severity } from '@/types';

const WEEK = 168;
export type WantId = keyof typeof WANTS;
export interface Wish { id: string; group: GroupId; want: WantId; at: number; until: number; from: number; need: number; other?: string; promised?: true }
export interface Programme { party: string; came: Fall; since: number; until: number; dials: PolicyId[] }
export interface Deed { at: number; says: string; points: number }
interface State {
  credit: number; mood: Partial<Record<GroupId, number>>; wishes: Wish[]; asked: Record<string, number>; past: Deed[];
  programme: Programme | null; struggleAt: number | null; week: number; lastWish: number; seq: number;
}
const fresh = (): State => ({ credit: 0, mood: {}, wishes: [], asked: {}, past: [], programme: null, struggleAt: null, week: -1, lastWish: -99, seq: 0 });
export const useHome = create<State>()(persist(fresh, { name: 'aetherion-home', version: 1, storage: deferredStorage<State>() }));
export const resetHome = (): void => { useHome.setState(fresh(), true); };

const S = () => useHome.getState(), now = () => useSimStore.getState().gameHours, nm = (id?: string) => useWorldStore.getState().nations.get(id ?? '')?.name ?? 'the enemy';
const dial = (n: string, d: PolicyId) => usePolicyStore.getState().levelsOf(n)[d];
/** Buildings of these kinds begun since `at`: work the people can see starting. */
const begun = (n: string, at: number, codes: readonly string[]): number => { let k = 0; for (const list of Object.values(useBuildingStore.getState().sites)) for (const s of list) if (s.nation === n && !s.seed && s.since >= at && codes.includes(s.code)) k++; return k; };
const rebels = (n: string): number => { const w = useWorldStore.getState().provinces; let k = 0; for (const p of Object.keys(usePoliticsStore.getState().breakaways)) if (w.get(Number(p))?.nationId === n) k++; return k; };
const taken = (n: string): number => { const w = useWorldStore.getState().provinces; let k = 0; for (const [p, by] of Object.entries(useUnitStore.getState().control)) if (by !== n && w.get(Number(p))?.nationId === n) k++; return k; };
const army = (n: string): number => useUnitStore.getState().units.reduce((k, u) => k + Number(u.nation === n && u.strength > 0), 0);
const foes = (n: string, turns: number): string[] => Object.values(useDiplomacyStore.getState().wars).filter((x) => (x.attacker === n || x.defender === n) && now() - x.since >= turns * WEEK).map((x) => (x.attacker === n ? x.defender : x.attacker));

interface Want {
  group: GroupId;
  /** After "The farmers want", and as a short name. */
  asks: string; short: string;
  /** What it is worth in points of support, and how many turns a promise of it has. */
  points: number; turns: number; need: number | ((n: string) => number);
  /** Grows toward `need` above where it stood when they asked. `at`: when they asked. */
  count: (n: string, at: number, other?: string) => number;
  when?: (n: string) => boolean; other?: (n: string) => string | undefined;
  /** Where it is done. */
  open: TopicId;
}
const FARMS = ['wheat', 'maize', 'rice', 'livestock', 'fish', 'sugar', 'tea', 'coffee', 'cocoa', 'cotton'].map((r) => ORES[r].code), WORKS = ['IND-01', 'IND-02', 'IND-03', 'IND-04', 'IND-05', 'IND-06', 'IND-07', 'IND-08', 'MIL-06', 'PWR-01', 'PWR-07', 'PWR-02', 'PWR-03', 'PWR-04', 'PWR-05', 'PWR-06'], HOMES = ['SOC-01', 'SOC-02', 'SOC-04'];
const def = <T extends Record<string, Want>>(x: T) => x;
export const WANTS = def({
  welfare: { group: 'workers', asks: 'better welfare', short: 'Better welfare', points: 5, turns: 13, need: 1, count: (n) => dial(n, 'SUBSIDIES'), when: (n) => dial(n, 'SUBSIDIES') < 2, open: 'nation.policy' },
  jobs: { group: 'workers', asks: 'work: two new factories or power stations', short: 'Two new factories', points: 4, turns: 26, need: 2, count: (n, at) => begun(n, at, WORKS), open: 'build.now' },
  homes: { group: 'workers', asks: 'homes: two new villages or suburbs', short: 'Two places to live', points: 3, turns: 20, need: 2, count: (n, at) => begun(n, at, HOMES), open: 'build.now' },
  bread: { group: 'workers', asks: 'full granaries, for half a year at least', short: 'Food for half a year', points: 5, turns: 20, need: 1, count: (n) => Number(granary(n)), when: (n) => !granary(n), open: 'stocks' },
  farms: { group: 'farmers', asks: 'two new farms', short: 'Two new farms', points: 4, turns: 26, need: 2, count: (n, at) => begun(n, at, FARMS), open: 'build.now' },
  sons: { group: 'farmers', asks: 'their sons home: fewer called up', short: 'Fewer called up', points: 4, turns: 13, need: 1, count: (n) => -dial(n, 'CONSCRIPTION'), when: (n) => dial(n, 'CONSCRIPTION') > 0, open: 'nation.policy' },
  markets: { group: 'farmers', asks: 'two markets to sell at', short: 'Two new markets', points: 3, turns: 20, need: 2, count: (n, at) => begun(n, at, ['LIF-02']), open: 'build.now' },
  taxes: { group: 'business', asks: 'lower taxes', short: 'Lower taxes', points: 6, turns: 13, need: 1, count: (n) => -dial(n, 'TAX'), when: (n) => dial(n, 'TAX') > -1, open: 'nation.policy' },
  trade: { group: 'business', asks: 'a new trade deal with another country', short: 'A new trade deal', points: 4, turns: 13, need: 1, count: () => deals().length, open: 'trade' },
  bank: { group: 'business', asks: 'a new airport or a central bank', short: 'An airport or a central bank', points: 3, turns: 26, need: 1, count: (n, at) => begun(n, at, ['LIF-05', 'GOV-05']), open: 'build.now' },
  brigades: { group: 'state', asks: 'three new units', short: 'Three new units', points: 4, turns: 20, need: 3, count: (n) => army(n), open: 'army.recruit' },
  police: { group: 'state', asks: 'two new police stations', short: 'Two police stations', points: 3, turns: 20, need: 2, count: (n, at) => begun(n, at, ['GOV-03']), open: 'build.now' },
  land: { group: 'state', asks: 'our lost land back, half of it at least', short: 'Half our lost land back', points: 7, turns: 26, need: (n) => Math.ceil(taken(n) / 2), count: (n) => -taken(n), when: (n) => taken(n) > 0, open: 'army.war' },
  university: { group: 'thinkers', asks: 'a new university', short: 'A new university', points: 4, turns: 26, need: 1, count: (n, at) => begun(n, at, ['CIV-02']), open: 'build.now' },
  schools: { group: 'thinkers', asks: 'three new schools', short: 'Three new schools', points: 4, turns: 20, need: 3, count: (n, at) => begun(n, at, ['LIF-01']), open: 'build.now' },
  freedom: { group: 'thinkers', asks: 'more freedom to speak', short: 'More freedom', points: 5, turns: 13, need: 1, count: (n) => dial(n, 'LIBERTIES'), when: (n) => dial(n, 'LIBERTIES') < 2, open: 'nation.policy' },
  study: { group: 'thinkers', asks: 'a finished research', short: 'A finished research', points: 5, turns: 52, need: 1, count: (n) => (useResearchStore.getState().done[n] ?? []).length, open: 'build.research' },
  peace: { group: 'faithful', asks: 'peace', short: 'Peace', points: 7, turns: 20, need: 1, count: (n, _at, o) => Number(!foes(n, 0).includes(o ?? '')), when: (n) => foes(n, 12).length > 0, other: (n) => foes(n, 12)[0], open: 'army.war' },
  hospital: { group: 'faithful', asks: 'a new hospital', short: 'A new hospital', points: 4, turns: 26, need: 1, count: (n, at) => begun(n, at, ['CIV-01']), open: 'build.now' },
  calm: { group: 'faithful', asks: 'quiet at home: half the rebel provinces back', short: 'Half the rebels gone', points: 7, turns: 26, need: (n) => Math.ceil(rebels(n) / 2), count: (n) => -rebels(n), when: (n) => rebels(n) >= 4, open: 'people.security' },
});
function granary(n: string): boolean { const f = stockView(n).find((r) => r.id === 'FOOD'); return !!f && !f.short && (f.turnsLeft === null || f.turnsLeft >= 26); }
const want = (id: WantId): Want => WANTS[id];

const say = (h: number, headline: string, detail: string, severity: Severity): void => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'DOMESTIC', severity, headline, detail, kind: 'home' });
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
/** Support gained or lost by something we did: it stands in the list of what people remember. */
export function deed(points: number, says: string, h = now()): void {
  if (!points) return;
  useHome.setState((s) => ({ credit: clamp(s.credit + points, HOME.floor, HOME.ceiling), past: [{ at: h, says, points }, ...s.past].slice(0, HOME.remember) }));
}
const feel = (g: GroupId, by: number): void => { useHome.setState((s) => ({ mood: { ...s.mood, [g]: clamp((s.mood[g] ?? 0) + by, HOME.mood.least, HOME.mood.most) } })); resetPops(); };
const cap = (s: string) => `${s[0].toUpperCase()}${s.slice(1)}`;

/* -- wishes ------------------------------------------------------------------------------------------------------------------------------------------- */
export interface WishView extends Wish { who: string; says: string; short: string; done: number; share: number; turnsLeft: number; points: number; open: TopicId; termTurns: number }
export function wishViews(n = playerActor() ?? '', h = now()): WishView[] {
  return S().wishes.map((w) => {
    const d = want(w.want), done = clamp(d.count(n, w.at, w.other) - w.from, 0, w.need);
    return { ...w, who: GROUPS[w.group].label, says: `${GROUPS[w.group].label} ${w.group === 'business' ? 'wants' : 'want'} ${d.asks}${w.other ? ` with ${nm(w.other)}` : ''}`, short: d.short, done, share: w.need ? done / w.need : 1, turnsLeft: Math.max(0, Math.ceil((w.until - h) / WEEK)), points: d.points, open: d.open, termTurns: d.turns };
  });
}
export const promisesAllowed = (): number => (S().programme ? HOME.promisesUnder : HOME.promises);
/** Why we cannot give our word on this now, or null. */
export function promiseBlocked(id: string): string | null {
  const w = S().wishes.find((x) => x.id === id), max = promisesAllowed();
  return !w ? 'They no longer ask for it' : w.promised ? 'Promised already' : S().wishes.filter((x) => x.promised).length >= max ? `We can carry ${max === 1 ? 'one promise' : `${max} promises`} at a time` : null;
}
export function promiseWish(id: string): { ok: boolean; reason?: string } {
  const reason = promiseBlocked(id); if (reason) return { ok: false, reason };
  const w = S().wishes.find((x) => x.id === id)!, d = want(w.want), h = now();
  useHome.setState((s) => ({ wishes: s.wishes.map((x) => (x.id === id ? { ...x, promised: true, until: h + d.turns * WEEK } : x)) }));
  deed(d.points * HOME.given, `We promised: ${d.short.toLowerCase()}`, h); feel(w.group, HOME.mood.given);
  return { ok: true };
}
/** Wishes met, promises due and wishes gone cold. */
function settle(n: string, h: number): void {
  for (const w of wishViews(n, h)) {
    const g = GROUPS[w.group].label, it = w.short.toLowerCase(), gone = !!w.other && !foes(n, 0).includes(w.other) && w.want === 'peace';
    if (w.share >= 1 || gone) {
      useHome.setState((s) => ({ wishes: s.wishes.filter((x) => x.id !== w.id) }));
      deed(w.points * (w.promised ? HOME.kept : HOME.met), `${cap(it)}, as ${w.promised ? 'promised' : 'asked'}`, h); feel(w.group, HOME.mood.met);
      say(h, `${g} ${w.group === 'business' ? 'is' : 'are'} content: ${it}`, w.promised ? 'We kept our word. More people stand behind us.' : 'They asked, and they got it. More people stand behind us.', 'MEDIUM');
    } else if (h >= w.until) {
      useHome.setState((s) => ({ wishes: s.wishes.filter((x) => x.id !== w.id) }));
      if (w.promised) { deed(w.points * HOME.broken, `We broke our word: ${it}`, h); feel(w.group, HOME.mood.broken); say(h, `We broke our word: ${it}`, `${g} will not forget it soon.`, 'HIGH'); }
      else { deed(w.points * HOME.lapsed, `We let it lie: ${it}`, h); feel(w.group, HOME.mood.lapsed); }
    }
  }
}
const asking = (): number => S().wishes.filter((w) => !w.promised).length;
/** Whoever is angriest and counts most asks first, for something that is not there already. */
function ask(n: string, h: number, only?: GroupId): Wish | null {
  const s = S(), t = Math.floor(h / WEEK), pops = popsFor(n, h), clout = POPS.clout[familyOf(governmentFor(n))];
  const press = (g: GroupId) => GROUPS[g].classes.reduce((k, c) => k + clout[c] * (20 + (pops.find((p) => p.cls === c)?.militancy ?? 0)), 0) * (0.35 + unit(n, g, t, 'press'));
  const groups = only ? [only] : GROUP_IDS.filter((g) => !s.wishes.some((w) => w.group === g)).sort((a, b) => press(b) - press(a));
  for (const group of groups) {
    const list = (Object.keys(WANTS) as WantId[]).filter((id) => want(id).group === group && t - (s.asked[id] ?? -999) >= HOME.againAfter && (want(id).when?.(n) ?? true));
    if (!list.length) continue;
    const id = list[Math.floor(unit(n, t, group, 'want') * list.length)], d = want(id), other = d.other?.(n), need = typeof d.need === 'number' ? d.need : d.need(n);
    if (need <= 0) continue;
    const w: Wish = { id: `W${s.seq + 1}`, group, want: id, at: h, until: h + HOME.stands * WEEK, from: d.count(n, h, other), need, ...(other ? { other } : {}) };
    useHome.setState((x) => ({ wishes: [...x.wishes, w], seq: x.seq + 1, lastWish: t, asked: { ...x.asked, [id]: t } }));
    return w;
  }
  return null;
}

/* -- the vote, and the struggle where nobody votes ---------------------------------------------------------------------------------------------------- */
export interface Poll { kind: 'vote' | 'struggle'; turns: number; ours: number; ahead: boolean; rivals: { party: string; leader?: string; share: number }[] }
/** How it would go today. Our share is what the count itself uses, so what is shown is what happens. */
export function poll(n = playerActor() ?? '', h = now()): Poll | null {
  const gov = governmentFor(n), family = familyOf(gov), votes = family !== 'CLOSED', at = votes ? useRegimeStore.getState().nextElection(n) : S().struggleAt;
  if (at == null) return null;
  const pops = popsFor(n, h), m = margin(n, h), ours = clamp(50 + m * 0.6, 8, 92), clout = POPS.clout[family];
  const weight = GROUP_IDS.map((g) => ({ g, k: GROUPS[g].classes.reduce((x, c) => x + clout[c] * (8 + (pops.find((p) => p.cls === c)?.militancy ?? 0)), 0) })).sort((a, b) => b.k - a.k).slice(0, 3), all = weight.reduce((x, y) => x + y.k, 0) || 1;
  return { kind: votes ? 'vote' : 'struggle', turns: Math.max(0, Math.ceil((at - h) / WEEK)), ours, ahead: m >= 0, rivals: weight.map(({ g, k }, i) => ({ party: votes ? GROUPS[g].party : GROUPS[g].wing, ...(i < 2 ? { leader: holderOf(n, i ? 'opp2' : 'opp1').name } : {}), share: ((100 - ours) * k) / all })) };
}
/** Support it takes today to win the vote, or the struggle at the top: our own less what we would win or lose by. */
export const supportNeeded = (n: string, h = now()): number => clamp(legitimacyOf(useRegimeStore.getState().factsFor(n, h)) - margin(n, h), 0, 100);
function margin(n: string, h: number): number {
  const f = useRegimeStore.getState().factsFor(n, h), family = familyOf(f.government), res = electionResult(f, cloutMilitancy(popsFor(n, h), family));
  return res.margin + (family === 'CLOSED' ? f.boughtLoyalty * HOME.boughtCounts : 0);
}
function struggle(n: string, h: number): void {
  if (familyOf(governmentFor(n)) !== 'CLOSED') { if (S().struggleAt !== null) useHome.setState({ struggleAt: null }); return; }
  const at = S().struggleAt;
  if (at === null) { useHome.setState({ struggleAt: h + Math.round(HOME.struggleTurns * (0.5 + 0.5 * unit(n, 'struggle'))) * WEEK }); return; }
  if (h < at) return;
  const m = margin(n, h), rival = holderOf(n, 'opp1').name;
  useHome.setState({ struggleAt: h + HOME.struggleTurns * WEEK });
  if (m >= 0) { returnedAtHome(h); say(h, 'The inner circle stands by us', `${rival} asked for our place and found too few friends.`, 'MEDIUM'); }
  else fallAtTop(n, h, `${rival} had more of the inner circle than we did.`);
}
/** We were returned: whatever programme bound us is gone. */
function returnedAtHome(h: number): void { useHome.setState({ programme: null }); deed(HOME.returned, 'Returned to office', h); }
/** Somebody else's government now: their programme binds us for a while. */
function fell(n: string, came: Fall, dials: PolicyId[], h: number): void {
  const pops = popsFor(n, h), angriest = GROUP_IDS.map((g) => ({ g, k: Math.max(...GROUPS[g].classes.map((c) => pops.find((p) => p.cls === c)?.militancy ?? 0)) })).sort((a, b) => b.k - a.k)[0].g, g = came === 'coup' ? 'state' : angriest;
  const votes = familyOf(governmentFor(n)) !== 'CLOSED', party = came === 'coup' ? 'the officers' : votes ? (g === 'faithful' ? GROUPS[g].party : `the ${GROUPS[g].party}`) : GROUPS[g].wing.replace(/^The /, 'the '), bound = [...new Set([...dials, 'TAX' as const, came === 'coup' ? ('LIBERTIES' as const) : ('SUBSIDIES' as const)])].slice(0, 3);
  useHome.setState((s) => ({ credit: HOME.fresh, mood: {}, wishes: [], struggleAt: null, past: [{ at: h, says: `${cap(party)} took over`, points: 0 }, ...s.past].slice(0, HOME.remember), programme: { party, came, since: h, until: h + HOME.programme[came] * WEEK, dials: bound } }));
  resetPops();
  const w = ask(n, h, g); if (w) useHome.setState((s) => ({ wishes: s.wishes.map((x) => (x.id === w.id ? { ...x, promised: true, until: h + want(w.want).turns * WEEK } : x)) }));
  say(h, `We govern on under ${party}`, `${cap(bound.map((d) => DIALS[d].label.toLowerCase()).join(', '))}: their programme sets them for ${turnsText(HOME.programme[came])}.${w ? ` They promised ${want(w.want).asks}; it is ours to keep.` : ''}`, 'CRITICAL');
}

/* -- the turn ------------------------------------------------------------------------------------------------------------------------------------------ */
export function homeWeek(h: number): void {
  const n = playerActor(), t = Math.floor(h / WEEK), s = S();
  if (!n || t <= s.week) return;
  const mood = Object.fromEntries(Object.entries(s.mood).map(([g, v]) => [g, v * (1 - HOME.mood.forget)]).filter(([, v]) => Math.abs(v as number) > 0.5)) as State['mood'];
  useHome.setState({ week: t, mood, credit: Math.max(HOME.floor, s.credit - HOME.fade), ...(s.programme && h >= s.programme.until ? { programme: null } : {}) });
  resetPops();
  if (s.programme && h >= s.programme.until) say(h, 'Our hands are free again', `The programme of ${s.programme.party} has run out. The laws are ours to change.`, 'MEDIUM');
  settle(n, h);
  if (s.week >= 0 && t >= 2 && S().wishes.length < HOME.open && asking() < HOME.waiting && asking() + dilemmas().length < deskRoom() && t - S().lastWish >= HOME.everyTurns) ask(n, h);
  struggle(n, h);
  const p = poll(n, h);
  if (p && (HOME.warnAt as readonly number[]).includes(p.turns)) say(h, p.kind === 'vote' ? `The vote is in ${turnsText(p.turns)}` : `${p.rivals[0].leader} wants our place`, `${Math.round(p.ours)} in 100 stand behind us${p.ahead ? ': enough, as things are' : ': too few, as things are'}. ${p.kind === 'vote' ? 'Keep promises and meet wishes to win more.' : `It is decided in ${turnsText(p.turns)}.`}`, p.ahead ? 'MEDIUM' : 'HIGH');
}

setHomePolitics({
  credit: (n) => (n === playerActor() ? S().credit : 0),
  mood: (n, c) => { if (n !== playerActor()) return 0; const m = S().mood; for (const g of GROUP_IDS) if (m[g] && GROUPS[g].classes.includes(c)) return m[g]!; return 0; },
  lock: (n, d) => { const p = n === playerActor() ? S().programme : null; return p?.dials.includes(d) && now() < p.until ? `Set by the programme of ${p.party} for ${turnsText(Math.ceil((p.until - now()) / WEEK))} more` : null; },
  fell: (n, came, dials, h) => { if (n === playerActor()) fell(n, came, dials, h); },
  asking,
  returned: (n, h) => { if (n === playerActor()) returnedAtHome(h); },
});
