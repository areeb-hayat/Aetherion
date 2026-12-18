/**
 * A change of government is a new phase of the campaign (play test: it was a line in a log).
 * `newGovernment(nation)` reads the latest transition: who now leads, what changed, which treaties
 * lapsed and who the rival is. The card shows once (`seen`); the banner stays for 60 days.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { useTransition } from '@/store/transition';
import { usePolicyStore } from '@/store/policyStore';
import { useRegimeStore } from '@/store/regimeStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { holderOf } from '@/store/peopleStore';
import { DIALS } from '@/config/policy';
import { forecast } from '@/sim/election';
import { popsFor } from '@/sim/popsView';
import { familyOf } from '@/sim/regime';
import { governmentFor } from '@/sim/economy';
import { gameDate } from '@/lib/format';

export const BANNER_DAYS = 60;
const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;

export const useGovCard = create<{ seen: string; markSeen: (id: string) => void; reset: () => void }>()(
  persist((set) => ({ seen: '', markSeen: (id) => set({ seen: id }), reset: () => set({ seen: '' }) }), { name: 'aetherion-govcard', version: 1, storage: deferredStorage() }),
);

export interface NewGovernmentView {
  id: string; at: number; date: string; daysIn: number; came: 'coup' | 'election' | 'revolution';
  headline: string; head: string; from: string; to: string;
  /** Dial moves, replaced ministers. */
  changes: string[];
  /** "Alliance with France" */
  lapsed: string[];
  rival: { name: string; role: string } | null;
  nextVote: string | null;
  /** The vote as it would go today: our share against the rival's, 0..100 (null: this government holds no vote). */
  poll: { ours: number; rivals: number } | null;
}

export function newGovernment(nation: string): NewGovernmentView | null {
  const t = useTransition.getState().list.find((x) => x.nation === nation);
  const h = useSimStore.getState().gameHours;
  if (!t || h - t.at > BANNER_DAYS * 24) return null;
  const came = t.came === 'coup' ? 'coup' : t.came === 'election' ? 'election' : 'revolution';
  const changes = usePolicyStore.getState().history.filter((x) => x.id === nation && x.at === t.at)
    .map((x) => `${DIALS[x.dial].label} ${x.to > x.from ? 'up' : 'down'}`);
  for (const slot of t.replaced) changes.push(`${holderOf(nation, slot as never).role.label}: ${holderOf(nation, slot as never).name} takes over`);
  const lapsed = (t.lapsed ?? []).map((s) => { const i = s.lastIndexOf(' '); const kind = s.slice(0, i).toLowerCase().replace(/_/g, ' '); return `${kind[0].toUpperCase()}${kind.slice(1)} with ${nm(s.slice(i + 1))}`; });
  const rivalP = holderOf(nation, 'opp1');
  const next = useRegimeStore.getState().nextElection(nation);
  const fc = next != null ? forecast(useRegimeStore.getState().factsFor(nation, h), popsFor(nation, h), familyOf(governmentFor(nation))) : null;
  return {
    id: `${t.id}@${t.at}`, at: t.at, date: gameDate(t.at), daysIn: Math.floor((h - t.at) / 24), came,
    headline: came === 'coup' ? 'A new government: the army has taken power' : came === 'election' ? 'A new government: the opposition won the vote' : 'A new government: the old order has fallen',
    head: holderOf(nation, 'head').name, from: t.from, to: t.to, changes, lapsed,
    rival: rivalP ? { name: rivalP.name, role: rivalP.role.label } : null,
    nextVote: next != null ? gameDate(next) : null,
    poll: fc ? { ours: Math.round(fc.share), rivals: Math.round(100 - fc.share) } : null,
  };
}
