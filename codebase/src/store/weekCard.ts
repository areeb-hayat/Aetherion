/**
 * The paper that lands after a week (docs/SPEC_SHIP.md 8): at most five lines, each a picture, a short word and a figure, worst first; what wants an answer has its
 * button on it. Nothing new, no paper. Made from the week's own reports when the turn is closed; it changes nothing and is not saved.
 */
import { create } from 'zustand';
import type { PaintedName } from '@/ui/icons/Painted';
import type { TopicId } from '@/config/hud';
import { STOCKS, STOCK_IDS, type StockId } from '@/config/stockpiles';
import type { GameEvent } from '@/types';
import { useDialogueStore } from '@/store/dialogueStore';
import { dilemmas } from '@/store/dilemmas';
import { offers } from '@/store/dealDesk';
import { kindOf } from '@/store/noticeRules';
import { PROJECTS } from '@/config/projects';
import { headOf, runsOf } from '@/store/projects';
import { STORIES } from '@/config/stories';
import { stepOf } from '@/store/stories';
import { strikesOf, strikeSum } from '@/store/strikeBook';
import { stockView } from '@/store/stockpiles';
import { signedMoney } from '@/lib/format';

export interface WeekLine {
  icon: PaintedName; says: string; value?: string; tone: 1 | 0 | -1;
  /** What did it, where a figure moved a lot. */
  why?: string;
  /** Heavier stands higher. */
  weight: number;
  open?: { topic: TopicId } | { stock: StockId } | { pid: number } | { event: string } | { support: true };
  /** Waits for an answer: the word on its button. */
  ask?: string;
}
export interface WeekSheet { turn: number; date: string; lines: WeekLine[] }
export const WEEK_LINES = 5;
const iconOf = (tpl: string): PaintedName => { const at = stepOf(tpl); return at ? STORIES[at.id].icon : 'waiting'; };
export const useWeekCard = create<{ sheet: WeekSheet | null; /** What the last papers said, so that a thing that goes on is not told again. */ told: Record<string, number> }>()(() => ({ sheet: null, told: {} }));
export const closeWeek = (): void => { if (useWeekCard.getState().sheet) useWeekCard.setState({ sheet: null }); };

const BAD_HEADLINE = /\b(lost|fell|falls|defeat|broke|killed|revolt|rebel|strike|protest|default|sank|sunk|attack(?:s|ed) us|declares? war on us|declared war on us|taken from us)\b/i;

/** How a battle's headline says it went (store/landWar: "Victory at …", "Defeat at …"). */
const LOST = /\b(lost|lose|fell|defeat|thrown back|routed)\b/i, WON = /\b(victory|won|win|hold|held|took|beat)\b/i;

/** The week in lines: `fresh` is what was reported about us, `week` what the six values moved. */
export function weekLines(me: string, turn: number, fresh: readonly GameEvent[], week: Partial<Record<string, number>> | undefined, treasury: { before: number; after: number }, why: Partial<Record<string, string>> = {}): WeekLine[] {
  const told = useWeekCard.getState().told, out: (WeekLine & { key?: string; again?: number })[] = [];
  const kind = (k: string) => fresh.filter((e) => kindOf(e) === k);
  for (const d of dilemmas()) out.push({ icon: iconOf(d.tpl), says: d.title, tone: 0, weight: 100 - d.daysLeft / 7, open: { topic: 'waiting' }, ask: 'Decide', key: `ask:${d.id}`, again: d.daysLeft <= 7 ? 1 : 99 });
  for (const p of useDialogueStore.getState().pending) out.push({ icon: 'talk', says: p.headline, tone: 0, weight: 92, open: { topic: 'waiting' }, ask: 'Answer', key: `ask:${p.id}`, again: 99 });
  for (const r of runsOf(me)) if (r.waits !== undefined) out.push({ icon: PROJECTS[r.what].icon, says: `${headOf(r)}: the next stage`, tone: 0, weight: 82, open: { topic: 'build.projects' }, ask: 'Choose', key: `stage:${r.id}:${r.stage}`, again: 4 });
  for (const e of kind('race').slice(0, 2)) out.push({ icon: 'goal', says: e.headline, tone: /beat us|close to winning|too good/.test(e.headline) ? -1 : /^We beat|We are close/.test(e.headline) ? 1 : 0, weight: e.severity === 'HIGH' ? 90 : 60, open: { topic: e.topic ?? 'world.rivals' } });
  const wars = kind('war').filter((e) => e.severity === 'CRITICAL');
  for (const e of wars.slice(0, 2)) out.push({ icon: 'war', says: e.headline, tone: BAD_HEADLINE.test(e.headline) ? -1 : 0, weight: 96, open: e.pid !== undefined ? { pid: e.pid } : { event: e.id } });
  const fights = kind('battle');
  if (fights.length === 1) out.push({ icon: 'attack', says: fights[0].headline, tone: LOST.test(fights[0].headline) ? -1 : WON.test(fights[0].headline) ? 1 : 0, weight: 95, open: { event: fights[0].id } });
  else if (fights.length > 1) { const lost = fights.filter((e) => LOST.test(e.headline)).length, won = fights.filter((e) => !LOST.test(e.headline) && WON.test(e.headline)).length; out.push({ icon: 'attack', says: `${fights.length} battles ended`, value: `${won} won, ${lost} lost`, tone: won * 2 > fights.length ? 1 : won * 2 < fights.length ? -1 : 0, weight: 95, open: { topic: 'army.battles' } }); }
  const flown = strikesOf((turn - 1) * 168, true), borne = strikesOf((turn - 1) * 168, false);
  if (flown.length) out.push({ icon: 'strike', says: flown.length === 1 ? 'Our strike' : `Our ${flown.length} strikes`, value: strikeSum(flown), tone: flown.some((n) => n.outcome === 'hit') ? 1 : -1, weight: 97, open: { topic: 'army.strikes' } });
  if (borne.length) out.push({ icon: 'siren', says: borne.length === 1 ? 'They struck us' : `They struck us ${borne.length} times`, value: strikeSum(borne), tone: borne.some((n) => n.outcome === 'hit') ? -1 : 1, weight: 93, open: { topic: 'army.strikes' } });
  const rows = new Map(stockView(me).map((r) => [r.id, r]));
  for (const id of STOCK_IDS) {
    const r = rows.get(id)!;
    if (r.short) out.push({ icon: id as PaintedName, says: `${STOCKS[id].label}: not enough`, value: `${Math.round(r.fill * 100)}% of the need`, tone: -1, weight: 84 - r.fill * 10, open: { stock: id }, key: `short:${id}`, again: 6 });
    else if (r.turnsLeft !== null && r.turnsLeft < 4) out.push({ icon: id as PaintedName, says: `${STOCKS[id].label} is running out`, value: `${r.turnsLeft} ${r.turnsLeft === 1 ? 'turn' : 'turns'} left`, tone: -1, weight: 78 - r.turnsLeft, open: { stock: id }, key: `low:${id}`, again: 4 });
  }
  for (const e of kind('home').filter((x) => x.severity === 'CRITICAL' || x.severity === 'HIGH').slice(0, 2)) out.push({ icon: /revolt|rebel|rise/i.test(e.headline) ? 'revolt' : /strike/i.test(e.headline) ? 'riot' : 'council', says: e.headline, tone: BAD_HEADLINE.test(e.headline) ? -1 : 0, weight: e.severity === 'CRITICAL' ? 90 : 70, open: e.pid !== undefined ? { pid: e.pid } : { event: e.id } });
  const u = week?.unrest ?? 0, s = week?.support ?? 0, change = treasury.after - treasury.before;
  if (Math.abs(u) >= 2) out.push({ icon: 'protest', says: u > 0 ? 'Unrest is growing' : 'The country calms down', value: `${u > 0 ? '+' : '−'}${Math.round(Math.abs(u))}`, tone: u > 0 ? -1 : 1, why: why.unrest, weight: u > 0 ? 66 + Math.min(20, u) : 34, open: { topic: 'nation.policy' } });
  if (Math.abs(s) >= 2) out.push({ icon: 'support', says: s > 0 ? 'More stand behind the government' : 'The government loses support', value: `${s > 0 ? '+' : '−'}${Math.round(Math.abs(s))}`, tone: s > 0 ? 1 : -1, why: why.support, weight: s < 0 ? 64 + Math.min(20, -s) : 32, open: { support: true } });
  if (Math.abs(change) > Math.max(5e7, Math.abs(treasury.before) * 0.05)) out.push({ icon: 'money', says: change > 0 ? 'The treasury grew' : 'The treasury shrank', value: signedMoney(change), tone: change > 0 ? 1 : -1, why: why.money, weight: change < 0 ? 60 : 30, open: { topic: 'nation.budget' }, key: `money:${Math.sign(change)}:${why.money?.split(':')[0] ?? ''}`, again: 4 });
  const f = week?.prestige ?? 0; if (why.prestige) out.push({ icon: 'prestige', says: f > 0 ? 'Our name rises' : 'Our name suffers', value: `${f > 0 ? '+' : '−'}${Math.round(Math.abs(f))}`, tone: f > 0 ? 1 : -1, why: why.prestige, weight: f < 0 ? 58 : 31, open: { topic: 'people.standing' } });
  for (const id of STOCK_IDS) if (why[id]) { const less = why[id]!.includes('−'); out.push({ icon: id as PaintedName, says: `${STOCKS[id].label} ${less ? 'fell' : 'rose'} at once`, tone: less ? -1 : 1, why: why[id], weight: less ? 40 : 28, open: { stock: id }, key: `jump:${id}`, again: 4 }); }
  const made = kind('made'); if (made.length) out.push({ icon: 'recruit', says: made.length === 1 ? made[0].headline : `${made.length} new units can be raised`, tone: 1, weight: 50, open: { topic: 'army.recruit' }, key: `made:${made[0].id}`, again: 99 });
  const works = kind('works'); if (works.length) out.push({ icon: 'build', says: works.length === 1 ? works[0].headline : `${works.length} works finished`, tone: 1, weight: 46, open: works.length === 1 && works[0].pid !== undefined ? { pid: works[0].pid } : { topic: 'build.now' } });
  const n = offers().length; if (n) out.push({ icon: 'trade', says: n === 1 ? 'A trade offer waits' : `${n} trade offers wait`, tone: 0, weight: 42, open: { topic: 'waiting' }, ask: 'Look', key: 'offers', again: 5 });
  const lines = out.filter((l) => !l.key || told[l.key] === undefined || turn - told[l.key] >= (l.again ?? 1)).sort((a, b) => b.weight - a.weight).slice(0, WEEK_LINES);
  const next = { ...told }; for (const l of lines) if (l.key) next[l.key] = turn; for (const k of Object.keys(next)) if (turn - next[k] > 120 || next[k] > turn) delete next[k];
  useWeekCard.setState({ told: next });
  return lines.map(({ key: _k, again: _a, ...l }) => l);
}
