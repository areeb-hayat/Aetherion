/**
 * Land let go as a country of its own (docs/SPEC_REALISM.md 7.3): a new one with a name and a flag, one that once stood there, or a country we swallowed whole. It starts as our
 * vassal and may later be set free or taken back in. The world keeps eight places for countries founded in a campaign (sim/sovereignty); one that has lost all its land
 * gives its place back. Saved with the campaign ('aetherion-countries').
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { gameDate } from '@/lib/format';
import { newColour } from '@/config/countryColours';
import { MACRO, FALLBACK } from '@/config/economy';
import { DEFAULT_FLAG, type FlagDesign } from '@/config/flagParts';
import { OLD_STATES, PLAIN_FLAGS, RELEASE as R, type OldState } from '@/config/oldStates';
import { CULTURE_OF, cultureOf } from '@/config/people';
import { TURN_DAYS } from '@/config/stockpiles';
import { lonLatToSphere, spherifyPoint } from '@/map/data/sphere';
import { neighbours } from '@/sim/graph';
import { SPARE_COUNTRIES, isUnfounded, setFounded } from '@/sim/sovereignty';
import { capitalProvinceOf } from '@/sim/territory';
import { flagKey, useMarks } from '@/store/marks';
import { setLordOf } from '@/store/emblemStore';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { gainPrestige, losePrestige } from '@/store/prestige';
import { useSimStore } from '@/store/simStore';
import { addInfamy, endVassal, lordOf, makeVassal, transferByTreaty } from '@/store/statecraft';
import { controllerOf } from '@/store/unitStore';
import { mixOf } from '@/store/peoples';
import { peopleName } from '@/sim/peoples';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { turnWord } from '@/lib/turnText';

export interface Founded { id: string; name: string; /** Whose people they are: how rich, how governed, which ways. */ like: string; pids: number[]; by: string; at: number }
interface State { list: Founded[]; /** Countries of the real world we gave their land back, and when. */ back: Record<string, { by: string; at: number }> }
const fresh = (): State => ({ list: [], back: {} });
export const useCountries = create<State>()(persist(fresh, { name: 'aetherion-countries', version: 1, storage: deferredStorage<State>() }));

const S = () => useCountries.getState(), W = () => useWorldStore.getState(), D = () => useDiplomacyStore.getState(), now = () => useSimStore.getState().gameHours, me = () => playerActor()!;
const nm = (n: string) => W().nations.get(n)?.name ?? n, people = (p: number) => W().provinces.get(p)?.data.population ?? 0;
const sum = (pids: readonly number[]) => pids.reduce((n, p) => n + people(p), 0);
const news = (headline: string, detail: string, pid?: number) => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'DIPLOMATIC', severity: 'HIGH', headline, detail, pid });

/** Bring a founded country into being: its people, its government, its name and its colour. */
function dress(c: Founded): void {
  MACRO[c.id] = { ...(MACRO[c.like] ?? { pc: FALLBACK.perCapita, g: FALLBACK.government }) };
  CULTURE_OF[c.id] = cultureOf(c.like);
  const mine = new Set(c.pids), around = new Set([c.by, c.like]);
  for (const p of c.pids) for (const q of neighbours(p)) { const n = W().provinces.get(q)?.nationId; if (n && !mine.has(q)) around.add(n); }
  W().dress(c.id, { name: c.name, color: newColour(c.id, [...around]), flag: useMarks.getState().flags[c.id] ? flagKey(c.id) : null });
}
setLordOf((n) => lordOf(n));
const publish = () => setFounded(S().list.map((c) => c.id));
publish();
// an order taken back puts the list back as it was: the countries on it stand again under their names
useCountries.subscribe((s, was) => { if (s.list === was.list) return; publish(); for (const c of s.list) if (W().nations.get(c.id)?.name !== c.name) dress(c); });
/** After a game is opened: the founded countries stand again, before the land that changed hands since is dealt out. */
export function restoreCountries(): void {
  publish();
  for (const c of S().list) { dress(c); W().transfer(c.pids, c.id); }
  for (const id of Object.keys(useMarks.getState().flags)) if (!isUnfounded(id)) W().dress(id, { flag: flagKey(id) });
}
export function resetCountries(): void {
  for (const c of S().list) W().dress(c.id, { name: '', flag: null });
  useCountries.setState(fresh(), true); publish();
}

/* ---- which land, and which country ------------------------------------------------------------------------------------------------------ */

const taken = (p: number, by: string) => D().annexations[p]?.to === by;
/** The conquered land of ours that hangs together with this province; just the province when it was always ours. */
export function landAround(pid: number, by = me()): number[] {
  if (!taken(pid, by)) return [pid];
  const seen = new Set([pid]), todo = [pid];
  while (todo.length) for (const q of neighbours(todo.pop()!)) { const p = W().provinces.get(q); if (!seen.has(q) && p && !p.isSea && p.nationId === by && taken(q, by) && controllerOf(q) === by) { seen.add(q); todo.push(q); } }
  return [...seen].sort((a, b) => a - b);
}
const hangs = (pids: readonly number[]): boolean => { const all = new Set(pids), seen = new Set([pids[0]]), todo = [pids[0]]; while (todo.length) for (const q of neighbours(todo.pop()!)) if (all.has(q) && !seen.has(q)) { seen.add(q); todo.push(q); } return seen.size === all.size; };
export interface Candidate { key: string; name: string; says: string; design: FlagDesign | null; /** A country of the real world with no land left. */ real?: string }
const plain = (name: string, field: string, colors: [string, string, string]): FlagDesign => ({ ...structuredClone(DEFAULT_FLAG), name, field, colors });
const near = (pids: readonly number[], s: OldState): boolean => { const at = lonLatToSphere((s.lon * Math.PI) / 180, (s.lat * Math.PI) / 180, 1), c = [0, 0, 0]; for (const p of pids) { const x = W().provinces.get(p)!.centroid, v = spherifyPoint(x[0], x[1], 1); for (let i = 0; i < 3; i++) c[i] += v[i] * Math.max(1, people(p)); } const l = Math.hypot(c[0], c[1], c[2]) || 1; return Math.acos(Math.max(-1, Math.min(1, (c[0] * at[0] + c[1] * at[1] + c[2] * at[2]) / l))) * 6371 <= s.reach; };
const homeOf = (p: number): string => W().home.get(p) ?? W().provinces.get(p)?.nationId ?? '';
/** Who can stand here: a country we swallowed whole, those that once stood there, or a new one named after its greatest place. */
export function candidates(pids: readonly number[], by = me()): Candidate[] {
  if (!pids.length) return [];
  const out: Candidate[] = [], gone = new Set(pids.map(homeOf).filter((n) => n && n !== by && !provincesOf(n).length));
  for (const n of gone) out.push({ key: `real:${n}`, name: nm(n), says: 'Bring it back', design: null, real: n });
  for (const s of OLD_STATES) if (near(pids, s) && !S().list.some((c) => c.name === s.name)) out.push({ key: `old:${s.name}`, name: s.name, says: 'It once stood here', design: plain(s.name, s.field, s.colours) });
  const folk = new Map<string, number>(); for (const p of pids) for (const m of mixOf(p)) folk.set(m.c, (folk.get(m.c) ?? 0) + m.share * people(p)); const top = [...folk].sort((a, b) => b[1] - a[1])[0];
  const first = [...pids].sort((a, b) => people(b) - people(a) || a - b)[0], name = W().provinces.get(first)?.name ?? 'New country', f = PLAIN_FLAGS[first % PLAIN_FLAGS.length];
  if (top && top[1] > sum(pids) * 0.5) { const who = `${peopleName(top[0])} Republic`, g = PLAIN_FLAGS[(first + 1) % PLAIN_FLAGS.length]; if (![...W().nations.values()].some((n) => n.name === who)) out.push({ key: 'folk', name: who, says: 'Named after its people', design: plain(who, g[0], [g[1], g[2], g[3]]) }); }
  if (!out.some((c) => c.name === name)) out.push({ key: 'new', name, says: 'A new country', design: plain(name, f[0], [f[1], f[2], f[3]]) });
  return out;
}
/** Standing it costs us to let go of land that was always ours. */
export const ownCost = (pids: readonly number[], by = me()): number => { const own = pids.filter((p) => !taken(p, by)); return own.length ? Math.round(R.ownLeast + (R.own * 100 * sum(own)) / Math.max(1, sum(provincesOf(by)))) : 0; };
export function releaseWhyNot(pids: readonly number[], by = me()): string | null {
  if (!pids.length) return 'Choose at least one province';
  if (pids.some((p) => W().provinces.get(p)?.nationId !== by || W().provinces.get(p)?.isSea)) return 'Only land that is ours';
  if (pids.some((p) => controllerOf(p) !== by)) return 'The enemy holds part of it';
  if (pids.includes(capitalProvinceOf(by) ?? -1)) return 'Not our capital';
  if (!hangs(pids)) return 'The provinces must hang together';
  if (sum(pids) < R.people) return 'Too few people live there for a country';
  if (sum(pids) > sum(provincesOf(by)) * R.most) return 'That is most of our own country';
  return null;
}
export interface Wish { name: string; design: FlagDesign | null; real?: string }
/** Let it go. It is our vassal from today; what its people held against us is over. */
export function release(pids: readonly number[], wish: Wish, by = me(), how: 'vassal' | 'free' = 'vassal'): { ok: boolean; reason?: string; id?: string } {
  const no = releaseWhyNot(pids, by);
  if (no) return { ok: false, reason: no };
  sweep();
  const name = wish.name.trim().slice(0, 28), id = wish.real ?? SPARE_COUNTRIES.find((x) => isUnfounded(x));
  if (!name) return { ok: false, reason: 'It needs a name' };
  if (!wish.real && [...W().nations.values()].some((n) => n.name.toLowerCase() === name.toLowerCase())) return { ok: false, reason: 'There is a country of that name' };
  if (!id) return { ok: false, reason: 'The world has as many new countries as it can hold' };
  const cost = ownCost(pids, by), homes = new Map<string, number>();
  for (const p of pids) homes.set(homeOf(p), (homes.get(homeOf(p)) ?? 0) + people(p));
  const like = [...homes].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0];
  if (wish.real) useCountries.setState((s) => ({ back: { ...s.back, [id]: { by, at: now() } } }));
  else {
    const c: Founded = { id, name, like, pids: [...pids], by, at: now() };
    useCountries.setState((s) => ({ list: [...s.list, c] }));
    if (wish.design) useMarks.setState((s) => ({ flags: { ...s.flags, [id]: { ...wish.design!, name } } }));
    publish(); dress(c);
  }
  W().transfer(pids, id);
  // nobody took it from anybody any more: the grudge, the unrest and the revolts end here
  useDiplomacyStore.setState((s) => { const annexations = { ...s.annexations }; for (const p of pids) { if (wish.real && homeOf(p) !== id) annexations[p] = { from: homeOf(p), to: id, since: now() }; else delete annexations[p]; } return { annexations, rev: s.rev + 1 }; });
  usePoliticsStore.setState((s) => { const breakaways = { ...s.breakaways }, resentment = { ...s.resentment }; for (const p of pids) { delete breakaways[p]; delete resentment[p]; } return { breakaways, resentment, rev: s.rev + 1 }; });
  if (how === 'vassal') makeVassal(id, by); D().applyDelta(id, by, how === 'vassal' ? R.regard : R.freeRegard / 2);
  if (by === playerActor()) {
    if (cost) losePrestige(cost, `gave away land that was always ours (${name})`);
    useEconomyStore.getState().recompute();
    news(wish.real ? `${name} stands again` : `A new country: ${name}`, how === 'vassal' ? 'It is our vassal: it pays us tribute, starts no wars and joins ours.' : 'It goes its own way.', pids[0]);
  }
  return { ok: true, id };
}

/* ---- afterwards --------------------------------------------------------------------------------------------------------------------------- */

/** Was it let go by us, and when? */
export const freedBy = (id: string): { by: string; at: number } | null => S().list.find((c) => c.id === id) ?? S().back[id] ?? null;
export function setFree(id: string, by = me()): { ok: boolean; reason?: string } {
  if (lordOf(id) !== by) return { ok: false, reason: 'It is not our vassal' };
  endVassal(id, by); D().applyDelta(id, by, R.freeRegard);
  if (by === playerActor()) { gainPrestige(R.freePrestige, `set ${nm(id)} free`); news(`${nm(id)} is free`, 'It pays us nothing more and goes its own way. It will remember who let it.'); }
  return { ok: true };
}
export interface TakeBack { ok: boolean; reason?: string; /** It agrees: the world minds nothing. */ willing: boolean }
export function takeBackOffer(id: string, by = me()): TakeBack {
  const f = freedBy(id), willing = D().opinionOf(id, by) >= R.backRegard;
  if (!f || lordOf(id) !== by) return { ok: false, reason: 'It is not our vassal', willing };
  const wait = f.at + R.backTurns * TURN_DAYS * 24 - now();
  if (wait > 0) return { ok: false, reason: `Let go too short a time ago: ${turnWord(wait / 24)} more`, willing };
  return { ok: true, willing };
}
export function takeBack(id: string, by = me()): TakeBack {
  const o = takeBackOffer(id, by);
  if (!o.ok) return o;
  const pids = [...provincesOf(id)], name = nm(id);
  endVassal(id, by);
  transferByTreaty(id, by, pids, o.willing);
  if (!o.willing) addInfamy(by, R.backInfamy);
  if (by === playerActor()) news(`${name} is part of our country again`, o.willing ? 'Its own people asked for it.' : 'It did not want to come. The world has seen it, and its people must be won over.', pids[0]);
  sweep();
  return o;
}
/** A founded country with no land left gives its place back. */
export function sweep(): void {
  const gone = S().list.filter((c) => !provincesOf(c.id).length);
  if (!gone.length) return;
  // land it lost is remembered as taken from whoever its people were before
  useDiplomacyStore.setState((s) => { const annexations = { ...s.annexations }; for (const [p, a] of Object.entries(annexations)) { const c = gone.find((g) => g.id === a.from); if (c) { if (homeOf(Number(p)) === a.to) delete annexations[Number(p)]; else annexations[Number(p)] = { ...a, from: homeOf(Number(p)) }; } } return { annexations, rev: s.rev + 1 }; });
  for (const c of gone) { W().dress(c.id, { name: '', flag: null }); useMarks.setState((s) => { const flags = { ...s.flags }; delete flags[c.id]; return { flags }; }); }
  useCountries.setState((s) => ({ list: s.list.filter((c) => !gone.includes(c)) })); publish();
}
