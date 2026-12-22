/**
 * ============================================================================
 *  AETHERION — THE WAR LEDGER  (slice S1; spec 1)
 * ============================================================================
 *  One record per war, shared by every later layer: the sides, why it began, what each side is fighting for, a war score per side built from named
 *  entries (battles, zones, sieges, blockades, strikes, aims), exhaustion, and the ceasefire state. It only RECORDS: diplomacy opens wars (phase 1) and
 *  the war layers write score (phases 3 to 5); the ledger reads the diplomacy store's wars once a day to open and close records, so nothing here
 *  decides a war and no layer reads the ledger back this turn (spec 0). Saved with the campaign ('aetherion-war-ledger').
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { useDiplomacyStore } from '@/store/diplomacyStore';

export type ScoreKind = 'battle' | 'zone' | 'siege' | 'blockade' | 'strike' | 'aim' | 'losses';
export type Ceasefire = 'none' | 'talks' | 'ceasefire';

export interface WarRecord {
  /** The diplomacy store's key for the pair (also this record's id). */
  key: string;
  attacker: string;
  defender: string;
  /** Plain-words reason it began (casus belli label), or "no stated reason". */
  reason: string;
  /** What each side is fighting for, in words ("the northern provinces"). */
  aims: { attacker: string[]; defender: string[] };
  since: number;
  /** War score per side: the sum of the entries by kind, so the report can say where it came from. */
  score: { attacker: Record<string, number>; defender: Record<string, number> };
  exhaustion: { attacker: number; defender: number };
  ceasefire: Ceasefire;
  /** Hour it ended, absent while it runs. */
  endedAt?: number;
}

interface State {
  wars: Record<string, WarRecord>;
  /** Men held, by "captor>their country". */
  captives: Record<string, number>;
  addCaptives: (captor: string, owner: string, men: number) => void;
  open: (key: string, w: { attacker: string; defender: string; since: number }, reason?: string) => void;
  addScore: (key: string, side: 'attacker' | 'defender', kind: ScoreKind, amount: number) => void;
  addAim: (key: string, side: 'attacker' | 'defender', aim: string) => void;
  setCeasefire: (key: string, c: Ceasefire) => void;
  /** Open a record for every war the diplomacy store holds and close those that ended; copy exhaustion. */
  sync: (gameHours: number) => void;
  reset: () => void;
}

export const useWarLedger = create<State>()(
  persist(
    (set, get) => ({
      wars: {},
      captives: {},
      addCaptives: (captor, owner, men) => { if (men > 0 && captor !== owner) set((s) => ({ captives: { ...s.captives, [`${captor}>${owner}`]: Math.round((s.captives[`${captor}>${owner}`] ?? 0) + men) } })); },
      open: (key, w, reason) => {
        const had = get().wars[key];
        if (had && had.endedAt === undefined) { if (reason) set((s) => ({ wars: { ...s.wars, [key]: { ...had, reason } } })); return; }
        set((s) => ({ wars: { ...s.wars, [key]: { key, attacker: w.attacker, defender: w.defender, reason: reason ?? 'no stated reason', aims: { attacker: [], defender: [] }, since: w.since, score: { attacker: {}, defender: {} }, exhaustion: { attacker: 0, defender: 0 }, ceasefire: 'none' } } }));
      },
      addScore: (key, side, kind, amount) => {
        const r = get().wars[key];
        if (!r || r.endedAt !== undefined || !amount) return;
        const mine = { ...r.score[side], [kind]: (r.score[side][kind] ?? 0) + amount };
        set((s) => ({ wars: { ...s.wars, [key]: { ...r, score: { ...r.score, [side]: mine } } } }));
      },
      addAim: (key, side, aim) => {
        const r = get().wars[key];
        if (!r || r.aims[side].includes(aim)) return;
        set((s) => ({ wars: { ...s.wars, [key]: { ...r, aims: { ...r.aims, [side]: [...r.aims[side], aim] } } } }));
      },
      setCeasefire: (key, c) => {
        const r = get().wars[key];
        if (r && r.ceasefire !== c) set((s) => ({ wars: { ...s.wars, [key]: { ...r, ceasefire: c } } }));
      },
      sync: (gameHours) => {
        const live = useDiplomacyStore.getState().wars;
        let next: Record<string, WarRecord> | null = null;
        const put = (k: string, r: WarRecord) => { next ??= { ...get().wars }; next[k] = r; };
        for (const [key, w] of Object.entries(live)) {
          const r = get().wars[key];
          if (!r || r.endedAt !== undefined) {
            put(key, { key, attacker: w.attacker, defender: w.defender, reason: 'no stated reason', aims: { attacker: [], defender: [] }, since: w.since, score: { attacker: {}, defender: {} }, exhaustion: { attacker: w.attackerExhaustion, defender: w.defenderExhaustion }, ceasefire: 'none' });
          } else if (r.exhaustion.attacker !== w.attackerExhaustion || r.exhaustion.defender !== w.defenderExhaustion) {
            put(key, { ...r, exhaustion: { attacker: w.attackerExhaustion, defender: w.defenderExhaustion } });
          }
        }
        for (const [key, r] of Object.entries(get().wars)) if (r.endedAt === undefined && !live[key]) put(key, { ...r, endedAt: gameHours, ceasefire: 'none' });
        if (next) set({ wars: next });
      },
      reset: () => set({ wars: {}, captives: {} }),
    }),
    { name: 'aetherion-war-ledger', version: 1, storage: deferredStorage(), partialize: (s) => ({ wars: s.wars, captives: s.captives }) as never },
  ),
);

export const resetWarLedger = () => useWarLedger.getState().reset();
/** A side's total score. */
export const scoreOf = (r: WarRecord, side: 'attacker' | 'defender'): number => Object.values(r.score[side]).reduce((a, b) => a + b, 0);
