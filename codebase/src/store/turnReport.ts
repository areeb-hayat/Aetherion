/**
 * The report after End turn (docs/SPEC_DOMINATION.md 11.3): what needs an answer, battles and strikes, what both sides lost, land won and lost, what was finished, what runs short, what others did, and the money.
 * Every line opens its thing. A turn with a fight, a change of land or grave news opens the page by itself; any other turn leaves the small paper, which leads here. It reads and changes nothing, and is not saved.
 */
import { create } from 'zustand';
import type { PaintedName } from '@/ui/icons/Painted';
import type { GameEvent } from '@/types';
import { STOCKS, STOCK_IDS } from '@/config/stockpiles';
import { signedMoney } from '@/lib/format';
import { headOf, runsOf } from '@/store/projects';
import { PROJECTS } from '@/config/projects';
import { kindOf } from '@/store/noticeRules';
import { useNotificationStore } from '@/store/notificationStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { controllerOf } from '@/store/unitStore';
import { stockView } from '@/store/stockpiles';
import { strikesOf, strikeSum, type StrikeNote } from '@/store/strikeBook';
import { timeline } from '@/store/timeline';
import { guessed, useWarLosses, type Tally } from '@/store/warLosses';
import type { WeekLine } from '@/store/weekCard';
import { useWorldStore } from '@/store/worldStore';

export interface ReportLine extends Omit<WeekLine, 'weight'> { /** Whose flag stands before it, in place of a picture. */ flag?: string }
export interface Toll { killed: number; civilians: number; machines: number }
export type PartId = 'answer' | 'fights' | 'land' | 'done' | 'short' | 'home' | 'world' | 'money';
export interface TurnReport { turn: number; date: string; big: boolean; parts: { id: PartId; title: string; lines: ReportLine[]; more: number }[]; /** What the turn cost both sides, and the foe it was paid to: only in a war of ours. */ toll?: { foe: string; ours: Toll; theirs: Toll } }
export const useTurnReport = create<{ now: TurnReport | null }>(() => ({ now: null }));

/** How the ground and the losses stand as the turn is ended. */
export interface Before { land: ReadonlySet<number>; toll: Record<string, { ours: Toll; theirs: Toll; foe: string }> }
const landOf = (me: string): Set<number> => { const out = new Set<number>(); for (const p of useWorldStore.getState().provinces.values()) if (!p.isSea && controllerOf(p.id) === me) out.add(p.id); return out; };
function tolls(me: string): Before['toll'] {
  const live = useDiplomacyStore.getState().wars, out: Before['toll'] = {};
  for (const [id, w] of Object.entries(useWarLosses.getState().wars)) {
    const x = live[w.pk], side = w.attacker === me || x?.attackerAllies.includes(me) ? 'a' : w.defender === me || x?.defenderAllies.includes(me) ? 'd' : null; if (!side) continue;
    const them = side === 'a' ? 'd' : 'a', sum = (t: Tally): Toll => ({ killed: t.killed, civilians: t.civilians, machines: Object.values(t.gear).reduce((n, v) => n + v, 0) }), real = sum(w[them]);
    // theirs are guesses, off by as much as on the page of the war
    const off = (k: string, n: number) => (n >= 1 ? guessed(w, them, k, n) : n);
    out[id] = { foe: them === 'a' ? w.attacker : w.defender, ours: sum(w[side]), theirs: { killed: off('killed', real.killed), civilians: off('civilians', real.civilians), machines: off('machines', real.machines) } };
  }
  return out;
}
export const beforeTurn = (me: string): Before => ({ land: landOf(me), toll: tolls(me) });

const MOST = 8;
const LOST = /\b(lost|lose|fell|defeat|thrown back|routed)\b/i, WON = /\b(victory|won|win|hold|held|took|beat)\b/i, BAD = /\b(lost|fell|falls|killed|dead|revolt|rebel|strike|protest|burn|broke|flood|drought|storm|short|against us)\b/i;
const FACE: Partial<Record<string, PaintedName>> = { war: 'war', made: 'recruit', works: 'build', forces: 'forces', home: 'country', money: 'money', secret: 'spy', supplies: 'stocks', power: 'blackout', trade: 'trade', abroad: 'world', race: 'goal', offers: 'trade', answer: 'waiting', said: 'talk' };
/** One notice as a line: it leads to the place it speaks of; what is asked opens as the letter itself. */
const line = (e: GameEvent, tone: 1 | 0 | -1 = 0, letter = false): ReportLine => ({ icon: FACE[kindOf(e)] ?? 'chronicle', says: e.headline, tone, open: e.topic && !letter ? { topic: e.topic } : e.pid !== undefined && !letter ? { pid: e.pid } : { event: e.id } });
/** "Market ready in Agar" three times is one line. */
function gathered(list: readonly GameEvent[], tone: (e: GameEvent) => 1 | 0 | -1): ReportLine[] {
  const by = new Map<string, GameEvent[]>(); for (const e of list) { const k = e.headline.match(/^(.+?)(?: ready in | completed — | open: | over (?=[A-Z]))/)?.[1] ?? e.headline; by.set(k, [...(by.get(k) ?? []), e]); }
  return [...by].map(([k, l]) => (l.length === 1 ? line(l[0], tone(l[0])) : { ...line(l[0], tone(l[0])), says: k, value: `${l.length} times` }));
}
const strikeRow = (l: readonly StrikeNote[], ours: boolean): ReportLine[] => (l.length ? [{ icon: ours ? 'strike' : 'siren', says: ours ? (l.length === 1 ? 'Our strike' : `Our ${l.length} strikes`) : l.length === 1 ? 'They struck us' : `They struck us ${l.length} times`, value: strikeSum(l), tone: l.some((n) => n.outcome === 'hit') === ours ? 1 : -1, open: { topic: 'army.strikes' } }] : []);

/** `ours` is what was reported about us this turn, `money` what moved the treasury. */
export function makeReport(me: string, turn: number, date: string, hours: number, before: Before, ours: readonly GameEvent[], money: { change: number; lines: readonly { label: string; amount: number }[] }): TurnReport {
  const kind = (...k: string[]) => ours.filter((e) => k.includes(kindOf(e))), name = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? 'A province';
  const asked = useNotificationStore.getState().toasts.filter((t) => t.kind === 'answer' || t.kind === 'offers').flatMap((t) => t.items);
  const now = landOf(me), won = [...now].filter((p) => !before.land.has(p)), lost = [...before.land].filter((p) => !now.has(p));
  const flown = strikesOf(hours, true), borne = strikesOf(hours, false), battles = kind('battle'), war = kind('war');
  const others = timeline({ from: hours, limit: 200 }).entries.filter((e) => !e.nations.includes(me)), pacts = others.filter((e) => /^Trade agreement/.test(e.name));
  // the same thing in several countries is one line
  const word = (e: (typeof others)[number]) => e.summary || e.name, rest = others.filter((e) => !pacts.includes(e)).sort((a, b) => b.importance - a.importance), same = (e: (typeof others)[number]) => rest.filter((x) => word(x) === word(e)).length, told = rest.filter((e, i) => rest.findIndex((x) => word(x) === word(e)) === i);
  const parts: Record<PartId, [string, ReportLine[]]> = {
    answer: ['Needs our answer', [...asked.map((e) => ({ ...line(e, 0, true), ask: kindOf(e) === 'offers' ? 'Look' : 'Answer' })), ...runsOf(me).filter((r) => r.waits !== undefined).map((r): ReportLine => ({ icon: PROJECTS[r.what].icon, says: `${headOf(r)}: the next stage`, tone: 0, ask: 'Choose', open: { topic: 'build.projects' } })),
      ...(kind('made').length ? [{ icon: 'recruit', says: kind('made').length === 1 ? kind('made')[0].headline : `${kind('made').length} new units can be raised`, tone: 1, ask: 'Recruit', open: { topic: 'army.recruit' } } satisfies ReportLine] : [])]],
    fights: ['Battles and strikes', [...gathered(battles, (e) => (LOST.test(e.headline) ? -1 : WON.test(e.headline) ? 1 : 0)).map((l, i) => ({ ...l, icon: 'attack' as PaintedName, open: l.value ? { topic: 'army.battles' as const } : { event: battles.find((e) => e.headline === l.says)?.id ?? battles[i].id } })), ...strikeRow(flown, true), ...strikeRow(borne, false), ...gathered(war, (e) => (BAD.test(e.headline) ? -1 : 0))]],
    land: ['Land won and lost', [...won.map((pid): ReportLine => ({ icon: 'map', says: `${name(pid)} is ours`, tone: 1, open: { pid } })), ...lost.map((pid): ReportLine => ({ icon: 'map', says: `${name(pid)} is lost`, tone: -1, open: { pid } }))]],
    done: ['Finished', gathered(kind('works', 'forces'), (e) => (BAD.test(e.headline) ? -1 : 1))],
    short: ['Running short', stockView(me).filter((r) => STOCK_IDS.includes(r.id) && (r.short || (r.turnsLeft !== null && r.turnsLeft < 4))).map((r): ReportLine => ({ icon: r.id as PaintedName, says: STOCKS[r.id].label, value: r.short ? `${Math.round(r.fill * 100)}% of the need` : `${r.turnsLeft} ${r.turnsLeft === 1 ? 'turn' : 'turns'} left`, tone: -1, open: { stock: r.id } }))],
    home: ['At home', gathered(kind('home', 'money', 'secret', 'race', 'power', 'trade', 'abroad'), (e) => (BAD.test(e.headline) ? -1 : 0))],
    world: ['What others did', [...told.map((e): ReportLine => ({ icon: 'world', flag: e.nations[0], says: same(e) > 1 ? `${e.name}, and ${same(e) - 1} more elsewhere` : e.name, why: e.summary === e.name ? undefined : e.summary, tone: 0, open: e.pid !== undefined ? { pid: e.pid } : { topic: 'history' } })), ...(pacts.length ? [{ icon: 'trade', says: pacts.length === 1 ? pacts[0].name : `${pacts.length} trade agreements between others`, tone: 0, open: { topic: 'history' } } satisfies ReportLine] : [])]],
    money: ['Money', [{ icon: 'money', says: 'The treasury', value: signedMoney(money.change), tone: money.change < 0 ? -1 : 1, open: { topic: 'nation.budget' } }, ...money.lines.slice(0, 5).map((l): ReportLine => ({ icon: 'money', says: l.label, value: signedMoney(l.amount), tone: l.amount < 0 ? -1 : 1, open: { topic: 'nation.budget' } }))]],
  };
  // the dearest of our wars this turn
  const after = tolls(me), less = (a: Toll, b?: Toll): Toll => ({ killed: Math.max(0, a.killed - (b?.killed ?? 0)), civilians: Math.max(0, a.civilians - (b?.civilians ?? 0)), machines: Math.max(0, a.machines - (b?.machines ?? 0)) });
  const paid = Object.entries(after).map(([id, t]) => ({ foe: t.foe, ours: less(t.ours, before.toll[id]?.ours), theirs: less(t.theirs, before.toll[id]?.theirs) })), sum = (t: Toll) => t.killed + t.civilians + t.machines * 10;
  const toll = paid.sort((a, b) => sum(b.ours) + sum(b.theirs) - sum(a.ours) - sum(a.theirs))[0];
  return {
    turn, date, big: battles.length + flown.length + borne.length + won.length + lost.length > 0 || ours.some((e) => e.severity === 'CRITICAL'),
    parts: (Object.keys(parts) as PartId[]).map((id) => ({ id, title: parts[id][0], lines: parts[id][1].slice(0, MOST), more: Math.max(0, parts[id][1].length - MOST) })).filter((p) => p.lines.length),
    ...(toll && sum(toll.ours) + sum(toll.theirs) >= 1 ? { toll } : {}),
  };
}
