/**
 * Diplomacy VIEWS (queue G2): one read-only page per pair of nations and one
 * for the open UN floor, in plain words. Treaties, ultimatums, peace terms and
 * intelligence already live in diplomacyStore / dialogue / peace / intelView;
 * this stitches what a screen needs about a PAIR together, including who would
 * be dragged in (alliance obligations) and what a refusal would cost.
 */
import { useDiplomacyStore, warPrice } from '@/store/diplomacyStore';
import { useOrgStore, councilNow, standing, sovereigns } from '@/store/orgStore';
import { useWorldStore } from '@/store/worldStore';
import { useSimStore } from '@/store/simStore';
import { pairKey, dirKey, pactPartnersOf } from '@/sim/diplomacy';
import { fearOf } from '@/sim/fearChannel';
import { compliance, DEMAND_LABEL, type DemandId } from '@/sim/dialogue';
import { diplomacyView } from '@/sim/dialogueEngine';
import { TREATY_LABEL, SANCTION_LABEL, bindsToFight } from '@/config/diplomacy';

const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const pct = (x: number) => `${Math.round(x * 100)}%`;

export interface RelationView {
  a: string; b: string; opinion: number; mood: string;
  treaties: string[]; sanctions: string[]; severed: boolean;
  atWar: boolean; casusBelli: { forUs?: string; forThem?: string };
  /** Who would join `b` if we struck, and who would join us if they struck. */
  theirDefenders: string[]; ourDefenders: string[];
  fearOfUs: number; fearOfThem: number;
  /** Each ultimatum we could send, with how likely they are to comply and why. */
  ultimatums: { demand: DemandId; label: string; comply: number; verdict: string; says: string }[];
  /** What war would cost in plain words. */
  warCosts: string[];
}

export const moodOf = (op: number) => op > 60 ? 'warm' : op > 20 ? 'friendly' : op > -20 ? 'neutral' : op > -60 ? 'cold' : 'hostile';

/** Who may join `x` against `other`: its pact partners and all who swore to defend it. */
export function defendersOf(x: string, other: string): string[] {
  const d = useDiplomacyStore.getState();
  return [...new Set([...pactPartnersOf(x), ...Object.entries(d.treaties).filter(([, l]) => bindsToFight(l)).flatMap(([k]) => k.split('|')).filter((n) => n !== x && bindsToFight(d.treaties[pairKey(x, n)] ?? []))])].filter((n) => n !== other && n !== x);
}
export function relationView(a: string, b: string): RelationView {
  const d = useDiplomacyStore.getState();
  const op = d.opinionOf(a, b);
  const treaties = (d.treaties[pairKey(a, b)] ?? []).map((t) => TREATY_LABEL[t]);
  const sanctions = [dirKey(a, b), dirKey(b, a)].flatMap((k) => (d.sanctions[k] ?? []).map((s) => `${SANCTION_LABEL[s]} (${k.startsWith(a) ? 'ours' : 'theirs'})`));
  const atWar = !!d.wars[pairKey(a, b)];
  const defenders = defendersOf;
  const view = diplomacyView();
  const ultimatums = (Object.keys(DEMAND_LABEL) as DemandId[]).filter((x) => x !== 'HALT_ADVANCE').map((demand) => {
    const c = compliance(a, b, demand, view);
    const t = c.terms;
    const lead = (Object.entries(t) as [string, number][]).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]))[0];
    return { demand, label: DEMAND_LABEL[demand], comply: c.probability, verdict: c.verdict, says: `${pct(c.probability)} likely to ${c.verdict}; biggest factor is ${lead[0]}.` };
  });
  const warCosts: string[] = [];
  if (defenders(b, a).length) warCosts.push(`${defenders(b, a).length} of their allies or pact partners may join them.`);
  if (!atWar) warCosts.push(warPrice(a, b).says);
  if (Object.keys(d.treaties[pairKey(a, b)] ?? []).length) warCosts.push('War tears up our treaties with them.');
  return {
    a, b, opinion: op, mood: moodOf(op), treaties, sanctions, severed: !!d.severed[pairKey(a, b)], atWar,
    casusBelli: { forUs: d.casusBelli[dirKey(a, b)], forThem: d.casusBelli[dirKey(b, a)] },
    theirDefenders: defenders(b, a), ourDefenders: defenders(a, b),
    fearOfUs: fearOf(b, a), fearOfThem: fearOf(a, b), ultimatums, warCosts,
  };
}

export interface UnFloor { id: string; body: string; kind: string; target?: string; closesInDays: number; yes: number; no: number; abstain: number; veto: string[]; says: string }
/** Every open resolution with where each member stands right now. */
export function unFloor(): UnFloor[] {
  const o = useOrgStore.getState();
  const now = useSimStore.getState().gameHours;
  return o.open.map((r) => {
    const members = r.body === 'UNSC' ? councilNow(now) : sovereigns();
    const st = standing(r, members, o.credibility);
    const c = { YES: 0, NO: 0, ABSTAIN: 0 };
    for (const v of Object.values(st)) c[v]++;
    const veto = r.body === 'UNSC' ? ['USA', 'RUS', 'CHN', 'GBR', 'FRA'].filter((m) => st[m] === 'NO') : [];
    return { id: r.id, body: r.body, kind: r.kind, target: r.target, closesInDays: Math.max(0, Math.round((r.closes - now) / 24)), yes: c.YES, no: c.NO, abstain: c.ABSTAIN, veto,
      says: veto.length ? `A veto from ${veto.map(nm).join(', ')} would kill it.` : `${c.YES} for, ${c.NO} against, ${c.ABSTAIN} abstaining.` };
  });
}

/** Everything that binds a nation to others, counted once per partner: bilateral treaties plus its military-bloc partners. Standing "Treaties" reads this (play test: Estonia showed 0 with six allies). */
export function treatyCountOf(nation: string): number {
  const bound = new Set<string>(pactPartnersOf(nation));
  let n = 0;
  for (const [k, list] of Object.entries(useDiplomacyStore.getState().treaties)) {
    const [a, b] = k.split('|');
    if (a !== nation && b !== nation) continue;
    n += list.length;
    bound.delete(a === nation ? b : a);
  }
  return n + bound.size;
}
