/**
 * ============================================================================
 *  AETHERION — POLICY STORE  (where each government has set its dials)
 * ============================================================================
 *  Sparse: a nation appears only once somebody has MOVED one of its dials.
 *  Everyone else governs at the customary stance (all zero), which is exactly
 *  the game as it was before policy existed.
 *
 *  Every writer goes through `apply`, whoever they are: the player's panel, an
 *  AI power's monthly review, a new government's platform. One door, one set of
 *  rules (range, cooldown), one log.
 */
import { create } from 'zustand';
import { turnWord } from '@/lib/turnText';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { DIALS, NEUTRAL_POLICY, POLICY, type PolicyId, type PolicyLevels } from '@/config/policy';
import { homePolitics } from '@/sim/homeChannel';
import { clampLevel, isNeutral, setPolicies } from '@/sim/policy';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { useEconomyStore } from '@/store/economyStore';
import { playerActor } from '@/store/diplomacyStore';
import { resetPops } from '@/sim/popsView';
import { gameDate } from '@/lib/format';

export interface PolicyMove {
  id: string;
  at: number;
  date: string;
  dial: PolicyId;
  from: number;
  to: number;
  /** Plain-words reason. */
  why: string;
}

interface PolicyState {
  levels: Record<string, PolicyLevels>;
  /** nation → dial → gameHours it last moved. */
  movedAt: Record<string, Partial<Record<PolicyId, number>>>;
  /** Where the player's laws are going: a quarter of a step each turn. */
  wish: Partial<PolicyLevels>;
  history: PolicyMove[];
  rev: number;

  levelsOf: (id: string) => Readonly<PolicyLevels>;
  /** Why a dial cannot move right now, or null if it can. */
  blocked: (id: string, dial: PolicyId, to: number, now: number) => string | null;
  /** Days until a dial may move again (0 if free). */
  cooldownLeft: (id: string, dial: PolicyId, now: number) => number;
  /** The player's own laws, any number at once: the country moves there over a few turns. The last word counts. */
  plan: (to: Partial<PolicyLevels>) => { ok: boolean; reason?: string };
  setLevel: (dial: PolicyId, level: number) => { ok: boolean; reason?: string };
  /** Once a turn: the player's laws go on toward what was applied. */
  turn: (now: number) => void;
  /** Anyone's dial — AI review, a platform, a check. `force` skips the cooldown
   *  (a new government is not bound by the last one's). */
  apply: (id: string, dial: PolicyId, to: number, now: number, why: string, force?: boolean) => boolean;
  /** Re-publish to the pure modules after a hydrate or a change. */
  publish: () => void;
  reset: () => void;
}

const isPlayerId = (id: string) => id === useSessionStore.getState().playerNation || id === playerActor();

export const usePolicyStore = create<PolicyState>()(
  persist(
    (set, get) => ({
      levels: {},
      movedAt: {},
      wish: {},
      history: [],
      rev: 0,

      levelsOf: (id) => get().levels[id] ?? NEUTRAL_POLICY,

      cooldownLeft: (id, dial, now) => {
        const at = get().movedAt[id]?.[dial];
        if (at == null) return 0;
        return Math.max(0, Math.ceil(POLICY.cooldownDays - (now - at) / 24));
      },

      blocked: (id, dial, to, now) => {
        const d = DIALS[dial];
        if (to < d.min || to > d.max) return `${d.label} does not go that far.`;
        if (to === get().levelsOf(id)[dial]) return 'Already set.';
        const lock = homePolitics().lock(id, dial);
        if (lock) return lock;
        const left = get().cooldownLeft(id, dial, now);
        if (left > 0) return `${d.label} was changed not long ago: ${turnWord(left)} more before it can move again.`;
        return null;
      },

      plan: (to) => {
        const player = useSessionStore.getState().playerNation, s = get(); if (!player) return { ok: false, reason: 'No nation' };
        const now = useSimStore.getState().gameHours, cur = s.levelsOf(player), wish = { ...s.wish }, history = [...s.history];
        for (const [k, v] of Object.entries(to) as [PolicyId, number][]) {
          const d = DIALS[k]; if (v < d.min || v > d.max) return { ok: false, reason: `${d.label} does not go that far.` };
          const goal = clampLevel(k, v); if (goal === (wish[k] ?? cur[k])) continue;
          const lock = homePolitics().lock(player, k); if (lock) return { ok: false, reason: lock };
          if (goal === cur[k]) delete wish[k]; else { wish[k] = goal; history.unshift({ id: player, at: now, date: gameDate(now), dial: k, from: cur[k], to: goal, why: 'Your decision.' }); }
        }
        set({ wish, history: history.slice(0, 60), rev: s.rev + 1 }); return { ok: true };
      },
      setLevel: (dial, level) => get().plan({ [dial]: level }),
      turn: (now) => {
        const player = useSessionStore.getState().playerNation, s = get(); if (!player || !Object.keys(s.wish).length || Math.floor(now / 24) % 7) return; // (once a turn, as the turn begins)
        const cur = { ...s.levelsOf(player) }, wish = { ...s.wish }, moved: Partial<Record<PolicyId, number>> = {};
        for (const [k, goal] of Object.entries(wish) as [PolicyId, number][]) {
          if (homePolitics().lock(player, k)) { delete wish[k]; continue; }
          const left = goal - cur[k]; cur[k] = Math.abs(left) <= POLICY.perTurn ? goal : cur[k] + Math.sign(left) * POLICY.perTurn; moved[k] = now; if (cur[k] === goal) delete wish[k];
        }
        const levels = { ...s.levels }; if (isNeutral(cur)) delete levels[player]; else levels[player] = cur;
        set({ levels, wish, movedAt: { ...s.movedAt, [player]: { ...s.movedAt[player], ...moved } }, rev: s.rev + 1 }); get().publish(); resetPops(); useEconomyStore.getState().recompute();
      },

      apply: (id, dial, to, now, why, force = false) => {
        const s = get();
        const target = clampLevel(dial, to);
        const cur = s.levelsOf(id)[dial];
        if (target === cur) return false;
        if (!force && s.cooldownLeft(id, dial, now) > 0) return false;
        const next: PolicyLevels = { ...s.levelsOf(id), [dial]: target };
        const levels = { ...s.levels };
        if (isNeutral(next)) delete levels[id];
        else levels[id] = next;
        const wish = { ...s.wish }; if (id === useSessionStore.getState().playerNation) delete wish[dial]; // (a new government's platform takes the place of what was asked)
        set({
          levels, wish,
          movedAt: { ...s.movedAt, [id]: { ...s.movedAt[id], [dial]: now } },
          history: [{ id, at: now, date: gameDate(now), dial, from: cur, to: target, why }, ...s.history].slice(0, 60),
          rev: s.rev + 1,
        });
        get().publish();
        // The classes read the dials through a per-day memo, and the player's
        // ledger is held in the economy store: both must see the move today.
        resetPops();
        if (isPlayerId(id)) useEconomyStore.getState().recompute();
        return true;
      },

      publish: () => {
        setPolicies(Object.entries(get().levels));
      },

      reset: () => {
        set({ levels: {}, movedAt: {}, wish: {}, history: [], rev: 0 });
        get().publish();
      },
    }),
    {
      name: 'aetherion-policy',
      version: 1,
      storage: deferredStorage(),
      partialize: (s) => ({ levels: s.levels, movedAt: s.movedAt, wish: s.wish, history: s.history }),
      onRehydrateStorage: () => (state) => state?.publish(),
    },
  ),
);
