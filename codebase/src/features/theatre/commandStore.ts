/** STUB for unit command until claude-darth lands `unit.commanderId`,
 *  `assignCommander` and `commandOf` (pin P-021). Session-only: not saved, and
 *  it has no effect on battles. Swap this file's insides for the sim's. */
import { create } from 'zustand';
import type { Personality } from './types';

interface CommandState {
  open: boolean;
  /** unit id → person id */
  commanderOf: Record<string, string>;
  show: () => void;
  hide: () => void;
  assignCommander: (unitIds: string[], personId: string | null) => void;
}

export const useCommandStore = create<CommandState>()((set) => ({
  open: false,
  commanderOf: {},
  show: () => set({ open: true }),
  hide: () => set({ open: false }),
  assignCommander: (unitIds, personId) => set((s) => {
    const commanderOf = { ...s.commanderOf };
    for (const id of unitIds) {
      if (personId) commanderOf[id] = personId;
      else delete commanderOf[id];
    }
    return { commanderOf };
  }),
}));

export const commandOf = (commanderOf: Record<string, string>, personId: string) =>
  Object.keys(commanderOf).filter((u) => commanderOf[u] === personId);

/** Stand-in span of control: units a general handles before the warning. */
export const spanOf = (p: Personality) => p.rank + 2 + (p.skills?.includes('Logistics') ? 1 : 0);
