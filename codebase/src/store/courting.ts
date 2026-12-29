/** What the other countries do with the Influence they have to spare (docs/SPEC_CLEAR_PLAY.md 9): every other turn each courts whom it wants on its side, with the same acts, at the same price and to the same effect as ours. */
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
/** One turn of it. Asking what a country thinks of another is dear, and most acts are resting or worth little: so what an act would bring is reckoned first, and only the best are asked whether they are welcome. */
export function* courtingSteps(): Bits {
  const D = useDiplomacyStore.getState(), us = playerActor(), all = speakers(), now = useSimStore.getState().gameHours, turn = Math.floor(now / (TURN_DAYS * 24));
  const acts = COURTING.acts.map((act) => ({ act, regard: VERBS[act].regard!, rest: VERBS[act].turns * TURN_DAYS * 24, price: priceOf(act) }));
  for (const [i, n] of all.entries()) {
    if (i % 6 === 5) yield;
    if (i % COURTING.every !== turn % COURTING.every) continue; // (each of them every other turn)
    let left = influenceOf(n); if (n === us || left <= COURTING.keep) continue;
    const had = left, welcome = new Map<string, boolean>();
    const may = (x: string): boolean => { let y = welcome.get(x); if (y === undefined) { const m = D.pairMods(n, x); welcome.set(x, (y = !m.atWar && !m.severed && D.opinionOf(n, x) >= COURTING.least)); } return y; };
    const circle = circleOf(n, all).filter((x) => x !== us);
    // the warmth each act can still add with them, for each point it costs; nothing while it rests, as it must for us
    type Act = { x: string; act: string; price: number; w: number };
    const actsWith = (x: string): Act[] => {
      const room = RELATION.goodwillMost - goodwill(x, n), last = useBonds.getState().last, out: Act[] = [];
      for (const a of acts) {
        if (Math.min(room, a.regard) / a.price <= COURTING.worth) continue;
        const done = last[`${n}>${x}:${a.act}`]; if (done && now - done.at < a.rest) continue;
        const w = Math.min(room, a.regard * freshness(n, x, a.act)) / a.price; if (w > COURTING.worth) out.push({ x, act: a.act, price: a.price, w });
      }
      return out;
    };
    let list = circle.flatMap(actsWith);
    for (let k = 0; k < COURTING.most && left > COURTING.keep; k++) {
      const best = list.sort((a, b) => b.w - a.w).find((c) => may(c.x));
      if (!best) break;
      feel(n, best.x, best.act, true, statecraft().bend(best.x, best.act)); left = Math.max(0, left - best.price);
      list = [...list.filter((c) => c.x !== best.x && welcome.get(c.x) !== false), ...actsWith(best.x)];
    }
    payInfluence(n, had - left);
  }
}
