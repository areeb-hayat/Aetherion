/**
 * ============================================================================
 *  AETHERION — NATIONAL ECONOMY  (the ledger builder)
 * ============================================================================
 *  Pure, deterministic functions that turn a nation's aggregates (population,
 *  territory, resource output) into a full national account: GDP, a revenue
 *  breakdown, an expenditure breakdown, the running balance, seeded treasury
 *  reserves, sovereign debt, a derived credit rating and its interest rate.
 *
 *  Everything is driven by the constants in `config/economy.ts` — this file
 *  holds only the assembly logic. Player-built development is threaded in via
 *  the optional `mods` (GDP/trade/tax multipliers + real infrastructure upkeep)
 *  so the same builder serves both AI nations (seed) and the live player.
 */
import type { NationLedger, Revenue, Spending, CreditRating } from '@/types';
import { policyEffects } from '@/sim/policy';
import { familyOf } from '@/sim/regime';
import {
  MACRO,
  FALLBACK,
  incomeGroup,
  devIndex,
  govCapacity,
  ratingFromScore,
  RATING_INTEREST,
  RATING_ORDER,
  TAX,
  RESOURCE,
  TRADE,
  SPEND,
  DEBT,
  RESERVE,
} from '@/config/economy';

/** Aggregates needed to build a ledger — a subset of the per-nation stats. */
export interface LedgerInput {
  id: string;
  population: number;
  provinceCount: number;
  resourceOutput: number; // baked $/yr from deposits (a relative index)
}

/** Player-development modifiers layered onto the seed economy (default: none).
 *  Multipliers are RELATIVE to the base economy (1 = no change beyond baseline);
 *  `infraUpkeep`, when given, replaces the approximated infrastructure line. */
export interface LedgerMods {
  gdpMult?: number;
  tradeMult?: number;
  /** Share of revenue lost to strikes and protests, 0..1 (GDD Ch.13 + 21).
   *  "Factories halt; trade routes through the province severed" — here, what
   *  the state can no longer collect. */
  strikeLoss?: number;
  /** Tariff receipts, $/yr (GDD Ch.11). A separate line from the structural
   *  trade share because it is a POLICY, not a property of the economy: the
   *  player sets it, and the ledger should show what it earns. */
  tariffRevenue?: number;
  taxMult?: number;
  infraUpkeep?: number;
  /** LIVE sovereign debt ($) — replaces the deterministic seed once the
   *  finance layer starts issuing/retiring bonds. Drives debtToGdp → rating
   *  → interest. */
  debt?: number;
  /** What the nation's armed forces actually cost this year ($/yr), from the
   *  Hardware Registry (sim/military). Replaces the flat GDP share — Saudi
   *  Arabia spends 7% of its output on defence and Indonesia 0.7%, and a
   *  ledger that shows both at 2.2% is telling the player a fiction. Passed in
   *  rather than read here so this module stays pure and free of cycles. */
  militarySpend?: number;
  /** IMF austerity conditionality (social/welfare and admin cuts). */
  socialMult?: number;
  adminMult?: number;
  /** Interest due on loans (IMF/bilateral) — added to the debtInterest line
   *  on top of bond interest. Loans are tracked separately from bond debt. */
  extraInterest?: number;
  /** Rating can't fall below this (IMF anchor) / rise above this (default
   *  stigma). Cap wins if both apply. */
  ratingFloor?: CreditRating;
  ratingCap?: CreditRating;
}

/** Deterministic per-nation spread in [-1, 1] from the ISO code (stable across
 *  reloads — no RNG, no province-id dependence). */
function hash11(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) / 0xffffffff) * 2 - 1;
}

/** Effective per-capita GDP for a nation (real macro seed, or the fallback). */
export function perCapitaFor(id: string): number {
  return MACRO[id]?.pc ?? FALLBACK.perCapita;
}

/* -- runtime override: governments that CHANGED this campaign ----------------
 * regimeStore feeds this on hydration and on every regime change, so the static
 * macro seed is corrected by campaign history without a store import cycle here
 * (the same arrangement sim/sovereignty uses for polities that won
 * independence).
 *
 * This one line is why GDD Ch.21 is a small slice. The archetype is already
 * read by the tax capacity below, by the governance grievance in sim/unrest and
 * by the democratic/authoritarian divide in sim/diplomacy — so a coup in Ankara
 * moves the Turkish treasury, the Turkish streets and every capital's opinion
 * of Turkey without any of the three knowing that coups exist. */
let governmentOverride: ReadonlyMap<string, string> = new Map();
export function setGovernmentOverride(map: Iterable<readonly [string, string]>) {
  governmentOverride = new Map(map);
}

/** Government archetype for a nation (campaign override, real macro seed, or
 *  the fallback — in that order). */
export function governmentFor(id: string): string {
  return governmentOverride.get(id) ?? MACRO[id]?.g ?? FALLBACK.government;
}

/** The archetype a nation STARTED the campaign with, ignoring any regime
 *  change. The briefing needs it to say what a country used to be. */
export function seedGovernmentFor(id: string): string {
  return MACRO[id]?.g ?? FALLBACK.government;
}

/** Rating comparator on the AAA→D scale (true when `a` is riskier than `b`). */
function worseThan(a: CreditRating, b: CreditRating): boolean {
  return RATING_ORDER.indexOf(a) > RATING_ORDER.indexOf(b);
}

/** Build the full national account. Deterministic and side-effect free. */
export function computeLedger(input: LedgerInput, mods: LedgerMods = {}): NationLedger {
  const { id } = input;
  const population = Math.max(0, input.population);
  const pc = perCapitaFor(id);
  const government = governmentFor(id);
  const dev = devIndex(pc);
  const ig = incomeGroup(pc);

  // The government's own policy dials (GDD 13/21, sim/policy): taxation,
  // welfare and what each costs in output. Read here, in the one place every
  // ledger — the player's and every AI power's — is built.
  const policy = policyEffects(id, familyOf(government));
  const gdpMult = (mods.gdpMult ?? 1) * policy.gdpMult;
  const gdp = population * pc * gdpMult;

  // Extractive sector: scale the inflated baked index down to a realistic GVA,
  // capped so a diversified economy is never "all resources".
  const resourceGva = Math.min(input.resourceOutput * RESOURCE.gvaScale, gdp * RESOURCE.maxShare);
  const resourceShare = gdp > 0 ? resourceGva / gdp : 0;

  /* -- Revenue ----------------------------------------------------------- */
  const taxRate = (TAX.base + TAX.devSlope * dev) * govCapacity(government) * (mods.taxMult ?? 1) * policy.taxMult;
  const revenue: Revenue = {
    tax: taxRate * gdp,
    resource: RESOURCE.royalty * resourceGva,
    trade: TRADE.baseShare * gdp * (mods.tradeMult ?? 1) + Math.max(0, mods.tariffRevenue ?? 0),
    total: 0,
  };
  revenue.total = revenue.tax + revenue.resource + revenue.trade;
  // GDD 21's escalation ladder, at the point it costs the state money. A
  // country whose labourers have stopped working collects less of everything.
  const strike = Math.max(0, Math.min(1, mods.strikeLoss ?? 0));
  if (strike > 0) {
    revenue.tax *= 1 - strike;
    revenue.resource *= 1 - strike;
    revenue.trade *= 1 - strike;
    revenue.total = revenue.tax + revenue.resource + revenue.trade;
  }

  /* -- Debt & credit rating (rating from development + debt burden) ------- */
  // Seeded ratio at campaign start; the LIVE figure (bond issuance/buybacks)
  // overrides it via mods.debt once the finance layer owns the number.
  const seededDebt = clamp(DEBT.base + DEBT.devSlope * dev + DEBT.jitter * hash11(id), DEBT.lo, DEBT.hi) * gdp;
  const debt = mods.debt ?? seededDebt;
  const debtToGdp = gdp > 0 ? debt / gdp : 0;
  const debtHealth = clamp(1 - (debtToGdp - 0.3) / 1.0, 0, 1);
  const solvency = 100 * (0.65 * dev + 0.35 * debtHealth);
  let creditRating: CreditRating = ratingFromScore(solvency);
  if (mods.ratingFloor && worseThan(creditRating, mods.ratingFloor)) creditRating = mods.ratingFloor;
  if (mods.ratingCap && worseThan(mods.ratingCap, creditRating)) creditRating = mods.ratingCap;
  const interestRate = RATING_INTEREST[creditRating];

  /* -- Spending ---------------------------------------------------------- */
  // Real upkeep for the player nation; a development-scaled approximation for
  // AI nations we haven't swept province-by-province.
  const infrastructure = mods.infraUpkeep ?? 0.015 * gdp * (0.4 + 0.6 * dev);
  const spending: Spending = {
    admin: (SPEND.adminBase - SPEND.adminDevSlope * dev) * gdp * (mods.adminMult ?? 1),
    military: mods.militarySpend ?? SPEND.militaryGdpShare * gdp,
    social: (SPEND.socialBase + SPEND.socialDevSlope * dev) * gdp * (mods.socialMult ?? 1) * policy.socialMult,
    infrastructure,
    debtInterest: interestRate * debt + (mods.extraInterest ?? 0),
    total: 0,
  };
  spending.total =
    spending.admin + spending.military + spending.social + spending.infrastructure + spending.debtInterest;

  const balance = revenue.total - spending.total;

  /* -- Starting treasury (spendable reserves) ---------------------------- */
  const months = clamp(
    RESERVE.base + RESERVE.devSlope * dev + RESERVE.resourceBonus * resourceShare,
    0,
    RESERVE.maxMonths,
  );
  const treasury = revenue.total * (months / 12);

  return {
    id,
    population,
    gdp,
    gdpPerCapita: pc,
    incomeGroup: ig,
    development: dev,
    government,
    revenue,
    spending,
    balance,
    treasury,
    debt,
    debtToGdp,
    creditRating,
    interestRate,
    resourceShare,
  };
}

/** Realistic economic output for a single province ($/yr): its share of the
 *  national economy (population × the nation's per-capita) plus its own scaled
 *  extractive output. Used by the GDP overlay and the province panel.
 *
 *  `growthMult` carries the province forward along its nation's growth path
 *  (sim/growth); it is a parameter rather than a clock read so this file stays
 *  pure. Callers showing a figure to the player pass it; the overlay's log ramp
 *  does not, since a decade of growth moves it a few percent of one decade. */
export function provinceGdp(
  nationId: string,
  population: number,
  resourceOutput: number,
  growthMult = 1,
): number {
  const services = population * perCapitaFor(nationId) * growthMult;
  const extractive = resourceOutput * RESOURCE.gvaScale;
  return services + extractive;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
