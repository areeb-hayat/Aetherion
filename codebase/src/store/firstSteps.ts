/** The first week shows the way (docs/SPEC_SHIP.md 11): three things light up in turn, a stock that runs low, a place to build, End turn. Each is done by doing it; no lessons, and never again after that. */
import { create } from 'zustand';
import { FIRST_STEPS } from '@/config/start';
import { STOCKS, type StockId } from '@/config/stockpiles';
import { playerActor } from '@/store/diplomacyStore';
import { useBuildingStore } from '@/store/buildings';
import { chancesFor, type Chance } from '@/store/sources';
import { stockView } from '@/store/stockpiles';
import { useTurns } from '@/store/turns';
import { useUIStore } from '@/store/uiStore';

/** Which step is lit; null when there is nothing to show. */
export const useFirstSteps = create<{ at: number | null }>(() => ({ at: null }));
export const skipFirstSteps = (): void => useFirstSteps.setState({ at: null });
const next = (from: number): void => { if (useFirstSteps.getState().at === from) useFirstSteps.setState({ at: from + 1 < FIRST_STEPS.length ? from + 1 : null }); };

let kept: { nation: string; stock: StockId; /** We make more than we use: it would be for sale. */ spare: boolean; chance: Chance | null } | null = null;
/** The stock that is nearest its end among those we can do something about, and the best place to do it: chosen once, at the start. */
function target(): typeof kept {
  const me = playerActor(); if (!me) return null;
  if (kept?.nation === me) return kept;
  // what runs out first; of the rest, what we make least of beside what we use
  const own = (r: { made: number; used: number }) => (r.used > 0 ? r.made / r.used : 9), rows = [...stockView(me)].sort((a, b) => (a.turnsLeft ?? 999) - (b.turnsLeft ?? 999) || own(a) - own(b)); let first: StockId | null = null;
  for (const r of rows) { first ??= r.id; const chance = chancesFor(r.id, 1, me)[0]; if (chance) return (kept = { nation: me, stock: r.id, spare: own(r) >= 1 && r.turnsLeft === null, chance }); }
  return first && rows.length ? (kept = { nation: me, stock: first, spare: false, chance: null }) : null;
}
export interface Lit { step: number; stock?: StockId; chance?: Chance; end?: true; text: string }
/** What is lit now, with the one sentence that goes with it. */
export function litNow(): Lit | null {
  const at = useFirstSteps.getState().at, t = at === null ? null : target(); if (at === null || !t) return null;
  const word = STOCKS[t.stock].label;
  if (at === 0) return { step: 0, stock: t.stock, text: `${t.spare ? `More ${word.toLowerCase()} would sell well.` : `We need more ${word.toLowerCase()}.`} ${FIRST_STEPS[0].says}` };
  if (at === 1 && t.chance) return { step: 1, chance: t.chance, text: FIRST_STEPS[1].says };
  return { step: 2, end: true, text: FIRST_STEPS[2].says };
}
const ourSites = (): number => { const me = playerActor(); return Object.values(useBuildingStore.getState().sites).flat().filter((s) => s.nation === me).length; };
/** Listens for each step being done. */
export function watchFirstSteps(): () => void {
  let sites = ourSites();
  const off = [
    useFirstSteps.subscribe((s, p) => { if (s.at === 0 && p.at !== 0) kept = null; sites = ourSites(); }),
    useUIStore.subscribe((s, p) => { if (s.subject !== p.subject && s.subject?.kind === 'stock') next(0); }),
    useBuildingStore.subscribe(() => { const n = ourSites(); if (n > sites) next(1); sites = n; }),
    useTurns.subscribe((s, p) => { if (s.running && !p.running && useFirstSteps.getState().at !== null) skipFirstSteps(); }),
  ];
  return () => off.forEach((f) => f());
}
