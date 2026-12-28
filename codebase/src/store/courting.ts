/** What the other countries do with the Influence they have to spare (docs/SPEC_CLEAR_PLAY.md 9): once a turn each courts whom it wants on its side, with the same acts, at the same price and to the same effect as ours. */
import { COURTING, priceOf } from '@/config/influence';
import { RELATION, VERBS } from '@/config/diplomacyDictionary';
import type { Bits } from '@/sim/bits';
import { sharesAnyBloc } from '@/sim/diplomacy';
import { TURN_DAYS } from '@/config/stockpiles';
import { freshness, feel, goodwill, useBonds } from '@/store/bonds';
import { sharesBorder } from '@/store/pretexts';
import { useSimStore } from '@/store/simStore';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { influenceOf, payInfluence } from '@/store/influence';
import { speakers } from '@/store/influenceIncome';
import { statecraft } from '@/sim/statecraftChannel';
import { getNationStat } from '@/features/menu/nationStats';

const circles = new Map<string, readonly string[]>();
/** Whom a country cares about: its neighbours, those in its clubs, and the great economies; the same list all campaign. */
function circleOf(n: string, all: readonly string[]): readonly string[] {
  let c = circles.get(n);
  if (!c) {
    const weight = (x: string): number => Math.log10(1 + (getNationStat(x)?.gdp ?? 0) / 1e9) + (sharesBorder(n, x) ? 3 : 0) + (sharesAnyBloc(n, x) ? 1 : 0);
    circles.set(n, (c = all.filter((x) => x !== n).map((x) => [x, weight(x)] as const).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, COURTING.circle).map(([x]) => x)));
  }
  return c;
}
/** The warmth this act can still add with them, for each point it costs; nothing while it rests, as it must for us. */
function worth(n: string, them: string, act: string, now: number): number {
  const row = VERBS[act], done = useBonds.getState().last[`${n}>${them}:${act}`];
  if (done && now - done.at < row.turns * TURN_DAYS * 24) return 0;
  return Math.min(RELATION.goodwillMost - goodwill(them, n), row.regard! * freshness(n, them, act)) / priceOf(act);
}

export function* courtingSteps(): Bits {
  const D = useDiplomacyStore.getState(), us = playerActor(), all = speakers(), now = useSimStore.getState().gameHours;
  for (const [i, n] of all.entries()) {
    if (i % 6 === 5) yield;
    if (n === us || influenceOf(n) <= COURTING.keep) continue;
    const circle = circleOf(n, all).filter((x) => { if (x === us || D.opinionOf(n, x) < COURTING.least) return false; const m = D.pairMods(n, x); return !m.atWar && !m.severed; });
    for (let k = 0; k < COURTING.most && influenceOf(n) > COURTING.keep; k++) {
      let best: [string, string] | null = null, top: number = COURTING.worth;
      for (const x of circle) for (const act of COURTING.acts) { const w = worth(n, x, act, now); if (w > top) { top = w; best = [x, act]; } }
      if (!best) break;
      feel(n, best[0], best[1], true, statecraft().bend(best[0], best[1])); payInfluence(n, priceOf(best[1]));
    }
  }
}
