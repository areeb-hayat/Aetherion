/**
 * PEOPLES AND FAITHS, AS THEY ARE TODAY (docs/SPEC_DOMINATION.md 14A). Every province is a mix. Whoever moves takes people and faith along, so the mix of a rich city follows the places its
 * newcomers left; missions, schools and bans turn some over; those who are pressed go away. From the mix, the laws and what is done to each people come the wish to leave, unrest, how content a
 * province is and how far it stands behind the government. Each number is worked out from the state, with its causes; what is kept are the mixes, the acts, the laws and the wounds.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { gameDate } from '@/lib/format';
import { ACT, ACTS, ACTS_AT_START, FAITH_LAWS, HARSH, LAW_AT_START, PEOPLES as P, type ActDef, type ActId, type FaithLaw } from '@/config/peoples';
import { baseMix, groupId, groupOf, KEEP, likeCulture, likeFaith, newGroups, peoples, peoplesFile, putNewGroups, restlessAt, WHOLE, type Group } from '@/sim/peoples';
import { addOpinionTerm } from '@/sim/fearChannel';
import { governmentFor, perCapitaFor } from '@/sim/economy';
import { neighbours } from '@/sim/graph';
import { legitimacyOf } from '@/sim/regime';
import { whole, type Bits } from '@/sim/bits';
import { move } from '@/store/census';
import { aiPay } from '@/store/aiTreasury';
import { playerActor } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { usePolicyStore } from '@/store/policyStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { headOf, madeIn, movesRate, peopleOf } from '@/store/provinceLife';
import { useRegimeStore } from '@/store/regimeStore';
import { settlingAt } from '@/store/assimilation';
import { addInfamy } from '@/store/statecraft';
import { useSimStore } from '@/store/simStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';

/** A people ("Tamil") or a faith ("f:hanafi"). */
export type Target = string;
/** What is done, and since when (hours; below nought: always so). */
export type Acts = Partial<Record<ActId, number>>;
interface State {
  week: number;
  /** The mixes that are no longer those of the first day, packed; and the groups that came to be. */ data: string; groups: string[];
  /** By `country|people` or `country|f:faith`. Left out: as on the first day. */ acts: Record<string, Acts>;
  /** Exceptions of single provinces, by `province|people`. */ place: Record<string, Acts>;
  laws: Record<string, FaithLaw>; /** Where a law is going, and when it takes the next step. */ lawTo: Record<string, { to: FaithLaw; at: number }>;
  /** What was done to the people of a province: points, and when. */ grief: Record<number, [number, number]>;
  /** Support won by pressing a minority: points, and when. */ won: Record<string, [number, number]>;
  rev: number;
}
const fresh = (): State => ({ week: -1, data: '', groups: [], acts: {}, place: {}, laws: {}, lawTo: {}, grief: {}, won: {}, rev: 0 });
export const usePeoples = create<State>()(persist(fresh, { name: 'aetherion-peoples', version: 1, storage: deferredStorage<State>() }));
const S = () => usePeoples.getState(), W = () => useWorldStore.getState(), now = () => useSimStore.getState().gameHours, me = () => playerActor() ?? '', TURN = 168;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v), nm = (n: string) => W().nations.get(n)?.name ?? n;
export const resetPeoples = (): void => { usePeoples.setState(fresh(), true); seen = null; forget(); };

/* ---- the mixes ------------------------------------------------------------------------------------------------------------------------------------------ */

/** Pairs of group and share (WHOLE parts), KEEP of them a province, the greatest first. */
let mix = new Uint16Array(0), other = new Uint8Array(0), seen: string | null = null, turns = 0;
function kept(): Uint16Array {
  const { data, groups } = S(), b = baseMix(); if (seen === data && mix.length === b.length) return mix;
  putNewGroups(groups); mix = b.slice(); other = new Uint8Array(b.length / (2 * KEEP)); turns++;
  if (data) { const raw = atob(data), at = (i: number) => raw.charCodeAt(2 * i) | (raw.charCodeAt(2 * i + 1) << 8); for (let i = 0; 2 * i < raw.length; ) { const pid = at(i), n = at(i + 1), o = pid * KEEP * 2; mix.fill(0, o, o + 2 * KEEP); other[pid] = 1; for (let k = 0; k < 2 * n; k++) mix[o + k] = at(i + 2 + k); i += 2 + 2 * n; } }
  seen = data; return mix;
}
function pack(): string {
  const out: number[] = []; for (let pid = 0; pid < other.length; pid++) if (other[pid]) { const o = pid * KEEP * 2; let n = 0; while (n < KEEP && mix[o + 2 * n + 1]) n++; out.push(pid, n); for (let k = 0; k < 2 * n; k++) out.push(mix[o + k]); }
  const bytes = new Uint8Array(out.length * 2); out.forEach((v, i) => { bytes[2 * i] = v & 255; bytes[2 * i + 1] = v >> 8; }); let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s);
}
/** Shares of the groups of a province, the greatest first. */
export function sharesAt(pid: number): [number, number][] { const m = kept(), o = pid * KEEP * 2, l: [number, number][] = []; for (let k = 0; k < KEEP && m[o + 2 * k + 1]; k++) l.push([m[o + 2 * k], m[o + 2 * k + 1] / WHOLE]); return l; }
/** Put a mix down (any weights): the greatest KEEP of them, in whole parts. The caller packs. */
function put(pid: number, w: Map<number, number>): void {
  let all = 0; for (const n of w.values()) all += n; if (!(all > 0)) return;
  let l = [...w].filter(([, n]) => n / all >= P.least / 1000 / 2).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, P.most); const sum = l.reduce((t, [, n]) => t + n, 0); l = l.map(([g, n]) => [g, Math.round((WHOLE * n) / sum)]); l[0][1] += WHOLE - l.reduce((t, [, n]) => t + n, 0);
  const o = pid * KEEP * 2; mix.fill(0, o, o + 2 * KEEP); l.forEach(([g, n], k) => { mix[o + 2 * k] = g; mix[o + 2 * k + 1] = n; }); other[pid] = 1;
}
let held = 0, dirty = false;
/** Many moves at once: the mixes are packed for the save once, at the end. */
export function together(f: () => void): void { held++; try { f(); } finally { held--; if (!held && dirty) save(); } }
const save = (more: Partial<State> = {}): void => { if (held) { dirty = true; turns++; return; } dirty = false; const data = pack(); seen = data; turns++; usePeoples.setState((s) => ({ ...more, data, groups: newGroups(), rev: s.rev + 1 })); };
export interface Part { c: string; f: string; share: number }
export const mixOf = (pid: number): Part[] => sharesAt(pid).map(([g, share]) => ({ ...groupOf(g), share }));
export interface Top { c: string; f: string; /** Their shares. */ cs: number; fs: number }
const best = (m: Map<string, number>): [string, number] => { let k = '', n = -1; for (const [a, b] of m) if (b > n || (b === n && a < k)) { k = a; n = b; } return [k, n]; };
/** The greater part of a province: its people, and its faith. */
export function topOf(pid: number): Top | null {
  const l = sharesAt(pid); if (!l.length) return null; const cs = new Map<string, number>(), fs = new Map<string, number>(); for (const [g, n] of l) { const x = groupOf(g); cs.set(x.c, (cs.get(x.c) ?? 0) + n); fs.set(x.f, (fs.get(x.f) ?? 0) + n); }
  const [c, a] = best(cs), [f, b] = best(fs); return { c, f, cs: a, fs: b };
}

/* ---- a country ------------------------------------------------------------------------------------------------------------------------------------------- */

export interface Folk { c: string; f: string; people: number; /** Shares, the greatest first. */ cultures: [string, number][]; faiths: [string, number][] }
let folk: { key: number; by: Map<string, Folk | null> } = { key: -1, by: new Map() }, home: Map<string, { c: string; f: string }> | null = null, wishes: { key: number; at: Float32Array } = { key: -1, at: new Float32Array(0) };
function forget(): void { folk = { key: -1, by: new Map() }; wishes = { key: -1, at: new Float32Array(0) }; home = null; for (const m of [memoLike, memoRegard]) m.clear(); }
/** Changes whenever who lives where, or what is done to them, may have changed. (Asked very often: numbers, not a text.) */
let mark = 0, m0 = -1, m1 = -1, m2 = -1, m3 = -1;
const stamp = (): number => { kept(); const a = Math.floor(now() / TURN + 1e-6), b = W().sovereigntyRev, c = S().rev; if (m0 !== turns || m1 !== a || m2 !== b || m3 !== c) { m0 = turns; m1 = a; m2 = b; m3 = c; mark++; } return mark; };
/** Who lives in a country today. Its own people and its own faith are the greatest. */
export function folkOf(nation: string): Folk | null {
  const key = stamp(); if (folk.key !== key) { folk = { key, by: new Map() }; memoLike.clear(); memoRegard.clear(); }
  let v = folk.by.get(nation); if (v !== undefined) return v;
  const cs = new Map<string, number>(), fs = new Map<string, number>(); let all = 0; const m = kept(), prov = W().provinces;
  for (const pid of provincesOf(nation)) { const p = prov.get(pid); if (!p || p.isSea || !(p.data.population > 0)) continue; const n = peopleOf(pid), o = pid * KEEP * 2; all += n; for (let k = 0; k < KEEP && m[o + 2 * k + 1]; k++) { const g = groupOf(m[o + 2 * k]), s = (n * m[o + 2 * k + 1]) / WHOLE; cs.set(g.c, (cs.get(g.c) ?? 0) + s); fs.set(g.f, (fs.get(g.f) ?? 0) + s); } }
  const list = (x: Map<string, number>): [string, number][] => [...x].map(([k, n]): [string, number] => [k, n / all]).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)); const c = list(cs), f = list(fs);
  v = c.length ? { c: c[0][0], f: f[0][0], people: all, cultures: c, faiths: f } : null; folk.by.set(nation, v); return v;
}
/** Whose land it was on the first day, and what was the greater part there: never changes in a campaign. */
function homeFolk(nation: string): { c: string; f: string } | null {
  if (!home) {
    home = new Map(); const sums = new Map<string, [Map<string, number>, Map<string, number>]>(), b = baseMix(), w = W();
    for (const p of w.provinces.values()) { const n = w.home.get(p.id) ?? p.nationId; if (p.isSea || !n || !(p.data.population > 0)) continue; const s = sums.get(n) ?? sums.set(n, [new Map(), new Map()]).get(n)!, o = p.id * KEEP * 2; for (let k = 0; k < KEEP && b[o + 2 * k + 1]; k++) { const g = groupOf(b[o + 2 * k]), v = p.data.population * b[o + 2 * k + 1]; s[0].set(g.c, (s[0].get(g.c) ?? 0) + v); s[1].set(g.f, (s[1].get(g.f) ?? 0) + v); } }
    for (const [n, [c, f]] of sums) if (c.size) home.set(n, { c: best(c)[0], f: best(f)[0] });
  }
  return home.get(nation) ?? null;
}

/* ---- laws and acts ---------------------------------------------------------------------------------------------------------------------------------------- */

export const faithLaw = (nation: string): FaithLaw => S().laws[nation] ?? LAW_AT_START[nation] ?? 2;
export const isHarsh = (nation: string): boolean => HARSH.has(governmentFor(nation)) || faithLaw(nation) === 4;
/** (Never written into: whoever changes acts makes a copy.) */
const startMemo = new Map<string, Map<Target, Acts>>();
const startActs = (nation: string, t: Target): Acts => { let m = startMemo.get(nation); if (!m) startMemo.set(nation, (m = new Map())); let v = m.get(t); if (!v) m.set(t, (v = startOf(nation, t))); return v; };
const startOf = (nation: string, t: Target): Acts => { const a = ACTS_AT_START[nation], l = a?.[t] ?? (t.startsWith('f:') ? a?.['f:*'] : a?.['*']); return l ? Object.fromEntries(l.map((x) => [x, -1])) : {}; };
/** What a country does with a people or a faith. */
let onAll: { of: unknown; by: Map<string, Map<Target, Acts>> } = { of: null, by: new Map() }, setHere: { of: unknown; pids: Set<number> } = { of: null, pids: new Set() };
export function actsOn(nation: string, t: Target): Acts {
  // (asked for every group of every province: kept by country and people until an act changes)
  const acts = S().acts; if (onAll.of !== acts) onAll = { of: acts, by: new Map() }; let m = onAll.by.get(nation); if (!m) onAll.by.set(nation, (m = new Map()));
  let v = m.get(t); if (!v) m.set(t, (v = acts[`${nation}|${t}`] ?? startActs(nation, t))); return v;
}
/** The same in one province, where it may be another. */
export function actsAt(pid: number, nation: string, t: Target): Acts {
  const place = S().place; if (setHere.of !== place) setHere = { of: place, pids: new Set(Object.keys(place).map((k) => parseInt(k, 10))) };
  return (setHere.pids.has(pid) ? place[`${pid}|${t}`] : undefined) ?? actsOn(nation, t);
}
const felt = (since: number, h: number): number => (since < 0 ? 1 : clamp((h - since) / (P.felt * TURN), 0, 1));
/** Self-rule is for places where they are the greater part. */
const holds = (id: ActId, share: number): boolean => id !== 'selfrule' || share >= 0.4;
/** Countries that do anything at all with a people of theirs: most do not, and are asked thousands of times a turn. */
let busy: { acts: unknown; place: unknown; of: Set<string>; places: boolean } = { acts: null, place: null, of: new Set(), places: false };
function actsSomewhere(nation: string): boolean {
  const s = S(); if (busy.acts !== s.acts || busy.place !== s.place) busy = { acts: s.acts, place: s.place, of: new Set([...Object.keys(ACTS_AT_START), ...Object.keys(s.acts).map((k) => k.slice(0, k.indexOf('|')))]), places: Object.keys(s.place).length > 0 };
  return busy.places || busy.of.has(nation);
}
const NOTHING: Doing[] = [];
interface Doing { act: ActDef; felt: number; /** How fast it still changes people: what has gone on for a lifetime has done most of its work. */ pace: number }
function doing(pid: number, nation: string, g: Group, share: number, start = false): readonly Doing[] {
  if (start ? !ACTS_AT_START[nation] : !actsSomewhere(nation)) return NOTHING;
  const own = start ? homeFolk(nation) : folkOf(nation), h = now(), out: Doing[] = []; if (!own) return out;
  for (const t of [g.c !== own.c ? g.c : '', g.f !== own.f ? `f:${g.f}` : '']) if (t) { const a = start ? startActs(nation, t) : actsAt(pid, nation, t); for (const id in a) if (holds(id as ActId, share)) out.push({ act: ACT[id as ActId], felt: felt(a[id as ActId]!, h), pace: a[id as ActId]! < 0 ? P.old : felt(a[id as ActId]!, h) }); }
  return out;
}
export function actWhyNot(nation: string, t: Target, id: ActId): string | null {
  const a = ACT[id], own = folkOf(nation); if (!own) return 'Nobody lives here'; if ((a.on === 'faith') !== t.startsWith('f:')) return 'Not for them';
  if (t === own.c || t === `f:${own.f}`) return 'They are the greater part of the country';
  if (a.harsh && !isHarsh(nation)) return 'Only a government that rules by force does this'; if (id === 'force' && ![0, 4].includes(faithLaw(nation))) return 'Only under religious law, or where no religion is allowed';
  if ((id === 'noworship' || id === 'force') && t === 'f:none') return 'They have no houses of prayer';
  return null;
}
/** Begin or end an act for a people or a faith: in the whole country, or in one province. What cannot stand beside it ends. */
export function setAct(nation: string, t: Target, id: ActId, on: boolean, pid?: number): { ok: boolean; reason?: string } {
  const no = on ? actWhyNot(nation, t, id) : null; if (no) return { ok: false, reason: no };
  const had = pid === undefined ? actsOn(nation, t) : actsAt(pid, nation, t), next: Acts = { ...had }; if (on === (id in had)) return { ok: true };
  if (on) { for (const x of ACT[id].not ?? []) delete next[x]; for (const a of ACTS) if (a.id in next && a.not?.includes(id)) delete next[a.id]; next[id] = now(); } else delete next[id];
  usePeoples.setState((s) => (pid === undefined ? { acts: { ...s.acts, [`${nation}|${t}`]: next }, rev: s.rev + 1 } : { place: { ...s.place, [`${pid}|${t}`]: next }, rev: s.rev + 1 }));
  // the world hears of it
  if (on && ACT[id].harsh && pid === undefined) addInfamy(nation, -ACT[id].regard / 4);
  // the majority closes ranks behind a harsh government; it fades
  if (on && ACT[id].home > 0 && pid === undefined && isHarsh(nation)) { const share = (t.startsWith('f:') ? folkOf(nation)!.faiths : folkOf(nation)!.cultures).find(([k]) => k === t.replace('f:', ''))?.[1] ?? 0; if (share >= 0.002) win(nation, ACT[id].home); }
  return { ok: true };
}
export const win = (nation: string, points: number): void => usePeoples.setState((s) => ({ won: { ...s.won, [nation]: [Math.min(P.homeMost, homeSupport(nation) + points), now()] }, rev: s.rev + 1 }));
export const homeSupport = (nation: string): number => { const x = S().won[nation]; return x ? x[0] * clamp(1 - (now() - x[1]) / (P.homeTurns * TURN), 0, 1) : 0; };
/** Something was done to the people of a province that they will not forget soon. */
export const grieve = (pid: number, points: number): void => usePeoples.setState((s) => ({ grief: { ...s.grief, [pid]: [clamp(griefAt(pid) + points, -30, P.wish.grief), now()] }, rev: s.rev + 1 }));
const GRIEF_HOURS = 30 * 8640;
export const griefAt = (pid: number): number => { const x = S().grief[pid]; return x ? x[0] * clamp(1 - (now() - x[1]) / GRIEF_HOURS, 0, 1) : 0; };
/** Move the law on religion: a step in half a year. */
export function setFaithLaw(nation: string, to: FaithLaw): { ok: boolean; reason?: string } {
  const at = faithLaw(nation); usePeoples.setState((s) => { const lawTo = { ...s.lawTo }; if (to === at) delete lawTo[nation]; else lawTo[nation] = { to, at: lawTo[nation]?.at ?? now() + P.lawTurns * TURN }; return { lawTo, rev: s.rev + 1 }; }); return { ok: true };
}

/* ---- the wish to leave -------------------------------------------------------------------------------------------------------------------------------------- */

export interface Cause { label: string; points: number }
/** How strange a group is to a country, and what is done to it. `start`: as it stood on the first day. */
function strange(pid: number, nation: string, g: Group, share: number, start: boolean, parts?: Cause[]): number {
  const own = start ? homeFolk(nation) : folkOf(nation); if (!own) return 0; const law = FAITH_LAWS[start ? (LAW_AT_START[nation] ?? 2) : faithLaw(nation)]; let v = 0;
  const add = (label: string, points: number) => { if (points) { v += points; parts?.push({ label, points }); } }, c = likeCulture(g.c, own.c), f = likeFaith(g.f, own.f);
  add(c === 0 ? 'A people unlike the rest of the country' : 'A people of their own', c === 1 ? 0 : c ? P.wish.related : P.wish.foreign); add(f ? 'Another branch of our faith' : 'Another faith', f === 1 ? 0 : f ? P.wish.branch : P.wish.faith);
  if (f < 1) add(`The law: ${law.label.toLowerCase()}`, law.others * (f ? 0.5 : 1)); if (g.f !== 'none') add('Faith is not free', law.all);
  for (const d of doing(pid, nation, g, share, start)) add(d.act.label, d.act.wish * d.felt);
  return v;
}
const isOwn = (g: Group, own: Folk): boolean => g.c === own.c && g.f === own.f;
/** What a group in a province wants, 0 (glad to belong) to 100 (a country of its own), with its causes. */
export function groupWish(pid: number, g: Group, share: number, parts?: Cause[]): number {
  const p = W().provinces.get(pid), n = p?.nationId ?? '', own = n ? folkOf(n) : null; if (!p || !own || isOwn(g, own)) return 0;
  let v = strange(pid, n, g, share, false, parts); const add = (label: string, points: number) => { if (Math.abs(points) >= 0.5) { v += points; parts?.push({ label, points }); } };
  // what a real restless region wants beyond what these rules see: kept from the first day
  const was = restlessAt(pid), b = baseMix(), first = was ? groupOf(b[pid * KEEP * 2]) : null; if (first && first.c === g.c) { const at = W().home.get(pid) ?? n; add('An old dream of their own country', Math.max(0, was - strange(pid, at, g, share, true))); }
  const taken = settlingAt(pid); if (taken) add('We took this land', P.wish.taken * (1 - taken.done));
  const rich = perCapitaFor(n); if (rich > 0) add('Poorer than the rest of the country', P.wish.poor * clamp(Math.log(rich / Math.max(1, headOf(p))) / 0.7, 0, 1));
  if (likeCulture(g.c, own.c) < 1 && kinBeside(pid, g.c)) add('Their kin rule the country next door', P.wish.kin);
  const open = usePolicyStore.getState().levelsOf(n).LIBERTIES; if (open) add(open > 0 ? 'An open society' : 'A police state', P.wish.free * open);
  const g0 = griefAt(pid); add(g0 < 0 ? 'What was done for them' : 'What was done to them', g0); return clamp(v, 0, 100);
}
/** The country next door whose own people live here too. */
export function kinBeside(pid: number, c: string): string | null { const own = W().provinces.get(pid)?.nationId; for (const q of neighbours(pid)) { const n = W().provinces.get(q)?.nationId; if (n && n !== own && folkOf(n)?.c === c) return n; } return null; }
/** How much a province wants to leave: as much as its strangers do, as far as they are the greater part. Our own people only in a collapse. */
export function wishOf(pid: number): number {
  const key = stamp(), size = baseMix().length / (2 * KEEP); if (wishes.key !== key || wishes.at.length !== size) wishes = { key, at: new Float32Array(size).fill(-1) };
  if (!(pid < size)) return 0; if (wishes.at[pid] >= 0) return wishes.at[pid]; wishes.at[pid] = 0; // (its own unrest asks for it)
  const n = W().provinces.get(pid)?.nationId ?? '', own = n ? folkOf(n) : null; let v = 0, foreign = 0; if (own) for (const [i, s] of sharesAt(pid)) { const g = groupOf(i); if (g.c === own.c && g.f === own.f) continue; const k = g.c === own.c ? 0.5 : 1; foreign += s * k; v += s * k * groupWish(pid, g, s); }
  return (wishes.at[pid] = foreign > 0.02 ? (v / foreign) * clamp(foreign / P.full, 0, 1) : 0);
}
/** Does it want a country of its own? Most have too few strangers to come so far, and are not asked further. */
export function wantsOut(pid: number): boolean {
  const own = folkOf(W().provinces.get(pid)?.nationId ?? ''); if (!own) return false; let foreign = 0; for (const [i, s] of sharesAt(pid)) { const g = groupOf(i); if (g.c !== own.c) foreign += s; else if (g.f !== own.f) foreign += s * 0.5; }
  return (foreign / P.full) * 100 >= P.leave.from && wishOf(pid) >= P.leave.from;
}
/** The peoples of a province, each with what it wants. */
export const wantsOf = (pid: number): (Part & { wish: number; own: boolean; causes: Cause[] })[] => { const own = folkOf(W().provinces.get(pid)?.nationId ?? ''); return mixOf(pid).map((x) => { const causes: Cause[] = [], wish = groupWish(pid, x, x.share, causes); return { ...x, wish, own: !!own && isOwn(x, own), causes }; }); };
export const wishWords = (v: number): string => (v < P.steps[0] ? 'Glad to belong' : v < P.steps[1] ? 'Want their rights' : v < P.steps[2] ? 'Want to rule themselves' : 'Want a country of their own');
/** Unrest that comes from all this. */
function unrestFrom(pid: number): number {
  const n = W().provinces.get(pid)?.nationId ?? '', own = n ? folkOf(n) : null; if (!own) return 0; let v = Math.max(0, wishOf(pid) - P.unrest.from) * P.unrest.a;
  for (const [i, s] of sharesAt(pid)) { const g = groupOf(i); if (!isOwn(g, own)) for (const d of doing(pid, n, g, s)) if (d.felt < 1 || d.act.anger > 0) v += s * d.act.anger * (d.act.anger < 0 ? 0 : 0.4 + 0.6 * d.felt); }
  return v;
}

/* ---- how a province stands ------------------------------------------------------------------------------------------------------------------------------------ */

/** How content the people of a province are, 0 to 100. */
export const contentOf = (pid: number): number => { const p = W().provinces.get(pid); return p ? 100 - usePoliticsStore.getState().unrestOf(p) : 0; };
let trust = { key: '', by: new Map<string, number>() };
const trustOf = (n: string): number => { const key = `${Math.floor(now() / TURN + 1e-6)}`; if (trust.key !== key) trust = { key, by: new Map() }; let v = trust.by.get(n); if (v === undefined) trust.by.set(n, (v = legitimacyOf(useRegimeStore.getState().factsFor(n, now())))); return v; };
/** How far a province stands behind the government, 0 to 100: the country's support, and what is better or worse there than elsewhere. */
export function supportOf(pid: number, parts?: Cause[]): number {
  const p = W().provinces.get(pid), n = p?.nationId ?? '', own = n ? folkOf(n) : null; if (!p || !own || p.isSea) return 0; let v = trustOf(n); parts?.push({ label: 'Support in the whole country', points: v });
  const add = (label: string, points: number) => { if (Math.abs(points) >= 0.5) { v += points; parts?.push({ label, points }); } };
  const content = contentOf(pid); add(content >= 70 ? 'People live well here' : 'People are not content', (content - 70) * 0.45);
  let theirs = 0, foreign = 0; for (const [i, s] of sharesAt(pid)) { const g = groupOf(i); if (isOwn(g, own)) continue; foreign += s; theirs += s * groupWish(pid, g, s); } add('What its peoples want', -theirs * 0.4); if (faithLaw(n) >= 3) add('Our faith comes first', 5 * (1 - foreign));
  const head = perCapitaFor(n); if (head > 0) add(headOf(p) > head ? 'It earns more than most' : 'It earns less than most', 6 * clamp(Math.log(headOf(p) / head), -1, 1)); return clamp(v, 0, 100);
}

/* ---- between countries ------------------------------------------------------------------------------------------------------------------------------------------ */

const memoLike = new Map<string, number>(), memoRegard = new Map<string, number>();
/** How near two countries are, 0 to 1: their peoples and their faiths. */
export function kinship(a: string, b: string): number {
  const x = folkOf(a), y = folkOf(b), k = `${a}>${b}`; let v = memoLike.get(k); if (v === undefined) { v = x && y ? 0.55 * likeCulture(x.c, y.c) + 0.45 * (x.f === 'none' ? 0 : likeFaith(x.f, y.f)) : 0; memoLike.set(k, v); } return v;
}
/** What `a` thinks of `b` for its people, its faith, its law, and for what it does to our kin there. */
function regardFor(a: string, b: string): number {
  if (!peoplesFile.on) return 0; const x = folkOf(a), y = folkOf(b), k = `${a}>${b}`; if (!x || !y || a === b) return 0; let v = memoRegard.get(k); if (v !== undefined) return v;
  const c = likeCulture(x.c, y.c), f = likeFaith(x.f, y.f), R = P.regard, L = FAITH_LAWS[faithLaw(b)], believes = faithLaw(a) >= 2 && x.f !== 'none';
  v = (c === 1 ? R.culture : c ? R.family : 0) + (x.f === 'none' ? 0 : f === 1 ? R.faith : f ? R.branch : 0) + (believes && f > 0 ? L.same * f : f === 0 ? L.strange : 0);
  // our kin there: what they have, and what they suffer
  for (const [t, share] of [[x.c, y.cultures.find(([q]) => q === x.c)?.[1] ?? 0], [`f:${x.f}`, y.faiths.find(([q]) => q === x.f)?.[1] ?? 0]] as [string, number][]) if (share > 0.004 && t !== y.c && t !== `f:${y.f}` && t !== 'f:none') for (const id in actsOn(b, t)) { const r = ACT[id as ActId].regard; v += t.startsWith('f:') && r < 0 && !believes ? r * 0.3 : r; }
  v = Math.round(clamp(v, -R.most, R.most)); memoRegard.set(k, v); return v;
}
addOpinionTerm(regardFor, 'Peoples and faiths');

/* ---- what the layers below ask ------------------------------------------------------------------------------------------------------------------------------------ */

peoples.unrest = (pid) => (peoplesFile.on ? unrestFrom(pid) : 0);
peoples.kin = (a, b) => (peoplesFile.on ? kinship(a, b) : 0);
peoples.like = (pid, nation) => { const y = folkOf(nation); if (!y) return 0.5; let v = 0; for (const [i, s] of sharesAt(pid)) { const g = groupOf(i); v += s * (0.6 * likeCulture(g.c, y.c) + 0.4 * likeFaith(g.f, y.f)); } return v; };
peoples.home = homeSupport;
let called = { key: -1, by: new Map<string, number>() };
peoples.willing = (n) => {
  if (!peoplesFile.on) return 1; const key = stamp(); if (called.key !== key) called = { key, by: new Map() }; let v = called.by.get(n); if (v !== undefined) return v; let all = 0, away = 0;
  for (const pid of provincesOf(n)) { const k = W().provinces.get(pid)?.data.population ?? 0; all += k; away += k * clamp((wishOf(pid) - P.steps[0]) / (100 - P.steps[0]), 0, 1); }
  called.by.set(n, (v = 1 - P.service.stay * (all ? away / all : 0))); return v;
};
peoples.heart = (n, foe) => { if (!peoplesFile.on) return 1; const a = folkOf(n), b = folkOf(foe); return !a || !b || a.c === b.c ? 1 : 1 - P.service.kin * (a.cultures.find(([c]) => c === b.c)?.[1] ?? 0); };
peoples.research = (n) => FAITH_LAWS[faithLaw(n)].research;
let bills = { key: -1, by: new Map<string, number>() };
/** What its acts cost a country in a year, for each people by what they make: against those of the first day, which its budget holds already. */
peoples.bill = (nation) => {
  const key = stamp(); if (bills.key !== key) bills = { key, by: new Map() }; let v = bills.by.get(nation); if (v !== undefined) return v; v = 0;
  if (peoplesFile.on && (ACTS_AT_START[nation] || Object.keys(S().acts).some((k) => k.startsWith(`${nation}|`)) || Object.keys(S().place).length)) for (const pid of provincesOf(nation)) { const p = W().provinces.get(pid); if (!p || p.isSea) continue; let k = 0; for (const [i, s] of sharesAt(pid)) { const g = groupOf(i); for (const d of doing(pid, nation, g, s)) k += s * d.act.cost * d.felt; if (W().home.get(pid) === nation || !W().home.has(pid)) for (const d of doing(pid, nation, g, s, true)) k -= s * d.act.cost; } if (k) v += k * madeIn(pid); }
  bills.by.set(nation, v); return v;
};
/** The yearly price of one act for a people or a faith (below nought it brings money). */
export function actPrice(nation: string, t: Target, id: ActId): number { let v = 0; for (const pid of provincesOf(nation)) { let k = 0; for (const [i, s] of sharesAt(pid)) { const g = groupOf(i); if ((t.startsWith('f:') ? `f:${g.f}` === t : g.c === t) && holds(id, s)) k += s; } if (k) v += k * madeIn(pid) * ACT[id].cost; } return v; }

/* ---- time ------------------------------------------------------------------------------------------------------------------------------------------------------------ */

/** Where those who are driven to leave go: the nearest place of their own people in another country, else of their faith. */
export function refugeFor(pid: number, g: Group): number | null {
  const p = W().provinces.get(pid)!, own = p.nationId, at = p.centroid; let to: string | null = null, score = 0;
  for (const n of W().nations.keys()) { if (n === own || !provincesOf(n).length) continue; const y = folkOf(n); if (!y) continue; const near = neighbourOf(pid, n) ? 0.3 : 0, s = (y.c === g.c ? 1.2 : 0.35 * likeCulture(y.c, g.c)) + (y.f === g.f ? 0.4 : 0.2 * likeFaith(y.f, g.f)) + near + (y.cultures.some(([c, v]) => c === g.c && v > 0.01) ? 0.4 : 0); if (s > score) { score = s; to = n; } }
  if (!to || score < 0.5) return null; let q = -1, far = Infinity; for (const x of provincesOf(to)) { const o = W().provinces.get(x)!; if (o.isSea || peopleOf(x) < 50_000) continue; const d = (o.centroid[0] - at[0]) ** 2 + (o.centroid[1] - at[1]) ** 2 + (topOf(x)?.c === g.c ? 0 : 0.02); if (d < far) { far = d; q = x; } }
  return q < 0 ? null : q;
}
const neighbourOf = (pid: number, n: string): boolean => neighbours(pid).some((q) => W().provinces.get(q)?.nationId === n);
/** `n` people of a group have come to a province (it counts them already): they are part of it from now on. */
function comeTo(pid: number, g: number, n: number): void { const all = Math.max(0, peopleOf(pid) - n), w = new Map(sharesAt(pid).map(([i, s]): [number, number] => [i, s * all])); w.set(g, (w.get(g) ?? 0) + n); put(pid, w); }

/** People of one group leave a province for another (over a border too), and take their people and faith along. The caller saves. Says how many. */
export function resettle(from: number, to: number, g: Group, n: number, zoneFrom?: number, zoneTo?: number): number {
  kept(); const i = groupId(g.c, g.f), l = sharesAt(from), all = peopleOf(from), has = (l.find(([x]) => x === i)?.[1] ?? 0) * all, k = move(from, to, Math.min(n, has), zoneFrom, zoneTo); if (!k) return 0;
  put(from, new Map(l.map(([x, s]): [number, number] => [x, s * all - (x === i ? k : 0)]))); comeTo(to, i, k); return k;
}
export const saveMix = (): void => save();
/** Change the weights of a province by hand (settlers, the dead of one people). */
export function reweigh(pid: number, f: (g: Group, share: number) => number): void { kept(); put(pid, new Map(sharesAt(pid).map(([i, s]): [number, number] => [i, Math.max(0, f(groupOf(i), s))]))); }

/** A thirteenth of the world each turn, as the provinces grow (store/provinceLife). */
export function peoplesTurn(h: number): void { whole(peoplesSteps(h)); }
export function* peoplesSteps(h: number): Bits {
  const wk = Math.floor(h / TURN + 1e-6), had = S().week; if (!peoplesFile.on || had >= wk) return; if (had < 0) { usePeoples.setState({ week: wk }); return; }
  lawsTurn(h); yield;
  kept(); const dt = 13 / 52, byNation = new Map<string, Map<number, number>>(), w = W(), ids: number[] = []; let i = 0; for (const p of w.provinces.values()) if (!p.isSea && p.nationId && p.data.population > 0 && i++ % 13 === wk % 13) ids.push(p.id); let changed = false, k = 0;
  /** What those who leave the poorer places of a country are, all together. */
  const leaving = (n: string): Map<number, number> => { let m = byNation.get(n); if (!m) { m = new Map(); for (const pid of provincesOf(n)) { const r = movesRate(pid); if (r < 0) { const out = -r * peopleOf(pid); for (const [g, s] of sharesAt(pid)) m.set(g, (m.get(g) ?? 0) + out * s); } } const t = [...m.values()].reduce((a, b) => a + b, 0) || 1; for (const [g, v] of m) m.set(g, v / t); byNation.set(n, m); } return m; };
  for (const pid of ids) {
    if (++k % 150 === 0) yield; const n = w.provinces.get(pid)!.nationId, own = folkOf(n), l = sharesAt(pid), way = settlingAt(pid)?.way; if (!own || !l.length) continue;
    const m = new Map(l); let moved = false;
    // newcomers: more than half from round about, the rest from the whole country
    const r = (movesRate(pid) / 100) * dt; if (r > 0) { const near = new Map<number, number>(); let t = 0; for (const q of neighbours(pid)) if (w.provinces.get(q)?.nationId === n) { const out = Math.max(0, -movesRate(q)) * peopleOf(q); if (out > 0) { t += out; for (const [g, s] of sharesAt(q)) near.set(g, (near.get(g) ?? 0) + out * s); } } const far = leaving(n), a = t > 0 ? 0.6 : 0; for (const [g, v] of near) m.set(g, (m.get(g) ?? 0) + (r * a * v) / t); for (const [g, v] of far) m.set(g, (m.get(g) ?? 0) + r * (1 - a) * v); moved = far.size > 0 || t > 0; }
    // those who come over to us, and those who go
    for (const [g, s] of l) {
      const x = groupOf(g); if (isOwn(x, own)) continue; let c = 0, f = 0, flee = 0; for (const d of doing(pid, n, x, s)) { if (d.act.on === 'culture') c += d.act.speed * d.pace; else f += d.act.speed * d.pace; flee += d.act.flee * d.pace; } if (way) c += P.ways[way]; if (!c && !f && !flee) continue; moved = true;
      const pace = (like: number) => dt * (like ? P.near : P.far) * (s + 0.12), have = () => m.get(g) ?? 0, turn = (to: number, by: number) => { const v = Math.min(have(), by); m.set(g, have() - v); m.set(to, (m.get(to) ?? 0) + v); };
      if (c && x.c !== own.c) turn(groupId(own.c, x.f), c * pace(likeCulture(x.c, own.c))); if (f && x.f !== own.f) turn(groupId(x.c, own.f), f * pace(likeFaith(x.f, own.f)));
      const gone = Math.min(have(), flee * dt * s); if (gone > 0.0001) { const to = refugeFor(pid, x); if (to !== null) { const k2 = move(pid, to, gone * peopleOf(pid)); if (k2) { m.set(g, have() - gone); comeTo(to, g, k2); } } }
    }
    if (moved) { put(pid, m); changed = true; }
  }
  yield;
  // the others pay for what they do; ours stands in the budget
  for (const n of new Set([...Object.keys(ACTS_AT_START), ...Object.keys(S().acts).map((x) => x.slice(0, x.indexOf('|')))])) if (n !== me()) { const b = peoples.bill(n) / 52; if (b > 0) aiPay(n, b); }
  yield;
  if (changed) save({ week: wk }); else usePeoples.setState({ week: wk });
}
/** (Asked every day: a law comes into force in the turn it was promised for.) */
export function lawsTurn(h: number): void {
  for (const [n, x] of Object.entries(S().lawTo)) {
    if (h < x.at) continue; const at = faithLaw(n), to = (at + Math.sign(x.to - at)) as FaithLaw; usePeoples.setState((s) => { const lawTo = { ...s.lawTo }; if (to === x.to) delete lawTo[n]; else lawTo[n] = { to: x.to, at: h + P.lawTurns * TURN }; return { laws: { ...s.laws, [n]: to }, lawTo, rev: s.rev + 1 }; });
    if (to > at) win(n, FAITH_LAWS[to].support / 2); if (n === me()) useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'DOMESTIC', severity: 'MEDIUM', headline: `The law on religion: ${FAITH_LAWS[to].label.toLowerCase()}`, detail: FAITH_LAWS[to].says }); else if (to === 4 || to === 0) useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'DIPLOMATIC', severity: 'LOW', headline: `${nm(n)}: ${FAITH_LAWS[to].label.toLowerCase()}`, detail: FAITH_LAWS[to].says });
  }
}
