/**
 * A reason for war (play test: the player could not start a war at all).
 *
 *   border    a border dispute: stir up the frontier, ready in 45 days, needs a shared border
 *   claim     press a claim to ground they hold that borders us: 90 days, needs a shared border
 *   incident  stage an incident: 30 days, any rival, may be exposed (then they are owed an apology and think less of us)
 *
 * When it ripens the nation holds a casus belli against them (diplomacyStore.casusBelli), which makes a declared
 * war cheap. War without one is still possible, and costs standing, stability and the world's anger (config/diplomacyDictionary WAR_COST).
 * Whether it ripens or is exposed is a deterministic roll off the two nations and the start date, so a reload repeats it.
 */
import { bindsToFight } from '@/config/diplomacy';
import { create } from 'zustand';
import { turnWord } from '@/lib/turnText';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { plans, useAiPlans } from '@/store/aiPlans';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';
import { nationLedger } from '@/sim/nationLedger';
import { borderingNations } from '@/store/unitStore';
import { pairKey } from '@/sim/diplomacy';
import { isSovereign } from '@/sim/sovereignty';
import { ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { gameDate } from '@/lib/format';
import { priceOf } from '@/config/influence';
import { canPay, lacksInfluence, payInfluence } from '@/store/influence';


export type PretextKind = 'border' | 'claim' | 'incident';
export const PRETEXT: Record<PretextKind, { label: string; days: number; costShare: number; success: number; needsBorder: boolean; says: string; reason: string }> = {
  border: { label: 'Border dispute', days: 45, costShare: 0.002, success: 0.9, needsBorder: true, says: 'Move patrols and claims along the frontier until it is a quarrel. Quick and nearly certain.', reason: 'a border dispute' },
  claim: { label: 'Press a claim', days: 90, costShare: 0.001, success: 0.8, needsBorder: true, says: 'Dig out the old maps and treaties and put our claim to ground they hold. Slow, cheap, nearly certain.', reason: 'a standing claim to their land' },
  incident: { label: 'Stage an incident', days: 30, costShare: 0.004, success: 0.6, needsBorder: false, says: 'A shooting, a burned flag, a ship that "was attacked". Fast, works against any rival, may be exposed.', reason: 'an incident they caused' },
};
export interface Pretext { id: string; by: string; target: string; kind: PretextKind; startedAt: number; readyAt: number }
export interface PretextOption { kind: PretextKind; label: string; says: string; cost: number; influence: number; days: number; chance: number; ok: boolean; reason?: string }

const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const hash01 = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };

/** Do the two nations share a border? The map's cached answer: walking every
 *  province for each pair, every fortnight and for every government, was not. */
export const sharesBorder = (a: string, b: string): boolean => a !== b && borderingNations(a).has(b);

// lastAiMonth is saved with the campaign: as a module variable a reload forgot it and skipped a month the running game did not.
interface State { list: Pretext[]; seq: number; lastAiMonth?: number }
export const usePretexts = create<State>()(persist(() => ({ list: [], seq: 0 } as State), { name: 'aetherion-pretexts', version: 1, storage: deferredStorage() as never }));
export const resetPretexts = () => { usePretexts.setState({ list: [], seq: 0, lastAiMonth: undefined }); };

/** What we can do about `target`, with cost, time and odds. */
export function pretextOptions(target: string, by = playerActor() ?? ''): PretextOption[] {
  const d = useDiplomacyStore.getState();
  const rev = nationLedger(by)?.revenue.total ?? 0;
  return (Object.keys(PRETEXT) as PretextKind[]).map((kind) => {
    const r = PRETEXT[kind];
    void rev; void r.costShare;
    const cost = 0; // paid in Influence, not money
    const influence = priceOf(kind), poor = lacksInfluence(by, influence);
    const o: PretextOption = { kind, label: r.label, says: r.says, cost, influence, days: r.days, chance: r.success, ok: true };
    const no = (reason: string) => ({ ...o, ok: false, reason });
    if (!by || by === target || !isSovereign(by) || !isSovereign(target)) return no('Only between two free countries');
    if (d.wars[pairKey(by, target)]) return no('Already at war');
    if (d.hasCasusBelli(by, target)) return no('We already have grounds');
    if (usePretexts.getState().list.some((p) => p.by === by && p.target === target)) return no('Already under way');
    if ((d.treaties[pairKey(by, target)] ?? []).some((t) => t === 'NAP' || bindsToFight([t]))) return no('A pact binds us to them');
    if (r.needsBorder && !sharesBorder(by, target)) return no('No shared border');
    if (poor) return no(poor);
    return o;
  });
}

export function startPretext(kind: PretextKind, target: string): { ok: boolean; reason?: string; cost?: number } {
  const by = playerActor() ?? '';
  const o = pretextOptions(target, by).find((x) => x.kind === kind);
  if (!o || !o.ok) return { ok: false, reason: o?.reason ?? 'Unavailable' };
  const now = useSimStore.getState().gameHours;
  payInfluence(by, o.influence, { why: `${PRETEXT[kind].label}: ${nm(target)}`, at: now });
  const s = usePretexts.getState();
  usePretexts.setState({ list: [...s.list, { id: `pt${s.seq}`, by, target, kind, startedAt: now, readyAt: now + o.days * 24 }], seq: s.seq + 1 });
  useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(now), category: 'DIPLOMATIC', severity: 'INFO', headline: `${PRETEXT[kind].label} under way against ${nm(target)}`, detail: `Ready in ${turnWord(o.days)} (${Math.round(o.chance * 100)}% to hold). ${PRETEXT[kind].says}` });
  return { ok: true, cost: o.cost };
}

/** The AI builds reasons too: a rival it hates and borders, now and then. Returns true if it started one. */
export function aiPretext(by: string, target: string, now: number): boolean {
  const d = useDiplomacyStore.getState();
  if (d.hasCasusBelli(by, target) || usePretexts.getState().list.some((p) => p.by === by && p.target === target)) return false;
  const kind: PretextKind = sharesBorder(by, target) ? 'border' : 'incident';
  if (!canPay(by, priceOf(kind))) return false;
  payInfluence(by, priceOf(kind));
  const s = usePretexts.getState();
  usePretexts.setState({ list: [...s.list, { id: `pt${s.seq}`, by, target, kind, startedAt: now, readyAt: now + PRETEXT[kind].days * 24 }], seq: s.seq + 1 });
  return true;
}


/** Monthly: some governments start building a case against the neighbour they like least. */
function aiBuildCases(t: number): void {
  const month = Math.floor(t / 720);
  const last = usePretexts.getState().lastAiMonth;
  if (month === last) return;
  usePretexts.setState({ lastAiMonth: month });
  if (last === undefined) return;
  const d = useDiplomacyStore.getState();
  const me = playerActor();
  for (const a of ACTING_POWERS) {
    if (a === me || hash01(`${a}@case${month}:${useAiPlans.getState().seed}`) > (plans(a)?.id === 'regain' ? 0.3 : plans(a)?.id === 'arm' ? 0.14 : 0.03)) continue;
    // the border first: it is cached, an opinion is not, and this is every pair
    const foe = ACTING_POWERS.filter((b) => sharesBorder(a, b) && d.opinionOf(a, b) < -10)
      .sort((x, y) => Number(y === plans(a)?.foe) - Number(x === plans(a)?.foe) || d.opinionOf(a, x) - d.opinionOf(a, y) || (x < y ? -1 : 1))[0];
    if (foe && !d.wars[pairKey(a, foe)] && (d.treaties[pairKey(a, foe)] ?? []).length === 0) aiPretext(a, foe, t);
  }
}


/** Daily: ripen what is ready. */
export function tickPretexts(t: number): void {
  aiBuildCases(t);
  const s = usePretexts.getState();
  if (!s.list.some((p) => t >= p.readyAt)) return;
  const d = useDiplomacyStore.getState();
  const me = playerActor();
  const keep: Pretext[] = [];
  for (const p of s.list) {
    if (t < p.readyAt) { keep.push(p); continue; }
    const hold = hash01(`${p.by}>${p.target}@${p.startedAt}`) < PRETEXT[p.kind].success;
    if (hold) {
      d.addCasusBelli(p.by, p.target, PRETEXT[p.kind].reason, p.kind);
      if (p.by === me) useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(t), category: 'DIPLOMATIC', severity: 'HIGH', headline: `Grounds for war against ${nm(p.target)}`, detail: `Our ${PRETEXT[p.kind].label.toLowerCase()} holds: the world will accept a war on ${nm(p.target)} over ${PRETEXT[p.kind].reason}.` });
      else if (p.target === me) useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(t), category: 'DIPLOMATIC', severity: 'HIGH', headline: `${nm(p.by)} builds a case against us`, detail: `${nm(p.by)} now cites ${PRETEXT[p.kind].reason}. A war may follow.` });
    } else {
      d.applyDelta(p.target, p.by, -15);
      d.applyDelta(p.by, p.target, -5);
      if (p.by === me) useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(t), category: 'DIPLOMATIC', severity: 'HIGH', headline: `Our ${PRETEXT[p.kind].label.toLowerCase()} against ${nm(p.target)} is exposed`, detail: `${nm(p.target)} has shown the world it was staged. They think less of us and we have no grounds.` });
    }
  }
  usePretexts.setState({ list: keep });
}
