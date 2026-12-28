/**
 * Winning, and the rivals who mean to (docs/SPEC_SHIP.md 9 and 10). Five ways to win, measured for every country that matters, ours among them, from what is really on
 * the map and in the books. Three to five countries that fit ours are our rivals: each has an aim, follows it, and races us for allies, markets, works and records.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { UNSC } from '@/config/orgs';
import { PROJECTS, PROJECT_IDS, GREAT_IDS, type ProjectId } from '@/config/projects';
import { useWorldEvents } from '@/store/worldEvents';
import { RACE, RACES, RECORDS, VICTORIES, VICTORY, VICTORY_IDS, fameStep, type RaceKind, type RecordId, type VictoryId } from '@/config/victories';
import { YEAR_HOURS } from '@/config/economy';
import { gameDate, money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { getNationStat } from '@/features/menu/nationStats';
import { bindsToFight } from '@/config/diplomacy';
import { spendTreasury } from '@/engine/engineSingleton';
import { inDefencePact, isRival, pairKey } from '@/sim/diplomacy';
import { nationLedger } from '@/sim/nationLedger';
import { distanceKm } from '@/sim/movement';
import { unit } from '@/sim/people';
import { capitalProvinceOf } from '@/sim/territory';
import { temperOf } from '@/store/aiTemper';
import { addBoost } from '@/store/boosts';
import { useBuildingStore } from '@/store/buildings';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { deed } from '@/store/home';
import { useNotificationStore } from '@/store/notificationStore';
import { sovereigns, useOrgStore } from '@/store/orgStore';
import { GAME } from '@/config/victories';
import { usePoliticsStore } from '@/store/politicsStore';
import { gainPrestige, losePrestige, prestigeOf } from '@/store/prestige';
import { sharesBorder } from '@/store/pretexts';
import { doneBy, greatProgress, partOf, runsOf, startProject, takeFame, whyNotProject } from '@/store/projects';
import { adjust } from '@/store/reputation';
import { knows, useResearchStore } from '@/store/research';
import { useSimStore } from '@/store/simStore';
import { infamyOf, lordOf } from '@/store/statecraft';
import { stockView } from '@/store/stockpiles';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import type { TopicId } from '@/config/hud';
import type { Severity } from '@/types';

const WEEK = 168;
export interface Rival { id: string; aim: VictoryId }
/** What a country has, measured once a turn. */
export interface Facts { gdp: number; land: number; people: number; /** The part of the world it holds that was not its own when the campaign began. */ taken: number; votes: number; great: number; fame: number; held: number }
export interface Race {
  id: string; kind: RaceKind; rival: string; other?: string; what?: ProjectId | RecordId; from: number; until: number;
  base: [number, number]; effort: number; hinderedAt?: number; askedAt?: number;
  /** They offered to share it, until this hour. */ offer?: number;
  /** Their lead is not honest: since when, and whether we have looked into it. */ cheat?: { at: number; tried?: true };
}
export interface Raced { id: string; kind: RaceKind; rival: string; says: string; end: 'won' | 'lost' | 'shared' | 'even' | 'caught'; at: number }
export interface Won { nation: string; victory: VictoryId; at: number }
interface Point { at: number; gdp: number; land: number; name: number }
interface State {
  start: { at: number; gdp: number; land: number; top: number } | null;
  rivals: Rival[]; facts: Record<string, Facts>; fame: Record<string, number>; held: Record<string, number>;
  races: Race[]; past: Raced[]; story: Point[];
  /** How far up the warnings each country has gone, by victory. */ told: Record<string, number>;
  /** Who owned what when we began, by province number: the owner and how many in a row. */ then: string;
  won: Won | null; /** We play on after the end. */ on: boolean; lastRace: number; week: number; seq: number;
}
const fresh = (): State => ({ start: null, rivals: [], facts: {}, fame: {}, held: {}, races: [], past: [], story: [], told: {}, then: '', won: null, on: false, lastRace: -99, week: -1, seq: 0 });
export const useVictories = create<State>()(persist(fresh, { name: 'aetherion-victories', version: 1, storage: deferredStorage<State>() }));
export const resetVictories = (): void => useVictories.setState(fresh(), true);

const S = () => useVictories.getState(), D = () => useDiplomacyStore.getState(), now = () => useSimStore.getState().gameHours;
const nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n;
const lower = (s: string) => s[0].toLowerCase() + s.slice(1), clamp = (x: number) => Math.max(0, Math.min(1, x));
const gdpOf = (n: string): number => { const own = useEconomyStore.getState().ledger; return (own && own.id === n ? own : nationLedger(n))?.gdp ?? 0; };
const say = (h: number, headline: string, detail: string, severity: Severity, topic: TopicId = 'world.rivals') =>
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'DIPLOMATIC', kind: 'race', severity, headline, detail, topic, about: [playerActor() ?? ''] });

/** The owners of all land today, short enough to keep in a save. */
function owners(): string {
  const runs: [string, number][] = [];
  for (const p of [...useWorldStore.getState().provinces.values()].filter((x) => !x.isSea).sort((a, b) => a.id - b.id)) { const last = runs[runs.length - 1]; if (last?.[0] === p.nationId) last[1]++; else runs.push([p.nationId ?? '', 1]); }
  return runs.map(([n, k]) => `${n}:${k}`).join(',');
}
/** ...and read back: the owner of each province on the first day. */
export function ownersThen(): Map<number, string> {
  const ids = [...useWorldStore.getState().provinces.values()].filter((x) => !x.isSea).map((p) => p.id).sort((a, b) => a - b), out = new Map<number, string>(); let i = 0;
  for (const part of S().then.split(',')) { const m = /^(.*):(\d+)$/.exec(part); if (m) for (let k = Number(m[2]); k > 0; k--) out.set(ids[i++], m[1]); }
  return out;
}

/* ---- who is in it -------------------------------------------------------------------------------------------------------- */

const openingFame = (n: string): number => { const s = getNationStat(n), g = s ? s.population * s.gdpPerCapita : 0; return Math.round(25 + 45 * Math.min(1, Math.sqrt(g / 8e12))); };
/** The name another country has in the world, 0 to 100 (ours is store/prestige). */
export const nameInWorld = (n: string): number => useVictories.getState().fame[n] ?? openingFame(n);
/** Our rivals: countries of about our weight, sooner a neighbour or an old enemy; the last place goes to the strongest country that is not in yet. */
export function pickRivals(us: string, many: number): Rival[] {
  // each country is weighed once: a sort asks for the same one dozens of times
  const once = (f: (n: string) => number) => { const m = new Map<string, number>(); return (n: string): number => { let v = m.get(n); if (v === undefined) m.set(n, (v = f(n))); return v; }; };
  const gdp = once(gdpOf), g = gdp(us), all = sovereigns().filter((n) => n !== us && !lordOf(n) && gdp(n) > 0 && !bindsToFight(D().treaties[pairKey(us, n)] ?? []));
  const fit = once((n) => -Math.abs(Math.log(gdp(n) / Math.max(1, g))) + (isRival(us, n) ? 1.6 : 0) + (sharesBorder(us, n) ? 0.6 : 0) - (inDefencePact(us, n) ? 0.8 : 0) - far(n) / 9000);
  const home = capitalProvinceOf(us), far = (n: string) => { const c = capitalProvinceOf(n); return home !== null && c !== null ? distanceKm(home, c) : 9000; };
  const picked = [...all].sort((a, b) => fit(b) - fit(a) || (a < b ? -1 : 1)).slice(0, many - 1);
  const top = [...all].sort((a, b) => gdp(b) - gdp(a)).find((n) => !picked.includes(n));
  const taken = new Map<VictoryId, number>();
  return [...picked, ...(top ? [top] : [])].map((id) => {
    const t = temperOf(id), s = getNationStat(id), rich = s ? Math.min(1, s.gdpPerCapita / 50000) : 0, big = Math.min(1, gdp(id) / 4e12);
    const like: Record<VictoryId, number> = { conquest: t.bold - 0.25, economy: 0.35 + 0.5 * big, diplomacy: 0.3 + 0.5 * t.warm, progress: 0.3 + 0.5 * rich, prestige: 0.45 + 0.2 * t.warm };
    // the same country does not chase the same thing in every campaign
    for (const v of VICTORY_IDS) like[v] += VICTORY.whim * (unit(`aim:${useWorldEvents.getState().luck}:${id}:${v}`) - 0.5);
    const aim = VICTORY_IDS.reduce((a, b) => (like[b] - 0.25 * (taken.get(b) ?? 0) > like[a] - 0.25 * (taken.get(a) ?? 0) ? b : a));
    taken.set(aim, (taken.get(aim) ?? 0) + 1);
    return { id, aim };
  });
}
/** Every country whose victory is counted: ours, our rivals, and the richest. */
const field = (us: string): string[] => {
  const rich = [...useWorldStore.getState().nations.keys()].filter((n) => (getNationStat(n)?.gdpPerCapita ?? 0) > 0).map((n) => { const s = getNationStat(n)!; return [n, s.population * s.gdpPerCapita] as const; }).sort((a, b) => b[1] - a[1]).slice(0, VICTORY.field).map(([n]) => n);
  return [...new Set([us, ...S().rivals.map((r) => r.id), ...rich])];
};

/* ---- the count, once a turn ------------------------------------------------------------------------------------------------ */

let first: { then: string; of: Map<number, string> } = { then: '', of: new Map() };
/** Whose a province was on the first day (kept while the campaign lasts). */
const wasOf = (): Map<number, string> => { if (first.then !== S().then) first = { then: S().then, of: ownersThen() }; return first.of; };
/** Each country's share of the world's land and people that it owns, holds and keeps quiet, and how much of it was somebody else's at the start. */
function ground(): Map<string, { land: number; people: number; newLand: number; newPeople: number }> {
  const broken = usePoliticsStore.getState().breakaways, control = useUnitStore.getState().control, out = new Map<string, { land: number; people: number; newLand: number; newPeople: number }>(), was = wasOf();
  let land = 0, people = 0;
  for (const p of useWorldStore.getState().provinces.values()) {
    if (p.isSea || !p.nationId || !(p.data.population > 0)) continue;
    const a = p.data.area ?? 0; land += a; people += p.data.population;
    if (broken[p.id] || (control[p.id] && control[p.id] !== p.nationId)) continue;
    const lord = lordOf(p.nationId) ?? p.nationId, e = out.get(lord) ?? { land: 0, people: 0, newLand: 0, newPeople: 0 };
    // a vassal's ground counts half for its lord
    const k = lord === p.nationId ? 1 : 0.5; e.land += a * k; e.people += p.data.population * k; out.set(lord, e);
    if ((was.get(p.id) ?? lord) !== lord) { e.newLand += a * k; e.newPeople += p.data.population * k; }
  }
  for (const e of out.values()) { e.land /= land || 1; e.people /= people || 1; e.newLand /= land || 1; e.newPeople /= people || 1; }
  return out;
}
/** Votes on the world council that go the way each leader says: its own, its sworn allies' that are smaller than itself, its club's, and half the vote of every free friend. */
export function votesBy(leaders: readonly string[], size: (n: string) => number): Record<string, number> {
  const d = D(), out: Record<string, number> = {}, all = sovereigns(), clubs = useOrgStore.getState().custom, V = VICTORY;
  let total = 0;
  for (const n of all) {
    const v = UNSC.permanent.includes(n) ? V.seat : 1; total += v;
    if (leaders.includes(n) && !leaders.some((l) => l !== n && lordOf(n) === l)) { out[n] = (out[n] ?? 0) + v; continue; }
    const lord = lordOf(n);
    const sworn = lord ? [lord] : leaders.filter((l) => (clubs.some((c) => c.founder === l && c.members.includes(n)) && d.opinionAbove(n, l, V.clubAt)) || (size(l) > size(n) && (inDefencePact(l, n) || bindsToFight(d.treaties[pairKey(l, n)] ?? []))));
    if (sworn.length) { const l = sworn.reduce((a, b) => (size(b) > size(a) ? b : a)); out[l] = (out[l] ?? 0) + v; continue; }
    let best: string | null = null, top: number = V.friendAt;
    for (const l of leaders) { if (!d.opinionAbove(n, l, top)) continue; top = d.opinionOf(n, l); best = l; }
    if (best) out[best] = (out[best] ?? 0) + v * V.friend;
  }
  for (const k of Object.keys(out)) out[k] /= total || 1;
  return out;
}
/** The votes are counted in the middle of the week: 200 countries asked about every leader is the longest sum of the turn, and the week's last day has enough to do. */
let polled: { week: number; us: string; then: string; who: string; votes: Record<string, number> } | null = null;
export function pollVotes(h: number): void {
  const us = playerActor();
  if (!us || Math.floor(h / 24) % 7 !== 3 || !S().start) return;
  const who = field(us), gdp = new Map(who.map((n) => [n, gdpOf(n)]));
  polled = { week: Math.floor(h / WEEK) + 1, us, then: S().then, who: who.join(), votes: votesBy(who, (n) => gdp.get(n) ?? 0) };
}
function count(us: string): Record<string, Facts> {
  const who = field(us), g = ground(), gdp = new Map(who.map((n) => [n, gdpOf(n)])), s = S(), p = polled;
  const votes = p && p.week === s.week && p.us === us && p.then === s.then && p.who === who.join() ? p.votes : votesBy(who, (n) => gdp.get(n) ?? 0);
  const out: Record<string, Facts> = {};
  for (const n of who) out[n] = { gdp: gdp.get(n)!, land: g.get(n)?.land ?? 0, people: g.get(n)?.people ?? 0, taken: ((g.get(n)?.newLand ?? 0) + (g.get(n)?.newPeople ?? 0)) / 2, votes: votes[n] ?? 0, great: greatProgress(n), fame: n === us ? prestigeOf() : s.fame[n] ?? openingFame(n), held: s.held[n] ?? 0 };
  return out;
}

/* ---- how far each has come --------------------------------------------------------------------------------------------------- */

export const endAt = (): number => GAME.turns * WEEK;
export const turnsToEnd = (): number => Math.max(0, Math.ceil((endAt() - now()) / WEEK));
/** The output a country must reach to win by wealth. */
export const wealthMark = (): number => (S().start?.top ?? 0) * GAME.economy;
export function progressOf(n: string, v: VictoryId): number {
  const f = S().facts[n], P = GAME;
  if (!f) return 0;
  switch (v) {
    case 'conquest': return clamp((f.taken ?? 0) / P.conquest);
    case 'economy': { const next = Math.max(...Object.entries(S().facts).filter(([k]) => k !== n).map(([, x]) => x.gdp), 1), mark = Math.max(wealthMark(), next); return clamp(0.85 * Math.min(1, f.gdp / mark) + 0.15 * Math.min(1, f.held / P.held)); }
    case 'diplomacy': return clamp(f.votes / P.votes);
    case 'progress': return clamp(f.great);
    case 'prestige': return clamp((now() / endAt()) * (f.fame / Math.max(1, ...Object.values(S().facts).map((x) => x.fame))));
  }
}
const pc = (x: number) => (x < 0.1 ? (x * 100).toFixed(1) : String(Math.round(x * 100)));
/** Where it stands, in words. */
export function standsOf(n: string, v: VictoryId): string {
  const f = S().facts[n], P = GAME;
  if (!f) return '';
  switch (v) {
    case 'conquest': return `${pc(f.taken ?? 0)}% of the world taken, ${pc(P.conquest)}% needed`;
    case 'economy': return f.held > 0 ? `First for ${turnsText(f.held)}, ${P.held} needed` : `${money(f.gdp)}, ${money(wealthMark())} needed`;
    case 'diplomacy': return `${pc(f.votes)}% of the votes, ${pc(P.votes)}% needed`;
    case 'progress': { const done = GREAT_IDS.filter((g) => doneBy(n)[g] !== undefined).length; return `${done} of 3 great works done${f.great > 0 && done < 3 ? `, ${Math.round(f.great * 100)}% of the way` : ''}`; }
    case 'prestige': return `Good name ${Math.round(f.fame)}, counted in ${turnsText(turnsToEnd())}`;
  }
}
export interface Standing { nation: string; progress: number; stands: string; us: boolean; rival: boolean }
/** One victory: we and the best three others. */
export function table(v: VictoryId): Standing[] {
  const us = playerActor() ?? '', s = S(), row = (n: string): Standing => ({ nation: n, progress: progressOf(n, v), stands: standsOf(n, v), us: n === us, rival: s.rivals.some((r) => r.id === n) });
  const others = Object.keys(s.facts).filter((n) => n !== us).map(row).sort((a, b) => b.progress - a.progress || (a.nation < b.nation ? -1 : 1)).slice(0, 3);
  return s.facts[us] ? [row(us), ...others] : others;
}
/** The victory we are closest to, and who is closest of all. */
export function closest(n: string): { v: VictoryId; progress: number } { return VICTORY_IDS.map((v) => ({ v, progress: progressOf(n, v) })).reduce((a, b) => (b.progress > a.progress ? b : a)); }

/* ---- races --------------------------------------------------------------------------------------------------------------------- */

const built = (n: string, codes: readonly string[], since: number): number => { let k = 0; const t = now(); for (const l of Object.values(useBuildingStore.getState().sites)) for (const x of l) if (x.nation === n && !x.seed && x.doneAt > since && x.doneAt <= t && codes.includes(x.code)) k++; return k; };
const stagesDone = (n: string, what: ProjectId): number => { if (doneBy(n)[what] !== undefined) return PROJECTS[what].stages.length; const r = runsOf(n).find((x) => x.what === what); return r ? r.stage + partOf(r) : 0; };
const pact = (a: string, b: string, kind: 'ally' | 'market'): boolean => { const l = D().treaties[pairKey(a, b)] ?? []; return kind === 'ally' ? bindsToFight(l) : l.includes('TRADE'); };
/** Both lanes, 0 to 1: the first at 1 has won. Ours is what we really did; theirs too where it can be seen, and their work where it cannot. */
export function lanes(r: Race): { us: number; them: number } {
  const me = playerActor() ?? '', d = D(), regard = (a: string, base: number) => clamp((d.opinionOf(r.other!, a) - base) / RACE.regard) * 0.9;
  switch (r.kind) {
    case 'output': { const goal = RACE.output * ((r.until - r.from) / YEAR_HOURS), k = (n: string, b: number) => clamp((gdpOf(n) / Math.max(1, b) - 1) / goal); return { us: k(me, r.base[0]), them: clamp(0.35 * k(r.rival, r.base[1]) + r.effort * 0.75) }; }
    case 'ally': case 'market': return { us: pact(me, r.other!, r.kind) ? 1 : regard(me, r.base[0]), them: pact(r.rival, r.other!, r.kind) ? 1 : clamp(r.effort) };
    case 'project': return { us: clamp(stagesDone(me, r.what as ProjectId) / RACE.stages), them: clamp(r.effort) };
    case 'record': { const R = RECORDS[r.what as RecordId]; return { us: clamp(built(me, R.codes, r.from) / R.need), them: clamp(r.effort) }; }
  }
}
export function raceSays(r: Race): string {
  switch (r.kind) {
    case 'output': return 'Whose output grows more';
    case 'ally': return `Who wins ${nm(r.other!)} as a sworn ally`;
    case 'market': return `Who signs a trade treaty with ${nm(r.other!)}`;
    case 'project': return `Who is first with ${lower(PROJECTS[r.what as ProjectId].label)}, half built`;
    case 'record': return RECORDS[r.what as RecordId].says;
  }
}
/** Where we do something about it. */
export const raceGo = (r: Race): { topic?: string; nation?: string } => (r.kind === 'ally' || r.kind === 'market' ? { nation: r.other } : r.kind === 'project' ? { topic: 'build.projects' } : r.kind === 'record' ? { topic: 'build.now' } : { topic: 'nation.budget' });

function newRace(us: string, h: number): Race | null {
  const s = S(), seq = s.seq + 1, free = s.rivals.filter((r) => !s.races.some((x) => x.rival === r.id) && !D().wars[pairKey(us, r.id)]);
  if (!free.length) return null;
  const pick = <T,>(l: readonly T[], tag: string): T => l[Math.floor(unit(`race:${seq}:${tag}`) * l.length) % l.length];
  const rival = pick(free, 'who').id, lastKind = s.past[0]?.kind, kinds = (Object.keys(RACES) as RaceKind[]).filter((k) => k !== lastKind && !s.races.some((x) => x.kind === k));
  for (const kind of [...kinds].sort((a, b) => unit(`race:${seq}:${a}`) - unit(`race:${seq}:${b}`))) {
    let other: string | undefined, what: Race['what'];
    if (kind === 'ally' || kind === 'market') {
      const d = D(), can = sovereigns().filter((n) => n !== us && n !== rival && !lordOf(n) && !d.wars[pairKey(us, n)] && !pact(us, n, kind) && !pact(rival, n, kind) && !inDefencePact(us, n) && !inDefencePact(rival, n) && d.opinionAbove(n, us, -5) && gdpOf(n) < gdpOf(us) * 1.5)
        .sort((a, b) => gdpOf(b) - gdpOf(a)).slice(0, 12);
      if (!can.length) continue;
      other = pick(can, 'other');
    } else if (kind === 'project') {
      const can = PROJECT_IDS.filter((p) => !PROJECTS[p].great && !whyNotProject(us, p) && doneBy(rival)[p] === undefined);
      if (!can.length) continue;
      what = pick(can, 'what');
    } else if (kind === 'record') what = pick(Object.keys(RECORDS) as RecordId[], 'what');
    const [a, b] = RACES[kind].turns, turns = Math.max(6, Math.round((a + unit(`race:${seq}:len`) * (b - a))));
    const base: [number, number] = other ? [D().opinionOf(other, us), D().opinionOf(other, rival)] : [gdpOf(us), gdpOf(rival)];
    return { id: `race:${seq}`, kind, rival, other, what, from: h, until: h + turns * WEEK, base, effort: 0 };
  }
  return null;
}
type Result = { ok: boolean; reason?: string; says?: string };
const patch = (id: string, p: Partial<Race>) => useVictories.setState((s) => ({ races: s.races.map((r) => (r.id === id ? { ...r, ...p } : r)) }));
function close(r: Race, end: Raced['end'], h: number): void {
  const us = playerActor() ?? '', says = raceSays(r), P = RACE.prize;
  useVictories.setState((s) => ({ races: s.races.filter((x) => x.id !== r.id), past: [{ id: r.id, kind: r.kind, rival: r.rival, says, end, at: h }, ...s.past].slice(0, 60) }));
  const win = (n: string, x: number) => {
    if (r.kind === 'output' || r.kind === 'market') addBoost(n, `Won the race: ${lower(says)}`, P.growth * x, P.years, h);
    if (n !== us && x === 1 && (r.kind === 'ally' || r.kind === 'market') && !pact(n, r.other!, r.kind)) D().aiAct(n, r.other!, r.kind === 'ally' ? 'defence_pact' : 'trade_agreement');
    if (n === us) { deed(P.support * x, `Race with ${nm(r.rival)}: ${end === 'shared' ? 'shared' : 'won'}`); gainPrestige(P.fame * x, `the race with ${nm(r.rival)}`); } else bump(n, P.fame * x);
  };
  if (end === 'won' || end === 'caught') { win(us, 1); say(h, `We beat ${nm(r.rival)}`, `${says}: we were first.`, 'MEDIUM'); }
  else if (end === 'lost') { win(r.rival, 1); deed(P.lost, `Race with ${nm(r.rival)}: lost`); say(h, `${nm(r.rival)} beat us`, `${says}: they were first. ${GLOAT[Math.floor(unit(`${r.id}:gloat`) * GLOAT.length)]}`, 'MEDIUM'); }
  else if (end === 'shared') { win(us, 0.5); win(r.rival, 0.5); adjust(us, r.rival, 1, 'A race shared', h, RACE.sharedTrust); D().applyDelta(r.rival, us, RACE.sharedRegard); }
}
const GLOAT = ['"Try again in ten years," says their leader.', '"It was never close," says their leader.', 'Their papers print our flag, small.', '"We thank them for the exercise," says their leader.'];
const bump = (n: string, by: number) => useVictories.setState((s) => ({ fame: { ...s.fame, [n]: Math.max(0, Math.min(VICTORY.fame.most, (s.fame[n] ?? openingFame(n)) + fameStep(s.fame[n] ?? openingFame(n), by))) } }));

/** Why we cannot get in their way now; null when we can. */
export const hinderCost = (): number => Math.max(RACE.hinder.least, gdpOf(playerActor() ?? '') * RACE.hinder.share);
export function whyNotHinder(r: Race): string | null {
  const wait = r.hinderedAt === undefined ? 0 : Math.ceil((r.hinderedAt + RACE.hinder.every * WEEK - now()) / WEEK);
  return wait > 0 ? `Our people lie low for ${turnsText(wait)}` : useSimStore.getState().treasury < hinderCost() ? `Needs ${money(hinderCost())}` : null;
}
export function hinder(id: string): Result {
  const r = S().races.find((x) => x.id === id), us = playerActor() ?? '', why = r ? whyNotHinder(r) : 'The race is over', H = RACE.hinder;
  if (!r || why) return { ok: false, reason: why! };
  const t = now(); spendTreasury(hinderCost(), 'secret');
  patch(id, { hinderedAt: t, effort: Math.max(0, r.effort - H.slows) });
  if (unit(`${id}:${Math.floor(t / WEEK)}:seen`) >= H.seen) return { ok: true, says: 'It cost them weeks, and they do not know why.' };
  adjust(us, r.rival, -H.name, 'Caught getting in the way', t); losePrestige(H.fame, 'Caught getting in the way'); D().applyDelta(r.rival, us, -H.regard);
  return { ok: true, says: `It cost them weeks, and they caught our people at it. ${nm(r.rival)} likes us less.` };
}
/** Ask to share it: they agree when they do not lead by much and do not hate us. */
export function whyNotShare(r: Race): string | null {
  const wait = r.askedAt === undefined ? 0 : Math.ceil((r.askedAt + RACE.askEvery * WEEK - now()) / WEEK);
  return wait > 0 ? `They said no. We may ask again in ${turnsText(wait)}` : null;
}
export function share(id: string): Result {
  const r = S().races.find((x) => x.id === id), us = playerActor() ?? '';
  if (!r) return { ok: false, reason: 'The race is over' };
  const why = r.offer !== undefined ? null : whyNotShare(r); if (why) return { ok: false, reason: why };
  const l = lanes(r);
  if (r.offer === undefined && (l.them - l.us > RACE.sharedLead || !D().opinionAbove(r.rival, us, RACE.sharedFrom))) { patch(id, { askedAt: now() }); return { ok: true, says: l.them - l.us > RACE.sharedLead ? '"Why share what we are winning?"' : '"Not with you."' }; }
  close(r, 'shared', now());
  return { ok: true, says: 'Agreed. We share it, and the credit for it.' };
}
/** Look into figures that are too good. */
export function expose(id: string): Result {
  const r = S().races.find((x) => x.id === id);
  if (!r?.cheat || r.cheat.tried) return { ok: false, reason: 'There is nothing to look into' };
  if (unit(`${id}:proof`) < RACE.cheat.proof) { bump(r.rival, -RACE.cheat.fame); close(r, 'caught', now()); return { ok: true, says: 'We have the proof. The race is ours, and the world is laughing at them.' }; }
  patch(id, { cheat: { ...r.cheat, tried: true } });
  return { ok: true, says: 'We are sure of it, and cannot prove it.' };
}

/* ---- the week -------------------------------------------------------------------------------------------------------------------- */

function rivalWeek(r: Rival, h: number, week: number): void {
  const turn = week + Math.floor(unit(`plan:${r.id}`) * RACE.plan);
  if (turn % RACE.plan) return;
  const d = D(), us = playerActor() ?? '';
  if (r.aim === 'economy') addBoost(r.id, 'A plan for growth', RACE.planGrowth, (RACE.plan * WEEK) / YEAR_HOURS, h);
  else if (r.aim === 'progress') {
    const { current } = useResearchStore.getState(), need = GREAT_IDS.map((g) => PROJECTS[g].tech!).find((t) => !knows(r.id, t));
    if (need && current[r.id]?.id !== need) useResearchStore.setState({ current: { ...current, [r.id]: { id: need, points: 0 } } });
    for (const g of GREAT_IDS) if (!startProject(g, unit(`${r.id}:${g}`) < 0.5 ? 'fast' : 'safe', r.id).reason) break; }
  else if (r.aim === 'diplomacy' && turn % (2 * RACE.plan) === 0) {
    const can = sovereigns().filter((n) => n !== r.id && n !== us && gdpOf(n) < gdpOf(r.id) && !d.wars[pairKey(n, r.id)] && !lordOf(n) && !inDefencePact(n, r.id) && !bindsToFight(d.treaties[pairKey(n, r.id)] ?? []));
    const best = can.map((n) => [n, d.opinionOf(n, r.id)] as const).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
    if (best) d.aiAct(r.id, best[0], best[1] >= 20 ? 'defence_pact' : 'improve');
  }
}
function races(us: string, h: number): void {
  for (const r of [...S().races]) {
    const turns = (r.until - r.from) / WEEK, C = RACE.cheat, t = temperOf(r.rival);
    if (D().wars[pairKey(us, r.rival)]) { close(r, 'even', h); continue; }
    const step = (RACE.pace[0] + unit(`${r.id}:pace`) * (RACE.pace[1] - RACE.pace[0])) / turns * (0.6 + 0.8 * unit(`${r.id}:${Math.floor(h / WEEK)}`));
    const effort = r.effort + step, cheats = !r.cheat && effort > 0.45 && unit(`${r.id}:cheat`) < t.false * C.often;
    const next: Partial<Race> = { effort: effort + (cheats ? C.jump : 0), ...(cheats ? { cheat: { at: h } } : {}) };
    if (r.offer !== undefined && h > r.offer) next.offer = undefined;
    patch(r.id, next);
    const now2 = { ...r, ...next } as Race, l = lanes(now2);
    if (cheats) say(h, `${nm(r.rival)}: figures too good to be true`, `${raceSays(r)}: they leapt ahead in one turn. We could look into it.`, 'MEDIUM');
    if (l.us >= 1 || l.them >= 1) { close(now2, l.us >= l.them ? 'won' : 'lost', h); continue; }
    if (h >= r.until) { close(now2, Math.abs(l.us - l.them) < 0.03 ? 'even' : l.us > l.them ? 'won' : 'lost', h); continue; }
    if (r.offer === undefined && l.us - l.them > RACE.offerLead && h - r.from > (r.until - r.from) / 2 && unit(`${r.id}:offer`) < t.warm + 0.2 && r.askedAt !== -1) {
      patch(r.id, { offer: h + RACE.offerTurns * WEEK, askedAt: -1 });
      say(h, `${nm(r.rival)} offers to share`, `${raceSays(r)}: we lead, and they would rather split it than lose it.`, 'MEDIUM');
    }
  }
  if (S().races.length < RACE.atOnce && h / WEEK >= RACE.first && h / WEEK - S().lastRace >= Math.max(RACE.gapLeast, RACE.gap)) {
    const r = newRace(us, h);
    if (r) { useVictories.setState((s) => ({ races: [...s.races, r], seq: s.seq + 1, lastRace: h / WEEK })); say(h, `${nm(r.rival)} races us`, `${raceSays(r)}. It is settled in ${turnsText(Math.round((r.until - r.from) / WEEK))}.`, 'MEDIUM'); }
  }
}
function warn(us: string, h: number, first: boolean): void {
  const told = { ...S().told };
  for (const n of Object.keys(S().facts)) for (const v of VICTORY_IDS) {
    const p = progressOf(n, v), k = `${n}:${v}`, level = VICTORY.warnAt.filter((x) => p >= x).length;
    if (level > (told[k] ?? 0) && !first && (n !== us || level > 1) && (v !== 'prestige' || Object.values(S().facts).every((f) => f.fame <= S().facts[n].fame)))
      say(h, n === us ? `We are close to winning ${VICTORIES[v].won}` : `${nm(n)} is close to winning ${VICTORIES[v].won}`, `${standsOf(n, v)}. ${n === us ? 'Hold on to it.' : COUNTER[v]}`, level >= 2 ? 'HIGH' : 'MEDIUM', 'nation.goal');
    if (level > (told[k] ?? 0)) told[k] = level;
  }
  useVictories.setState({ told });
}
const COUNTER: Record<VictoryId, string> = {
  conquest: 'Arm those they mean to take, or take from them.', economy: 'Embargoes, or a better year of our own, would stop them.', diplomacy: 'Win their friends over, or break the pact.',
  progress: 'Finish our own great works first, or get in the way of theirs.', prestige: 'A better name than theirs would stop them.',
};

/** Once a turn: count, keep the story, let the rivals work, and see whether somebody has won. */
export function victoriesWeek(h: number): void {
  const week = Math.floor(h / WEEK), us = playerActor(), s0 = S();
  if (!us || s0.week === week || gdpOf(us) <= 0) return;
  const first = !s0.start;
  if (first) useVictories.setState({ rivals: pickRivals(us, GAME.rivals), then: owners() });
  useVictories.setState({ week });
  // names: a month's worth, a quarter at a time
  const F = VICTORY.fame, fame = { ...S().fame }, got = takeFame();
  for (const n of field(us)) {
    if (n === us) continue;
    const seeks = S().rivals.find((r) => r.id === n)?.aim === 'prestige', war = Object.values(D().wars).some((w) => w.attacker === n), was = fame[n] ?? openingFame(n);
    const month = fameStep(was, seeks ? F.seeker : F.other) + (war ? F.atWar : 0) + F.infamy * infamyOf(n) - Math.max(0, was - F.fadeFrom) * F.fade;
    fame[n] = Math.max(0, Math.min(F.most, was + (month * 7) / 30 + fameStep(was, got[n] ?? 0)));
  }
  useVictories.setState({ fame });
  const facts = count(us);
  // first in the world, above the mark, fed and solvent: the turns are counted
  const mark = first ? Infinity : wealthMark(), best = Math.max(...Object.values(facts).map((f) => f.gdp)), held: Record<string, number> = {};
  for (const [n, f] of Object.entries(facts)) { const ok = f.gdp >= best && f.gdp >= mark && (n !== us || (useSimStore.getState().treasury >= 0 && (stockView(us).find((r) => r.id === 'FOOD')?.stock ?? 1) > 0)); if (ok) { held[n] = (s0.held[n] ?? 0) + 1; f.held = held[n]; } else f.held = 0; }
  useVictories.setState((s) => ({ facts, held, start: s.start ?? { at: h, gdp: facts[us].gdp, land: facts[us].land, top: best }, story: week % 4 ? s.story : [...s.story, { at: h, gdp: facts[us].gdp, land: facts[us].land, name: facts[us].fame }] }));
  warn(us, h, first);
  if (S().won) { if (S().on) { for (const r of S().rivals) rivalWeek(r, h, week); races(us, h); } return; }
  for (const r of S().rivals) rivalWeek(r, h, week);
  races(us, h);
  const winner = winnerNow(h);
  if (winner) useVictories.setState({ won: { ...winner, at: h } });
}
function winnerNow(h: number): { nation: string; victory: VictoryId } | null {
  const us = playerActor() ?? '', who = Object.keys(S().facts).sort((a, b) => Number(b === us) - Number(a === us));
  for (const victory of VICTORY_IDS) if (victory !== 'prestige') for (const nation of who) if (progressOf(nation, victory) >= 1) return { nation, victory };
  if (h < endAt()) return null;
  return { nation: who.reduce((a, b) => (S().facts[b].fame > S().facts[a].fame ? b : a)), victory: 'prestige' };
}
export const playOn = (): void => useVictories.setState({ on: true });
