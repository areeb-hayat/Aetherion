/**
 * The turn account (S10, war spec 9): once a turn, one report on what happened to our country. Money in and out by cause, to the last dollar; stocks that crossed a
 * line; what was finished; what waits for an answer; what to look out for and what helps; the war; then the rest. It reads everything and changes nothing.
 */
import { ACCOUNT, MONEY, type MoneyCause } from '@/config/notices';
import { SHORT_BITES, STOCK_RULES, STOCKS, TURN_DAYS } from '@/config/stockpiles';
import { POLITICS } from '@/config/autonomy';
import { YEAR_HOURS } from '@/config/economy';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { useNotificationStore } from '@/store/notificationStore';
import { isOurs, kindOf } from '@/store/noticeRules';
import { useAccount, keepRecord } from '@/store/accountState';
import { useEconomyStore } from '@/store/economyStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { useRegimeStore } from '@/store/regimeStore';
import { useWorldStore } from '@/store/worldStore';
import { useDialogueStore } from '@/store/dialogueStore';
import { dilemmas } from '@/store/dilemmas';
import { offers } from '@/store/dealDesk';
import { warnings } from '@/store/warnings';
import { stockView, tradeReport } from '@/store/stockpiles';
import { valuesNow } from '@/store/barFacts';
import { useRegions } from '@/store/regions';
import { useWeekCard, weekLines } from '@/store/weekCard';
import { useStanding } from '@/store/standing';
import { reportLine } from '@/store/tradeLine';
import { playerActor } from '@/store/diplomacyStore';
import { legitimacyOf } from '@/sim/regime';
import { money, gameDate } from '@/lib/format';
import { turnWord, turnsText } from '@/lib/turnText';
import type { GameEvent, ReportSection } from '@/types';

export interface Snap { treasury: number; hours: number; logHead: string | undefined; at: Record<string, number>; stability: number | null; values: Record<string, number> | null }
const stability = () => { const me = playerActor(); return me ? legitimacyOf(useRegimeStore.getState().factsFor(me, useSimStore.getState().gameHours)) : null; };

/** How things stand as the turn is ended. */
export function snapshot(): Snap {
  const me = playerActor();
  const at: Record<string, number> = {};
  for (const u of useUnitStore.getState().units) if (u.nation === me && u.strength > 0) at[u.id] = u.location;
  const { treasury, gameHours } = useSimStore.getState();
  return { treasury, hours: gameHours, logHead: useNotificationStore.getState().log[0]?.id, at, stability: stability(), values: valuesNow() };
}

/** Money since the last account, by cause. The lumps are booked as they happen; the steady budget is what is left, so the lines always add up. */
export function moneyLines(before: Snap): { opened: number; now: number; lines: { label: string; amount: number }[] } {
  const a = useAccount.getState(), sim = useSimStore.getState(), opened = a.opened ?? before.treasury;
  const lines: { label: string; amount: number }[] = Object.entries(a.lumps).map(([k, v]) => ({ label: MONEY[k as MoneyCause], amount: v! }));
  const steady = sim.treasury - opened - lines.reduce((n, l) => n + l.amount, 0);
  const { ledger, financing } = useEconomyStore.getState(), share = (sim.gameHours - before.hours) / YEAR_HOURS;
  const income = (ledger?.revenue.total ?? 0) * share, borrowed = (financing?.bondIssuancePerYear ?? 0) * share, spent = steady - income - borrowed;
  if (income > 0 && spent < 0) lines.push({ label: 'Taxes, trade and royalties', amount: income }, { label: 'Running the country and its debts', amount: spent }, { label: 'Bonds sold to cover the gap', amount: borrowed });
  else lines.push({ label: 'The steady budget', amount: steady });
  return { opened, now: sim.treasury, lines: lines.filter((l) => Math.abs(l.amount) >= 1).sort((x, y) => Math.abs(y.amount) - Math.abs(x.amount)) };
}

/** What moves the treasury every turn beside the budget: what last turn's account shows of these is what the next one is expected to. */
const AGAIN: MoneyCause[] = ['goods', 'plants', 'bases', 'invest', 'regions'];
/** The change we can expect next turn, line by line (S12): the budget, and what recurs. */
export function nextTurnMoney(): { total: number; /** Borrowed each turn to cover the gap. */ bonds: number; lines: { label: string; amount: number }[] } {
  const { ledger, financing } = useEconomyStore.getState(), last = useAccount.getState().records[0]?.money ?? [], again = new Set(AGAIN.map((k) => MONEY[k] as string));
  if (!ledger) return { total: 0, bonds: 0, lines: [] };
  const steady = financing?.treasuryDriftPerYear ?? ledger.balance, income = ledger.revenue.total, bonds = financing?.bondIssuancePerYear ?? 0;
  const lines = [{ label: 'Taxes, trade and royalties', amount: income / 52 }, { label: 'Running the country and its debts', amount: (steady - income - bonds) / 52 }, { label: 'Bonds sold to cover the gap', amount: bonds / 52 }, ...last.filter((l) => again.has(l.label))].filter((l) => Math.abs(l.amount) >= 1);
  return { total: lines.reduce((n, l) => n + l.amount, 0), bonds: bonds / 52, lines };
}

const signed = (n: number) => `${n < 0 ? '−' : '+'}${money(Math.abs(n))}`;
const more = (list: string[], n: number = ACCOUNT.lines) => (list.length > n ? [...list.slice(0, n), `And ${list.length - n} more, in the event log.`] : list);

/** "Market ready in Agar" ten times over is one line that names the ten places. */
export function together(headlines: readonly string[]): string[] {
  const by = new Map<string, string[]>(), out: string[] = [];
  for (const h of headlines) {
    const m = h.match(/^(.+?)(?: ready in | completed — | open: )(.+)$/);
    if (m) by.set(m[1], [...(by.get(m[1]) ?? []), m[2]]); else out.push(h);
  }
  return [...[...by].map(([what, where]) => (where.length === 1 ? `${what} in ${where[0]}` : `${what}, ${where.length} of them: ${where.join(', ')}`)), ...out];
}

function stockLines(me: string, fresh: readonly GameEvent[]): string[] {
  const told = fresh.filter((e) => kindOf(e) === 'supplies' && !e.quiet);
  const lines = told.map((e) => `${e.headline}. ${e.detail ?? ''}`.trim());
  for (const r of stockView(me)) {
    const name = STOCKS[r.id].label;
    if (!SHORT_BITES[r.id] || told.some((e) => e.headline.startsWith(name))) continue;
    if (r.short) lines.push(`${name} is still short: ${Math.round(r.fill * 100)}% of what we need is coming in. Make more, burn less, or buy it.`);
    else if (r.turnsLeft !== null && r.turnsLeft <= STOCK_RULES.warnTurns) lines.push(`${name} runs out in ${turnsText(r.turnsLeft)}. Make more, burn less, or buy it.`);
  }
  return lines;
}

function lookOut(me: string, before: Snap): string[] {
  const lines: string[] = [], now = stability();
  if (before.stability !== null && now !== null && Math.abs(now - before.stability) >= ACCOUNT.stability) lines.push(`Stability ${now > before.stability ? 'rose' : 'fell'} from ${Math.round(before.stability)} to ${Math.round(now)}.${now < before.stability ? ' The Nation drawer says what weighs on it.' : ''}`);
  const pol = usePoliticsStore.getState(), near: { name: string; u: number }[] = [];
  let lost = 0;
  for (const p of useWorldStore.getState().provinces.values()) {
    if (p.isSea || p.nationId !== me) continue;
    if (pol.breakaways[p.id]) { lost++; continue; }
    const u = pol.unrestOf(p);
    if (u >= POLITICS.unrest.insurgencyThreshold - ACCOUNT.nearRevolt) near.push({ name: p.name, u });
  }
  near.sort((a, b) => b.u - a.u);
  if (lost) lines.push(`${lost === 1 ? 'One province is' : `${lost} provinces are`} in revolt. Put it down, talk, or give it home rule.`);
  if (near.length) lines.push(`Close to revolt: ${near.slice(0, 4).map((x) => x.name).join(', ')}${near.length > 4 ? ` and ${near.length - 4} more` : ''}. More police, home rule or works there would calm them.`);
  for (const w of warnings()) if (w.level !== 'rumour' && w.kind !== 'shortage') lines.push(`${w.text} ${w.actions[0]}.`);
  return lines;
}

function waiting(): string[] {
  const n = offers().length, now = useSimStore.getState().gameHours;
  return [
    ...useDialogueStore.getState().pending.map((p) => `${p.headline}: ${turnWord(Math.max(0, (p.expires - now) / 24))} to answer.`),
    ...dilemmas().map((d) => `${d.title}: ${turnWord(d.daysLeft)} to decide, or "${d.defaultLabel}" is done.`),
    ...(n ? [`${n === 1 ? 'One trade offer waits' : `${n} trade offers wait`} in the inbox.`] : []),
  ];
}

/** The account of the turn since `before`, for our country. Kept, and shown as one card. */
export function closeTurn(before: Snap, turn: number): void {
  const me = playerActor();
  if (!me) return;
  const log = useNotificationStore.getState().log, i = before.logHead ? log.findIndex((e) => e.id === before.logHead) : log.length;
  const fresh = i < 0 ? log : log.slice(0, i), ours = fresh.filter((e) => !e.quiet && isOurs(e)).reverse();
  const heads = (f: (e: GameEvent) => boolean) => ours.filter(f).map((e) => e.headline);
  const is = (...k: string[]) => (e: GameEvent) => k.includes(kindOf(e));
  const moved = useUnitStore.getState().units.filter((u) => before.at[u.id] !== undefined && before.at[u.id] !== u.location).length;
  const traded = Math.floor(useSimStore.getState().gameHours / (TURN_DAYS * 24)) > Math.floor(before.hours / (TURN_DAYS * 24)) ? reportLine(tradeReport()) : null;
  const m = moneyLines(before), change = m.now - m.opened;
  const sections: ReportSection[] = [
    { title: 'Money', lines: [`The treasury went from ${money(m.opened)} to ${money(m.now)}.`, ...m.lines.map((l) => `${l.label}: ${signed(l.amount)}`)] },
    { title: 'Waiting for our answer', lines: waiting() },
    { title: 'Stocks', lines: stockLines(me, ours) },
    { title: 'Trade', lines: traded ? [`${traded}.`] : [] },
    { title: 'Look out', lines: lookOut(me, before) },
    { title: 'Done for us', lines: more([...useStanding.getState().done, ...useRegions.getState().done]) },
    { title: 'The war', lines: more(heads(is('war', 'battle'))) },
    { title: 'Finished', lines: more([...together(heads(is('works', 'forces'))), ...(moved ? [`${moved === 1 ? 'One unit' : `${moved} units`} moved.`] : [])]) },
    { title: 'Also', lines: more(heads(is('home', 'money', 'abroad', 'secret', 'trade'))) },
  ].filter((s) => s.lines.length);
  const { gameHours } = useSimStore.getState(), date = gameDate(gameHours);
  const values = valuesNow() as Record<string, number> | null, week = values && before.values ? Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v - (before.values![k] ?? v)])) : undefined;
  keepRecord({ turn, date, before: m.opened, after: m.now, money: m.lines, sections }, week);
  const lines = weekLines(me, turn, ours, week, { before: m.opened, after: m.now });
  useWeekCard.setState({ sheet: lines.length ? { turn, date, lines } : null });
  useNotificationStore.getState().push({
    id: `turn-${turn}-${gameHours}`, gameDate: date, category: 'ECONOMIC', severity: 'INFO', kind: 'account', about: [me],
    headline: `Turn ${turn}: ${Math.abs(change) < 1 ? 'the treasury did not move' : `the treasury ${change > 0 ? 'grew' : 'fell'} by ${money(Math.abs(change))}`}`,
    detail: sections.map((s) => `${s.title}: ${s.lines.length > 1 && s.title === 'Money' ? s.lines.slice(1).join('; ') : s.lines.join(' ')}`).join('\n'),
    report: sections, pid: ours.find((e) => kindOf(e) === 'battle' && e.pid !== undefined)?.pid,
  });
}
