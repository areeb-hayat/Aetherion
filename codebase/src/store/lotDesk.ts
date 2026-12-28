/** What the deal desk asks the arms market about one thing on it (docs/SPEC_CLEAR_PLAY.md 8b). A leaf: store/usedMarket fills it in, store/dealItems and store/dealDesk use it, and no circle forms. */
import type { Deal } from '@/sim/deals';

type Giver = 'us' | 'them';
export const lotDesk: {
  words: (id: string) => string;
  /** What one side has on the list now. */ list: (giver: Giver, them: string) => string[];
  /** Why it cannot change hands between us and them, or null. */ block: (id: string, giver: Giver, them: string) => string | null;
  /** Dollars: theirs, the least they let it go for; ours, the most they would give. */ worth: (id: string, giver: Giver, them: string) => number;
  deliver: (id: string, giver: Giver, them: string) => void;
  /** Put a letter of theirs on our desk. */ offer: (d: Deal, says: string) => void;
} = { words: () => '', list: () => [], block: () => 'It is sold already', worth: () => 0, deliver: () => {}, offer: () => {} };
