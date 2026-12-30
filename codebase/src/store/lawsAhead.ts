/** What our laws would bring if they stood as they are being slid (docs/SPEC_DOMINATION.md 11.2): reckoned by the game's own rules, with nothing decided and nothing changed. */
import { nationMilitancy } from '@/store/politicsStore';
import { resetPops } from '@/sim/popsView';
import { effectsOf, setPolicies } from '@/sim/policy';
import { familyOf, legitimacyOf } from '@/sim/regime';
import { governmentFor } from '@/sim/economy';
import type { PolicyLevels } from '@/config/policy';
import { forcesOf } from '@/sim/military';
import { useEconomyStore } from '@/store/economyStore';
import { usePolicyStore } from '@/store/policyStore';
import { useRegimeStore } from '@/store/regimeStore';
import { useSimStore } from '@/store/simStore';

export interface LawsView { /** A turn. */ taxes: number; welfare: number; money: number; /** Of what the country makes in a year. */ taxShare: number; output: number; support: number; unrest: number; soldiers: number }
/** The country under these laws, all else as it is today. */
export function lawsView(me: string, levels: Readonly<PolicyLevels>): LawsView | null {
  const l = useEconomyStore.getState().ledger, h = useSimStore.getState().gameHours, all = usePolicyStore.getState(); if (!l || l.id !== me) return null;
  const family = familyOf(governmentFor(me)), was = effectsOf(all.levelsOf(me), family), now = effectsOf(levels, family), output = now.gdpMult / was.gdpMult;
  const taxes = (l.revenue.tax * (now.taxMult / was.taxMult) * output) / 52, welfare = (l.spending.social * (now.socialMult / was.socialMult) * output) / 52, taxShare = (l.revenue.tax / l.gdp) * (now.taxMult / was.taxMult);
  try {
    setPolicies(Object.entries({ ...all.levels, [me]: levels })); resetPops();
    const f = forcesOf(me); return { taxes, welfare, money: taxes - welfare - f.budget / 52, taxShare, output, support: legitimacyOf(useRegimeStore.getState().factsFor(me, h)), unrest: nationMilitancy(me, h), soldiers: f.personnel };
  } finally { all.publish(); resetPops(); }
}
