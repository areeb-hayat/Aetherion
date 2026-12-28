/** Why a country feels about another as it does: every part of the figure in words, the heaviest first. Read only: nothing is kept here. */
import { SANCTION_LABEL, TREATY_LABEL } from '@/config/diplomacy';
import { baselineParts, dirKey, SANCTION_OPINION, TREATY_OPINION } from '@/sim/diplomacy';
import { opinionTerms } from '@/sim/fearChannel';
import { epochalOpinion } from '@/sim/memoryChannel';
import { effectiveForeignPolicyNation } from '@/sim/sovereignty';
import { temperOf, temperWord } from '@/store/aiTemper';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { TRADE_TERM, tradeWords } from '@/store/tradeBond';

export interface Why { says: string; v: number }
/** All of it. Adds up to the figure itself, but for the limits of the scale. */
export function whyRegard(of: string, about: string): Why[] {
  const a = effectiveForeignPolicyNation(of), b = effectiveForeignPolicyNation(about), d = useDiplomacyStore.getState(), m = d.pairMods(a, b), past = d.deltas[dirKey(a, b)] ?? 0;
  return [
    ...baselineParts(a, b), { says: past < 0 ? 'What passed between us' : 'Good turns between us', v: past }, { says: 'What they remember of us', v: epochalOpinion(a, b) },
    ...m.treaties.map((t) => ({ says: TREATY_LABEL[t], v: TREATY_OPINION[t] })), ...m.sanctions.map((s) => ({ says: SANCTION_LABEL[s], v: SANCTION_OPINION[s] })),
    { says: 'The sanctions touch only some goods', v: m.spared ? -SANCTION_OPINION.SANCTIONS * m.spared : 0 }, { says: 'Ties are cut', v: m.severed ? -15 : 0 }, { says: 'We are at war', v: m.atWar ? -60 : 0 }, ...opinionTerms(a, b).map((t) => (t.says === TRADE_TERM ? { ...t, says: tradeWords(a, b) } : t)),
  ].filter((x) => Math.abs(x.v) >= 0.5).sort((x, y) => Math.abs(y.v) - Math.abs(x.v));
}
/** Its leader in two words. */
export function characterOf(n: string): string {
  const t = temperOf(n), w = temperWord(n);
  return `${w[0].toUpperCase()}${w.slice(1)}, ${t.false > 0.6 ? 'sly' : t.warm > 0.58 ? 'warm' : t.warm < 0.42 ? 'cold' : 'correct'}`;
}
