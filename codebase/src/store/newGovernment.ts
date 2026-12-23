/**
 * A change of government is a new phase of the campaign (play test: it was a line in a log).
 * `newGovernment(nation)` reads the latest transition: who now leads, what changed, which treaties
 * lapsed and who the rival is. The card shows once (`seen`); the banner stays for 60 days.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { playerActor } from '@/store/diplomacyStore';
import { useTransition } from '@/store/transition';
import { usePolicyStore } from '@/store/policyStore';
import { useRegimeStore } from '@/store/regimeStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { holderOf } from '@/store/peopleStore';
import { DIALS } from '@/config/policy';
import { poll, useHome, wishViews } from '@/store/home';
import { gameDate } from '@/lib/format';

export const BANNER_DAYS = 60;
const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;

export const useGovCard = create<{ seen: string; markSeen: (id: string) => void; reset: () => void }>()(
  persist((set) => ({ seen: '', markSeen: (id) => set({ seen: id }), reset: () => set({ seen: '' }) }), { name: 'aetherion-govcard', version: 1, storage: deferredStorage() }),
);

export interface NewGovernmentView {
  id: string; at: number; date: string; daysIn: number; came: 'coup' | 'election' | 'struggle' | 'revolution';
  headline: string; head: string; from: string; to: string;
  /** Dial moves, replaced ministers. */
  changes: string[];
  /** "Alliance with France" */
  lapsed: string[];
  rival: { name: string; role: string } | null;
  nextVote: string | null;
  /** The programme we now govern under: whose, the laws it sets and for how long, and the promise it leaves us. */
  party: string; bound: string[]; boundTurns: number; promise: string | null;
  /** The vote as it would go today: our share against the rival's, 0..100 (null: this government holds no vote). */
  poll: { ours: number; rivals: number } | null;
}

export function newGovernment(nation: string): NewGovernmentView | null {
  const t = useTransition.getState().list.find((x) => x.nation === nation);
  const h = useSimStore.getState().gameHours;
  if (!t || h - t.at > BANNER_DAYS * 24) return null;
  const came = t.came === 'coup' ? 'coup' : t.came === 'election' || t.came === 'struggle' ? t.came : 'revolution';
  const changes = usePolicyStore.getState().history.filter((x) => x.id === nation && x.at === t.at)
    .map((x) => `${DIALS[x.dial].label} ${x.to > x.from ? 'up' : 'down'}`);
  for (const slot of t.replaced) changes.push(`${holderOf(nation, slot as never).role.label}: ${holderOf(nation, slot as never).name} takes over`);
  const lapsed = (t.lapsed ?? []).map((s) => { const i = s.lastIndexOf(' '); const kind = s.slice(0, i).toLowerCase().replace(/_/g, ' '); return `${kind[0].toUpperCase()}${kind.slice(1)} with ${nm(s.slice(i + 1))}`; });
  const rivalP = holderOf(nation, 'opp1');
  const next = useRegimeStore.getState().nextElection(nation);
  const fc = next != null ? poll(nation, h) : null;
  const pr = nation === playerActor() ? useHome.getState().programme : null;
  return {
    party: pr?.party ?? '', bound: (pr?.dials ?? []).map((d) => DIALS[d].label), boundTurns: pr ? Math.max(1, Math.ceil((pr.until - h) / 168)) : 0, promise: pr ? wishViews(nation, h).find((w) => w.promised)?.short.toLowerCase() ?? null : null,
    id: `${t.id}@${t.at}`, at: t.at, date: gameDate(t.at), daysIn: Math.floor((h - t.at) / 24), came,
    headline: came === 'coup' ? 'A new government: the army has taken power' : came === 'election' ? 'A new government: the opposition won the vote' : came === 'struggle' ? 'A new government: a rival at the top won' : 'A new government: the old order has fallen',
    head: holderOf(nation, 'head').name, from: t.from, to: t.to, changes, lapsed,
    rival: rivalP ? { name: rivalP.name, role: rivalP.role.label } : null,
    nextVote: next != null ? gameDate(next) : null,
    poll: fc ? { ours: Math.round(fc.ours), rivals: 100 - Math.round(fc.ours) } : null,
  };
}
