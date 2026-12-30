/**
 * ONE ENGINE FOR WHAT THE WORLD DOES ABOUT A CRUEL DEED (docs/SPEC_DOMINATION.md 14B.6, config/outrage). Every government weighs how bad it was, whom it was done to, what it thinks of the one who
 * did it, what it would lose and what it fears; then it is silent, speaks, puts on sanctions or stops all trade. They come in waves and end when the reason is mended or forgotten. We are judged by it, and
 * we judge by it: `mindOf` says each country's mind with its reasons, before a deed as after.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { compact, gameDate } from '@/lib/format';
import { DEEDS, OUTRAGE as O, type DeedKind } from '@/config/outrage';
import { bindsToFight } from '@/config/diplomacy';
import { isRival, pairKey } from '@/sim/diplomacy';
import { governmentFor } from '@/sim/economy';
import { fearOf } from '@/sim/fearChannel';
import { faithName, likeCulture, likeFaith, peopleName } from '@/sim/peoples';
import { holdsElections } from '@/sim/regime';
import { isSovereign } from '@/sim/sovereignty';
import { spendTreasury } from '@/engine/engineSingleton';
import { aiPay, aiReceive } from '@/store/aiTreasury';
import { addAsker, raise, type Fx, type Opt } from '@/store/dilemmas';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useOrgStore } from '@/store/orgStore';
import { folkOf, isHarsh } from '@/store/peoples';
import { losePrestige } from '@/store/prestige';
import { dependencyOn } from '@/sim/trade';
import { tradeView } from '@/sim/tradeView';
import { useRegimeStore } from '@/store/regimeStore';
import { useSimStore } from '@/store/simStore';
import { addInfamy } from '@/store/statecraft';
import { controllerOf } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';

export type Held = 'words' | 'sanctions' | 'embargo';
export interface Deed { id: string; by: string; kind: DeedKind; /** Whose land it was done on, if not its own. */ on: string | null; pid: number; /** People and faith it was done to. */ c: string; f: string; n: number; dead: number; at: number; paid?: true; done?: { words?: true; first?: true; council?: true; asked?: true }; /** What each country holds over it. */ held: Record<string, Held> }
interface State { list: Deed[]; seq: number; week: number }
const fresh = (): State => ({ list: [], seq: 0, week: -1 });
export const useOutrage = create<State>()(persist(fresh, { name: 'aetherion-outrage', version: 1, storage: deferredStorage<State>() }));
export const resetOutrage = (): void => useOutrage.setState(fresh(), true);
const S = () => useOutrage.getState(), D = () => useDiplomacyStore.getState(), W = () => useWorldStore.getState(), now = () => useSimStore.getState().gameHours, me = () => playerActor() ?? '', TURN = 168, YEAR = 8640;
const nm = (n: string) => W().nations.get(n)?.name ?? n, pl = (p: number) => W().provinces.get(p)?.name ?? 'the province', clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const news = (severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW', headline: string, detail: string, pid?: number) => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'DIPLOMATIC', severity, headline, detail, pid });
const put = (id: string, x: Partial<Deed>): void => useOutrage.setState((s) => ({ list: s.list.map((d) => (d.id === id ? { ...d, ...x } : d)) }));

/** How bad it was, 0 to 1, by how many it struck and whose land it was. */
export const badOf = (d: Pick<Deed, 'kind' | 'n' | 'on'>): number => DEEDS[d.kind].bad * clamp(1 + 0.2 * Math.log10(Math.max(1, d.n) / O.full), O.least, 1.15) * (d.on ? 1 : O.own);
export interface Mend { id: 'back' | 'paid' | 'ruler'; label: string; done: boolean }
/** What would take the sting out of it, and what of that is done. */
export function mendsOf(d: Deed): Mend[] {
  const ruled = useRegimeStore.getState().regimes[d.by]?.since ?? -1;
  return [...(d.on ? [{ id: 'back' as const, label: `${pl(d.pid)} given back to ${nm(d.on)}`, done: W().provinces.get(d.pid)?.nationId === d.on && controllerOf(d.pid) !== d.by }] : []), { id: 'paid', label: 'Those who suffered are paid', done: !!d.paid }, { id: 'ruler', label: 'Another government rules', done: ruled > d.at }];
}
/** What is left of it today: it fades, and faster once it is mended. */
export const leftOf = (d: Deed, h = now()): number => mendsOf(d).reduce((v, m) => v * (m.done ? O.mend[m.id] : 1), clamp(1 - (h - d.at) / (DEEDS[d.kind].years * YEAR), 0, 1));

export interface Mind { who: string; points: number; does: Held | 'nothing'; parts: { label: string; points: number }[] }
type Case = Pick<Deed, 'by' | 'kind' | 'on' | 'c' | 'f' | 'n'>;
/** What a government thinks of it, with its reasons, and what it would do. */
export function mindOf(who: string, d: Case, left = 1): Mind {
  const w = O.weigh, f = folkOf(who), parts: Mind['parts'] = [], add = (label: string, points: number) => { if (Math.abs(points) >= 0.5) parts.push({ label, points }); }, dip = D(), us = d.by === me();
  add('How bad it was', w.bad * badOf(d) * left); if (f) add('It was done to their kin', w.kin * left * (0.6 * likeCulture(f.c, d.c) + (f.f === 'none' ? 0 : 0.4 * likeFaith(f.f, d.f)))); if (who === d.on) add('It was their land', w.victim * left);
  add(us ? 'What they think of us' : `What they think of ${nm(d.by)}`, -w.regard * dip.opinionOf(who, d.by)); add('Trade they would lose', -Math.min(w.tradeMost, w.trade * dependencyOn(who, d.by, tradeView()))); add(us ? 'They fear us' : 'They fear them', -w.fear * fearOf(who, d.by));
  const g = governmentFor(who); add('Their own rule', isHarsh(who) ? w.harsh : holdsElections(g) ? w.open : 0); if (bindsToFight(dip.pairMods(who, d.by).treaties)) add('They are sworn to each other', w.pact); if (isRival(who, d.by)) add('An old rival', w.rival);
  const points = Math.round(parts.reduce((t, p) => t + p.points, 0)); return { who, points, does: points >= O.embargo ? 'embargo' : points >= O.sanctions ? 'sanctions' : points >= O.words ? 'words' : 'nothing', parts: parts.sort((a, b) => Math.abs(b.points) - Math.abs(a.points)) };
}
const judges = (by: string): string[] => [...W().nations.keys()].filter((n) => n !== by && isSovereign(n) && provincesOf(n).length > 0);
/** What the whole world would do, those who mind most first. */
export const mindsOf = (d: Case): Mind[] => judges(d.by).map((n) => mindOf(n, d)).filter((m) => m.does !== 'nothing').sort((a, b) => b.points - a.points || (a.who < b.who ? -1 : 1));

/** It has been done. */
export function deedDone(d: Case & { pid: number; dead: number }): Deed {
  const def = DEEDS[d.kind], bad = badOf(d) / def.bad, deed: Deed = { ...d, id: `O${S().seq + 1}`, at: now(), held: {} }; useOutrage.setState((s) => ({ seq: s.seq + 1, list: [...s.list.slice(-60), deed] }));
  addInfamy(d.by, def.infamy * bad); if (d.by === me()) losePrestige(Math.round(def.prestige * bad), `${def.label} in ${pl(d.pid)}`);
  if (d.on && d.on !== d.by) { D().addCasusBelli(d.on, d.by, `It ${def.label} in ${pl(d.pid)}`); D().applyDelta(d.on, d.by, -30 * bad); }
  if (d.by !== me()) news(d.on === me() ? 'CRITICAL' : badOf(d) > 0.5 ? 'MEDIUM' : 'LOW', `${nm(d.by)} ${def.label}`, `${pl(d.pid)}: ${compact(d.n)} ${peopleName(d.c)} people, ${faithName(d.f)}${d.dead >= 1 ? `, ${compact(d.dead)} of them dead` : ''}.`, d.pid);
  return deed;
}
/** What it costs to pay those who suffered. */
export const amendsOf = (d: Deed): number => Math.max(O.amends.least, d.dead * O.amends.dead + Math.max(0, d.n - d.dead) * O.amends.driven);
export function payAmends(id: string): { ok: boolean; reason?: string } {
  const d = S().list.find((x) => x.id === id); if (!d || d.paid) return { ok: false, reason: 'Nothing to pay' }; const cost = amendsOf(d);
  if (d.by === me()) { if (useSimStore.getState().treasury < cost) return { ok: false, reason: 'We do not have the money' }; spendTreasury(cost, 'peace'); } else if (!aiPay(d.by, cost)) return { ok: false, reason: 'Too poor' };
  if (d.on) { if (d.on === me()) spendTreasury(-cost, 'peace'); else aiReceive(d.on, cost); D().applyDelta(d.on, d.by, 12); } put(id, { paid: true }); return { ok: true };
}

/* ---- waves ------------------------------------------------------------------------------------------------------------------------------------ */

const ON = { sanctions: 'SANCTIONS', embargo: 'EMBARGO' } as const;
const has = (who: string, by: string, x: 'sanctions' | 'embargo'): boolean => (D().sanctions[`${who}>${by}`] ?? []).includes(ON[x]);
/** Who holds something over us (or anyone) for a deed, and for which. */
export const holdersOf = (by: string): { who: string; what: Held; deed: Deed }[] => S().list.filter((d) => d.by === by).flatMap((d) => Object.entries(d.held).filter(([, w]) => w !== 'words').map(([who, what]) => ({ who, what, deed: d })));
function act(d: Deed, m: Mind, held: Record<string, Held>): boolean {
  if (m.does !== 'sanctions' && m.does !== 'embargo') return false; const x = m.does; held[m.who] = x; if (has(m.who, d.by, x)) return false; D().aiAct(m.who, d.by, x, `it ${DEEDS[d.kind].label}`); return has(m.who, d.by, x);
}
export function outrageTurn(h: number): void {
  const wk = Math.floor(h / TURN + 1e-6); if (S().week >= wk) return; useOutrage.setState({ week: wk }); const us = me();
  for (const d of S().list) {
    if (d.by !== us && !d.paid && !isHarsh(d.by) && mendsOf(d).some((m) => m.id === 'ruler' && m.done)) payAmends(d.id); // a new government makes good what the old one did
    const age = Math.floor((h - d.at) / TURN + 1e-6), left = leftOf(d, h), done = { ...d.done }, held = { ...d.held }, V = O.wave; let hit = 0;
    if (left <= 0.02) { for (const [who, x] of Object.entries(d.held)) if (x !== 'words') lift(d, who, x); useOutrage.setState((s) => ({ list: s.list.filter((q) => q.id !== d.id) })); continue; }
    if (age >= V.words && !done.words) {
      done.words = true; const all = mindsOf(d); for (const m of all) { if (m.who === us) continue; held[m.who] = 'words'; } D().applyDeltas(all.filter((m) => m.who !== us).map((m) => m.who), d.by, -Math.round(6 + 14 * badOf(d)));
      if (d.by === us && all.length) news('HIGH', `${all.length} ${all.length === 1 ? 'country condemns' : 'countries condemn'} what we did in ${pl(d.pid)}`, 'More than words may follow. See Sanctions.', d.pid);
      if (d.by !== us && us) ask(d);
    }
    if (age >= V.first && age < V.first + 26 && (age === V.first || age >= V.rest)) {
      const acted = Object.entries(held).filter(([, x]) => x !== 'words').map(([n]) => n);
      for (const [who, x] of Object.entries(held)) if (x === 'words' && who !== us) { const m = mindOf(who, d, left), friends = Math.min(V.friendsMost, V.friend * acted.filter((n) => bindsToFight(D().pairMods(n, who).treaties)).length), p = m.points + friends - (age === V.first ? V.firstOver : 0); if (act(d, { ...m, does: p >= O.embargo ? 'embargo' : p >= O.sanctions ? 'sanctions' : 'words' }, held)) hit++; }
      done.first = true;
    }
    if (age >= V.council && !done.council && badOf(d) >= V.councilBad) { done.council = true; const worst = mindsOf(d).find((m) => m.who !== us && m.points >= O.sanctions); if (worst) useOrgStore.getState().propose('UN', 'UNSC', 'SANCTION', { target: d.by, proposer: worst.who }); }
    // whoever minds no longer lets go
    if (wk % 4 === 0) for (const [who, x] of Object.entries(held)) if (x !== 'words') { const m = mindOf(who, d, left); if (m.points < (x === 'embargo' ? O.embargo : O.sanctions) - O.slack || !has(who, d.by, x)) { lift(d, who, x); held[who] = 'words'; } }
    if (hit && (d.by === us || hit >= 4)) news(d.by === us ? 'CRITICAL' : 'LOW', `${hit} ${hit === 1 ? 'country puts' : 'countries put'} sanctions on ${d.by === us ? 'us' : nm(d.by)}`, `Over what was done in ${pl(d.pid)}.${d.by === us ? ' The page Sanctions says who, what it costs us and what would end it.' : ''}`, d.pid);
    put(d.id, { held, done });
  }
}
function lift(d: Deed, who: string, x: 'sanctions' | 'embargo'): void { if (who === me() || !has(who, d.by, x) || D().wars[pairKey(who, d.by)]) return; D().aiAct(who, d.by, x === 'embargo' ? 'lift_embargo' : 'lift_sanctions', 'letting the matter rest'); if (d.by === me()) news('MEDIUM', `${nm(who)} ends its ${x === 'embargo' ? 'embargo' : 'sanctions'}`, `Over ${pl(d.pid)}: the matter rests.`, d.pid); }

/* ---- and we? -------------------------------------------------------------------------------------------------------------------------------------- */

const none = (): Fx => ({});
const OPTS: Opt[] = [
  { id: 'embargo', label: 'Stop trading with them', says: 'All trade between us ends until we lift it.', fx: () => ({ rep: 2 }) },
  { id: 'sanctions', label: 'Put sanctions on them', says: 'A good part of our trade ends. Others may follow us.', fx: () => ({ rep: 1 }) },
  { id: 'words', label: 'Condemn it', says: 'We say what we think. It costs us their goodwill, nothing more.', fx: (_n, c) => ({ opinion: c.other ? [[c.other, -10]] : [] }) },
  { id: 'quiet', label: 'Say nothing', says: 'It is not our business. The kin of those who suffered notice.', fx: none },
];
function ask(d: Deed): void {
  const us = me(), m = mindOf(us, d), near = m.parts.some((p) => p.label === 'It was done to their kin' && p.points > 8); if (!(d.on === us || near || badOf(d) > 0.55)) return; if (S().list.some((x) => x.id !== d.id && x.by === d.by && x.done?.asked && d.at - x.at < 26 * TURN)) return;
  put(d.id, { done: { ...d.done, asked: true } });
  raise({ tpl: `deed:${d.id}`, nation: us, slot: 'foreign', title: `${nm(d.by)} ${DEEDS[d.kind].label}`, body: `${pl(d.pid)}: ${compact(d.n)} ${peopleName(d.c)} people${d.dead >= 1 ? `, ${compact(d.dead)} of them dead` : ''}.${near ? ' They are our kin, and our people look to us.' : ' The world waits to hear what we say.'}`, options: OPTS.map((o) => ({ id: o.id, label: o.label, says: o.says })), default: 'quiet', ctx: { other: d.by } }, now());
}
addAsker({ options: (tpl) => (tpl.startsWith('deed:') ? OPTS : null), answered: (q, option) => { if (!q.tpl.startsWith('deed:') || !q.ctx.other) return; const id = q.tpl.slice(5), d = S().list.find((x) => x.id === id); if (option !== 'embargo' && option !== 'sanctions') return; if (!has(q.nation, q.ctx.other, option)) D().aiAct(q.nation, q.ctx.other, option, d ? `it ${DEEDS[d.kind].label}` : undefined); if (d) put(id, { held: { ...d.held, [q.nation]: option } }); } });
