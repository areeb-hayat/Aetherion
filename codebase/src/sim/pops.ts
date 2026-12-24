/**
 * ============================================================================
 *  AETHERION — THE POPULATION SYSTEM  (pure math; no state of its own)
 * ============================================================================
 *  GDD Ch.13's chain, in order:
 *
 *      ESoL − ASoL  →  militancy  →  unrest  →  insurgency
 *
 *  Everything here is a pure function of a `PopFacts` struct the caller fills.
 *  There is no POP store: a class's militancy is DERIVED from the nation's
 *  condition, exactly as province unrest and government legitimacy are, and for
 *  the same reason — a number recomputed from the world cannot drift out of
 *  step with it.
 */
import { POPS, POP_CLASSES, type PopClass } from '@/config/pops';
import type { PolicyEffects } from '@/sim/policy';
import { hardship, PRIDE, prideWords, soften } from '@/sim/moods';

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const clamp01 = (v: number) => clamp(v, 0, 1);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Everything the model needs about a nation. All of it is already computed
 *  somewhere else, which is why this slice adds no new bookkeeping. */
export interface PopFacts {
  /** Development index 0..1. Decides who lives here and what they expect. */
  dev: number;
  /** Revenue as a share of GDP — extraction. */
  taxShare: number;
  /** The government archetype in power (Ch.21). */
  government: string;
  /** Which of Ch.21's families it belongs to — who this government answers to. */
  family: 'ELECTORAL' | 'HYBRID' | 'CLOSED';
  /** Governance grievance points from `POLITICS.unrest.govUnrest`. */
  governanceGrievance: number;
  /** Share of the nation's FOOD that did not arrive, 0..1 (Ch.11) — import
   *  shortfall times how much of its food is imported. Hunger, and the road to
   *  Phase 3's own validation case. */
  foodShock: number;
  /** The same for everything else it consumes — fuel, materials, manufactures.
   *  Felt as a lower standard of living, not as hunger. */
  goodsShock: number;
  /** IMF conditionality or an empty treasury. */
  austerity: boolean;
  atWar: boolean;
  /** Unrest points the war is worth at home. */
  warWeariness: number;
  /** The front oriented toward THIS nation: positive is winning. */
  front: number;
  /** Unrest points a recent purge is still costing (Ch.21). */
  purge: number;
  /** Militancy points of foreign disinformation aimed at this nation (GDD
   *  19.1, `sim/covert`). Optional so a caller that has none need not say so. */
  agitation?: number;
  /** How proud of its wars the country is, or ashamed (sim/moods PRIDE). */
  pride?: number;
  /** What this government's policy dials are doing to the classes (GDD 13/21,
   *  `sim/policy`). Absent is the same as every dial at its customary setting. */
  policy?: PolicyEffects;
  /** Anger points a class holds against us, or for us, beyond how it lives (store/home). */
  mood?: (cls: PopClass) => number;
}

export interface PopState {
  cls: PopClass;
  /** Share of the population, normalised across the eight. */
  share: number;
  /** What this class expects of life, 0..100. */
  esol: number;
  /** What it is actually getting, 0..100. */
  asol: number;
  /** The gap, plus its own specific grievances. 0..100. */
  militancy: number;
}

/* -- who lives here ---------------------------------------------------------- */

function shares(dev: number): Record<PopClass, number> {
  const d = clamp01(dev);
  const raw = {} as Record<PopClass, number>;
  let total = 0;
  for (const cls of POP_CLASSES) {
    const s = POPS.share[cls];
    const v = Math.max(0, lerp(s.poor, s.rich, d));
    raw[cls] = v;
    total += v;
  }
  if (total <= 0) return raw;
  for (const cls of POP_CLASSES) raw[cls] /= total;
  return raw;
}

/* -- what they expect, and what they get ------------------------------------- */

function esolOf(cls: PopClass, dev: number): number {
  const e = POPS.esol[cls];
  return clamp(e.base + e.devSlope * clamp01(dev), 0, 100);
}

/** What the class is actually getting: the country's development, distributed
 *  unevenly. Capped at 100 — a rich oligarch's life does not keep improving on
 *  a 0..100 scale, it just stops being a grievance. */
function asolOf(cls: PopClass, dev: number, goodsShock = 0): number {
  const full = clamp(100 * clamp01(dev) * POPS.capture[cls], 0, 100);
  return full * (1 - (1 - foodShare(full)) * clamp01(goodsShock));
}

/** Engel's law: the share of a class's spending that is food, off its own
 *  standard of living. See `POPS.engel`. */
export function foodShare(asol: number): number {
  const { poor, rich } = POPS.engel;
  const t = clamp01((asol - poor.asol) / (rich.asol - poor.asol));
  return lerp(poor.foodShare, rich.foodShare, t);
}

/* -- and how angry that makes them ------------------------------------------- */

/** GDD 13.1's "Key Sensitivity" column, applied. Each term is in militancy
 *  points and each is zero for a class the pressure genuinely does not reach —
 *  which is the model, not an omission. */
function grievances(cls: PopClass, f: PopFacts): number {
  const S = POPS.sensitivity;
  let v = 0;

  v += clamp01(f.foodShock * (1 - (f.policy?.shockRelief ?? 0))) * S.foodShock[cls];

  // Extraction is felt against what services come back, so development
  // discounts it — the same shape `sim/unrest` uses for the province.
  const strain = clamp01((f.taxShare - 0.14) / 0.2) * (1 - clamp01(f.dev) * 0.6);
  v += strain * S.taxStrain[cls];

  if (f.austerity) v += S.austerity[cls];

  if (f.atWar) {
    v += clamp01(f.warWeariness / 30) * S.warWeariness[cls];
    // A war going badly, per unit of front against us. A war going WELL is
    // worth something to the officers, which is why this is signed.
    v += clamp(-f.front / 100, -0.4, 1) * S.warPerformance[cls];
  }

  if (f.purge > 0) v += clamp01(f.purge / 9) * S.purge[cls];

  v += (f.agitation ?? 0) * S.agitation[cls];

  v += f.governanceGrievance * S.governance[cls];

  return v;
}
/** The same, by cause: what one class minds, in plain words. */
export function grievanceParts(cls: PopClass, f: PopFacts): { label: string; points: number }[] {
  const one = (label: string, on: Partial<PopFacts>) => ({ label, points: grievances(cls, { ...f, foodShock: 0, taxShare: 0, austerity: false, atWar: false, purge: 0, agitation: 0, governanceGrievance: 0, ...on }) });
  return [
    one('Bread', { foodShock: f.foodShock }), one('Taxes', { taxShare: f.taxShare }), one('The terms of the rescue loan', { austerity: f.austerity }),
    one('The war', { atWar: f.atWar }), one('The purge of the officers', { purge: f.purge }), one('Foreign lies', { agitation: f.agitation }), one('How we are governed', { governanceGrievance: f.governanceGrievance }),
  ];
}

export function popsOf(f: PopFacts): PopState[] {
  const sh = shares(f.dev);
  return POP_CLASSES.map((cls) => {
    const esol = esolOf(cls, f.dev);
    const asol = asolOf(cls, f.dev, f.goodsShock * (1 - (f.policy?.shockRelief ?? 0)));
    const gap = Math.max(0, esol - asol) * POPS.gapToMilitancy;
    return {
      cls,
      share: sh[cls],
      esol,
      asol,
      militancy: clamp(
        (gap + soften(grievances(cls, f), POPS.soften.knee, POPS.soften.share) * hardship(f.pride ?? 0) - (f.pride ?? 0) * PRIDE.classes[cls] + (f.policy?.militancyAdd[cls] ?? 0) + (f.mood?.(cls) ?? 0)) * (f.policy?.militancyScale ?? 1),
        0,
        100,
      ),
    };
  });
}

export const popOf = (pops: readonly PopState[], cls: PopClass): PopState =>
  pops.find((p) => p.cls === cls)!;

/* -- what the classes then DO ------------------------------------------------ */

/** How much of the nation's political weight is unhappy, 0..100 — GDD Phase 3's
 *  "Interest Group Clout", weighted by who this constitution answers to.
 *
 *  A democracy that has kept the labourers and farmers content is safe however
 *  furious its officers are. A junta in the same position is not, and that
 *  inversion is the whole reason the clout table is keyed on the family. */
export function cloutMilitancy(pops: readonly PopState[], family: PopFacts['family']): number {
  const w = POPS.clout[family];
  let sum = 0;
  let weight = 0;
  for (const p of pops) {
    sum += p.militancy * w[p.cls];
    weight += w[p.cls];
  }
  return weight > 0 ? sum / weight : 0;
}

/** Why the country is as angry as it is: every cause with its points, weighed like `cloutMilitancy`, so that together they make the figure in the bar (`now`). Largest first. */
export function angerCauses(f: PopFacts, now: number): { label: string; points: number }[] {
  const w = POPS.clout[f.family], total = POP_CLASSES.reduce((s, c) => s + w[c], 0), sum = new Map<string, number>();
  const add = (label: string, points: number, cls: PopClass) => sum.set(label, (sum.get(label) ?? 0) + (points * w[cls]) / total);
  for (const cls of POP_CLASSES) {
    const parts = grievanceParts(cls, f), raw = parts.reduce((s, x) => s + x.points, 0), share = raw > 0 ? (soften(raw, POPS.soften.knee, POPS.soften.share) * hardship(f.pride ?? 0)) / raw : 1, scale = f.policy?.militancyScale ?? 1;
    const at = asolOf(cls, f.dev), hurt = asolOf(cls, f.dev, f.goodsShock * (1 - (f.policy?.shockRelief ?? 0))), hope = esolOf(cls, f.dev);
    add('They live worse than they hoped', Math.max(0, hope - at) * POPS.gapToMilitancy * scale, cls);
    add('Goods that no longer come in', (Math.max(0, hope - hurt) - Math.max(0, hope - at)) * POPS.gapToMilitancy * scale, cls);
    for (const p of parts) add(p.label, p.points * share * scale, cls);
    add(prideWords(f.pride ?? 0), -(f.pride ?? 0) * PRIDE.classes[cls] * scale, cls);
    add('Our laws', (f.policy?.militancyAdd[cls] ?? 0) * scale, cls);
    add('What we did or did not do for them', (f.mood?.(cls) ?? 0) * scale, cls);
  }
  const out = [...sum].map(([label, points]) => ({ label, points })), left = now - out.reduce((s, x) => s + x.points, 0);
  if (Math.abs(left) >= 0.5) out.push({ label: left < 0 ? 'Still to come: people change their mind slowly' : 'Still to fade: people forget slowly', points: left });
  return out.filter((x) => Math.abs(x.points) >= 0.5).sort((a, b) => b.points - a.points);
}

/** The angriest class, and how angry. What a briefing should name. */
export function angriest(pops: readonly PopState[]): PopState {
  return pops.reduce((worst, p) => (p.militancy > worst.militancy ? p : worst), pops[0]);
}

/** GDD 21's ladder for the class that can actually stop the country: the
 *  labourers. Returns the share of revenue lost, 0 when they are content.
 *
 *  Phase 3's validation case is exactly this path — "drop food imports →
 *  militancy rises within 3 months → strike fires above threshold" — and it is
 *  reachable because `foodShock` is the labourers' largest sensitivity. */
export function strikeLoss(pops: readonly PopState[]): number {
  const m = popOf(pops, 'LABOURERS').militancy;
  const L = POPS.ladder;
  if (m < L.protest) return 0;
  if (m < L.strike) {
    // Protests: the chapter's own −5%, ramped in across the band.
    return POPS.protestRevenueLoss * ((m - L.protest) / (L.strike - L.protest));
  }
  // A general strike, at full force by the point GDD 21 says the next stage
  // begins. Ramped to 100 instead, it never reached even a third of its stated
  // cost — a class that angry has stopped going to work long before it starts
  // shooting.
  const t = clamp01((m - L.strike) / (L.insurgency - L.strike));
  return lerp(POPS.protestRevenueLoss, POPS.strikeRevenueLoss, t);
}

/** What the OFFICERS think, 0..100 — Ch.21's coup pressure used a scalar
 *  "loyalty" with no constituency behind it. Now there is one. */
export const officerMilitancy = (pops: readonly PopState[]) => popOf(pops, 'OFFICERS').militancy;

/** The unrest a province inherits from the national mood. Only the EXCESS over
 *  `unrestFloor` reaches it: the province model already carries the structural
 *  pressures, and this term exists to make a specific class being squeezed in a
 *  specific way visible where a flat sum would average it away. Zero for an
 *  ordinary country, which is the intended answer. */
export function popUnrest(pops: readonly PopState[], family: PopFacts['family']): number {
  const m = cloutMilitancy(pops, family);
  if (m <= POPS.unrestFloor) return 0;
  return Math.min(POPS.unrestMax, (m - POPS.unrestFloor) * POPS.unrestWeight);
}

/* -- self-check ---------------------------------------------------------------- */

export function popsSelfCheck(): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`pops self-check failed: ${what}`);
  };

  const calm = (dev: number, family: PopFacts['family'] = 'ELECTORAL'): PopFacts => ({
    dev,
    taxShare: 0.16,
    government: 'Federal Republic',
    family,
    governanceGrievance: 0,
    foodShock: 0,
    goodsShock: 0,
    austerity: false,
    atWar: false,
    warWeariness: 0,
    front: 0,
    purge: 0,
  });

  /* -- who lives here ----------------------------------------------------- */
  for (const dev of [0, 0.2, 0.5, 0.9, 1]) {
    const pops = popsOf(calm(dev));
    const total = pops.reduce((n, p) => n + p.share, 0);
    ok(Math.abs(total - 1) < 1e-9, `the population adds up at dev ${dev} (${total.toFixed(6)})`);
  }
  const poor = popsOf(calm(0.1));
  const rich = popsOf(calm(0.95));
  ok(popOf(poor, 'FARMERS').share > 0.35, 'a poor country is mostly farmers');
  ok(popOf(rich, 'FARMERS').share < 0.06, 'a rich one is not');
  ok(
    popOf(rich, 'INTELLIGENTSIA').share > popOf(poor, 'INTELLIGENTSIA').share * 3,
    'and it has an educated class instead',
  );

  /* -- the gap, which is the whole chain ---------------------------------- */
  // Expectations rise with development and so do conditions — a rich country is
  // not automatically calm and a poor one is not automatically in revolt. What
  // matters is the DISTANCE, and it is largest for the classes that expect a
  // developed life and do not capture one.
  const mid = popsOf(calm(0.45));
  ok(
    popOf(mid, 'LABOURERS').militancy > popOf(mid, 'OLIGARCHS').militancy,
    'the gap falls on those who do not capture the growth',
  );
  // The oligarchs of a developed country capture more than they expect, so the
  // GAP is zero for them however much anyone else is suffering. Asserted on the
  // two standards rather than on the total, because a tax rate is still a small
  // grievance and pretending otherwise would be a nicer number than the truth.
  ok(
    popOf(rich, 'OLIGARCHS').asol >= popOf(rich, 'OLIGARCHS').esol,
    'an oligarch in a rich country gets more than they expect',
  );
  ok(popOf(rich, 'OLIGARCHS').militancy < 2, 'and has almost nothing to complain about');
  ok(
    popOf(poor, 'FARMERS').esol > popOf(poor, 'FARMERS').asol,
    'while a farmer in a poor one does not',
  );

  /* -- GDD 11.1's import shock, which is Phase 3's validation case --------- */
  const fed = calm(0.4);
  const starving = { ...fed, foodShock: 0.6 };
  ok(
    popOf(popsOf(starving), 'LABOURERS').militancy > popOf(popsOf(fed), 'LABOURERS').militancy + 15,
    'a supply shock reaches the labourers hard',
  );
  ok(
    popOf(popsOf(starving), 'OLIGARCHS').militancy === popOf(popsOf(fed), 'OLIGARCHS').militancy,
    'and does not reach the oligarchs at all',
  );
  // ...and it fires a strike, which is the case the chapter asks to be proved.
  ok(strikeLoss(popsOf(fed)) < strikeLoss(popsOf(starving)), 'and it costs the state revenue');

  /* -- ...and everything else is a lower standard of living --------------- */
  // The two routes, and why there are two: Engel's law puts most of a poor
  // budget into food and most of a rich one into everything else.
  ok(foodShare(10) > 0.5 && foodShare(90) < 0.1, 'the poor live on food, the rich on everything else');
  const cutOff = { ...fed, goodsShock: 0.6 };
  ok(popOf(popsOf(cutOff), 'LABOURERS').asol < popOf(popsOf(fed), 'LABOURERS').asol, 'losing fuel and goods lowers how people live');
  const drop = (cls: PopClass) => 1 - popOf(popsOf(cutOff), cls).asol / popOf(popsOf(fed), cls).asol;
  ok(drop('CAPITALISTS') > drop('FARMERS'), 'and it takes a larger share from those who live on more than food');
  ok(
    popOf(popsOf(cutOff), 'LABOURERS').militancy > popOf(popsOf(fed), 'LABOURERS').militancy,
    'which is felt as a grievance, through the gap',
  );

  /* -- the barracks (Ch.21) ------------------------------------------------ */
  const losing = { ...calm(0.3, 'CLOSED'), atWar: true, warWeariness: 20, front: -60 };
  const winning = { ...losing, front: 60 };
  ok(
    officerMilitancy(popsOf(losing)) > officerMilitancy(popsOf(winning)),
    'officers mind losing a war, not fighting one',
  );
  // The asymmetry GDD 13.1 puts in their row: war weariness moves everyone else
  // and not them.
  const peace = calm(0.3, 'CLOSED');
  const grinding = { ...peace, atWar: true, warWeariness: 28, front: 0 };
  ok(
    popOf(popsOf(grinding), 'LABOURERS').militancy > popOf(popsOf(peace), 'LABOURERS').militancy,
    'a long war wears the country down',
  );
  ok(
    officerMilitancy(popsOf(grinding)) === officerMilitancy(popsOf(peace)),
    'and leaves the officers where it found them',
  );
  // A purge is felt where it lands.
  const purged = { ...peace, purge: 9 };
  ok(officerMilitancy(popsOf(purged)) > officerMilitancy(popsOf(peace)) + 20, 'a purge enrages the officer corps');
  ok(
    popOf(popsOf(purged), 'FARMERS').militancy < popOf(popsOf(peace), 'FARMERS').militancy + 3,
    'and the farmers barely notice',
  );

  /* -- CLOUT: the same country, two constitutions -------------------------- */
  // The claim the clout table makes, and the reason it is keyed on the family:
  // a government is threatened by whoever it actually answers to.
  const angryOfficers = { ...calm(0.4), purge: 9, atWar: true, warWeariness: 4, front: -70 };
  const asDemocracy = cloutMilitancy(popsOf({ ...angryOfficers, family: 'ELECTORAL' }), 'ELECTORAL');
  const asJunta = cloutMilitancy(popsOf({ ...angryOfficers, family: 'CLOSED' }), 'CLOSED');
  ok(asJunta > asDemocracy, `furious officers threaten a junta more than a republic (${asJunta.toFixed(0)} vs ${asDemocracy.toFixed(0)})`);

  const angryWorkers = { ...calm(0.4), foodShock: 0.8, taxShare: 0.3 };
  const workersDemocracy = cloutMilitancy(popsOf({ ...angryWorkers, family: 'ELECTORAL' }), 'ELECTORAL');
  const workersJunta = cloutMilitancy(popsOf({ ...angryWorkers, family: 'CLOSED' }), 'CLOSED');
  ok(workersDemocracy > workersJunta, 'and hungry workers threaten a republic more than a junta');

  /* -- what reaches the province ------------------------------------------ */
  ok(popUnrest(popsOf(calm(0.8)), 'ELECTORAL') === 0, 'an ordinary country adds no class pressure');
  const wretched = {
    ...calm(0.12),
    taxShare: 0.32,
    foodShock: 0.7,
    austerity: true,
    atWar: true,
    warWeariness: 28,
    front: -50,
    governanceGrievance: 16,
  };
  const extra = popUnrest(popsOf(wretched), 'ELECTORAL');
  ok(extra > 0, `a country squeezed from every side does (${extra.toFixed(1)})`);
  ok(extra <= POPS.unrestMax, 'and never more than the cap');

  ok(angriest(popsOf(starving)).cls === 'LABOURERS', 'the briefing can name who is angry');
  return true;
}
