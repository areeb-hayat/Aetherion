/**
 * I3: PROMISES AND REPUTATION. Treaties, pledges and aid promises are tracked.
 * Breaking one lowers a nation's global reputation and the trust of the party
 * wronged; keeping one raises both. Others' opinion of a nation reads both.
 * Every change is logged with a plain reason. Persisted, deterministic.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { META } from '@/config/meta';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useWorldStore } from '@/store/worldStore';
import { addOpinionTerm } from '@/sim/fearChannel';
import { TREATY_LABEL, type TreatyType } from '@/config/diplomacy';
import { PACTS, RELATION } from '@/config/diplomacyDictionary';
import { baselineOpinion } from '@/sim/diplomacy';
import { setStatecraft } from '@/sim/statecraftChannel';
import { moveTrust, trustMoved, useBonds } from '@/store/bonds';

const R = META.reputation;
const MONTH_H = 720;
const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
export interface Pledge { id: string; by: string; to: string; kind: 'aid' | 'pledge' | 'ultimatum' | 'treaty' | 'peace' | 'defend'; text: string; at: number; due?: number; amount?: number; state: 'pending' | 'kept' | 'broken' }
export interface RepLog { at: number; nation: string; partner?: string; delta: number; reason: string }
interface State {
  rep: Record<string, number>; pledges: Pledge[]; log: RepLog[];
  held: Record<string, number>; // treaty key -> signed at (or -1 when already rewarded)
  seq: number; lastMonth: number;
  watch: (h: number) => void; reset: () => void;
}
const clamp = (x: number) => Math.max(-100, Math.min(100, x));

export const useReputation = create<State>()(
  persist(
    (set, get) => ({
      rep: {}, pledges: [], log: [], held: {}, seq: 0, lastMonth: 0,
      reset: () => set({ rep: {}, pledges: [], log: [], held: {}, seq: 0, lastMonth: 0 }),
      watch: (h) => {
        const d = useDiplomacyStore.getState();
        const held = { ...get().held };
        let changed = false;
        const seen = new Set<string>();
        for (const [pk, list] of Object.entries(d.treaties)) for (const t of list) {
          const k = `${pk}|${t}`; seen.add(k);
          if (held[k] === undefined) { held[k] = h; changed = true; }
          else if (held[k] >= 0 && h - held[k] >= R.keptYears * 8766) { const [a, b] = pk.split('|'); adjust(a, b, R.keptTreaty, `Kept the ${TREATY_LABEL[t as keyof typeof TREATY_LABEL].toLowerCase()} with ${nm(b)} for ${R.keptYears} years`, h); adjust(b, a, R.keptTreaty, `Kept the ${TREATY_LABEL[t as keyof typeof TREATY_LABEL].toLowerCase()} with ${nm(a)} for ${R.keptYears} years`, h); held[k] = -1; changed = true; }
        }
        for (const k of Object.keys(held)) {
          if (seen.has(k)) continue;
          const [a, b, t] = k.split('|');
          const w = d.wars[[a, b].sort().join('|')] ?? d.wars[`${a}|${b}`] ?? d.wars[`${b}|${a}`];
          if (w && held[k] !== -2) { const breaker = w.attacker, other = breaker === a ? b : a; const row = PACTS[t as TreatyType]; adjust(breaker, other, -(row?.name ?? -R.brokeTreaty), `Broke the ${TREATY_LABEL[t as keyof typeof TREATY_LABEL]?.toLowerCase() ?? 'treaty'} with ${nm(other)} by going to war`, h, -(row?.trust ?? 24)); }
          delete held[k]; changed = true;
        }
        if (changed) set({ held });
        // reputation drifts back toward neutral, monthly
        const now = Math.floor(h / MONTH_H);
        if (now > get().lastMonth) {
          const rep: Record<string, number> = {};
          for (const [k, v] of Object.entries(get().rep)) { const x = v * R.decayPerMonth; if (Math.abs(x) >= 0.5) rep[k] = x; }
          set({ rep, lastMonth: now });
        }
      },
    }),
    { name: 'aetherion-reputation', version: 1, storage: deferredStorage(), partialize: (s) => ({ rep: s.rep, pledges: s.pledges, log: s.log, held: s.held, seq: s.seq, lastMonth: s.lastMonth }) as never },
  ),
);

/** Move a nation's global reputation and its partner's trust, and write down why. */
export function adjust(nation: string, partner: string | null, delta: number, reason: string, at: number, trust = delta * 2) {
  if (partner) moveTrust(partner, nation, trust);
  useReputation.setState((s) => ({
    rep: { ...s.rep, [nation]: clamp((s.rep[nation] ?? 0) + delta) },
    log: [{ at, nation, partner: partner ?? undefined, delta, reason }, ...s.log].slice(0, R.logKeep),
  }));
}
export function makePledge(by: string, to: string, kind: Pledge['kind'], text: string, at: number, due?: number, amount?: number): Pledge {
  const s = useReputation.getState();
  const p: Pledge = { id: `PL${s.seq + 1}`, by, to, kind, text, at, due, amount, state: 'pending' };
  useReputation.setState({ pledges: [p, ...s.pledges].filter((x, i) => i < 100 || x.state === 'pending'), seq: s.seq + 1 });
  return p;
}
export function keepPledge(id: string, at: number) {
  const p = useReputation.getState().pledges.find((x) => x.id === id);
  if (!p || p.state !== 'pending') return;
  useReputation.setState((s) => ({ pledges: s.pledges.map((x) => (x.id === id ? { ...x, state: 'kept' } : x)) }));
  adjust(p.by, p.to, R.keptPledge, `Kept a promise to ${nm(p.to)}: ${p.text}`, at);
}
export function breakPledge(id: string, at: number) {
  const p = useReputation.getState().pledges.find((x) => x.id === id);
  if (!p || p.state !== 'pending') return;
  useReputation.setState((s) => ({ pledges: s.pledges.map((x) => (x.id === id ? { ...x, state: 'broken' } : x)) }));
  adjust(p.by, p.to, R.brokePledge, `Broke a promise to ${nm(p.to)}: ${p.text}`, at);
}

export interface ReputationView { nation: string; global: number; word: string; trustedBy: { nation: string; name: string; trust: number }[]; distrustedBy: { nation: string; name: string; trust: number }[]; promises: Pledge[]; recent: RepLog[]; says: string }
export function reputationOf(nation: string): ReputationView {
  const s = useReputation.getState();
  const g = s.rep[nation] ?? 0;
  const t = Object.keys(useBonds.getState().trust).filter((k) => k.endsWith('>' + nation)).map((k) => ({ nation: k.split('>')[0], name: nm(k.split('>')[0]), trust: trustMoved(k.split('>')[0], nation) }));
  const word = g > 25 ? 'reliable' : g > 5 ? 'dependable' : g > -5 ? 'unremarkable' : g > -25 ? 'doubtful' : 'untrustworthy';
  const recent = s.log.filter((l) => l.nation === nation).slice(0, 8);
  return { nation, global: g, word, trustedBy: t.filter((x) => x.trust > 0).sort((a, b) => b.trust - a.trust).slice(0, 5), distrustedBy: t.filter((x) => x.trust < 0).sort((a, b) => a.trust - b.trust).slice(0, 5),
    promises: s.pledges.filter((p) => p.by === nation || p.to === nation).slice(0, 10), recent, says: `${nm(nation)} is seen as ${word}${recent[0] ? `: ${recent[0].reason}.` : '.'}` };
}
/** 0 to 100: does `a` believe `b` keeps its word? Old friendship, what b did to a, and b's name with everyone. */
export const trustOf = (a: string, b: string): number => Math.max(RELATION.trust[0], Math.min(RELATION.trust[1],
  RELATION.trustStart + RELATION.historyInTrust * baselineOpinion(a, b) + trustMoved(a, b) + RELATION.nameInTrust * (useReputation.getState().rep[b] ?? 0)));
setStatecraft({ trust: trustOf });
addOpinionTerm((a, b) => { const s = useReputation.getState(); return Math.round((s.rep[b] ?? 0) * R.repWeight + (useBonds.getState().trust[`${a}>${b}`] ? trustMoved(a, b) : 0) * R.trustWeight); }, 'Our good name, and whether our word holds');
void playerActor;
