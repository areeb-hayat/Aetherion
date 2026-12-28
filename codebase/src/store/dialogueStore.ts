/**
 * ============================================================================
 *  AETHERION — THE DIPLOMATIC POST  (GDD Ch.06, what the world is asking you)
 * ============================================================================
 *  Every offer the world has put to the player and not yet had an answer to.
 *  Persisted, because an ultimatum you were sitting on when you closed the game
 *  is exactly the thing that must still be sitting there when you open it.
 *
 *  The store holds the offers and nothing else. What an answer MEANS is
 *  `sim/dialogue` (would they sign, would they comply) and `diplomacyStore`
 *  (what actually changes) — this is the desk, not the ministry.
 *
 *  Silence is an answer. An offer that lapses is refused, and refused offers
 *  cost what refusals cost.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { DIALOGUE } from '@/config/dialogue';
import type { TreatyType } from '@/config/diplomacy';
import type { Demand, DemandId } from '@/sim/dialogue';
import type { TermItem } from '@/sim/peaceTerms';

/** What yes and no are called for each kind of offer. An ultimatum is not accepted, it is yielded to, and the button says so. */
export const ANSWERS: Record<ProposalKind, readonly [yes: string, no: string]> = {
  TREATY: ['Sign', 'Decline'], CEASEFIRE: ['Agree', 'Fight on'], ULTIMATUM: ['Comply', 'Defy'],
  GESTURE: ['Accept', 'Turn it down'], DEMAND: ['Agree', 'Refuse'], LEASE: ['Lease it to them', 'Refuse'], BASING: ['Let them in', 'Refuse'],
  MEDIATION: ['Go to the talks', 'Fight on'], CALL: ['Join the war', 'Stay out'], PEACE: ['Sign', 'Fight on'], COUNTER: ['Accept their offer', 'Refuse it'], PATH: ['Take the step', 'Not now'],
};

export type ProposalKind = 'TREATY' | 'ULTIMATUM' | 'CEASEFIRE' | 'MEDIATION' | 'CALL' | 'PEACE' | 'COUNTER' | 'GESTURE' | 'DEMAND' | 'LEASE' | 'BASING' | 'PATH';

export interface Proposal {
  id: string;
  kind: ProposalKind;
  /** Who is asking. */
  from: string;
  /** Who is being asked — the player, for now. The engine does not care. */
  to: string;
  /** TREATY: which one. */
  treaty?: TreatyType;
  /** TREATY: another term of one that is running out, not a new one. */
  renew?: boolean;
  /** ULTIMATUM: what is demanded. */
  demand?: DemandId;
  /** GESTURE: what they would do for us or with us (an act of the catalogue, or a joint exercise), and why. */
  act?: string;
  motive?: string;
  /** LEASE: the base they ask for, and the rent a year. */
  lease?: { kind: 'AIR' | 'NAVAL' | 'GARRISON'; tier: 1 | 2 | 3; province: number; zone?: number; rent: number; turns: number; land: number };
  /** Saying nothing counts as yes (a gift is not refused by silence). Absent: as no. */
  silentYes?: true;
  /** We have already asked for better terms once. */
  bargained?: true;
  /** COUNTER, ULTIMATUM, DEMAND: what is asked, and which ultimatum it belongs to. */
  demands?: Demand[];
  ultimatum?: string;
  /** PEACE: the terms, and whether they bind both sides to peace. */
  items?: TermItem[];
  binding?: boolean;
  /** CEASEFIRE: which war (the diplomacy store's pair key). */
  war?: string;
  /** gameHours it was made, and the hour it lapses. */
  at: number;
  expires: number;
  /** What the desk shows: the offer, the case for it, and — stated BEFORE the
   *  player chooses, which is the whole point — what saying no will mean. */
  headline: string;
  detail: string;
  consequence: string;
}

interface DialogueState {
  pending: Proposal[];
  /** "A>B:kind" → gameHours before which the same offer may not be made again.
   *  A refusal is a position, not an invitation to keep asking. */
  cooldowns: Record<string, number>;
  /** gameHours of the newest proposal the player has looked at. */
  seenAt: number;
  open: (p: Proposal) => void;
  /** Take a proposal off the desk (answered or lapsed) and return it. */
  take: (id: string) => Proposal | null;
  markSeen: () => void;
  setCooldown: (key: string, until: number) => void;
  onCooldown: (key: string, now: number) => boolean;
  reset: () => void;
}

export const useDialogueStore = create<DialogueState>()(
  persist(
    (set, get) => ({
      pending: [],
      cooldowns: {},
      seenAt: -1,

      open: (p) =>
        set((s) => {
          if (s.pending.some((x) => x.id === p.id)) return s;
          // Oldest first out when the desk is full: a player who has ignored
          // eight offers is not going to read the ninth, and an offer nobody
          // will ever see should not be able to expire loudly later.
          const next = [...s.pending, p];
          return { pending: next.slice(-DIALOGUE.maxPending) };
        }),

      take: (id) => {
        const p = get().pending.find((x) => x.id === id) ?? null;
        if (p) set((s) => ({ pending: s.pending.filter((x) => x.id !== id) }));
        return p;
      },

      markSeen: () =>
        set((s) => ({ seenAt: s.pending.reduce((n, p) => Math.max(n, p.at), s.seenAt) })),

      setCooldown: (key, until) => set((s) => ({ cooldowns: { ...s.cooldowns, [key]: until } })),
      onCooldown: (key, now) => (get().cooldowns[key] ?? 0) > now,

      reset: () => set({ pending: [], cooldowns: {}, seenAt: -1 }),
    }),
    {
      name: 'aetherion.dialogue.v1',
      storage: deferredStorage(), // written on the autosave (lib/deferredStorage)
      version: 1,
      partialize: (s) => ({ pending: s.pending, cooldowns: s.cooldowns, seenAt: s.seenAt }),
    },
  ),
);
