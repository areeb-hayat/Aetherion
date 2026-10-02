/**
 * ============================================================================
 *  AETHERION — THE EPOCHAL MEMORY  (GDD Ch.22)
 * ============================================================================
 *  The memories this campaign makes — an annexation, a war on a state the
 *  aggressor was bound to by treaty — each tied to the framework that did it.
 *  Published (sim/memoryChannel) whenever a memory is made or a government
 *  changes, so every opinion in the world reads the live set.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { EPOCH_LABEL } from '@/config/memory';
import { epochalView, type Epoch } from '@/sim/memory';
import { publishEpochal, drainMemory } from '@/sim/memoryChannel';
import { familyOf } from '@/sim/regime';
import { governmentFor, seedGovernmentFor } from '@/sim/economy';
import { playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';
import { gameDate } from '@/lib/format';

interface MemoryState {
  made: Epoch[];
  rev: number;
  /** Drain the day's events into memories. Cheap when nothing happened. */
  tickMemory: (gameHours: number) => void;
  /** Re-read every framework and republish (a government has changed). */
  publish: () => void;
  reset: () => void;
}

const nationName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;

export const useMemoryStore = create<MemoryState>()(
  persist(
    (set, get) => ({
      made: [],
      rev: 0,

      tickMemory: (gameHours) => {
        const events = drainMemory();
        if (events.length === 0) return;
        const me = playerActor();
        const fresh: Epoch[] = events.map((e) => ({
          victim: e.victim,
          perpetrator: e.perpetrator,
          family: familyOf(governmentFor(e.perpetrator)),
          kind: e.kind,
          what: e.what,
          at: gameHours,
        }));
        set((s) => ({ made: [...s.made, ...fresh], rev: s.rev + 1 }));
        for (const e of fresh) {
          if (e.victim !== me && e.perpetrator !== me) continue;
          useNotificationStore.getState().push({
            id: crypto.randomUUID(),
            gameDate: gameDate(useSimStore.getState().gameHours),
            category: 'DIPLOMATIC',
            severity: 'HIGH',
            headline: e.perpetrator === me
              ? `${nationName(e.victim)} will never forget this`
              : `We will never forget what ${nationName(e.perpetrator)} has done`,
            detail: `${EPOCH_LABEL[e.kind]}: ${e.what}. An epochal memory — it does not fade, and it is held against every ${e.family.toLowerCase()} government ${nationName(e.perpetrator)} has from now on.`,
          });
        }
        get().publish();
      },

      publish: () => {
        const v = epochalView(get().made, (id) => familyOf(governmentFor(id)), (id) => familyOf(seedGovernmentFor(id)));
        publishEpochal(v.shift, v.live);
      },

      reset: () => {
        drainMemory();
        set({ made: [], rev: 0 });
        get().publish();
      },
    }),
    {
      name: 'aetherion-memory',
      version: 1,
      storage: deferredStorage(), // written on the autosave (lib/deferredStorage)
      partialize: (s) => ({ made: s.made }),
      onRehydrateStorage: () => (state) => state?.publish(),
    },
  ),
);
