/**
 * WHAT PEOPLES AND GOVERNMENTS DO ABOUT EACH OTHER (docs/SPEC_DOMINATION.md 14A.3, 14A.4). A people that is the greater part of a border region and wants out asks for a vote first. The answer
 * is a vote, self-rule, money, letting it go bound to us or free, or no; after a no it rises, and where the rising holds, the land goes: to the kin next door or as a country of its own.
 * Every other government decides by what it is: open ones give rights, those that rule by force press the weak when their own support is thin.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { gameDate } from '@/lib/format';
import { ACT, HARSH, HOMELAND, PEOPLES as P, type ActId } from '@/config/peoples';
import { PLAIN_FLAGS } from '@/config/oldStates';
import { DEFAULT_FLAG, type FlagDesign } from '@/config/flagParts';
import { hash32, roll } from '@/sim/luck';
import { governmentFor } from '@/sim/economy';
import { neighbours } from '@/sim/graph';
import { provinceCoastal } from '@/sim/geography';
import { holdsElections, legitimacyOf } from '@/sim/regime';
import { isSovereign } from '@/sim/sovereignty';
import { nationLedger } from '@/sim/nationLedger';
import { peopleName, peoplesFile } from '@/sim/peoples';
import type { Bits } from '@/sim/bits';
import { aiPay } from '@/store/aiTreasury';
import { addAsker, raise, type Fx, type Opt } from '@/store/dilemmas';
import { playerActor } from '@/store/diplomacyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { actsOn, actWhyNot, folkOf, grieve, kinBeside, setAct, topOf, wishOf } from '@/store/peoples';
import { usePoliticsStore } from '@/store/politicsStore';
import { madeIn, peopleOf } from '@/store/provinceLife';
import { useRegimeStore } from '@/store/regimeStore';
import { spendTreasury } from '@/engine/engineSingleton';
import { release, releaseWhyNot } from '@/store/release';
import { useSimStore } from '@/store/simStore';
import { transferByTreaty } from '@/store/statecraft';
import { provincesOf, useWorldStore } from '@/store/worldStore';

export interface Ask { nation: string; c: string; pids: number[]; since: number; stage: 'wish' | 'asked' | 'vote' | 'rose'; /** When the stage ends. */ at: number }
interface State { week: number; asks: Record<string, Ask>; /** Until when a people asks for nothing. */ rest: Record<string, number> }
const fresh = (): State => ({ week: -1, asks: {}, rest: {} });
export const useAsks = create<State>()(persist(fresh, { name: 'aetherion-asks', version: 1, storage: deferredStorage<State>() }));
export const resetAsks = (): void => useAsks.setState(fresh(), true);
const W = () => useWorldStore.getState(), S = () => useAsks.getState(), now = () => useSimStore.getState().gameHours, me = () => playerActor() ?? '', TURN = 168;
const nm = (n: string) => W().nations.get(n)?.name ?? n, pl = (p: number) => W().provinces.get(p)?.name ?? '';
const news = (severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW', headline: string, detail: string, pid?: number) => useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now()), category: 'DOMESTIC', severity, headline, detail, pid });
const put = (key: string, a: Ask | null, rest?: number): void => useAsks.setState((s) => { const asks = { ...s.asks }; if (a) asks[key] = a; else delete asks[key]; return { asks, rest: rest === undefined ? s.rest : { ...s.rest, [key]: rest } }; });

/** The land of a country where a people wants out: hangs together, touches the sea or another country, and can stand alone. The greatest such piece. */
export function regionOf(nation: string, c: string, from: number = P.leave.from): number[] {
  const all = new Set(provincesOf(nation).filter((p) => { const x = W().provinces.get(p); return !!x && !x.isSea && x.data.population > 0 && topOf(p)?.c === c && wishOf(p) >= from; })); let best: number[] = [], most = 0;
  while (all.size) { const first = all.values().next().value as number, seen = [first]; all.delete(first); for (let i = 0; i < seen.length; i++) for (const q of neighbours(seen[i])) if (all.delete(q)) seen.push(q); const n = seen.reduce((t, p) => t + peopleOf(p), 0); if (n > most) { most = n; best = seen; } }
  const out = best.some((p) => provinceCoastal(W().provinces.get(p)!) || neighbours(p).some((q) => { const n = W().provinces.get(q)?.nationId; return !!n && n !== nation; })); return out ? best.sort((a, b) => a - b) : [];
}
/** The country they would join: their own people rule it, right next door. */
export const kinOf = (pids: readonly number[], c: string): string | null => { for (const p of pids) { const n = kinBeside(p, c); if (n && isSovereign(n) && (folkOf(n)?.people ?? 0) > 0.5 * pids.reduce((t, x) => t + peopleOf(x), 0)) return n; } return null; };
export const landName = (c: string): string => HOMELAND[c] ?? `${peopleName(c)} Republic`;
export function flagFor(c: string): FlagDesign { const f = PLAIN_FLAGS[hash32(c) % PLAIN_FLAGS.length]; return { ...structuredClone(DEFAULT_FLAG), name: landName(c), field: f[0], colors: [f[1], f[2], f[3]] }; }
const nameFree = (n: string): boolean => ![...W().nations.values()].some((x) => x.name.toLowerCase() === n.toLowerCase());
/** The land goes: to its kin, or as a country of its own. Says who has it now. */
export function letGo(nation: string, c: string, pids: readonly number[], how: 'vassal' | 'free', kin: string | null = null): string | null {
  if (kin) { transferByTreaty(nation, kin, pids, true); usePoliticsStore.setState((s) => { const breakaways = { ...s.breakaways }; for (const p of pids) delete breakaways[p]; return { breakaways, rev: s.rev + 1 }; }); news(nation === me() || kin === me() ? 'HIGH' : 'MEDIUM', `${landName(c)} joins ${nm(kin)}`, `It leaves ${nm(nation)}. Its people voted with their feet and their hearts.`, pids[0]); return kin; }
  const name = [landName(c), `Free ${landName(c)}`, pl(pids[0])].find(nameFree); if (!name) return null;
  const r = release(pids, { name, design: { ...flagFor(c), name } }, nation, how); if (!r.ok) return null;
  if (nation !== me()) news('MEDIUM', `A new country: ${name}`, `It leaves ${nm(nation)}.`, pids[0]); return r.id ?? null;
}

/* ---- the question ------------------------------------------------------------------------------------------------------------------------------------------ */

const none = (): Fx => ({});
/** What money for the region costs at once: a good part of what it makes in a year. */
export const helpCost = (pids: readonly number[]): number => pids.reduce((t, p) => t + madeIn(p), 0) * 0.12;
const OPTS: Opt[] = [
  { id: 'rule', label: 'Give them self-rule', says: 'A parliament of their own. They keep a part of their taxes and stay.', fx: none },
  { id: 'vote', label: 'Let them vote', says: 'They decide in twelve turns. If they stay, it is settled for two years.', fx: () => ({ rep: 3 }) },
  { id: 'money', label: 'Build up their land', says: 'Work, schools and roads for their region. It buys years, not love.', fx: none },
  { id: 'vassal', label: 'Let them go, bound to us', says: 'A country of their own that pays us tribute and joins our wars.', fx: none },
  { id: 'free', label: 'Let them go free', says: 'They will remember who let them. The world thinks better of us.', fx: () => ({ rep: 6 }) },
  { id: 'no', label: 'Refuse', says: 'The country is one. They rise, and where they hold out, the land is lost.', fx: () => ({ support: 1 }) },
];
const JOIN: Opt[] = [
  { id: 'yes', label: 'Take them in', says: 'The land is ours. The country it leaves will not forgive it.', fx: none },
  { id: 'no', label: 'Let them stand alone', says: 'They found a country of their own next to us.', fx: () => ({ rep: 2 }) },
];
addAsker({
  options: (tpl) => (tpl.startsWith('leave:') ? OPTS : tpl.startsWith('join:') ? JOIN : null),
  answered: (d, option) => {
    if (d.tpl.startsWith('leave:')) answer(d.nation, d.tpl.split(':')[1], option);
    else if (d.tpl.startsWith('join:')) { const [, from, c] = d.tpl.split(':'), pids = (d.ctx.place ?? '').split(',').map(Number).filter((p) => W().provinces.get(p)?.nationId === from); if (pids.length) letGo(from, c, pids, 'free', option === 'yes' ? d.nation : null); }
  },
});
/** What a government answers to a people that wants to leave. */
export function answer(nation: string, c: string, option: string): void {
  const key = `${nation}|${c}`, a = S().asks[key]; if (!a) return; const h = now(), rest = h + P.leave.rest * TURN, ours = nation === me();
  if (option === 'vote') { put(key, { ...a, stage: 'vote', at: h + P.leave.vote * TURN }); return; }
  if (option === 'rule') { setAct(nation, c, 'selfrule', true); put(key, null, rest); return; }
  if (option === 'money') { const cost = helpCost(a.pids); if (ours) spendTreasury(cost, 'home'); else aiPay(nation, cost); for (const p of a.pids) grieve(p, -22); put(key, null, rest); return; }
  if (option === 'vassal' || option === 'free') { const pids = a.pids.filter((p) => W().provinces.get(p)?.nationId === nation); put(key, null, rest); if (pids.length) letGo(nation, c, pids, option); return; }
  for (const p of a.pids) { grieve(p, 8); usePoliticsStore.getState().triggerInsurgency(p, 72); } put(key, { ...a, stage: 'rose', at: h });
}
/** The chance that they vote to go. */
export const voteOdds = (pids: readonly number[]): number => { let t = 0, w = 0; for (const p of pids) { const n = peopleOf(p); t += n * wishOf(p); w += n; } return w ? Math.max(0.05, Math.min(0.95, (t / w - 35) / 55)) : 0; };

/* ---- time --------------------------------------------------------------------------------------------------------------------------------------------------- */

export function* peoplesPolitics(h: number): Bits {
  const wk = Math.floor(h / TURN + 1e-6); if (!peoplesFile.on || S().week >= wk) return; const first = S().week < 0; useAsks.setState({ week: wk }); if (first) return;
  for (const [key, a] of Object.entries(S().asks)) step(key, a, h, wk); yield;
  const ids = [...W().nations.keys()].filter((n) => provincesOf(n).length > 1);
  for (let i = wk % 5; i < ids.length; i += 5) {
    const n = ids[i], f = folkOf(n); if (!f) continue; if (i % 20 === wk % 5) yield;
    const loud = new Set<string>(); for (const p of provincesOf(n)) { const x = W().provinces.get(p); if (x && !x.isSea && x.data.population > 0 && wishOf(p) >= P.leave.from) { const c = topOf(p)?.c; if (c && c !== f.c) loud.add(c); } } for (const a of Object.values(S().asks)) if (a.nation === n && a.stage === 'wish') loud.add(a.c);
    for (const c of [...loud].sort()) {
      const key = `${n}|${c}`, had = S().asks[key]; if ((had && had.stage !== 'wish') || (S().rest[key] ?? 0) > h) continue;
      const pids = regionOf(n, c); if (!pids.length || releaseWhyNot(pids, n)) { if (had) put(key, null); continue; } put(key, { nation: n, c, pids, since: had?.since ?? h, stage: 'wish', at: (had?.since ?? h) + P.leave.turns * TURN });
      if (!had && n === me()) news('MEDIUM', `${landName(c)}: they talk of leaving`, `${peopleName(c)} towns fly their own flag. If nothing changes, they will ask for a vote. See Peoples and faiths.`, pids[0]);
    }
  }
  yield;
  // four governments a turn think about their peoples: each comes round about once a year
  for (let k = 0; k < 4; k++) { const n = ids[(wk * 4 + k) % ids.length]; if (n !== me()) consider(n, wk); }
}
function step(key: string, a: Ask, h: number, wk: number): void {
  const { nation: n, c } = a, ours = n === me(), pids = a.pids.filter((p) => W().provinces.get(p)?.nationId === n); if (!pids.length) { put(key, null); return; }
  if (a.stage === 'wish') {
    if (h < a.at) return;
    if (ours) {
      put(key, { ...a, pids, stage: 'asked', at: h + 26 * TURN }); const kin = kinOf(pids, c), l = OPTS.filter((o) => (o.id === 'rule' ? !('selfrule' in actsOn(n, c)) : true));
      raise({ tpl: `leave:${c}`, nation: n, slot: 'head', title: `${landName(c)} asks for a vote`, body: `${pids.length === 1 ? pl(pids[0]) : `${pids.length} provinces around ${pl([...pids].sort((x, y) => peopleOf(y) - peopleOf(x))[0])}`} want to leave us${kin ? ` and join their kin next door` : ''}. If they vote now, the chance that they go is ${Math.round(100 * voteOdds(pids))}%.`, options: l.map((o) => ({ id: o.id, label: o.label, says: o.says })), default: 'no', ctx: {} }, h);
    } else {
      put(key, { ...a, pids, stage: 'asked', at: h + 26 * TURN }); const g = governmentFor(n), r = roll(`leave|${key}|${wk}`), open = holdsElections(g) && !HARSH.has(g), has = 'selfrule' in actsOn(n, c);
      answer(n, c, open ? (!has && r < 0.75 ? 'rule' : r < 0.5 ? 'vote' : r < 0.7 ? 'money' : 'no') : !has && !HARSH.has(g) && r < 0.3 ? 'rule' : 'no');
    }
  } else if (a.stage === 'asked') { if (h > a.at) put(key, null, h + 26 * TURN); // the letter was lost: they ask again
  } else if (a.stage === 'vote') {
    if (h < a.at) return; const odds = voteOdds(pids), go = roll(`vote|${key}|${wk}`) < odds; put(key, null, h + P.leave.rest * TURN);
    if (go) leave(n, c, pids, wk); else { for (const p of pids) grieve(p, -10); if (ours) news('HIGH', `${landName(c)} votes to stay`, 'The question is settled for now. Those who lost expect to be heard.', pids[0]); }
  } else {
    const b = usePoliticsStore.getState().breakaways, up = pids.filter((p) => b[p]), held = up.filter((p) => b[p].entrenched);
    if (!up.length) { for (const p of pids) grieve(p, 6); put(key, null, h + P.leave.rest * TURN); if (ours) news('MEDIUM', `The rising in ${landName(c)} is over`, 'The land is ours again. Its people have not forgotten.', pids[0]); return; }
    if (held.length * 2 >= pids.length) { put(key, null, h + P.leave.rest * TURN); if (leave(n, c, hanging(held), wk) && ours) news('CRITICAL', `We have lost ${landName(c)}`, 'The rebels held out, and the land has gone its own way.', held[0]); }
  }
}
/** The greatest piece of it that hangs together. */
function hanging(pids: readonly number[]): number[] { const all = new Set(pids); let best: number[] = []; while (all.size) { const f = all.values().next().value as number, seen = [f]; all.delete(f); for (let i = 0; i < seen.length; i++) for (const q of neighbours(seen[i])) if (all.delete(q)) seen.push(q); if (seen.length > best.length) best = seen; } return best.sort((a, b) => a - b); }
function leave(n: string, c: string, pids: readonly number[], wk: number): boolean {
  const kin = kinOf(pids, c), join = kin && roll(`kin|${n}|${c}|${wk}`) < 0.6 ? kin : null;
  if (join && join === me()) { raise({ tpl: `join:${n}:${c}`, nation: join, slot: 'head', title: `${landName(c)} wants to join us`, body: `It has broken away from ${nm(n)}. Its people are ours, and they ask us to take them in.`, options: JOIN.map((o) => ({ id: o.id, label: o.label, says: o.says })), default: 'no', ctx: { other: n, place: pids.join(',') } }, now()); return true; }
  return !!letGo(n, c, pids, 'free', join);
}

/** What another government does with its peoples this year. Only what its kind of rule does, and never much at once. */
export function consider(n: string, wk: number): void {
  const f = folkOf(n); if (!f || f.cultures.length < 2) return; const g = governmentFor(n), harsh = HARSH.has(g), open = holdsElections(g) && !harsh, r = (x: string) => roll(`peoples|${n}|${wk}|${x}`), trust = legitimacyOf(useRegimeStore.getState().factsFor(n, now()));
  const few = f.cultures.slice(1, 6).filter(([, s]) => s >= 0.005 && s < 0.4), start = (t: string, id: ActId) => actWhyNot(n, t, id) === null && setAct(n, t, id, true).ok;
  const wishFor = (c: string): number => { let v = 0; for (const p of provincesOf(n)) if (topOf(p)?.c === c) v = Math.max(v, wishOf(p)); return v; };
  if (open) {
    for (const [c] of few) { const a = actsOn(n, c), press = (Object.keys(a) as ActId[]).find((x) => ACT[x].kind === 'press'); if (press && r(`end|${c}`) < 0.5) { setAct(n, c, press, false); return; } const w = wishFor(c); if (w >= P.steps[1]) { for (const id of ['tongue', 'seats', 'selfrule'] as const) if (!(id in a) && r(`${c}|${id}`) < 0.6) { start(c, id); return; } } }
    return;
  }
  // a government that rules by force and stands on thin ice looks for an enemy at home: the more soldiers in it, the likelier
  const thin = Math.max(0, (52 - trust) / 40), army = g === 'Military Junta' ? 0.3 : 0.08; if (!harsh || r('press') > army + 0.45 * thin) return;
  const pick = [...few.map(([c, s]) => ({ t: c, s })), ...f.faiths.slice(1, 5).filter(([x, s]) => x !== 'none' && s >= 0.005 && s < 0.35).map(([x, s]) => ({ t: `f:${x}`, s }))].sort((a, b) => r(a.t) - r(b.t) || (a.t < b.t ? -1 : 1))[0]; if (!pick) return;
  const had = actsOn(n, pick.t), steps: ActId[] = pick.t.startsWith('f:') ? ['tax', 'noworship', 'force'] : ['posts', 'notongue'], next = steps.find((x) => !(x in had) && actWhyNot(n, pick.t, x) === null); if (next && !(next === 'force' && r('force') > 0.15) && !(next === 'noworship' && r('ban') > 0.4) && start(pick.t, next) && (nationLedger(me())?.gdp ?? 0) > 0 && ACT[next].harsh) news('LOW', `${nm(n)} turns on a minority`, `${peopleName(pick.t.replace('f:', ''))}: ${ACT[next].label.toLowerCase()}. ${g === 'Military Junta' ? 'The generals' : 'The rulers'} need an enemy at home.`);
}
