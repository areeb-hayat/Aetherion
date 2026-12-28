/**
 * GREAT MOVES (docs/SPEC_REALISM.md 15.3; numbers and words in config/aiPlans MOVES and GREAT). Rare, prepared for months, and possible to see coming: at most three a year in the whole world. One is
 * chosen from what stands ready in the world, two signs of it show to whoever can see them, and then it happens, by the same rules and out of the same purses as everything else.
 */
import { GREAT, MOVES, type MoveId } from '@/config/aiPlans';
import { bindsToFight } from '@/config/diplomacy';
import { gameDate } from '@/lib/format';
import { ACTING_POWERS, sharesAnyBloc, wouldFight } from '@/sim/aiForeignPolicy';
import { isRival, pairKey } from '@/sim/diplomacy';
import { nationCoastal } from '@/sim/geography';
import { coupPressure } from '@/sim/regime';
import { overallCoverage } from '@/sim/intelligence';
import { liveTies } from '@/sim/intelView';
import { forcesOf } from '@/sim/military';
import { unit } from '@/sim/people';
import { isSovereign } from '@/sim/sovereignty';
import { capitalProvinceOf } from '@/sim/territory';
import { sideOf } from '@/sim/war';
import { AI_SEA } from '@/config/aiDictionary';
import { YEAR_HOURS } from '@/config/economy';
import { stuckFor } from '@/store/aiCampaign';
import { plans } from '@/store/aiPlans';
import { earlyDays, rankOf, safeFrom, temperOf } from '@/store/aiTemper';
import { aiIncome, aiMoney, aiPay, aiReceive } from '@/store/aiTreasury';
import { hitBase } from '@/store/baseHealth';
import { borderNations } from '@/store/borders';
import { makeProposal } from '@/sim/dialogueEngine';
import { useDialogueStore } from '@/store/dialogueStore';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { pushUnrestMany } from '@/store/emblemStore';
import { putOnFrontPage } from '@/store/frontPage';
import { coupHook, useGreatMoves, type Move } from '@/store/moveState';
import { useNotificationStore } from '@/store/notificationStore';
import { useRegimeStore } from '@/store/regimeStore';
import { stepOf, warOpen } from '@/store/quarrel';
import { useSimStore } from '@/store/simStore';
import { breakPact } from '@/store/statecraft';
import { useTimeline } from '@/store/timeline';
import { landBorder, useUnitStore } from '@/store/unitStore';
import { useWorldEvents } from '@/store/worldEvents';
import { useWorldStore } from '@/store/worldStore';

const TURN_H = 168;

const S = () => useGreatMoves.getState(), D = () => useDiplomacyStore.getState(), now = () => useSimStore.getState().gameHours, me = () => playerActor() ?? '';
const nm = (n?: string) => (n ? useWorldStore.getState().nations.get(n)?.name ?? n : ''), luck = (...k: (string | number)[]) => unit('move', useWorldEvents.getState().luck, ...k);
export const moveSays = (s: string, m: Pick<Move, 'by' | 'on' | 'third'>): string => s.replace(/\{(\w+)\}/g, (_, k: string) => (m[k as 'by' | 'on' | 'third'] === me() ? 'us' : nm(m[k as 'by' | 'on' | 'third']))).replace(/^./, (x) => x.toUpperCase());
const free = (n: string) => isSovereign(n) && n !== me(), sworn = (a: string, b: string) => bindsToFight(D().treaties[pairKey(a, b)] ?? []), war = (a: string, b: string) => !!D().wars[pairKey(a, b)], warsOf = (n: string) => Object.entries(D().wars).filter(([, w]) => sideOf(w, n));

type Idea = Pick<Move, 'kind' | 'by' | 'on' | 'third'> & { weight: number };
/** What stands ready in the world today. */
export function ideas(): Idea[] {
  const out: Idea[] = [], who = ACTING_POWERS.filter(free), add = (kind: MoveId, by: string, on: string, weight: number, third?: string) => out.push({ kind, by, on, weight, third });
  for (const n of who) {
    const t = temperOf(n), p = plans(n), rank = rankOf(n);
    // at dawn, against the one its plan is about, if it believes it can win
    if (p?.foe && (p.id === 'regain' || p.id === 'arm') && t.bold > 0.5 && !war(n, p.foe) && stepOf(n, p.foe) >= 2 && borderNations(n).has(p.foe) && !safeFrom(n, p.foe) && forcesOf(n).air > 0.5 && D().hasCasusBelli(n, p.foe) && !(D().treaties[pairKey(n, p.foe)] ?? []).length && wouldFight(n, p.foe, 1.1)) add('strike', n, p.foe, 5);
    // a secret pact of two neighbours of somebody both dislike
    const foe = [...borderNations(n)].filter((x) => isSovereign(x) && D().opinionOf(n, x) < -20 && rankOf(x) < rank).sort()[0];
    if (foe && rank < 60) for (const m of who) if (m > n && rankOf(m) < 60 && !sharesAnyBloc(n, m) && borderNations(foe).has(m) && D().opinionOf(m, foe) < -10 && !sworn(n, m) && !war(n, m) && !isRival(n, m) && D().opinionOf(n, m) > GREAT.pact.regard && D().opinionOf(m, n) > GREAT.pact.regard) { add('pact', n, foe, 3, m); break; }
  }
  for (const [k, l] of Object.entries(D().treaties)) {
    // a sworn friend of one great power that no longer likes it goes over to its rival
    if (!bindsToFight(l) || l.includes('VASSAL')) continue;
    const [a, b] = k.split('|');
    for (const [n, lord] of [[a, b], [b, a]] as const) {
      if (!free(n) || rankOf(lord) > 25 || rankOf(n) < rankOf(lord) || D().opinionOf(n, lord) > GREAT.turncoat.regard || temperOf(n).false < GREAT.turncoat.false) continue;
      const to = who.filter((x) => x !== n && isRival(lord, x) && !isRival(n, x) && rankOf(x) <= 25 && D().opinionOf(n, x) > -20).sort((x, y) => D().opinionOf(n, y) - D().opinionOf(n, x))[0];
      if (to) add('turncoat', n, lord, 4, to);
    }
  }
  for (const [k, w] of Object.entries(D().wars)) {
    if (D().peace[k]) continue;
    for (const [n, foe] of [[w.attacker, w.defender], [w.defender, w.attacker]] as const) {
      if (!free(n)) continue;
      if (nationCoastal(n) && nationCoastal(foe) && landBorder(n, foe) && forcesOf(n).naval > 1 && stuckFor(n, foe) > 14 && stuckFor(n, foe) < AI_SEA.stuckDays) add('landing', n, foe, 5);
      if (warsOf(foe).length >= 2 && temperOf(n).warm > 0.4 && now() - w.since > 6 * TURN_H) add('peace', n, foe, 5);
    }
  }
  const rich = who.filter((n) => rankOf(n) <= 12), poor = who.filter((n) => rankOf(n) > 40 && aiMoney(n) < 0.03 * aiIncome(n).revenue);
  for (const n of rich) for (const x of poor) if (x !== n && !war(n, x) && !isRival(n, x) && D().opinionOf(x, n) > 0 && D().opinionOf(n, x) > 0 && aiMoney(n) > GREAT.debt.purse * GREAT.debt.share * aiIncome(x).revenue) { add('debt', n, x, 1.5); break; }
  for (const n of who) { if (coupPressure(useRegimeStore.getState().factsFor(n, now())) < GREAT.coup.pressure) continue; const by = who.filter((x) => x !== n && ((rankOf(x) <= 6 && isRival(x, n)) || (borderNations(n).has(x) && D().opinionOf(x, n) < -20))).sort((x, y) => D().opinionOf(x, n) - D().opinionOf(y, n))[0]; if (by) add('coup', by, n, 3); }
  return out;
}

/** Somebody begins to prepare; not every month, and never close upon another. */
export function dreamUp(h: number): Move | null {
  const turn = h / TURN_H, live = S().list.filter((m) => !m.done), year = S().list.filter((m) => m.done !== 'dropped' && h - m.at < YEAR_HOURS), last = Math.max(-1e9, ...S().list.map((m) => m.at));
  if (turn < GREAT.notBefore || live.length || year.length >= GREAT.aYear || h - last < GREAT.apart * TURN_H || luck('begin', Math.floor(h / 720)) > GREAT.chance) return null;
  // not the same kind, or the same country, as the last two times
  const old = S().list.slice(0, 2), pool = ideas().filter((i) => !old.some((m) => m.kind === i.kind || m.by === i.by) && !S().list.some((m) => m.kind === i.kind && m.on === i.on)); if (!pool.length) return null;
  // first the kind, by its weight; then who
  const kinds = [...new Set(pool.map((i) => i.kind))].sort(), sum = kinds.reduce((t, k) => t + pool.find((i) => i.kind === k)!.weight, 0); let at = luck('kind', S().seq) * sum, kind = kinds[0];
  for (const k of kinds) { kind = k; at -= pool.find((i) => i.kind === k)!.weight; if (at <= 0) break; }
  const of = pool.filter((i) => i.kind === kind), i = of[Math.floor(luck('who', S().seq) * of.length) % of.length], [a, b] = MOVES[kind].turns;
  const m: Move = { id: `move:${S().seq}`, kind, by: i.by, on: i.on, third: i.third, from: h, at: h + Math.round(a + (b - a) * luck('long', S().seq)) * TURN_H, signs: 0 };
  useGreatMoves.setState((s) => ({ list: [m, ...s.list].slice(0, 40), seq: s.seq + 1 })); return m;
}
const put = (m: Move, p: Partial<Move>) => useGreatMoves.setState((s) => ({ list: s.list.map((x) => (x.id === m.id ? { ...x, ...p } : x)) }));

/** How well we can see it being prepared: what our service sees of whoever prepares it, more when it is aimed at us. */
const seenOf = (m: Move): number => (me() ? overallCoverage(me(), m.by, Math.floor(now() / YEAR_HOURS), liveTies()) + (m.on === me() ? 0.25 : 0) : 0);
function sign(m: Move, i: 0 | 1): void {
  put(m, { signs: i + 1 });
  if (!me() || m.by === me() || luck(m.id, 'sign', i) > 0.25 + seenOf(m)) return;
  useNotificationStore.getState().push({ id: `${m.id}:${i}`, gameDate: gameDate(now()), category: 'DIPLOMATIC', severity: m.on === me() ? 'HIGH' : 'INFO', headline: moveSays(MOVES[m.kind].signs[i], m), detail: m.on === me() ? 'Our service cannot say what it means. It would be wise to be ready.' : 'Our service cannot say what it means.', pid: capitalProvinceOf(m.by) ?? undefined });
}

/** Is it still possible? What was true months ago may not be now. */
function stands(m: Move): boolean {
  if (!isSovereign(m.by) || !isSovereign(m.on) || m.by === me() || (m.third && !isSovereign(m.third))) return false;
  if (m.kind === 'strike') return !war(m.by, m.on) && !safeFrom(m.by, m.on) && warOpen(m.by, m.on) && wouldFight(m.by, m.on, 0.9);
  if (m.kind === 'landing' || m.kind === 'peace') return war(m.by, m.on) && !D().peace[pairKey(m.by, m.on)];
  if (m.kind === 'pact') return !war(m.by, m.third!);
  if (m.kind === 'turncoat') return sworn(m.by, m.on) && !war(m.by, m.third!);
  return !war(m.by, m.on);
}
const airfields = (n: string) => useUnitStore.getState().installations.filter((i) => i.nation === n && i.kind === 'AIR_BASE');
/** The day itself. */
export function happen(m: Move): boolean {
  if (!stands(m)) { put(m, { done: 'dropped' }); return false; }
  const { by, on, third } = m, h = now();
  if (m.kind === 'strike') {
    useUnitStore.getState().ensureOrbat(by); useUnitStore.getState().ensureOrbat(on);
    D().aiAct(by, on, 'declare_war', 'striking first, before it was expected');
    if (!war(by, on)) { put(m, { done: 'dropped' }); return false; }
    // the fuller fields first: that is where the aircraft stand
    const at = airfields(on).map((b) => [b, useUnitStore.getState().units.filter((u) => u.nation === on && u.location === b.province).length] as const).sort((a, b) => b[1] - a[1] || a[0].province - b[0].province).slice(0, GREAT.strike.fields);
    for (const [b] of at) hitBase(b.province, 'AIR_BASE', GREAT.strike.loss);
  } else if (m.kind === 'landing') useGreatMoves.setState((s) => ({ landings: [...s.landings.filter((x) => x !== `${by}>${on}`), `${by}>${on}`] }));
  else if (m.kind === 'pact') { D().aiAct(by, third!, 'defence_pact', `afraid of ${nm(on)}, as they both are`); D().applyDelta(on, by, -25); D().applyDelta(on, third!, -25); }
  else if (m.kind === 'turncoat') { for (const t of D().treaties[pairKey(by, on)] ?? []) if (bindsToFight([t])) breakPact(by, on, t, 'It has found another friend. '); D().aiAct(by, third!, 'defence_pact', `leaving ${nm(on)} behind`); }
  else if (m.kind === 'debt') { const sum = GREAT.debt.share * aiIncome(on).revenue; if (!aiPay(by, sum)) { put(m, { done: 'dropped' }); return false; } aiReceive(on, sum); D().applyDelta(on, by, GREAT.debt.regard); D().aiAct(by, on, 'trade_agreement', 'having paid its debts'); }
  else if (m.kind === 'peace') { const pk = pairKey(by, on); if (on === me()) useDialogueStore.getState().open(makeProposal({ kind: 'CEASEFIRE', from: by, to: on, war: pk, at: h, headline: `${nm(by)} offers us peace`, detail: 'It knows we fight on more than one side. The guns would stop where the armies stand.', consequence: 'If we say no, it fights on.' })); else if (!D().agreeCeasefire(pk, by, h)) { put(m, { done: 'dropped' }); return false; } }
  else { useGreatMoves.setState((s) => ({ coups: { ...s.coups, [on]: h } })); pushUnrestMany([[on, GREAT.coup.unrest]]); }
  put(m, { done: 'yes', at: h });
  if (m.kind !== 'coup') tell(m);
  return true;
}
function tell(m: Move): void {
  const M = MOVES[m.kind], title = moveSays(M.title, m), says = moveSays(M.says, m), h = now(), pid = capitalProvinceOf(m.kind === 'strike' || m.kind === 'landing' || m.kind === 'debt' || m.kind === 'coup' ? m.on : m.by) ?? undefined;
  useTimeline.getState().record({ at: h, name: title, category: m.kind === 'strike' || m.kind === 'landing' ? 'war' : m.kind === 'coup' ? 'politics' : m.kind === 'debt' ? 'economy' : 'diplomacy', nations: [m.by, m.on, ...(m.third ? [m.third] : [])], importance: 3, summary: says, detail: says, links: [] });
  putOnFrontPage({ id: m.id, title, says, icon: M.icon, nations: [m.by, m.on, ...(m.third ? [m.third] : [])], pid, weight: 3 });
}
/** The army of this country has been bought, or has had enough: its next month decides it (store/regimeStore). */
coupHook.done = (n) => { const m = S().list.find((x) => x.kind === 'coup' && x.on === n && x.done === 'yes'); if (S().coups[n] === undefined) return; useGreatMoves.setState((s) => { const coups = { ...s.coups }; delete coups[n]; return { coups }; }); if (m) { D().applyDelta(n, m.by, GREAT.coup.regard); D().applyDelta(m.by, n, GREAT.coup.regard); tell(m); } };

/** Once a day, almost always nothing. */
export function greatMovesDay(h: number): void {
  if (!earlyDays() && Math.floor(h / 720) !== S().month) { useGreatMoves.setState({ month: Math.floor(h / 720) }); dreamUp(h); }
  for (const m of S().list) {
    if (m.done) continue;
    const part = (h - m.from) / Math.max(1, m.at - m.from);
    if (part >= 1) happen(m); else if (part >= 2 / 3 && m.signs < 2) sign(m, 1); else if (part >= 1 / 3 && m.signs < 1) sign(m, 0);
  }
  if (S().landings.length) { const left = S().landings.filter((k) => { const [a, b] = k.split('>'); return war(a, b) && S().list.some((m) => m.kind === 'landing' && m.by === a && m.on === b && h - m.at < 12 * TURN_H); }); if (left.length !== S().landings.length) useGreatMoves.setState({ landings: left }); }
}
