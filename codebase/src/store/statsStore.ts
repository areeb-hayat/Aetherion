/**
 * ============================================================================
 *  AETHERION — THE CAMPAIGN'S HISTORY  (feeds the statistics page)
 * ============================================================================
 *  A monthly sample of the player's nation and the world's leaders, and a
 *  running war tally per nation. Bounded by the calendar (config/stats): the
 *  size of the war never changes what this costs. Persisted with the campaign;
 *  nothing here ever feeds back into the simulation, so it cannot change an
 *  outcome (the determinism digest does not read it).
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { STATS, EMPTY_TALLY, type WarTally } from '@/config/stats';
import { deferredStorage } from '@/lib/deferredStorage';
import { useSimStore } from '@/store/simStore';
import { useEconomyStore } from '@/store/economyStore';
import { useUnitStore, controllerOf } from '@/store/unitStore';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useWorldStore, provincesOf } from '@/store/worldStore';
import { useWwpiStore } from '@/store/wwpiStore';
import { useRoadStore } from '@/store/roadStore';
import { forcesOf, powerRanking } from '@/sim/military';
import { yearsElapsed } from '@/sim/growth';
import { nationLedger } from '@/sim/nationLedger';
import { domainOfType } from '@/sim/units';

export interface Sample {
  /** gameHours. */
  t: number;
  gdp: number;
  revenue: number;
  spending: number;
  treasury: number;
  debtToGdp: number;
  population: number;
  land: number;
  air: number;
  naval: number;
  brigades: number;
  squadrons: number;
  ships: number;
  held: number;
  /** Other nations' districts we hold / ours that others hold. */
  occupying: number;
  occupied: number;
  wars: number;
  /** Worst exhaustion among our wars, and the best front (+100 = winning). */
  exhaustion: number;
  front: number;
  wwpi: number;
  links: number;
  /** Mean earned experience of our brigades, 0..1. */
  xp: number;
}

export interface WorldSample {
  t: number;
  /** The leading powers by combat power, and their GDP. */
  leaders: { id: string; power: number; gdp: number }[];
  wars: number;
}

interface StatsState {
  samples: Sample[];
  world: WorldSample[];
  tally: Record<string, WarTally>;
  /** Strength lost by the player's brigades, by unit type (for the casualties chart). */
  lostByType: Record<string, number>;
  lastDay: number;
  /** One write for a whole day's counters: nation -> increments, and strength lost by type. */
  addMany: (d: Record<string, Partial<WarTally>>, lostByType?: Record<string, number>) => void;
  tick: (gameHours: number) => void;
  reset: () => void;
}

/** Thin the oldest half rather than dropping it, once past the cap. */
function trim<T>(xs: T[]): T[] {
  if (xs.length <= STATS.keep) return xs;
  const half = Math.floor(xs.length / 2);
  return [...xs.slice(0, half).filter((_, i) => i % 2 === 0), ...xs.slice(half)];
}

export const useStatsStore = create<StatsState>()(
  persist(
    (set, get) => ({
      samples: [],
      world: [],
      tally: {},
      lostByType: {},
      lastDay: -1,

      addMany: (d, lostByType) => {
        if (Object.keys(d).length === 0 && (!lostByType || Object.keys(lostByType).length === 0)) return;
        set((s) => {
          const tally = { ...s.tally };
          for (const [nation, inc] of Object.entries(d)) {
            const next = { ...(tally[nation] ?? EMPTY_TALLY) };
            for (const [k, v] of Object.entries(inc)) (next as Record<string, number>)[k] += v as number;
            tally[nation] = next;
          }
          let lost = s.lostByType;
          if (lostByType) {
            lost = { ...s.lostByType };
            for (const [t, n] of Object.entries(lostByType)) lost[t] = (lost[t] ?? 0) + n;
          }
          return { tally, lostByType: lost };
        });
      },

      tick: (gameHours) => {
        const day = Math.floor(gameHours / 24);
        if (get().lastDay >= 0 && day - get().lastDay < STATS.everyDays) return;
        const me = playerActor();
        if (!me) return;
        const years = yearsElapsed(gameHours);
        const ledger = useEconomyStore.getState().ledger;
        const units = useUnitStore.getState().units;
        const d = useDiplomacyStore.getState();
        const f = forcesOf(me);
        let brigades = 0;
        let squadrons = 0;
        let ships = 0;
        let xp = 0;
        for (const u of units) {
          if (u.nation !== me || u.strength <= 0) continue;
          const dom = domainOfType(u.type);
          if (dom === 'land') {
            brigades++;
            xp += (u.record.engagements + u.record.won) / 20;
          } else if (dom === 'air') squadrons++;
          else if (dom === 'naval') ships++;
        }
        const mine = provincesOf(me);
        let occupied = 0;
        for (const pid of mine) if (controllerOf(pid) !== me) occupied++;
        let occupying = 0;
        for (const [pidS, holder] of Object.entries(useUnitStore.getState().control)) {
          if (holder === me && useWorldStore.getState().provinces.get(Number(pidS))?.nationId !== me) occupying++;
        }
        const myWars = Object.values(d.wars).filter((w) => w.attacker === me || w.defender === me);
        const sample: Sample = {
          t: gameHours,
          gdp: ledger?.gdp ?? 0,
          revenue: ledger?.revenue.total ?? 0,
          spending: ledger?.spending.total ?? 0,
          treasury: useSimStore.getState().treasury,
          debtToGdp: ledger?.debtToGdp ?? 0,
          population: ledger?.population ?? 0,
          land: f.land,
          air: f.air,
          naval: f.naval,
          brigades,
          squadrons,
          ships,
          held: mine.length - occupied,
          occupying,
          occupied,
          wars: myWars.length,
          exhaustion: myWars.reduce((m, w) => Math.max(m, w.attacker === me ? w.attackerExhaustion : w.defenderExhaustion), 0),
          front: myWars.reduce((m, w) => Math.max(m, w.attacker === me ? w.front : -w.front), -100),
          wwpi: useWwpiStore.getState().reading?.index ?? 0,
          links: Object.keys(useRoadStore.getState().links).length,
          xp: brigades ? Math.min(1, xp / brigades) : 0,
        };
        const rank = powerRanking(years).slice(0, STATS.leaders);
        const world: WorldSample = {
          t: gameHours,
          leaders: rank.map((r) => ({ id: r.id, power: r.forces.total, gdp: nationLedger(r.id)?.gdp ?? 0 })),
          wars: Object.keys(d.wars).length,
        };
        set((s) => ({ samples: trim([...s.samples, sample]), world: trim([...s.world, world]), lastDay: day }));
      },

      reset: () => set({ samples: [], world: [], tally: {}, lostByType: {}, lastDay: -1 }),
    }),
    {
      name: 'aetherion-stats',
      version: 1,
      storage: deferredStorage<Partial<StatsState>>(),
      partialize: (s) => ({ samples: s.samples, world: s.world, tally: s.tally, lostByType: s.lostByType, lastDay: s.lastDay }),
    },
  ),
);
