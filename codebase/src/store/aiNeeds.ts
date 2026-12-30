/**
 * WHAT A COUNTRY LACKS (docs/SPEC_DOMINATION.md 13): each asks in this order: am I in danger, what do I lack, what does my plan need next? Danger and plan are in store/aiPlans; here is the lack:
 * the good it uses and does not make, dearest first, and the ground of its own that could give it. Its research leans the way its plan does. And whoever is about to lose ground may leave nothing behind.
 */
import { BUILDING_BY_CODE } from '@/config/buildings';
import type { Branch } from '@/config/research';
import { MADE } from '@/config/armsDictionary';
import { STOCK_IDS } from '@/config/stockpiles';
import { STOCK_AT } from '@/sim/stockpiles';
import type { PlanId } from '@/config/aiPlans';
import { gameDate } from '@/lib/format';
import { leansTo, needsOf } from '@/sim/aiLeans';
import { neighbours } from '@/sim/graph';
import { unit } from '@/sim/people';
import { isSovereign } from '@/sim/sovereignty';
import { plans } from '@/store/aiPlans';
import { temperOf } from '@/store/aiTemper';
import { useBuildingStore } from '@/store/buildings';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { hard } from '@/store/hardness';
import { useNotificationStore } from '@/store/notificationStore';
import { groundFor } from '@/store/sources';
import { flowsNow } from '@/store/stockpiles';
import { basePrice } from '@/store/stockTrade';
import { tearDown } from '@/store/tearDown';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';

const RAW = STOCK_IDS.filter((id) => !(MADE as readonly string[]).includes(id));
/** A good is lacking once so large a share of what is used comes from elsewhere. */
const LACK = 0.12;
/** What it lacks, the dearest gap first: dollars a turn that go abroad for it. */
export function lacksOf(n: string): { id: (typeof STOCK_IDS)[number]; share: number; cost: number }[] {
  const f = flowsNow().get(n); if (!f) return [];
  return RAW.map((id) => { const k = STOCK_AT[id], use = f.base[k] + f.extra[k], gap = Math.max(0, use - f.made[k]); return { id, share: use > 0 ? gap / use : 0, cost: gap * basePrice(id) }; }).filter((x) => x.share > LACK && x.cost > 0).sort((a, b) => b.cost - a.cost);
}
/** Works on its own ground that would make what it lacks, the best first; as many as it weighs at this level of play. */
needsOf.cures = (n) => { const out: { code: string; pid: number }[] = []; for (const l of lacksOf(n).slice(0, 3)) for (const g of groundFor(l.id, n).slice(0, 3)) if (out.length < hard().choices) out.push({ code: g.code, pid: g.pid }); return out; };

/** What a plan makes of research. */
const LEANS: Record<PlanId, Partial<Record<Branch, number>>> = {
  rich: { Industry: 1.7, Power: 1.4, Science: 1.4, State: 1.2 }, quiet: { State: 1.6, Power: 1.3, Industry: 1.2, Infantry: 1.1 }, arm: { Land: 1.6, Infantry: 1.5, Air: 1.5, Missiles: 1.3 },
  regain: { Land: 1.7, Infantry: 1.5, Air: 1.5, Missiles: 1.3 }, lead: { Science: 1.6, Sea: 1.4, Air: 1.3, State: 1.3 }, bomb: { Power: 1.6, Missiles: 1.7, Science: 1.3 },
};
leansTo.of = (n, x) => { const p = plans(n); return p ? (LEANS[p.id][x.branch] ?? 1) ** hard().focus : 1; };

/** Whoever is hard and is about to lose a province may break its own works there rather than leave them: once in a while, and the people who worked in them remember. */
export function scorchWeek(week: number): void {
  const us = playerActor(), W = useWorldStore.getState(), units = useUnitStore.getState().units;
  for (const w of Object.values(useDiplomacyStore.getState().wars)) for (const [n, foe] of [[w.attacker, w.defender], [w.defender, w.attacker]] as const) {
    if (n === us || !isSovereign(n) || temperOf(n).bold < 0.6 || unit('scorch', n, week) > 0.12) continue;
    const at = provincesOf(n).find((p) => controllerOf(p) === n && !W.provinces.get(p)?.isSea && neighbours(p).some((q) => controllerOf(q) === foe) && units.filter((u) => u.nation === foe && neighbours(p).includes(u.location)).length >= 3 && !units.some((u) => u.nation === n && u.location === p && u.strength > 0.3));
    if (at === undefined) continue;
    const site = (useBuildingStore.getState().sites[at] ?? []).filter((s) => s.nation === n && ['Resources', 'Industry', 'Power'].includes(BUILDING_BY_CODE.get(s.code)?.group ?? '')).sort((a, b) => (BUILDING_BY_CODE.get(b.code)?.cost ?? 0) - (BUILDING_BY_CODE.get(a.code)?.cost ?? 0) || (a.id < b.id ? -1 : 1))[0]; if (!site) continue;
    const r = tearDown(site.id, n); if (!r.ok) continue;
    if (us === foe) useNotificationStore.getState().push({ id: `scorch:${site.id}`, gameDate: gameDate(week * 168), category: 'MILITARY', severity: 'MEDIUM', pid: at, headline: `${W.nations.get(n)?.name ?? n} breaks its own works in ${W.provinces.get(at)?.name}`, detail: `The ${BUILDING_BY_CODE.get(site.code)!.name.toLowerCase()} is gone. It would rather lose it than leave it to us.` });
  }
}
