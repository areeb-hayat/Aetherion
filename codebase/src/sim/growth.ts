/**
 * ============================================================================
 *  AETHERION — ECONOMIC GROWTH  (the world's economies over time)
 * ============================================================================
 *  Until now every nation's per-capita output was a constant: play for thirty
 *  game-years and Germany was still exactly as rich as on day one. This module
 *  puts the world economy in motion.
 *
 *  A nation's path is CLOSED-FORM in game time — no per-nation state, no
 *  280-nation loop each tick. Given only its ISO code and the elapsed years we
 *  can name its output at any date:
 *
 *      pc(t) = pc(0) · exp( ∫₀ᵗ rate(τ) dτ ) · scar
 *
 *  where rate(τ) = trend + cycle(τ). The trend comes from convergence (poor
 *  economies grow faster), governance and a deterministic per-nation spread;
 *  the cycle is a sine whose amplitude, period and phase are hashed from the
 *  code, so booms and slumps are staggered across the world. The integral has
 *  an exact closed form, so a nation's 2071 GDP costs the same as its 2027 one.
 *
 *  `scar` is the only path-dependent part (war, sanctions, insurgency) and the
 *  only thing anyone has to store — see economyStore's growth slice.
 *
 *  All knobs live in `config/economy.ts` GROWTH. Deterministic: same code +
 *  same date = same number, on every machine, across reloads.
 */
import { GROWTH, MACRO, FALLBACK, DEV, devIndex, govCapacity, YEAR_HOURS } from '@/config/economy';

/** Elapsed campaign years from the master clock. */
export function yearsElapsed(gameHours: number): number {
  return Math.max(0, gameHours) / YEAR_HOURS;
}

/** Deterministic [0,1) draw from a nation code + a salt (FNV-1a, no RNG). */
function hash01(id: string, salt: string): number {
  let h = 2166136261;
  const s = id + '#' + salt;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

/** The nation's starting development (from its seed per-capita), 0..1. */
function seedDev(id: string): number {
  return devIndex(MACRO[id]?.pc ?? FALLBACK.perCapita);
}

/* ---- the trend, and why it fades -----------------------------------------
 * Convergence is a premium for being POOR, so growing spends it. Held at the
 * nation's opening development for ever, Benin compounds 4.4% a year for a
 * century and ends up 72x richer — the unconditional-convergence error, and a
 * fantasy no economy has ever performed.
 *
 * The correction needs no new knob, because the two scales already in the
 * model line up: devIndex is log-scaled and growth is exponential, so
 * development advances LINEARLY in the same log units the growth integral is
 * measured in. Writing x(t) for that integral,
 *
 *     dev(t) = dev0 + x / L,   L = ln(DEV.ceil / DEV.floor)
 *     dx/dt  = a - b.x,        a = trend today,  b = convergence . institutions / L
 *
 * a first-order lag whose time constant is the WIDTH OF THE DEVELOPMENT SCALE
 * itself. It has an exact solution, so the model stays closed-form:
 *
 *     x(t) = (a/b)(1 - e^-bt)   until dev reaches 1 at t*,  then x* + c0.(t-t*)
 *
 * where c0 is the floor rate a developed economy keeps. Both pieces meet
 * continuously in value AND slope, by construction rather than by fitting. */

/** Width of the development scale in natural-log units — the ONLY thing the
 *  convergence time constant depends on. */
const DEV_SPAN = Math.log(DEV.ceil / DEV.floor);

interface Trend {
  /** Rate a fully developed economy keeps once convergence is spent. */
  c0: number;
  /** Rate at campaign start (c0 + the convergence premium). */
  a: number;
  /** Decay of the premium, per year. */
  b: number;
  /** Year the nation reaches the top of the development scale (Infinity if
   *  its floor rate is non-positive, in which case it never gets there). */
  tStar: number;
  /** Growth integral accumulated by then. */
  xStar: number;
}

/** How much faster than the calendar economies move in this campaign (store/pace sets it from the length chosen). */
let pace = 1;
export const setGrowthPace = (x: number): void => { pace = x; };
export const growthPace = (): number => pace;

const trendCache = new Map<string, Trend>();

function trend(id: string): Trend {
  const hit = trendCache.get(id);
  if (hit) return hit;
  const dev = seedDev(id);
  const gov = govCapacity(MACRO[id]?.g ?? FALLBACK.government);
  const institutional = 1 + GROWTH.govSlope * (gov - 1);
  const spread = (hash01(id, 'trend') * 2 - 1) * GROWTH.jitter;
  const c0 = GROWTH.floor * institutional + spread;
  const premium = GROWTH.convergence * institutional * (1 - dev);
  const a = c0 + premium;
  const b = (GROWTH.convergence * institutional) / DEV_SPAN;
  const xStar = DEV_SPAN * (1 - dev);
  const t: Trend = { c0, a, b, tStar: c0 > 0 ? Math.log(a / c0) / b : Infinity, xStar };
  trendCache.set(id, t);
  return t;
}

/** People now over people at the campaign start: closed form, same on every machine. */
export function populationFactor(id: string, years: number): number {
  const r = GROWTH.people.rich + (GROWTH.people.poor - GROWTH.people.rich) * (1 - seedDev(id));
  // The rate fades with time (the demographic transition): a century adds about 2.2x to the poorest, never 7x.
  const fade = GROWTH.people.fadeYears;
  return Math.exp(r * fade * (1 - Math.exp(-Math.max(0, years) / fade)));
}

/** Trend growth rate for a nation at campaign year `years` — high while it is
 *  catching up, settling to its floor rate once it has. */
export function trendRateAt(id: string, years: number): number {
  const t = trend(id);
  return years >= t.tStar ? t.c0 : t.a * Math.exp(-t.b * years);
}

/** The trend's exact integral: cumulative log growth by year `years`. */
export function trendIntegral(id: string, years: number): number {
  const t = trend(id);
  if (years <= 0) return 0;
  if (years >= t.tStar) return t.xStar + t.c0 * (years - t.tStar);
  return (t.a / t.b) * (1 - Math.exp(-t.b * years));
}

/** The nation's cycle as two sine components (amplitude/yr, period in years,
 *  phase). Two, not one, so the sequence never repeats exactly. */
function cycle(id: string): { amp: number; w: number; phase: number }[] {
  const dev = seedDev(id);
  const { min, max } = GROWTH.cyclePeriod;
  const amp = GROWTH.cycleBase + GROWTH.cycleDevSlope * (1 - dev);
  const period = min + hash01(id, 'period') * (max - min);
  const tau = 2 * Math.PI;
  return [
    { amp, w: tau / period, phase: hash01(id, 'phase') * tau },
    {
      amp: amp * GROWTH.harmonic.amp,
      w: tau / (period * GROWTH.harmonic.periodRatio),
      phase: hash01(id, 'phase2') * tau,
    },
  ];
}

/** How far the cycle can carry output from the pure trend path, in log terms.
 *  It is 2·amp/ω — BOUNDED, and independent of how long the campaign runs: a
 *  cycle is a wobble the economy is somewhere inside, never a second trend. */
export function cycleBound(id: string): number {
  return cycle(id).reduce((sum, c) => sum + (2 * c.amp) / c.w, 0);
}

/** Instantaneous growth rate at campaign year `years` (trend + cycle). */
export function growthRate(id: string, years: number): number {
  const y = years * pace;
  return pace * cycle(id).reduce((rate, c) => rate + c.amp * Math.sin(c.w * y + c.phase), trendRateAt(id, y));
}

/** Cumulative output multiplier at year `years` — exp of the exact integral of
 *  `growthRate`, so it is continuous, closed-form and reload-stable. */
export function growthFactor(id: string, years: number, scar = 1): number {
  if (years <= 0) return scar;
  const integral = cycle(id).reduce(
    (acc, c) => acc + (c.amp / c.w) * (Math.cos(c.phase) - Math.cos(c.w * years * pace + c.phase)),
    trendIntegral(id, years * pace),
  );
  return Math.exp(integral) * scar;
}

/** Annual drag on output from the strain a state is under. Counts, not shares:
 *  one war hurts, three wars ruin. Capped — collapse is bounded. `wars` and `sanctions` are sums of WEIGHTS (S7): a war counts by the
 *  size of the enemy, a sanction by the share of the world's output behind it, so a small war is a small burden. */
export function strainDrag(strain: { wars: number; sanctions: number; insurgencies: number }): number {
  const { war, sanction, insurgency, max } = GROWTH.drag;
  const raw = war * strain.wars + sanction * strain.sanctions + insurgency * strain.insurgencies;
  return Math.min(max, raw);
}

/** Advance the scar over `days` of game time: strain compounds damage, calm
 *  compounds recovery toward whole (1). Bounded below by GROWTH.scarFloor. */
export function advanceScar(scar: number, drag: number, days: number): number {
  const yearFrac = days / (YEAR_HOURS / 24);
  const next = drag > 0 ? scar * (1 - drag * yearFrac) : scar + (1 - scar) * GROWTH.recovery * yearFrac;
  return Math.max(GROWTH.scarFloor, Math.min(1, next));
}

/* ---- Self-check ----------------------------------------------------------
 * Runs once on a DEV boot (main.tsx) and on demand via window.__growthCheck().
 * Asserts the invariants that make the model trustworthy rather than merely
 * plausible: day one changes nothing, growth compounds, the poor converge on
 * the rich, the cycle averages out to the trend, and strain is recoverable. */
export function growthSelfCheck(): boolean {
  const ok = (cond: boolean, what: string) => {
    if (!cond) throw new Error(`growth self-check failed: ${what}`);
  };
  // Day one is the status quo — a fresh campaign matches the pre-game dossier.
  ok(growthFactor('DEU', 0) === 1, 'factor at t=0 is 1');
  // Output compounds upward over a decade for a typical economy.
  ok(growthFactor('DEU', 10) > 1.1, 'Germany grows over a decade');
  // Convergence: a low-income economy outgrows a high-income one.
  ok(growthFactor('BGD', 20) > growthFactor('DEU', 20), 'Bangladesh converges on Germany');
  // The cycle is a wobble around the trend, not a second trend: its distance
  // from the trend path is bounded, and a ten-fold longer campaign does not
  // widen it. (It does NOT vanish — a nation can sit permanently a few percent
  // above or below trend depending on where its cycle stood at t=0.)
  const bound = cycleBound('USA') + 1e-9;
  const off = (y: number) => Math.abs(Math.log(growthFactor('USA', y)) - trendIntegral('USA', y * pace));
  ok(off(40) <= bound, `cycle stays within its bound at 40y (${off(40).toFixed(4)} <= ${bound.toFixed(4)})`);
  ok(off(400) <= bound, `cycle does not accumulate over 400y (${off(400).toFixed(4)} <= ${bound.toFixed(4)})`);
  // Nobody is on the same cycle as everyone else.
  ok(growthRate('USA', 3) !== growthRate('CHN', 3), 'cycles are staggered');
  // Convergence is a premium for being poor, and growing SPENDS it: a catching-up
  // economy grows more slowly once it has caught up, and the trend never
  // reverses. Without this every poor nation compounds its opening rate for ever.
  ok(trendRateAt('BGD', 0) > trendRateAt('BGD', 80), 'the convergence premium is spent as it is earned');
  ok(trendRateAt('BGD', 200) > 0, 'the trend settles onto a floor rather than expiring');
  // And the exact integral is the integral: check it against a crude sum, which
  // is the one thing that would catch an algebra slip in the closed form.
  let numeric = 0;
  const step = 0.01;
  for (let y = step / 2; y < 60; y += step) numeric += trendRateAt('BGD', y) * step;
  ok(
    Math.abs(numeric - trendIntegral('BGD', 60)) < 1e-4,
    `the closed-form trend integral matches its own rate (${numeric.toFixed(5)} vs ${trendIntegral('BGD', 60).toFixed(5)})`,
  );
  // The structural promise, checked against every seeded nation there is:
  // catching up can carry an economy to the TOP of the development scale and
  // no further. Past that point the only growth left is the floor rate every
  // developed economy shares — which is what stops a poor nation compounding
  // its opening rate into a century-long fantasy.
  for (const id of Object.keys(MACRO)) {
    const t = trend(id);
    ok(t.a > 0 && t.c0 > 0, `${id} has a positive trend at both ends (${t.a.toFixed(4)}, ${t.c0.toFixed(4)})`);
    ok(growthFactor(id, 100) > 1, `${id} grows over a century`);
    const pc0 = MACRO[id].pc;
    const roof = Math.max(pc0, DEV.ceil);
    for (const y of [50, 100, 300]) {
      const pc = pc0 * Math.exp(trendIntegral(id, y));
      ok(
        pc <= roof * Math.exp(t.c0 * y) * (1 + 1e-9),
        `${id} never converges past the top of the scale (y${y}: $${pc.toFixed(0)} vs $${(roof * Math.exp(t.c0 * y)).toFixed(0)})`,
      );
    }
  }
  // A war-torn decade scars down to the floor, and peace rebuilds — the
  // rebound is fast but a generation long, and never overshoots whole.
  let s = 1;
  for (let d = 0; d < 3600; d++) s = advanceScar(s, strainDrag({ wars: 1, sanctions: 1, insurgencies: 4 }), 1);
  ok(s < 0.9 && s >= GROWTH.scarFloor, `a decade of war scars (${s.toFixed(3)})`);
  for (let d = 0; d < 3600 * 3; d++) s = advanceScar(s, 0, 1);
  ok(s > 0.95 && s <= 1, `thirty years of peace rebuilds (${s.toFixed(3)})`);
  return true;
}
