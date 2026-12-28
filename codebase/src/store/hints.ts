/** Advice without a bar for it (docs/SPEC_SHIP.md 5): the thing itself wears an ochre ring, and its tooltip says why. Space does the first of them. */
import { panelOf, type LensId, type TopicId } from '@/config/hud';
import { topicOf } from '@/config/hud';
import type { StockId } from '@/config/stockpiles';
import { advice, type Advice } from '@/store/advisor';
import { litNow, useFirstSteps, type Mark } from '@/store/firstSteps';
import type { Chance } from '@/store/sources';
import { useTurns } from '@/store/turns';
import { useSimStore } from '@/store/simStore';
import { useStockpiles } from '@/store/stockpiles';
import { useDialogueStore } from '@/store/dialogueStore';
import { useBuildingStore } from '@/store/buildings';
import { useResearchStore } from '@/store/research';
import { useUnitStore } from '@/store/unitStore';

/** At most this many rings at once. */
export const RINGS = 3;
export interface Hints { /** End turn wears the ring. */ end?: true; /** A place of the first steps: a click asks to build there. */ chance?: Chance; /** Another place of the first steps: a factory, a neighbour. */ mark?: Mark; stocks: Map<StockId, string>; topics: Map<TopicId, string>; views: Map<LensId, string>; places: Map<number, string>; first: Advice | undefined }
const says = (a: Advice) => `${a.text}. ${a.why}`;

let kept: { key: unknown[]; hints: Hints } | null = null;
export function hintsNow(): Hints {
  const key = [useFirstSteps.getState().at, useSimStore.getState().gameHours, useSimStore.getState().treasury, useStockpiles.getState().rev, useDialogueStore.getState().pending, useBuildingStore.getState().sites, useResearchStore.getState().current, useUnitStore.getState().rev];
  if (kept && kept.key.every((k, i) => k === key[i])) return kept.hints;
  const lit = litNow();
  // the first week shows one thing at a time
  if (lit) { const hints: Hints = { stocks: new Map(lit.stock ? [[lit.stock, lit.text]] : []), topics: new Map(), views: new Map(), places: new Map(), chance: lit.chance, mark: lit.mark, end: lit.end, first: undefined }; kept = { key, hints }; return hints; }
  const list = advice().slice(0, RINGS), h: Hints = { stocks: new Map(), topics: new Map(), views: new Map(), places: new Map(), first: list[0] };
  for (const a of list) {
    if (a.stock) h.stocks.set(a.stock, says(a));
    else if (a.build) h.views.set('economy', says(a));
    else if (a.pid !== undefined) h.places.set(a.pid, says(a));
    else if (a.go) { h.topics.set(a.go, says(a)); const v = topicOf(a.go).lens; if (panelOf(a.go) && !h.views.has(v)) h.views.set(v, says(a)); }
  }
  kept = { key, hints: h };
  return h;
}
const none: Hints = { stocks: new Map(), topics: new Map(), views: new Map(), places: new Map(), first: undefined };
/** The rings of now; none while a week runs. */
export function useHints(): Hints {
  const running = useTurns((s) => s.running); useFirstSteps((s) => s.at);
  useDialogueStore((s) => s.pending); useBuildingStore((s) => s.sites); useResearchStore((s) => s.current); useStockpiles((s) => s.rev); useUnitStore((s) => s.rev); useSimStore((s) => Math.floor(s.gameHours / 24));
  return running ? none : hintsNow();
}
