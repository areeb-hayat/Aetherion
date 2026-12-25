/** What we can do to a country, sorted for its card: by what it does (friendly, pressure, force), and the few that make sense today, which stand first. */
import { ACTIONS, type ActGroup, type ActionDef } from '@/config/diplomacy';
import type { PaintedName } from '@/ui/icons/Painted';
import { effectiveForeignPolicyNation } from '@/sim/sovereignty';
import { pairKey } from '@/sim/diplomacy';
import { treatyVerdict } from '@/sim/dialogue';
import { diplomacyView } from '@/sim/dialogueEngine';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { borderingNations } from '@/store/unitStore';

export const ACT_GROUPS: Record<ActGroup, { label: string; icon: PaintedName; says: string }> = {
  friendly: { label: 'Friendly', icon: 'support', says: 'They like us better for it' },
  pressure: { label: 'Pressure', icon: 'denounce', says: 'They like us less for it, short of a fight' },
  force: { label: 'Force', icon: 'soldiers', says: 'Threats, and war itself' },
};
export const GROUP_ORDER: readonly ActGroup[] = ['friendly', 'pressure', 'force'];

export interface CountryAct { def: ActionDef; ok: boolean; cost: number; prestige?: number; cooldownHours: number; reason?: string; note?: string; /** A treaty needs their name under it too: whether they would put it there today, and why. */ signs?: { yes: boolean; why: string } }
export function actsOn(target: string): CountryAct[] {
  const me = playerActor(), them = effectiveForeignPolicyNation(target), view = diplomacyView();
  return ACTIONS.map((def) => {
    const a: CountryAct = { def, ...useDiplomacyStore.getState().availability(def.id, target) }, t = def.effect.addTreaty;
    if (!me || !t || !a.ok) return a;
    const v = treatyVerdict(me, them, t, view);
    return { ...a, signs: { yes: v.accept, why: v.reason } };
  });
}

/** How much an act is worth thinking of today, from how the two countries stand; 0 is not at all. Nothing under force is ever put forward. */
function worth(id: string, c: { theirs: number; ours: number; near: boolean; war: boolean; signs: boolean }): number {
  const { theirs, ours, near, war, signs } = c, cold = Math.min(theirs, ours);
  if (war) return ({ embargo: 9, sanctions: 8, export_controls: 7, close_border: 6 } as Record<string, number>)[id] ?? 0;
  switch (id) {
    case 'rebuild_ties': return cold > -60 ? 10 : 3;
    case 'crisis_aid': return cold > -30 ? 9 : 2;
    case 'request_help': return 8.5;
    case 'lift_embargo': case 'lift_sanctions': case 'open_border': case 'open_sky': case 'lift_controls': return cold > -20 ? 8 : 1;
    case 'alliance': return signs ? 7.8 : 0;
    case 'defence_pact': return signs ? 7.6 : 0;
    case 'trade_agreement': return signs ? 7.4 : 0;
    case 'non_aggression': return signs ? (near ? 7.2 : 3) : 0;
    case 'transit': return signs && near ? 5 : 0;
    case 'envoy': return theirs < 50 ? (cold < -40 ? 4.5 : 6) : 2;
    case 'improve': return theirs < 70 ? (cold < -40 ? 4.2 : 6.2) : 2.5;
    case 'summit': return theirs < 60 ? 4 : 1.5;
    case 'gift': return theirs < 40 ? 3.5 : 1;
    case 'share_intel': return theirs > 40 ? 3.8 : 0;
    case 'exchange': return 3.2;
    case 'denounce': return cold < -30 ? 6.5 : 0;
    case 'sanctions': return cold < -45 ? 6.3 : 0;
    case 'export_controls': return cold < -45 ? 5.5 : 0;
    default: return 0;
  }
}

export const WORTH_SHOWN = 3;
/** The few to put first: open to us, fitting how we stand, the best first. */
export function worthDoing(target: string, acts: readonly CountryAct[]): CountryAct[] {
  const me = playerActor();
  if (!me) return [];
  const them = effectiveForeignPolicyNation(target), d = useDiplomacyStore.getState();
  const base = { theirs: d.opinionOf(them, me), ours: d.opinionOf(me, them), near: borderingNations(me).has(them), war: !!d.wars[pairKey(me, them)] };
  return acts.filter((a) => a.ok && a.def.group !== 'force')
    .map((a) => ({ a, w: worth(a.def.id, { ...base, signs: !!a.signs?.yes }) }))
    .filter((x) => x.w > 0).sort((x, y) => y.w - x.w).slice(0, WORTH_SHOWN).map((x) => x.a);
}
