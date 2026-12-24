/**
 * ============================================================================
 *  AETHERION — STRIKE-EVENT FEED  (pin P-018; read-only for the UI)
 * ============================================================================
 *  One typed record per strike the war model resolves, for the screens to draw
 *  effects and alerts from. Bounded (the newest `KEEP`), not persisted (FX
 *  history is not game state), never read back by the sim. Poll
 *  `events` for `id > lastSeen`.
 */
import { create } from 'zustand';
import { PLAIN, modelByCode } from '@/config/models';
import type { UnitType } from '@/config/units';

export type StrikeKind = 'ground' | 'air' | 'missile' | 'naval' | 'nuke' | 'terror';
export type StrikeOutcome = 'hit' | 'repelled' | 'intercepted' | 'miss' | 'destroyed' | 'taken';

export interface StrikeEvent {
  id: number;
  kind: StrikeKind;
  /** The nation that struck, and the one struck. */
  side: string;
  against: string;
  /** Where it came from (a base, a battery, a sea cell), when it has one. */
  fromPid?: number;
  targetPid: number;
  /** The zone that was hit, for a strike on one. */
  targetZone?: number; /** All the zones it hit, when there are several (a nuclear weapon). */ zones?: number[];
  /** UnitType, or TACTICAL / STRATEGIC for a warhead. */
  unitType: string;
  /** The attacker's catalogue code (config/models) and what it fires (a MUN code): what to fly from `fromPid` to `targetPid`. */
  model?: string;
  munition?: string;
  /** gameHours. */
  at: number;
  outcome: StrikeOutcome;
  /** Aircraft, brigades or ships lost, each side, where the model counts them. */
  losses?: { side: number; against: number };
  /** One plain-words line for a toast. */
  note: string;
}

/** Newest kept; older dropped. */
export const STRIKE_KEEP = 300;

interface State {
  events: StrikeEvent[];
  seq: number;
  reset: () => void;
}

export const useStrikeStore = create<State>()(() => ({ events: [], seq: 0, reset: () => resetStrikes() }));

export function recordStrike(raw: Omit<StrikeEvent, 'id'>): void {
  const model = raw.model ?? PLAIN[raw.unitType as UnitType];
  const e = { ...raw, model, munition: raw.munition ?? (raw.kind === 'nuke' ? 'MUN-03' : model ? modelByCode.get(model)?.munition : undefined) };
  useStrikeStore.setState((s) => {
    const id = s.seq + 1;
    const events = s.events.length >= STRIKE_KEEP ? [...s.events.slice(s.events.length - STRIKE_KEEP + 1), { ...e, id }] : [...s.events, { ...e, id }];
    return { events, seq: id };
  });
}

export function resetStrikes(): void {
  useStrikeStore.setState({ events: [], seq: 0 });
}
