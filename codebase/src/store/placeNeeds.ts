/**
 * WHAT PLACES LACK, AND ASK FOR (config/placeNeeds). A named province of ours asks for what it really misses: never for what stands there, never for what cannot stand there. We promise it, offer
 * something smaller, or say no. A kept word makes a place loyal and lets it grow faster for years; a broken one is remembered next door too.
 */
import { BUILDING_BY_CODE } from '@/config/buildings';
import { GROUPS, HOME } from '@/config/home';
import { LACKS, NOES, PLEA, type LackId, type NoId } from '@/config/placeNeeds';
import { compact, gameDate } from '@/lib/format';
import { onRiver } from '@/sim/buildings';
import { perCapitaFor } from '@/sim/economy';
import { neighbours } from '@/sim/graph';
import { devIndex } from '@/config/economy';
import { baseInfra } from '@/sim/infrastructure';
import { unit } from '@/sim/people';
import { pledges } from '@/sim/pledges';
import { townsDark } from '@/sim/powerChannel';
import { unmetOf } from '@/sim/stockChannel';
import { build, developmentsAt, priceOfBuild, provinceDev, repair, startBlock, useBuildingStore, type Site } from '@/store/buildings';
import { deed, useHome } from '@/store/home';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useDisasters } from '@/store/disasterState';
import { useNotificationStore } from '@/store/notificationStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { usePleas, type Plea } from '@/store/pleaState';
import { actsAt, actsOn, folkOf, setAct, wantsOf } from '@/store/peoples';
import { faithName, peopleName } from '@/sim/peoples';
import type { ActId } from '@/config/peoples';
import { peopleOf } from '@/store/provinceLife';
import { linkBlock, useRoadStore } from '@/store/roadStore';
import { useSimStore } from '@/store/simStore';
import { groundFor } from '@/store/sources';
import { controllerOf } from '@/store/unitStore';
import { whole, type Bits } from '@/sim/bits';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import type { Severity } from '@/types';

const WEEK = 168;
export const PLEA_NOTICE = 'plea:';
const S = () => usePleas.getState(), W = () => useWorldStore.getState(), now = () => useSimStore.getState().gameHours, me = () => playerActor() ?? '';
export const placeName = (pid: number): string => W().provinces.get(pid)?.name ?? '';
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/* ---- what is missing ------------------------------------------------------------------------------------------------------------------------- */

export interface Lack { id: LackId; pid: number; /** 0 to 1. */ size: number; /** Why, in a sentence. */ says: string; /** What would end it there, and can be begun: a building, or the province a road would lead to. */ code: string; to?: number }
const sitesAt = (pid: number): Site[] => useBuildingStore.getState().sites[pid] ?? [];
const has = (pid: number, codes: readonly string[]): boolean => sitesAt(pid).some((s) => codes.includes(s.code));
/** The part of its people that buildings of these kinds reach, those going up counted: nobody asks for what is being built. */
function reached(pid: number, code: string): number { const c = BUILDING_BY_CODE.get(code)?.covers ?? 1e6; return clamp((sitesAt(pid).filter((s) => s.code === code).length * c) / Math.max(1, peopleOf(pid))); }
/** How many provinces away the nearest of ours is that has one. */
function away(pid: number, codes: readonly string[], n: string): number | null {
  let rim = [pid]; const seen = new Set(rim); for (let d = 1; d <= 6; d++) { const next: number[] = []; for (const p of rim) for (const q of neighbours(p)) if (!seen.has(q)) { seen.add(q); if (W().provinces.get(q)?.nationId !== n) continue; if (has(q, codes)) return d; next.push(q); } rim = next; } return null;
}
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];
const far = (d: number | null, what: string): string => (d === null ? `There is no new ${what} anywhere near.` : d === 1 ? `The nearest ${what} is in the province next door.` : `The nearest ${what} is ${NUM[d]} provinces away.`);
/** What can be begun there today, or once there is money and goods: not what the ground or the law forbids. */
function possible(codes: readonly string[], pid: number, n: string): string | null { return codes.find((c) => { const why = startBlock(c, pid, n); return !why || /money|short|store|goods|treasury|afford|cost/i.test(why); }) ?? null; }

/** Has a people or a faith this right already, there or everywhere? */
const granted = (pid: number, n: string, t: string, act: ActId): boolean => act in actsAt(pid, n, t) || act in actsOn(n, t);
const ACT_OF: Partial<Record<LackId, ActId>> = { tongue: 'tongue', shrine: 'shrines' };
/** Everything one province lacks, the worst first. */
export function lacksAt(pid: number, n = W().provinces.get(pid)?.nationId ?? ''): Lack[] {
  const p = W().provinces.get(pid), pop = peopleOf(pid), out: Lack[] = []; if (!p || p.isSea || !n || pop < 50_000 || controllerOf(pid) !== n) return out;
  // what an old and rich country has without our having built it
  const rich = clamp(devIndex(perCapitaFor(n))), d = useDiplomacyStore.getState(), many = compact(pop);
  const put = (id: LackId, size: number, says: string) => { if (size < 0.05) return; const L = LACKS[id], code = L.codes.length ? possible(L.codes, pid, n) : ''; if (code !== null) out.push({ id, pid, size: clamp(size), says, code }); };
  // what history left there is not the same everywhere
  const old = (k: string, x = 1) => clamp(rich * x * (0.35 + 1.1 * unit(pid, k, 'old')));
  const served = (id: LackId, code: string, what: string, words: string, x = 1) => { const base = old(id, x), have = clamp(base + (1 - base) * reached(pid, code)), d = away(pid, [code], n); if (have < 0.95) put(id, 1 - have, `${many} people live here, and the old ${what === 'school' ? 'schools' : `${what}s`} have ${words} for ${Math.max(1, Math.round(100 * have))} in 100.${d === null ? '' : ` ${far(d, what)}`}`); };
  served('hospital', 'CIV-01', 'hospital', 'beds'); served('school', 'LIF-01', 'school', 'room');
  if (pop > 1e6 && ![pid, ...neighbours(pid)].some((q) => has(q, ['CIV-02']))) put('university', 1 - old('university', 1.1), `Whoever wants to study leaves ${p.name}, and few come back. ${far(away(pid, ['CIV-02'], n), 'university')}`);
  if (!has(pid, ['CIV-06', 'CIV-09'])) { const have = old('water', 1.15); put('water', 1 - have, `Clean water runs in ${Math.max(1, Math.round(100 * have))} of 100 homes. The rest fetch it, and the children fall ill from it.`); }
  const dark = townsDark(n); if (dark > 0.03 && !sitesAt(pid).some((s) => LACKS.power.codes.includes(s.code) && s.doneAt > now())) put('power', 0.4 + 2 * dark, `The lights go out here: ${Math.round(dark * 100)} in 100 homes are dark tonight.`);
  const hungry = unmetOf(n, 'FOOD'); if (hungry > 0.03) { const g = grounds(n).get(pid); if (g) out.push({ id: 'food', pid, size: clamp(0.4 + 2 * hungry), says: `${Math.round(hungry * 100)} in 100 go short of food, and there is good ground here that nobody works.`, code: g }); }
  const infra = baseInfra(p, rich), dev = provinceDev(pid), thick = (p.data.area ?? 0) > 0 ? pop / (p.data.area! * 6371 * 6371) : 0;
  if (thick > 250 && !has(pid, ['SOC-05', 'SOC-04', 'SOC-02'])) put('homes', clamp(0.35 + Math.log10(thick / 250) * 0.45 - rich * 0.4), `${many} people on little ground: whole families share a room.`);
  if (infra.industry < 1.5 && !sitesAt(pid).some((s) => /^IND/.test(s.code)) && dev.jobs < pop * 0.01) put('work', clamp(0.75 - rich * 0.7 - infra.industry * 0.15), `There is little work beside the fields. The young leave for the big towns.`);
  if (!Object.keys(useRoadStore.getState().links).some((k) => k.split('|').includes(String(pid))) && infra.infrastructure < 3) {
    const to = [...neighbours(pid)].filter((q) => W().provinces.get(q)?.nationId === n && controllerOf(q) === n && linkBlock(pid, q, 1, useRoadStore.getState().canals) === null).sort((a, b) => peopleOf(b) - peopleOf(a))[0];
    if (to !== undefined) out.push({ id: 'road', pid, size: clamp(0.8 - infra.infrastructure * 0.2 - rich * 0.3), says: `Lorries leave at dawn and are at dusk in ${placeName(to)}. When it rains they do not come at all.`, code: '', to });
  }
  const unrest = usePoliticsStore.getState().unrestOf(p); if (unrest > 28 && !has(pid, ['GOV-03'])) put('police', clamp((unrest - 15) / 45), `Shops close before dark. Unrest stands at ${Math.round(unrest)} of 100.`);
  if (onRiver(pid) && !has(pid, ['CIV-10', 'PWR-05'])) { const wet = useDisasters.getState().list.some((x) => x.pid === pid && x.kind === 'flood'); if (wet) put('flood', 0.8, 'The river came into the houses here, and nothing stands in its way.'); }
  if (!has(pid, ['CIV-05'])) { const foe = [...neighbours(pid)].map((q) => W().provinces.get(q)?.nationId).find((x) => x && x !== n && (d.wars[[n, x].sort().join('|')] || d.opinionOf(x, n) < -45)); if (foe) put('shelter', d.wars[[n, foe].sort().join('|')] ? 0.9 : 0.5, `${W().nations.get(foe)?.name ?? 'The enemy'} is just across the border, and there is nowhere to hide from its aircraft.`); }
  const hurt = developmentsAt(pid).filter((x) => x.state === 'pillaged'); if (hurt.length) out.push({ id: 'repair', pid, size: clamp(0.45 + 0.15 * hurt.length), says: hurt.length === 1 ? `The ${hurt[0].kind.toLowerCase()} lies in ruins since it was hit.` : `${hurt.length} works lie in ruins since they were hit.`, code: hurt[0].id });
  const smoke = sitesAt(pid).filter((s) => (BUILDING_BY_CODE.get(s.code)?.eff.pollution ?? 0) >= 7).length; if (smoke >= 2 && !has(pid, ['LIF-06', 'PWR-04', 'PWR-03'])) put('air', clamp(0.3 + 0.15 * smoke), `${smoke} chimneys stand over the town. The washing is grey before it dries.`);
  const own = folkOf(n); if (own) {
    const by = (key: 'c' | 'f') => { const m = new Map<string, { share: number; wish: number }>(); for (const x of wantsOf(pid)) if (x[key] !== own[key] && x[key] !== 'none') { const y = m.get(x[key]) ?? { share: 0, wish: 0 }; m.set(x[key], { share: y.share + x.share, wish: Math.max(y.wish, x.wish) }); } return [...m].sort((a, b) => b[1].share - a[1].share)[0]; };
    const c = by('c'), f = by('f');
    if (c && c[1].share >= 0.3 && !granted(pid, n, c[0], 'tongue')) out.push({ id: 'tongue', pid, size: clamp(0.25 + c[1].share * 0.25 + c[1].wish / 160), says: `${Math.round(c[1].share * 100)} in 100 here are ${peopleName(c[0])}. Their children learn in a language they do not speak at home.`, code: c[0] });
    if (f && f[1].share >= 0.3 && !granted(pid, n, `f:${f[0]}`, 'shrines')) out.push({ id: 'shrine', pid, size: clamp(0.2 + f[1].share * 0.25 + f[1].wish / 160), says: `${Math.round(f[1].share * 100)} in 100 here are of another faith: ${faithName(f[0])}. The roofs of their holy places are falling in, and nobody guards them.`, code: `f:${f[0]}` });
  }
  return out.sort((a, b) => b.size * LACKS[b.id].weight - a.size * LACKS[a.id].weight || (a.id < b.id ? -1 : 1));
}
let farm: { at: number; n: string; by: Map<number, string> } = { at: -1, n: '', by: new Map() };
const grounds = (n: string): Map<number, string> => { const at = Math.floor(now() / WEEK); if (farm.at !== at || farm.n !== n) farm = { at, n, by: new Map(groundFor('FOOD', n).map((g) => [g.pid, g.code])) }; return farm.by; };
/** How loudly a lack asks: how bad it is, and how many live with it. */
const voice = (l: Lack): number => l.size * LACKS[l.id].weight * Math.sqrt(peopleOf(l.pid));
let all: { key: string; list: Lack[] } = { key: '', list: [] };
/** Everything that is missing in the country, the loudest first. Kept for the turn, and until something is built. */
export const lacksOfCountry = (n = me()): Lack[] => whole(lacksSteps(n));
/** ...asked for a few provinces at a time: a big country has hundreds. */
function* lacksSteps(n: string): Bits<Lack[]> {
  const key = `${n}|${Math.floor(now() / WEEK)}|${W().sovereigntyRev}|${Object.values(useBuildingStore.getState().sites).reduce((t, l) => t + (l[0]?.nation === n ? l.length : 0), 0)}`;
  if (all.key === key) return all.list;
  const list: Lack[] = []; let i = 0; for (const p of provincesOf(n)) { if (++i % 8 === 0) yield; list.push(...lacksAt(p, n)); }
  all = { key, list: list.sort((a, b) => voice(b) - voice(a) || a.pid - b.pid) }; return list;
}

let worst: { of: unknown; by: Map<number, Lack> } = { of: null, by: new Map() };
/** The first thing each province of ours would ask for. */
export function worstLacks(): Map<number, Lack> { const l = lacksOfCountry(); if (worst.of !== l) { const by = new Map<number, Lack>(); for (const x of l) { const had = by.get(x.pid); if (!had || x.size * LACKS[x.id].weight > had.size * LACKS[had.id].weight) by.set(x.pid, x); } worst = { of: l, by }; } return worst.by; }

/* ---- asking, and our answers ----------------------------------------------------------------------------------------------------------------- */

const say = (h: number, headline: string, detail: string, severity: Severity, pid: number): void => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(h), category: 'DOMESTIC', kind: 'home', severity, headline, detail, pid });
const heard = (p: { pid: number; lack: LackId }) => `${p.pid}|${p.lack}`;
/** The buildings that would do. */
const wanted = (p: Plea): readonly string[] => (p.less ? [p.code] : [...LACKS[p.lack].codes, p.code]);
/** Is what was asked for there now? */
function met(p: Plea): boolean {
  const h = now(); if (p.lack === 'road') return Object.keys(useRoadStore.getState().links).some((k) => k.split('|').includes(String(p.pid)));
  if (p.lack === 'repair') return !developmentsAt(p.pid).some((x) => x.state === 'pillaged' || x.state === 'repairing');
  const act = ACT_OF[p.lack]; if (act) return granted(p.pid, me(), p.code, act);
  const codes = wanted(p); return sitesAt(p.pid).some((s) => codes.includes(s.code) && s.since >= p.at && s.doneAt <= h);
}
/** Work on it goes on. */
function begun(p: Plea): Site | undefined { const codes = wanted(p); return sitesAt(p.pid).find((s) => codes.includes(s.code) && s.since >= p.at); }
const termOf = (lack: LackId, code: string, pid: number): number => (lack === 'road' ? PLEA.roadTurns : lack === 'repair' || ACT_OF[lack] ? PLEA.repairTurns : Math.ceil((priceOfBuild(code, pid)?.turns ?? 20) * PLEA.slack) + PLEA.spare);
export interface PleaView extends Plea { place: string; says: string; why: string; short: string; who: string; people: number; size: number; turnsLeft: number; term: number; started: boolean; /** Turns until it stands, while it is being built. */ ready: number | null; instead: { code: string; label: string } | null }
export function pleaViews(h = now()): PleaView[] {
  return S().list.map((p) => {
    const L = LACKS[p.lack], now2 = lacksAt(p.pid).find((x) => x.id === p.lack), site = begun(p), alt = !p.promised && L.instead && !has(p.pid, [L.instead.code]) && possible([L.instead.code], p.pid, me()) ? L.instead : null, short = p.less ? L.instead?.label ?? L.short : p.lack === 'road' && p.to !== undefined ? `A road to ${placeName(p.to)}` : L.short;
    return { ...p, place: placeName(p.pid), says: `${placeName(p.pid)} asks for ${p.lack === 'road' && p.to !== undefined ? `a road to ${placeName(p.to)}` : L.asks}`, why: now2?.says ?? '', short, who: GROUPS[L.group].label, people: peopleOf(p.pid), size: now2?.size ?? 0, turnsLeft: Math.max(0, Math.ceil((p.until - h) / WEEK)), term: termOf(p.lack, p.code, p.pid), started: !!site, ready: site && site.doneAt > h ? Math.ceil((site.doneAt - h) / WEEK) : null, instead: alt };
  });
}
const promised = (): number => S().list.filter((p) => p.promised).length + useHome.getState().wishes.filter((w) => w.promised).length;
export const pleaBlocked = (): string | null => (promised() >= HOME.promises ? `We can carry ${HOME.promises} promises at a time` : null);
const remember = (pid: number, v: number, says: string, h: number): void => usePleas.setState((s) => ({ mind: { ...s.mind, [pid]: { v: clamp(mindOf(pid) * 0.5 + v, -1, 1), at: h, says } } }));
const drop = (id: string): void => usePleas.setState((s) => ({ list: s.list.filter((p) => p.id !== id) }));
/** Give our word: for what they ask, or for the smaller thing. */
export function promisePlea(id: string, less = false): { ok: boolean; reason?: string } {
  const p = S().list.find((x) => x.id === id), L = p && LACKS[p.lack], no = pleaBlocked(); if (!p || !L) return { ok: false, reason: 'They no longer ask for it' }; if (p.promised) return { ok: false, reason: 'Promised already' }; if (no) return { ok: false, reason: no }; if (less && !L.instead) return { ok: false, reason: 'There is nothing smaller' };
  const h = now(), code = less ? L.instead!.code : p.code, x: Plea = { ...p, code, at: h, promised: true, until: h + termOf(p.lack, code, p.pid) * WEEK, ...(less ? { less: true as const } : {}) };
  usePleas.setState((s) => ({ list: s.list.map((y) => (y.id === id ? x : y)) })); deed(PLEA.given * (less ? PLEA.instead : 1), `We gave ${placeName(p.pid)} our word`, h); return { ok: true };
}
/** Begin what was asked for, there and now. */
export function beginPlea(id: string): { ok: boolean; reason?: string } {
  const p = S().list.find((x) => x.id === id); if (!p) return { ok: false, reason: 'They no longer ask for it' }; if (begun(p)) return { ok: false, reason: 'It is being built' };
  if (p.lack === 'road') return p.to === undefined ? { ok: false, reason: 'There is nowhere to go' } : useRoadStore.getState().lay(p.pid, p.to, 1);
  if (p.lack === 'repair') { const l = developmentsAt(p.pid).filter((x) => x.state === 'pillaged'); let r: { ok: boolean; reason?: string } = { ok: false, reason: 'Nothing is broken' }, any = false; for (const x of l) { r = repair(x.id); any ||= r.ok; } return any ? { ok: true } : r; }
  const act = ACT_OF[p.lack]; if (act) return setAct(me(), p.code, act, true, p.pid);
  return build(p.code, p.pid);
}
/** Is it true, what we say no with? */
export function noHolds(id: string, why: NoId): boolean {
  const p = S().list.find((x) => x.id === id), n = me(); if (!p) return false;
  if (why === 'war') return Object.values(useDiplomacyStore.getState().wars).some((w) => w.attacker === n || w.defender === n);
  if (why === 'money') { const c = p.code && LACKS[p.lack].codes.length ? priceOfBuild(p.code, p.pid)?.cost ?? 0 : 0; return useSimStore.getState().treasury < Math.max(1, c) * 1.5; }
  const mine = lacksAt(p.pid).find((x) => x.id === p.lack); return !mine || lacksOfCountry().filter((x) => x.pid !== p.pid && x.size > mine.size + 0.05).length >= 3;
}
export function refusePlea(id: string, why: NoId): { ok: boolean; reason?: string; says?: string } {
  const p = S().list.find((x) => x.id === id), h = now(); if (!p) return { ok: false, reason: 'They no longer ask for it' }; if (p.promised) return { ok: false, reason: 'We gave our word' };
  const yes = noHolds(id, why); drop(id); remember(p.pid, yes ? PLEA.place.believed : PLEA.place.refused, `We told them: ${NOES[why].label.toLowerCase()}`, h); if (!yes) deed(-0.4, `${placeName(p.pid)} was told a tale`, h); return { ok: true, says: yes ? NOES[why].yes : NOES[why].no };
}

/** Once a turn: what was kept, what fell due, and who asks next. */
export const pleasWeek = (h: number): void => whole(pleasSteps(h));
export function* pleasSteps(h: number): Bits {
  const n = me(), wk = Math.floor(h / WEEK + 1e-6), s = S(); if (!n || s.week >= wk) return; usePleas.setState({ week: wk });
  for (const p of S().list) {
    const L = LACKS[p.lack], name = placeName(p.pid), thing = (p.less ? L.instead?.label ?? L.short : L.short).toLowerCase(), k = p.less ? PLEA.instead : 1;
    if (W().provinces.get(p.pid)?.nationId !== n) { drop(p.id); continue; }
    if (met(p)) { drop(p.id); usePleas.setState((x) => ({ kept: x.kept + 1 })); remember(p.pid, (p.promised ? PLEA.place.kept : PLEA.place.met) * k, p.promised ? `We kept our word: ${thing}` : `They asked, and got it: ${thing}`, h); deed(PLEA.kept * k * (p.promised ? 1 : 0.6), `${name}: ${thing}`, h); say(h, p.promised ? `We kept our word to ${name}` : `${name} got what it asked for`, `${L.short}. People there will stand by us for years, and more of them will stay.`, 'MEDIUM', p.pid); continue; }
    if (!p.promised && !lacksAt(p.pid, n).some((x) => x.id === p.lack)) { drop(p.id); continue; }
    if (h < p.until) continue;
    drop(p.id);
    if (!p.promised) { remember(p.pid, PLEA.place.lapsed, 'They never got an answer', h); deed(PLEA.lapsed, `${name} never got an answer`, h); continue; }
    usePleas.setState((x) => ({ broken: x.broken + 1 })); remember(p.pid, PLEA.place.broken, `We broke our word: ${thing}`, h); for (const q of neighbours(p.pid)) if (W().provinces.get(q)?.nationId === n) remember(q, PLEA.place.broken * PLEA.beside, `They heard how ${name} was let down`, h);
    deed(PLEA.broken, `We broke our word to ${name}`, h); say(h, `We broke our word to ${name}`, `${L.short} was promised and never came. ${name} turns against us, and the places around it have heard.`, 'HIGH', p.pid);
  }
  const left = S(); if (left.last < 0) { usePleas.setState({ last: wk + PLEA.first - PLEA.every }); return; }
  if (left.list.length >= PLEA.open || wk - left.last < PLEA.every) return;
  const busy = new Set(left.list.map((p) => p.pid)), next = (yield* lacksSteps(n)).filter((l) => l.size >= PLEA.from && !busy.has(l.pid) && wk - (left.asked[heard({ pid: l.pid, lack: l.id })] ?? -999) >= PLEA.again).slice(0, 5);
  // the loudest most often, but not the same wish three times running
  const recent = left.list.map((p) => p.lack), pool = next.filter((l) => !recent.includes(l.id)), l = (pool.length ? pool : next)[Math.floor(unit(n, wk, 'plea') ** 2 * (pool.length || next.length))]; if (!l) return;
  const p: Plea = { id: `P${left.seq + 1}`, pid: l.pid, lack: l.id, code: l.code, ...(l.to !== undefined ? { to: l.to } : {}), at: h, until: h + PLEA.stands * WEEK };
  usePleas.setState((x) => ({ list: [...x.list, p], seq: x.seq + 1, last: wk, asked: { ...x.asked, [heard({ pid: l.pid, lack: l.id })]: wk } })); const v = pleaViews(h).find((y) => y.id === p.id)!;
  useNotificationStore.getState().push({ id: `${PLEA_NOTICE}${p.id}`, gameDate: gameDate(h), category: 'DOMESTIC', severity: 'MEDIUM', headline: v.says, detail: `${v.why} ${v.who} ${LACKS[p.lack].group === 'business' ? 'stands' : 'stand'} behind it.`, pid: p.pid });
}

/* ---- what a place remembers ------------------------------------------------------------------------------------------------------------------- */

/** -1 to 1, fading over the years. */
export function mindOf(pid: number): number { const m = S().mind[pid]; return m ? m.v * clamp(1 - (now() - m.at) / (PLEA.years * 8760)) : 0; }
export const mindSays = (pid: number): string | null => (Math.abs(mindOf(pid)) > 0.04 ? S().mind[pid].says : null);
pledges.at = mindOf;
export const lackAt = (pid: number): Lack | null => lacksAt(pid)[0] ?? null;
