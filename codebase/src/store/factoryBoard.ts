/** WHAT A FACTORY'S BOARD SAYS (docs/SPEC_CLEAR_PLAY.md 8): every design of its kind with what it takes to build one and to find it out, the lines between them, what is in hand, and the one button for what is picked. */
import { TECHS } from '@/config/research';
import { BOARD, DESIGNS, designWord, isKit, loadOf, PLANTS, SALVO, STUDIED_AT, batchOf, type PlantKind } from '@/config/armsDictionary';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { drawsGw } from '@/config/grid';
import { purposeOf } from '@/config/purpose';
import { STOCKS, type StockId } from '@/config/stockpiles';
import { amountOf } from '@/lib/amount';
import { money } from '@/lib/format';
import { turnsText } from '@/lib/turnText';
import { openTopic, openTrade, showWorks } from '@/store/askOrder';
import { playerActor } from '@/store/diplomacyStore';
import { addLine, costOf, designWhyNot, growCost, lineOf, opensOf, plantsOf, plantView, rateOf, setBomb, setStudy, setThen, startMaking, studyLeft, studyBill, studyWhyNot, workedOn, type Rest } from '@/store/plants';
import { knows } from '@/store/research';
import { mayBuild } from '@/store/dealState';
import { useWorldStore } from '@/store/worldStore';
import { gwText } from '@/store/grid';
import { openFactory, type FactoryTab } from '@/store/factoryOpen';

const techBy = new Map(TECHS.map((t) => [t.id, t]));
type Did = { ok: boolean; reason?: string };
export interface Button { label: string; hint?: string; run: () => Did }
export interface Bar { done: number; all: number; left: number; share: number }
export interface BoardNode {
  id: string; name: string; col: number; row: number; from: string[]; /** The line to it is walked: it can be had, or found out. */ open: boolean;
  /** Under each tab: the line under its name, whether it is in colour, and its bar while it is in hand. */
  build: { says: string; lit: boolean; bar?: Bar }; research: { says: string; lit: boolean; bar?: Bar };
}
export const techOf = (id: string): string | undefined => (id in DESIGNS ? DESIGNS[id].tech : id);
const nameOf = (id: string) => DESIGNS[id]?.name ?? techBy.get(id)?.name ?? id;
/** "a squadron", "a brigade", "10 of them". */
export function loadWord(id: string): string { const u = batchOf(id); return !u ? `${SALVO}` : isKit(id) ? 'for a brigade' : u.size === 1 ? 'one' : `a ${u.word}`; }
const known = (nation: string, id: string) => { const t = techOf(id); return !t || knows(nation, t) || (id in DESIGNS && mayBuild(nation, id)); };
/** The factory's own name: "Lahore aircraft factory". */
export function factoryName(id: string): string { const v = plantView(id); return v ? `${useWorldStore.getState().provinces.get(v.pid)?.name ?? 'Our'} ${BUILDING_BY_CODE.get(PLANTS[v.kind].code)!.name.toLowerCase()}` : 'Factory'; }

/** What leads to a design: the designs its study needs; where it needs none, the older one of its row. */
function leads(kind: PlantKind): Map<string, string[]> {
  const b = BOARD[kind], ids = Object.keys(b), out = new Map<string, string[]>();
  for (const id of ids) {
    const t = techOf(id), needs = t ? techBy.get(t)?.needs ?? [] : [], from = needs.flatMap((n) => { const x = ids.filter((d) => techOf(d) === n && b[d][0] < b[id][0]); return x.length ? [x.sort((p, q) => Math.abs(b[p][1] - b[id][1]) - Math.abs(b[q][1] - b[id][1]) || b[q][0] - b[p][0])[0]] : []; });
    const left = ids.find((d) => b[d][1] === b[id][1] && b[d][0] === b[id][0] - 1);
    out.set(id, from.length || !t || !left ? from : [left]);
  }
  return out;
}
const LEADS = new Map<PlantKind, Map<string, string[]>>();
const leadsOf = (k: PlantKind) => { let m = LEADS.get(k); if (!m) LEADS.set(k, (m = leads(k))); return m; };

/** Turns and money for one unit, or salvo, of a design in this factory from where it stands. */
export function toBuild(id: string, design: string): { turns: number; money: number; setup: { turns: number; money: number } } {
  const v = plantView(id)!, l = lineOf(id), same = v.design === design, tool = PLANTS[v.kind].tool, load = loadOf(design), had = same ? l.part : l.bars?.[design] ?? 0, me = playerActor() ?? '', setup = same ? { turns: 0, money: 0 } : { turns: tool.turns, money: tool.cost };
  return { turns: Math.max(1, Math.max(0, setup.turns - 1) + Math.ceil((load - had) / rateOf(id, design) - 1e-6)), money: setup.money + (load - had) * costOf(me, design), setup };
}
const at = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '';
/** Another factory of ours that works on it already. */
const elsewhere = (id: string, tech: string) => plantsOf(playerActor() ?? '').find((s) => s.id !== id && lineOf(s.id).study === tech);

export function boardOf(id: string): BoardNode[] {
  const v = plantView(id); if (!v) return [];
  const me = playerActor() ?? '', from = leadsOf(v.kind), site = plantsOf(me).find((s) => s.id === id)!, bar = v.bar ?? undefined;
  return Object.entries(BOARD[v.kind]).map(([d, [col, row]]) => {
    const design = d in DESIGNS, k = known(me, d), t = techOf(d), making = design && v.design === d && !v.study && !v.bomb?.on, on = !!t && v.studyId === t;
    const why = design && k ? designWhyNot(site, d) : null, b = design && k && !why ? toBuild(id, d) : null, kept = design && !making ? Math.round(((v.bars[d] ?? 0) / loadOf(d)) * 100) : 0;
    const build = !design ? { says: k ? 'Known' : 'Research it first', lit: k } : !k ? { says: 'Research it first', lit: false } : making && bar ? { says: turnsText(bar.left), lit: true, bar } : why ? { says: why, lit: false } : { says: `${turnsText(b!.turns)}, ${money(b!.money)}${kept ? `, ${kept}% done` : ''}`, lit: true };
    const no = t && !k ? (STUDIED_AT[t] ? studyWhyNot(site, t) : 'Our laboratories find it out') : null, other = t && !k ? elsewhere(id, t) : undefined;
    const research = k ? { says: 'Known', lit: true } : on && bar ? { says: turnsText(bar.left), lit: true, bar } : no ? { says: no, lit: false } : { says: `${turnsText(studyLeft(t!, me, other ? 2 : 1))}, ${money(studyBill(t!, me).money)} a turn`, lit: true };
    return { id: d, name: nameOf(d), col, row, from: from.get(d) ?? [], open: k || (!!t && !no), build, research };
  });
}

/** What is told of the picked design, and its one button: what it does, or what stands in the way and the button that ends that. */
export function pickedOf(id: string, d: string, tab: FactoryTab): { name: string; says: string; facts: [string, string][]; note?: string; act?: Button; state?: string } {
  const v = plantView(id)!, me = playerActor() ?? '', design = d in DESIGNS, k = known(me, d), t = techOf(d), site = plantsOf(me).find((s) => s.id === id)!, x = t ? techBy.get(t) : undefined;
  const base = { name: nameOf(d), says: design ? purposeOf(d) : x?.says ?? '' }, power = `${gwText(drawsGw(PLANTS[v.kind].code))} GW`;
  if (tab === 'build') {
    if (!design) return { ...base, facts: [], state: 'It is no weapon itself', act: k ? undefined : { label: 'Find it out first', run: () => { openFactory(id, 'research', d); return { ok: true }; } } };
    if (!k) return { ...base, facts: [], note: 'Research it first.', act: { label: 'Go to its research', run: () => { openFactory(id, 'research', d); return { ok: true }; } } };
    const why = designWhyNot(site, d), b = toBuild(id, d), left = (loadOf(d) - (v.design === d ? lineOf(id).part : v.bars[d] ?? 0)), goods = (Object.entries(DESIGNS[d].needs) as [StockId, number][]).map(([r, n]) => `${amountOf(r, n * left)} of ${STOCKS[r].label.toLowerCase()}`).join(', ');
    const facts: [string, string][] = [['Takes', turnsText(b.turns)], ['Costs', money(b.money)], ['Goods', goods || 'none'], ['Power', power]];
    if (v.design === d && !v.study && !v.bomb?.on && v.bar) return { ...base, facts: [['Ready in', turnsText(v.bar.left)], ['Costs', `${money(v.cost)} a turn`], ['Goods', goods], ['Power', power]], state: 'Being built now' };
    if (why) return { ...base, facts, note: `${why}.`, act: /add a line/.test(why) && !v.growing ? { label: 'Add a line', hint: money(growCost(site)), run: () => addLine(id) } : undefined };
    const stops = v.study ? `Research stops meanwhile and is kept.` : v.bomb?.on ? 'Work on the warhead stops meanwhile.' : v.bar && v.design !== d ? `${v.name} keeps ${v.bar.done} turns of work.` : '';
    return { ...base, facts, note: [b.setup.turns ? `${turnsText(b.setup.turns)} and ${money(b.setup.money)} of it set the factory up.` : '', stops].filter(Boolean).join(' ') || undefined, act: { label: `Build ${loadWord(d) === 'one' ? 'one' : isKit(d) ? 'enough for a brigade' : loadWord(d)}`, run: () => startMaking(id, d) } };
  }
  if (k) return { ...base, facts: [], state: 'Known', act: design ? { label: 'Go to building it', run: () => { openFactory(id, 'build', d); return { ok: true }; } } : undefined };
  if (!STUDIED_AT[t!]) return { ...base, facts: [], note: 'Our laboratories find this out, not a factory.', act: { label: 'Open the laboratories', run: () => { openTopic('build.research'); useFactoryOff(); return { ok: true }; } } };
  const why = studyWhyNot(site, t!), bill = studyBill(t!, me), other = elsewhere(id, t!), left = studyLeft(t!, me, other ? 2 : 1), goods = (Object.entries(bill.bag) as [StockId, number][]).map(([r, n]) => `${amountOf(r, n)} of ${STOCKS[r].label.toLowerCase()}`).join(', ');
  const facts: [string, string][] = [['Takes', turnsText(left)], ['Costs', `${money(bill.money)} a turn`], ['Goods a turn', goods || 'none'], ['Power', power]];
  if (v.studyId === t) return { ...base, facts, state: 'Being researched now', act: { label: 'Stop, and build again', hint: 'What was found out so far is kept', run: () => setStudy(id, null) } };
  if (why) { const need = x!.needs.find((n) => !knows(me, n)), go = need && Object.keys(BOARD[v.kind]).find((q) => techOf(q) === need); return { ...base, facts, note: `${why}.`, act: need ? (go ? { label: `Go to ${nameOf(go).toLowerCase()}`, run: () => { openFactory(id, 'research', go); return { ok: true }; } } : { label: 'Open the laboratories', run: () => { openTopic('build.research'); useFactoryOff(); return { ok: true }; } }) : undefined }; }
  const some = workedOn(me, t!) > 0.05 ? `${Math.round((workedOn(me, t!) / bill.turns) * 100)}% is done already. ` : '';
  return { ...base, facts, note: `${some}${other ? `The factory in ${at(other.pid)} works on it too: together they are twice as fast. ` : ''}It builds nothing meanwhile${v.bar && !v.study ? '; its bar is kept' : ''}. What it finds out, all our factories know.`, act: { label: 'Start research', run: () => setStudy(id, t!, me, !!design) } };
}
let off = () => {};
/** The board is put away by whoever draws it (kept out of here, so that no circle forms). */
export const onLeave = (f: () => void): void => { off = f; };
const useFactoryOff = () => off();

/** The top line: what it does now, in two words and a name. */
export function doing(id: string): { word: string; what: string } {
  const v = plantView(id); if (!v) return { word: 'Not at work', what: '' };
  if (v.level === 0) return { word: v.growing ? 'Growing into a weapons factory' : 'Makes ammunition only', what: '' };
  if (v.study) return { word: 'Researching', what: v.study.name.toLowerCase() };
  if (v.bomb?.on) return { word: v.bomb.made ? 'Building' : 'Working on', what: 'nuclear warheads' };
  return v.bar && v.rest !== 'order' ? { word: v.rest === 'paused' || v.rest === 'hurt' || v.rest === 'siege' || v.rest === 'held' ? 'Waiting' : v.rest === 'setting' ? 'Setting up for' : 'Building', what: v.name.toLowerCase() } : v.rest === 'setting' ? { word: 'Setting up for', what: v.name.toLowerCase() } : { word: 'It rests', what: '' };
}
/** Why it makes nothing, in one line, with the button that ends it. */
export function restOf(id: string): { says: string; act?: Button } | null {
  const v = plantView(id); if (!v) return null;
  const word: Rest | null = v.rest, ok = (f: () => void): (() => Did) => () => { f(); return { ok: true }; };
  if (word === 'setting' && !v.bar) return { says: `${v.says} Then it rests.` };
  if (!word || word === 'setting' || word === 'study') return null;
  if (word === 'order') return { says: `It has no order. It is set up for ${designWord(2, v.design)}.`, act: { label: `Build ${loadWord(v.design) === 'one' ? 'one' : isKit(v.design) ? 'enough for a brigade' : loadWord(v.design)}`, hint: v.name, run: () => startMaking(id, v.design) } };
  if (word === 'hurt') return { says: 'It is damaged.', act: { label: 'Repair it', run: ok(() => { off(); showWorks(v.pid, id); }) } };
  if (word === 'grow') return { says: v.says, act: v.growing ? undefined : { label: 'Grow it into a weapons factory', hint: money(v.growCost), run: () => addLine(id) } };
  if (word === 'bomb') return { says: 'It makes no missiles meanwhile.', act: { label: 'Go back to missiles', run: () => setBomb(id, false) } };
  if (word === 'paused') {
    const p = v.paused, short = p && Object.keys(STOCKS).find((s) => p.includes(STOCKS[s as StockId].label.toLowerCase())) as StockId | undefined;
    return { says: v.says, act: short ? { label: `Get ${STOCKS[short].label.toLowerCase()}`, run: ok(() => { off(); openTrade(short); }) } : /money|below zero/i.test(v.says) ? { label: 'Find money', run: ok(() => { off(); openTopic('nation.debt'); }) } : undefined };
  }
  return { says: v.says, act: word === 'home' ? undefined : { label: 'Show it on the map', run: ok(() => { off(); showWorks(v.pid, id); }) } };
}
/** What comes after what is in hand: so many more, without end, or rest; after research: build one. */
export function thenOf(id: string): { kind: 'build'; more: number | null } | { kind: 'research'; build: boolean; what: string | null } | null {
  const v = plantView(id), l = lineOf(id); if (!v || v.level === 0 || v.bomb?.on) return null;
  if (v.studyId) { const d = opensOf(v.studyId); return { kind: 'research', build: v.then, what: d ? DESIGNS[d].name.toLowerCase() : null }; }
  if (!v.bar) return null;
  return { kind: 'build', more: l.order ? Math.max(0, Math.ceil((l.order.n - l.order.done) / loadOf(l.design)) - 1) : null };
}
export const buildAfter = (id: string, on: boolean): void => setThen(id, on);

/** Every factory of ours: the idle first, then by how soon it is done. */
export function allFactories(): { id: string; name: string; kind: PlantKind; pid: number }[] {
  const rank = (id: string) => { const v = plantView(id)!; return v.rest === 'order' ? 0 : v.rest === 'grow' ? 3 : v.rest && v.rest !== 'setting' && v.rest !== 'study' && v.rest !== 'bomb' ? 1 : 2; };
  return plantsOf(playerActor() ?? '').filter((s) => plantView(s.id)).map((s) => ({ id: s.id, name: factoryName(s.id), kind: plantView(s.id)!.kind, pid: s.pid }))
    .sort((a, b) => rank(a.id) - rank(b.id) || (plantView(a.id)!.bar?.left ?? 999) - (plantView(b.id)!.bar?.left ?? 999) || (a.name < b.name ? -1 : 1));
}
/** How many of them wait for an order. */
export const idleFactories = (): number => plantsOf(playerActor() ?? '').filter((s) => plantView(s.id)?.rest === 'order').length;
