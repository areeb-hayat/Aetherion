/**
 * ============================================================================
 *  AETHERION — POLICY EFFECTS  (pure math; state lives in policyStore)
 * ============================================================================
 *  Turns a nation's five dial settings into the numbers the rest of the sim
 *  already reads: the ledger's tax and social lines, GDP, personnel, the supply
 *  shock the classes feel, each class's militancy, legitimacy and officer
 *  loyalty. Nothing here knows who set the dials — a player, an AI power, or a
 *  new government's platform — which is the point: one system, one rule set.
 *
 *  The runtime channel at the bottom is the same arrangement `sim/regime` uses
 *  for purges and legitimacy: policyStore publishes, the pure modules read, and
 *  neither imports the other.
 */
import { POP_CLASSES, type PopClass } from '@/config/pops';
import { DIALS, EFFECTS, NEUTRAL_POLICY, POLICY_IDS, type PolicyId, type PolicyLevels } from '@/config/policy';

export type Family = 'ELECTORAL' | 'HYBRID' | 'CLOSED';

export interface PolicyEffects {
  taxMult: number;
  socialMult: number;
  gdpMult: number;
  manpowerMult: number;
  /** Share of a food/goods shock absorbed, 0..1. */
  shockRelief: number;
  /** Multiplier on every class's militancy. */
  militancyScale: number;
  militancyAdd: Record<PopClass, number>;
  /** Legitimacy points (signed). */
  legitimacy: number;
  /** Officer-loyalty points (signed). */
  loyalty: number;
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/** Pin a level to the dial's own range. */
export const clampLevel = (id: PolicyId, v: number) => clamp(Math.round(v * 4) / 4, DIALS[id].min, DIALS[id].max);

export const isNeutral = (l: Partial<PolicyLevels> | undefined) =>
  !l || POLICY_IDS.every((id) => (l[id] ?? 0) === 0);

const NO_ADD = (): Record<PopClass, number> => {
  const r = {} as Record<PopClass, number>;
  for (const c of POP_CLASSES) r[c] = 0;
  return r;
};

export const NEUTRAL_EFFECTS: Readonly<PolicyEffects> = Object.freeze({
  taxMult: 1,
  socialMult: 1,
  gdpMult: 1,
  manpowerMult: 1,
  shockRelief: 0,
  militancyScale: 1,
  militancyAdd: NO_ADD(),
  legitimacy: 0,
  loyalty: 0,
});

/** How much of a dial's "voters" legitimacy a constitution feels. */
const VOTER_WEIGHT: Record<Family, number> = { ELECTORAL: 1, HYBRID: 0.5, CLOSED: 0 };

export function effectsOf(levels: Partial<PolicyLevels> | undefined, family: Family = 'HYBRID'): PolicyEffects {
  if (isNeutral(levels)) return NEUTRAL_EFFECTS as PolicyEffects;
  const out: PolicyEffects = { ...NEUTRAL_EFFECTS, militancyAdd: NO_ADD() };
  let gdp = 0;
  for (const id of POLICY_IDS) {
    const L = levels?.[id] ?? 0;
    if (L === 0) continue;
    const e = EFFECTS[id];
    if (e.taxMult) out.taxMult += e.taxMult * L;
    if (e.socialMult) out.socialMult += e.socialMult * L;
    if (e.gdp) gdp += e.gdp * L;
    if (e.manpower) out.manpowerMult += e.manpower * L;
    if (e.shockRelief) out.shockRelief += e.shockRelief * L;
    if (e.militancyScale) out.militancyScale += e.militancyScale * L;
    if (e.militancy) for (const [c, v] of Object.entries(e.militancy)) out.militancyAdd[c as PopClass] += (v ?? 0) * L;
    if (e.legitimacy) out.legitimacy += e.legitimacy * L;
    if (e.legitimacyVoters) out.legitimacy += e.legitimacyVoters * L * VOTER_WEIGHT[family];
    if (e.loyalty) out.loyalty += e.loyalty * L;
  }
  out.gdpMult = 1 + gdp;
  out.taxMult = Math.max(0.2, out.taxMult);
  out.socialMult = Math.max(0.2, out.socialMult);
  out.manpowerMult = Math.max(0.3, out.manpowerMult);
  out.shockRelief = clamp(out.shockRelief, 0, 0.9);
  out.militancyScale = Math.max(0.3, out.militancyScale);
  return out;
}

/* -- runtime channel --------------------------------------------------------- */

let published: ReadonlyMap<string, Readonly<PolicyLevels>> = new Map();
const effectCache = new Map<string, PolicyEffects>();

export function setPolicies(entries: Iterable<readonly [string, Readonly<PolicyLevels>]>) {
  published = new Map(entries);
  effectCache.clear();
}

/** The dial settings of `id`; neutral for a nation that has never moved one. */
export const policyOf = (id: string): Readonly<PolicyLevels> => published.get(id) ?? NEUTRAL_POLICY;

/** Effects for `id` under a constitution of `family`. Memoised until the next
 *  `setPolicies`, because the ledger is rebuilt for every nation, often. */
export function policyEffects(id: string, family: Family = 'HYBRID'): PolicyEffects {
  const levels = published.get(id);
  if (!levels) return NEUTRAL_EFFECTS as PolicyEffects;
  const key = `${id}|${family}`;
  let e = effectCache.get(key);
  if (!e) {
    e = effectsOf(levels, family);
    effectCache.set(key, e);
  }
  return e;
}

/* -- plain-words description of a setting, for the panel --------------------- */

export function levelName(id: PolicyId, level: number): string {
  const d = DIALS[id]; level = Math.round(level); // (a law on its way from one step to the next bears the nearer name)
  if (level === d.min && d.min < 0) return d.lowName;
  if (level === d.max) return d.highName;
  if (level === d.min) return d.lowName;
  if (level === 0 && d.min < 0) return 'Customary';
  return level < 0 ? `${d.lowName} (${level})` : `${d.highName} (+${level})`;
}

/** What moving a dial costs and buys, in one line each, derived from the table
 *  so the panel can never drift out of step with the model. */
export function describeDial(id: PolicyId): { buys: string; costs: string } {
  const e = EFFECTS[id];
  const buys: string[] = [];
  const costs: string[] = [];
  const push = (good: boolean, s: string) => (good ? buys : costs).push(s);
  if (e.taxMult) push(true, 'more revenue');
  if (e.socialMult) push(false, 'a bigger social budget');
  if (e.manpower) push(true, 'a larger army');
  if (e.shockRelief) push(true, 'blunts supply shocks');
  if (e.gdp) push(false, 'slower growth');
  if (e.militancy) {
    const names = (up: boolean) => Object.entries(e.militancy!).filter(([, v]) => (v ?? 0) > 0 === up).map(([c]) => c.toLowerCase());
    const say = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0]);
    if (names(true).length) costs.push(`angers ${say(names(true))}`);
    if (names(false).length) buys.push(`calms ${say(names(false))}`);
  }
  return { buys: buys.join(', '), costs: costs.join(', ') };
}

/* -- self-check --------------------------------------------------------------- */

export function policySelfCheck(): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`policy self-check failed: ${what}`);
  };

  const n = effectsOf(NEUTRAL_POLICY, 'ELECTORAL');
  ok(n.taxMult === 1 && n.socialMult === 1 && n.gdpMult === 1 && n.manpowerMult === 1, 'neutral dials change nothing');
  ok(n.legitimacy === 0 && n.loyalty === 0 && n.shockRelief === 0, 'and cost nothing');

  const heavy = effectsOf({ ...NEUTRAL_POLICY, TAX: 2 }, 'ELECTORAL');
  ok(heavy.taxMult > 1.2, 'heavy taxation collects more');
  ok(heavy.gdpMult < 1, 'and costs output');
  ok(heavy.militancyAdd.CAPITALISTS > 0, 'and falls on the capitalists');
  ok(effectsOf({ ...NEUTRAL_POLICY, TAX: -2 }).taxMult < 0.8, 'light taxation collects less');

  const welfare = effectsOf({ ...NEUTRAL_POLICY, SUBSIDIES: 2 }, 'ELECTORAL');
  ok(welfare.socialMult > 1.4, 'generous welfare costs money');
  ok(welfare.militancyAdd.LABOURERS < 0 && welfare.militancyAdd.FARMERS < 0, 'and calms the poor');
  ok(welfare.legitimacy > 0, 'and is popular where voters decide');
  ok(effectsOf({ ...NEUTRAL_POLICY, SUBSIDIES: 2 }, 'CLOSED').legitimacy === 0, 'and buys nothing from a closed regime');

  ok(effectsOf({ ...NEUTRAL_POLICY, RATIONING: 2 }).shockRelief >= 0.4, 'rationing absorbs a supply shock');
  ok(effectsOf({ ...NEUTRAL_POLICY, CONSCRIPTION: 2 }).manpowerMult > 1.3, 'conscription raises an army');
  ok(effectsOf({ ...NEUTRAL_POLICY, CONSCRIPTION: 2 }, 'ELECTORAL').legitimacy < 0, 'and is resented by voters');

  const police = effectsOf({ ...NEUTRAL_POLICY, LIBERTIES: -2 }, 'ELECTORAL');
  ok(police.militancyScale < 1, 'repression quiets the streets');
  ok(police.militancyAdd.INTELLIGENTSIA > 0, 'but not the thinking classes');
  ok(police.loyalty > 0, 'and the apparatus is loyal');
  ok(police.legitimacy < 0, 'and a democracy that does it pays for it');
  ok(effectsOf({ ...NEUTRAL_POLICY, LIBERTIES: 2 }).militancyScale > 1, 'openness lets everyone be heard');

  ok(clampLevel('RATIONING', -2) === 0 && clampLevel('TAX', 9) === 2, 'dials stay in range');

  // The channel.
  setPolicies([['XXX', { ...NEUTRAL_POLICY, TAX: 2 }]]);
  ok(policyOf('XXX').TAX === 2 && policyOf('YYY').TAX === 0, 'the channel publishes per nation');
  ok(policyEffects('XXX').taxMult > 1 && policyEffects('YYY').taxMult === 1, 'and effects follow it');
  setPolicies([]);
  ok(policyEffects('XXX').taxMult === 1, 'and clears');
  return true;
}
