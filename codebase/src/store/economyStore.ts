/**
 * ============================================================================
 *  AETHERION — ECONOMY STORE  (the live national ledger + development state)
 * ============================================================================
 *  Holds the player's BUILT development (per-province tier deltas on top of the
 *  derived base) and the recomputed national ledger. The built map is persisted
 *  with the campaign; the ledger is derived, recomputed whenever development or
 *  territory changes, and its net balance is pushed to the tick worker so the
 *  treasury drifts at the nation's real annual balance.
 *
 *  Development is a PROJECT, not a purchase: develop() funds it up-front and
 *  queues a construction that tickConstruction resolves after buildTimeDays of
 *  game time. Even then the effect is not instant — a completed tier phases its
 *  economic impact in over DEV_TIME.rampDays (the `ramping` list), so a new
 *  rail line takes a season to move the GDP needle. Projects can be CANCELLED:
 *  half the unbuilt share is recovered, and the province resents the broken
 *  promise (politicsStore resentment ledger).
 *
 *  SOVEREIGN FINANCE (GDD Ch.15) also lives here: a deficit is not a death
 *  timer — while bond markets trust you (sim/finance.marketAccess) the need is
 *  rolled into a LIVE debt stock that reprices your rating and interest; locked
 *  out, the treasury burns and the IMF or friendly capitals are the way back.
 *  The financing identity each recompute:
 *
 *    need = −balance + loan principal due   → surplus: treasury builds
 *                                           → bonds:   debt grows, treasury flat
 *                                           → reserves: treasury drains (crisis)
 */
import { securityCostPerYear } from '@/store/security';
import { turnWord } from '@/lib/turnText';
import { PRESTIGE, losePrestige, gainPrestige } from '@/store/prestige';
import { isKnockedOut, anyKnockedOut, blockadeCut, anyBlockade } from '@/sim/damageChannel';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import type { InfraLevels, NationLedger, Loan, ImfProgram, FinancingSummary, Severity } from '@/types';
import { DEV_SLOTS, DEV_TIME, type DevSlotId } from '@/config/infrastructure';
import { getProvince, useWorldStore } from '@/store/worldStore';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useDiplomacyStore, playerActor, warSize } from '@/store/diplomacyStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { tradeView } from '@/sim/tradeView';
import { tradeOf, tradeShare, tariffRevenue } from '@/sim/trade';
import { popsFor } from '@/sim/popsView';
import { strikeLoss } from '@/sim/pops';
import { setAusterity } from '@/sim/regime';
import { nuclearIsolated, worldTradeDrop } from '@/sim/nuclearChannel';
import { useNuclearStore } from '@/store/nuclearStore';
import { NUCLEAR } from '@/config/nuclear';
import { growthMultiplier } from '@/sim/nationLedger';
import { commodityPosition, pricedResourceOutput } from '@/sim/market';
import { industryGdpMult } from '@/sim/industry';
import { forcesOf } from '@/sim/military';
import { strainDrag, advanceScar, growthRate, yearsElapsed } from '@/sim/growth';
import { computeLedger, provinceGdp, perCapitaFor, type LedgerMods } from '@/sim/economy';
import { getNationStat } from '@/features/menu/nationStats';
import {
  baseInfra,
  mergeLevels,
  infraEffects,
  upkeepCost,
  buildCost,
  buildTimeDays,
  buildBlock,
} from '@/sim/infrastructure';
import { effectsOf, outputOf, anyHurt } from '@/sim/buildingChannel';
import { occupationMult } from '@/sim/occupationChannel';
import { controllerOf } from '@/store/unitStore';
import { raisedUpkeepPerYear, manpowerDrag } from '@/store/recruit';
import { OCCUPIED } from '@/config/hardWar';
import { powerMult } from '@/sim/stockChannel';
import { SLOT_KIND } from '@/config/buildings';
import { GROWTH, TAX, TRADE, YEAR_HOURS, RATING_ORDER, devIndex, type CreditRating } from '@/config/economy';
import { BOND, IMF, BILATERAL } from '@/config/finance';
import {
  marketAccess,
  loanInterestPerYear,
  principalDuePerYear,
  amortizeLoans,
  imfEligible,
  imfTranchesDue,
  imfTrancheSize,
  bilateralOffers,
  type BilateralOffer,
} from '@/sim/finance';
import { baselineOpinion } from '@/sim/diplomacy';
import { isSovereign } from '@/sim/sovereignty';
import { POLITICS } from '@/config/autonomy';
import { setNetPerHour, spendTreasury } from '@/engine/engineSingleton';
import { gameDate, gameYear, money, pct } from '@/lib/format';
import { LINKS, LINK_RULES } from '@/config/roads';
import { useRoadStore } from '@/store/roadStore';
import { SLOT_CODE } from '@/config/developments';
import { stockToBuild, outputScale } from '@/sim/developments';
import { bagShort, spendBag } from '@/store/stockpiles';

export interface DevelopResult {
  ok: boolean;
  reason?: string;
  cost?: number;
}

export interface FinanceResult {
  ok: boolean;
  reason?: string;
}

/** A tier under construction: funded up-front, delivered by tickConstruction. */
export interface ConstructionProject {
  provinceId: number;
  slotId: DevSlotId;
  startedAt: number; // gameHours
  completesAt: number; // gameHours
  cost: number;
}

/** A freshly completed tier still phasing its economic effect in. */
interface RampEntry {
  provinceId: number;
  slotId: DevSlotId;
  completedAt: number; // gameHours
}

/** Per-province built tiers (deltas over the derived base). */
type BuiltMap = Record<number, Partial<InfraLevels>>;
/** When each tier built in the campaign was finished (gameHours): so a development has an age (config/developments: growth lasts years, a calm can fade). */
export type BuiltAtMap = Record<number, Partial<Record<DevSlotId, number[]>>>;

/** Persisted sovereign-finance state (sparse; everything else is derived). */
export interface FinanceState {
  /** LIVE bond-market debt ($). Null until it first diverges from the seeded
   *  figure (first issuance/buyback) — the base ledger's debt applies until then. */
  debt: number | null;
  loans: Loan[];
  imf: ImfProgram | null;
  /** gameHours of the last finance accrual (daily granularity). */
  lastAccrual: number;
  /** Last rating shown to the player — drives upgrade/downgrade notifications. */
  lastRating?: CreditRating;
  /** Repudiation stigma: rating capped at CCC until this gameHour. */
  defaultUntil?: number;
  /** One-shot flag so the reserves-burning alarm fires once per crisis. */
  crisisNotified?: boolean;
  /** gameHours the treasury ran dry (cleared when it recovers): after a quarter
   *  of it the Fund steps in on its own (owner: no silent bankruptcy). */
  brokeSince?: number;
}

/** Days with an empty treasury before the Fund steps in unasked. */
const BROKE_DAYS = 90;
const FINANCE_ZERO: FinanceState = { debt: null, loans: [], imf: null, lastAccrual: 0 };

/** Persisted growth state — the ONLY path-dependent part of the world economy.
 *  Trend and cycle are closed-form in game time (sim/growth), so all that has
 *  to survive a reload is the damage the campaign itself has done. */
export interface GrowthState {
  /** Multiplier on the trend path: 1 = unharmed, floored by GROWTH.scarFloor. */
  scar: number;
  /** Last realised annual rate (trend + cycle - strain), for the HUD. */
  rate: number;
  /** gameHours of the last growth advance (daily granularity). */
  lastTick: number;
  /** Campaign year last reported to the player, and the GDP it closed on. */
  lastYear: number;
  lastYearGdp: number;
}

const GROWTH_ZERO: GrowthState = { scar: 1, rate: 0, lastTick: 0, lastYear: 0, lastYearGdp: 0 };

interface EconomyState {
  built: BuiltMap;
  builtAt: BuiltAtMap;
  projects: ConstructionProject[];
  ramping: RampEntry[];
  ledger: NationLedger | null;
  finance: FinanceState;
  growth: GrowthState;
  /** Derived each recompute: how the deficit/surplus is being financed. */
  financing: FinancingSummary | null;
  /** Recompute the player ledger (including built development) + push the rate. */
  recompute: () => void;
  /** Fund one tier of a slot in a province — starts a construction project. */
  develop: (provinceId: number, slotId: DevSlotId) => DevelopResult;
  /** Abandon a project underway: recover half the unbuilt share; the province
   *  resents the broken promise. */
  cancelProject: (provinceId: number, slotId: DevSlotId) => FinanceResult;
  /** The project underway for a slot in a province, if any. */
  projectFor: (provinceId: number, slotId: DevSlotId) => ConstructionProject | undefined;
  /** Current (base + built) levels for a province. */
  levels: (provinceId: number) => InfraLevels;
  /** Scheduler hook: construction + sovereign finance, in one call. */
  tickEconomy: (gameHours: number) => void;
  /** Deliver finished projects + advance effect ramps. */
  tickConstruction: (gameHours: number) => void;
  /** Accrue bond issuance, amortize loans, release IMF tranches, reprice. */
  tickFinance: (gameHours: number) => void;
  /** Advance the economy along its growth path; scar it while under strain. */
  tickGrowth: (gameHours: number) => void;
  /* -- sovereign finance actions -- */
  repayBonds: () => FinanceResult;
  takeImfProgram: () => FinanceResult;
  exitImfProgram: () => FinanceResult;
  listBilateralOffers: () => BilateralOffer[];
  takeBilateralLoan: (lender: string) => FinanceResult;
  repayLoan: (loanId: string) => FinanceResult;
  repudiateLoan: (loanId: string) => FinanceResult;
  /** GDD 14.2: self-sufficiency as a policy — no import shock reaches our
   *  factories, at a price in efficiency (config/industry autarkyPenalty).
   *  Takes effect at the next game-day's market (store/marketWatch). */
  autarky: boolean;
  setAutarky: (on: boolean) => void;
  reset: () => void;
}

/** The player's development index — for base-infra derivation.
 *
 *  This used to build the nation's whole ledger and read one field off it. The
 *  unrest scan calls it once per province, up to 800 provinces a game-day, so
 *  that was 800 national accounts a day to recover a number that is a function
 *  of the per-capita seed alone. When development starts tracking GROWN output
 *  rather than the seed, it changes here and stays this cheap. */
function playerDevelopment(): number {
  const pid = useSessionStore.getState().playerNation;
  return pid && getNationStat(pid) ? devIndex(perCapitaFor(pid)) : 0;
}

const RAMP_HOURS = DEV_TIME.rampDays * 24;

/** While ramps are active the ledger is refreshed once per game-day. */
let lastRampRecomputeDay = -1;
let lastBorrowNote = -1e9;

function notifyEcon(severity: Severity, headline: string, detail?: string) {
  useNotificationStore.getState().push({
    id: crypto.randomUUID(),
    gameDate: gameDate(useSimStore.getState().gameHours),
    category: 'ECONOMIC',
    severity,
    headline,
    detail,
  });
}

const nationName = (id: string) =>
  id === 'IMF' ? 'the International Monetary Fund' : (useWorldStore.getState().nations.get(id)?.name ?? id);

/** Trade multiplier from the diplomatic web: TRADE treaties boost tariff and
 *  transit revenue, sanctions and embargoes and severed ties and wars cut it,
 *  and each is weighted by HOW MUCH OF OUR TRADE ACTUALLY RUNS THROUGH THEM.
 *
 *  That weighting is GDD Ch.11's whole contribution here. It used to be the
 *  partner's GDP relative to ours, which said sanctioning a country we have
 *  never traded with costs exactly what losing our largest supplier costs.
 *  Measured for the United States, the old proxy made China 66.7% as important
 *  as the entire American economy and Canada 8.1%; the gravity model puts
 *  Canada at 30% of American trade and China at 5.7%. Those are different
 *  games. */
function tradeMultFor(actor: string, myGdp: number): number {
  if (myGdp <= 0) return 1;
  const d = useDiplomacyStore.getState();
  const view = tradeView();
  // The share of our commerce that runs through them — capped at 1 like the old
  // weight, though a share cannot exceed it anyway.
  const weight = (other: string) => Math.max(0, Math.min(1, tradeShare(actor, other, view)));

  let boost = 0;
  let cut = 0;
  for (const [pk, list] of Object.entries(d.treaties)) {
    if (!list.includes('TRADE')) continue;
    const [a, b] = pk.split('|');
    if (a !== actor && b !== actor) continue;
    boost += TRADE.treatyBoost * weight(a === actor ? b : a);
  }
  for (const [dk, list] of Object.entries(d.sanctions)) {
    const [from, to] = dk.split('>');
    if (to === actor) {
      const w = weight(from);
      for (const s of list) cut += (s === 'EMBARGO' ? TRADE.embargoHit : TRADE.sanctionsHit) * w;
    } else if (from === actor) {
      cut += TRADE.selfSanctionHit * weight(to) * list.length;
    }
  }
  for (const pk of Object.keys(d.severed)) {
    const [a, b] = pk.split('|');
    if (a !== actor && b !== actor) continue;
    cut += TRADE.severedHit * weight(a === actor ? b : a);
  }
  for (const pk of Object.keys(d.wars)) {
    const [a, b] = pk.split('|');
    if (a !== actor && b !== actor) continue;
    cut += TRADE.embargoHit * weight(a === actor ? b : a); // war ends trade outright
  }
  return 1 + Math.min(TRADE.treatyBoostCap, boost) - Math.min(TRADE.reductionCap, cut);
}

/** What the customs houses take in (GDD Ch.11). Levied on what still crosses
 *  the border AFTER the tariff has driven some of it away — which is why the
 *  revenue curve has a peak, and why setting every tariff to the maximum is the
 *  wrong answer. */
function tariffReceiptsFor(actor: string): number {
  const d = useDiplomacyStore.getState();
  const mine = Object.keys(d.tariffs).filter((k) => k.startsWith(`${actor}>`));
  if (mine.length === 0) return 0;
  const view = tradeView();
  const partners = new Map(tradeOf(actor, view).partners.map((p) => [p.id, p]));
  let total = 0;
  for (const key of mine) {
    const them = key.slice(actor.length + 1);
    const p = partners.get(them);
    if (!p) continue;
    // `p.imports` is already net of the tariff — the gravity model applied it
    // when the flow was allocated — so this is a levy on what actually arrives.
    total += tariffRevenue(d.tariffs[key], p.imports);
  }
  return total;
}

const ratingIdx = (r: CreditRating) => RATING_ORDER.indexOf(r);

/** How heavily the world's sanctions sit on `actor`: one unit for each GROWTH.sanctionUnit of its output behind them. */
let worldOutput = { rev: -1, v: 1 };
export function sanctionWeight(actor: string): number {
  const w = useWorldStore.getState();
  if (worldOutput.rev !== w.sovereigntyRev) worldOutput = { rev: w.sovereigntyRev, v: [...w.nations.keys()].reduce((n, id) => n + (getNationStat(id)?.gdp ?? 0), 0) || 1 };
  const unit = GROWTH.sanctionUnit * worldOutput.v;
  let n = 0;
  for (const [k, list] of Object.entries(useDiplomacyStore.getState().sanctions)) if (list.length > 0 && k.endsWith(`>${actor}`)) n += (getNationStat(k.split('>')[0])?.gdp ?? 0) / unit;
  return n;
}

export const useEconomyStore = create<EconomyState>()(
  persist(
    (set, get) => ({
      built: {},
      builtAt: {},
      projects: [],
      ramping: [],
      ledger: null,
      finance: FINANCE_ZERO,
      growth: GROWTH_ZERO,
      financing: null,

      levels: (provinceId) => {
        const p = getProvince(provinceId);
        if (!p) {
          return { infrastructure: 0, industry: 0, fortification: 0, port: 0, airfield: 0, special: 0 };
        }
        const lv = mergeLevels(baseInfra(p, playerDevelopment()), get().built[provinceId]);
        // GDD 18.3: what a strike has knocked out does nothing until repaired
        // — a grid down halts the factories, a port down stops the trade, a
        // line cut leaves the roads to nobody (WAR_MODEL slice 6).
        // ...and a port under blockade loses the share that is stopped (slice S6).
        if (anyBlockade()) lv.port *= 1 - blockadeCut(provinceId);
        if (anyKnockedOut()) {
          if (isKnockedOut(provinceId, 'POWER')) lv.industry = 0;
          if (isKnockedOut(provinceId, 'PORT')) lv.port = 0;
          if (isKnockedOut(provinceId, 'RAIL')) lv.infrastructure = 0;
        }
        // ...and what war has pillaged, or is being repaired, gives only part of its output (P-041).
        if (anyHurt()) {
          for (const k of Object.keys(SLOT_KIND) as (keyof typeof SLOT_KIND)[]) {
            const o = outputOf(provinceId, SLOT_KIND[k]);
            if (o < 1) lv[k] = Math.floor(lv[k] * o);
          }
        }
        return lv;
      },

      projectFor: (provinceId, slotId) =>
        get().projects.find((c) => c.provinceId === provinceId && c.slotId === slotId),

      recompute: () => {
        const pid = useSessionStore.getState().playerNation;
        const stat = pid ? getNationStat(pid) : undefined;
        if (!pid || !stat) {
          set({ ledger: null, financing: null });
          setNetPerHour(0);
          return;
        }
        const fin = get().finance;
        const now = useSimStore.getState().gameHours;
        const marketYears = yearsElapsed(now);
        const grown = growthMultiplier(pid, get().growth.scar);
        const market = commodityPosition(pid, stat.resourceTotals, stat.population * stat.gdpPerCapita * grown, marketYears);
        const imfActive = !!fin.imf?.active;
        // The Fund's conditionality is felt by the classes before the ledger
        // reads them (sim/pops); set it here, where the flag is decided.
        setAusterity(imfActive ? [pid] : []);
        const defaulted = fin.defaultUntil != null && now < fin.defaultUntil;

        // Live finance threaded into the ledger builder: real debt stock, loan
        // interest, IMF conditionality/anchor, default stigma, treaty trade.
        const mods: LedgerMods = {
          // What the armed forces actually cost — the Hardware Registry's
          // figure, not a flat share of GDP (sim/military).
          // ...plus what the player's own raised units cost to keep (it used to leave the treasury unseen, month by month)
          militarySpend: forcesOf(pid, marketYears, get().growth.scar).budget + raisedUpkeepPerYear(pid) + securityCostPerYear(pid),
          debt: fin.debt ?? undefined,
          extraInterest: fin.loans.length ? loanInterestPerYear(fin.loans) : undefined,
          socialMult: imfActive ? IMF.austerity.socialMult : undefined,
          adminMult: imfActive ? IMF.austerity.adminMult : undefined,
          ratingFloor: imfActive ? IMF.ratingFloor : undefined,
          // A default caps the rating; so does GDD 17's "credit collapse" — a
          // nuclear test the world has answered with an embargo.
          ratingCap: defaulted
            ? BILATERAL.repudiate.ratingCap
            : nuclearIsolated(pid)
              ? NUCLEAR.isolationRatingCap
              : undefined,
          // GDD 17: after a nuclear detonation, world trade falls 20–40% and
          // takes years to come back — ours with it.
          tradeMult: tradeMultFor(playerActor() ?? pid, stat.gdp) * (1 - worldTradeDrop(useSimStore.getState().gameHours)),
          tariffRevenue: tariffReceiptsFor(playerActor() ?? pid),
          strikeLoss: strikeLoss(popsFor(pid, useSimStore.getState().gameHours)),
          // The economy is dated: carried forward along its growth path from the
          // campaign start, less whatever the campaign has cost it, and swung by
          // what the world is paying this year for what we sell and burn.
          // ...and less whatever idle or starved factories do not make (GDD 14.1).
          // ...and less what the people in the player's raised units would have made at work (army needs people)
          gdpMult: grown * market.termsOfTrade * industryGdpMult(pid) * occupationMult(pid) * (1 - manpowerDrag(pid, stat.population)) * powerMult(pid),
        };

        // Base ledger (matches the pre-game dossier — approximated infra line).
        const base = computeLedger(
          {
            id: pid,
            population: stat.population,
            provinceCount: stat.provinceCount,
            // Royalties are levied on what the ground is worth TODAY.
            resourceOutput: pricedResourceOutput(stat.resourceTotals, marketYears, pid),
          },
          mods,
        );

        // Marginal effect of player-built development — iterate ONLY developed
        // provinces (cheap), summing extra output, trade and upkeep beyond base.
        let extraGdp = 0;
        let extraTrade = 0;
        let extraUpkeep = 0;
        let extraTaxBase = 0; // output a special economic zone's tax lift is levied on (E2)
        // a tier's return follows its price like a building's (E2): the shares in config/infrastructure are the reference economy's
        const sc = outputScale(perCapitaFor(pid));
        const dev = base.development;
        for (const [idStr, built] of Object.entries(get().built)) {
          const p = getProvince(Number(idStr));
          if (!p || controllerOf(p.id) !== pid) continue;
          const share = p.nationId === pid ? 1 : OCCUPIED.yield;
          const bl = baseInfra(p, dev);
          const cur = mergeLevels(bl, built);
          const eb = infraEffects(bl);
          const ec = infraEffects(cur);
          const g0 = provinceGdp(pid, p.data.population, p.data.economy.resourceOutput, grown);
          extraGdp += g0 * (ec.gdpMult - eb.gdpMult) * share * sc;
          extraTrade += g0 * (ec.tradeMult - eb.tradeMult) * TRADE.baseShare * share * sc;
          extraTaxBase += g0 * (ec.taxMult - eb.taxMult) * share * sc;
          extraUpkeep += upkeepCost(p, cur) - upkeepCost(p, bl);
        }

        // Roads and highways laid between our districts (slice 12b) lift both
        // ends' output and trade, ramping in as traffic finds them, and cost
        // upkeep like any other works. One that has been cut carries nothing.
        for (const [key, link] of [...Object.entries(useRoadStore.getState().links), ...Object.entries(useRoadStore.getState().canals)]) {
          if (link.nation !== pid) continue; // the AI's roads do not touch our books
          const [a, b] = key.split('|').map(Number);
          const pa = getProvince(a);
          const pb = getProvince(b);
          if (!pa || !pb || pa.nationId !== pid || pb.nationId !== pid || link.nation !== pid) continue;
          if (controllerOf(a) !== pid || controllerOf(b) !== pid) continue; // a road into lost ground earns nothing
          const def = LINKS[link.tier];
          extraUpkeep += link.cost * def.upkeep;
          if (isKnockedOut(a, 'RAIL') || isKnockedOut(b, 'RAIL')) continue;
          const ramp = Math.max(0, Math.min(1, (now - link.since) / (LINK_RULES.rampDays * 24)));
          const g = provinceGdp(pid, pa.data.population, pa.data.economy.resourceOutput, grown) + provinceGdp(pid, pb.data.population, pb.data.economy.resourceOutput, grown);
          extraGdp += g * def.gdp * ramp;
          extraTrade += g * def.trade * TRADE.baseShare * ramp;
        }

        // Buildings of config/buildings (P-040): their output, trade and upkeep, as published
        // by store/buildings (damage, power shortage and ramp already applied).
        const bld = effectsOf(pid);
        extraGdp += bld.gdp;
        extraTrade += bld.trade;
        extraUpkeep += bld.upkeep;

        // Freshly completed tiers haven't reached full effect yet: withhold the
        // un-ramped share of their output (upkeep is charged in full — the
        // crews are already hired).
        for (const r of get().ramping) {
          const p = getProvince(r.provinceId);
          if (!p || controllerOf(p.id) !== pid) continue;
          const frac = Math.max(0, Math.min(1, (now - r.completedAt) / RAMP_HOURS));
          if (frac >= 1) continue;
          const e = DEV_SLOTS[r.slotId].effect;
          const g0 = provinceGdp(pid, p.data.population, p.data.economy.resourceOutput, grown);
          const hold = (1 - frac) * (p.nationId === pid ? 1 : OCCUPIED.yield);
          extraGdp -= (e.gdpPerTier ?? 0) * g0 * hold * sc;
          extraTrade -= (e.tradePerTier ?? 0) * g0 * TRADE.baseShare * hold * sc;
          extraTaxBase -= (e.taxPerTier ?? 0) * g0 * hold * sc;
        }

        const effTaxRate = base.gdp > 0 ? base.revenue.tax / base.gdp : TAX.base;
        const ledger: NationLedger = {
          ...base,
          gdp: base.gdp + extraGdp,
          revenue: {
            ...base.revenue,
            tax: base.revenue.tax + effTaxRate * (extraGdp + extraTaxBase),
            trade: base.revenue.trade + extraTrade,
            total: base.revenue.total + effTaxRate * (extraGdp + extraTaxBase) + extraTrade,
          },
          spending: {
            ...base.spending,
            infrastructure: base.spending.infrastructure + extraUpkeep,
            total: base.spending.total + extraUpkeep,
          },
          balance: 0,
        };
        ledger.balance = ledger.revenue.total - ledger.spending.total;

        // The financing identity: who covers the gap decides what the treasury
        // actually feels. Surpluses accumulate; bond-financed deficits grow the
        // debt stock instead of draining cash; a locked-out state burns reserves.
        const loanService = principalDuePerYear(fin.loans, now);
        const need = -ledger.balance + loanService;
        const access = marketAccess(ledger.creditRating, ledger.debtToGdp, imfActive);
        const financing: FinancingSummary =
          need <= 0
            ? {
                mode: 'surplus',
                access,
                needPerYear: 0,
                bondIssuancePerYear: 0,
                loanServicePerYear: loanService,
                treasuryDriftPerYear: -need,
              }
            : access
              ? {
                  mode: 'bonds',
                  access,
                  needPerYear: need,
                  bondIssuancePerYear: need,
                  loanServicePerYear: loanService,
                  treasuryDriftPerYear: 0,
                }
              : {
                  mode: 'reserves',
                  access,
                  needPerYear: need,
                  bondIssuancePerYear: 0,
                  loanServicePerYear: loanService,
                  treasuryDriftPerYear: -need,
                };

        // Rating-change + crisis alarms (one-shot, driven by state deltas).
        let nextFin = fin;
        if (fin.lastRating && fin.lastRating !== ledger.creditRating) {
          const up = ratingIdx(ledger.creditRating) < ratingIdx(fin.lastRating);
          notifyEcon(
            up ? 'INFO' : 'HIGH',
            `Credit rating ${up ? 'upgraded' : 'downgraded'} — ${fin.lastRating} → ${ledger.creditRating}`,
            up
              ? 'Creditors approve of the fiscal trajectory. Borrowing gets cheaper.'
              : 'Markets are repricing sovereign risk. Debt service will cost more.',
          );
        }
        if (fin.lastRating !== ledger.creditRating) nextFin = { ...nextFin, lastRating: ledger.creditRating };
        if (financing.mode === 'reserves' && !fin.crisisNotified) {
          notifyEcon(
            'CRITICAL',
            'Locked out of bond markets',
            `No creditor will roll over our paper at ${ledger.creditRating}. The deficit now burns ${money(need)} of reserves a year — seek an IMF program or bilateral credit.`,
          );
          nextFin = { ...nextFin, crisisNotified: true };
        } else if (financing.mode !== 'reserves' && fin.crisisNotified) {
          nextFin = { ...nextFin, crisisNotified: false };
        }

        set(nextFin === fin ? { ledger, financing } : { ledger, financing, finance: nextFin });
        setNetPerHour(financing.treasuryDriftPerYear / YEAR_HOURS);
      },

      develop: (provinceId, slotId) => {
        const pid = useSessionStore.getState().playerNation;
        const p = getProvince(provinceId);
        if (!p) return { ok: false, reason: 'Unknown province' };
        if (!pid || controllerOf(provinceId) !== pid) return { ok: false, reason: 'We do not hold it' };
        if (get().projectFor(provinceId, slotId)) return { ok: false, reason: 'Already under construction' };

        const dev = playerDevelopment();
        const bl = baseInfra(p, dev);
        const built = get().built[provinceId] ?? {};
        const cur = mergeLevels(bl, built);
        const tier = cur[slotId];
        const block = buildBlock(p, slotId, tier);
        if (block) return { ok: false, reason: block };

        const cost = buildCost(p, slotId, tier);
        if (useSimStore.getState().treasury < cost) return { ok: false, reason: 'Insufficient treasury', cost };
        // materials (and whatever else the row asks of the depot) to build it: config/developments
        const bag = stockToBuild(SLOT_CODE[slotId], tier + 1);
        const lack = bagShort(pid, bag);
        if (lack) return { ok: false, reason: lack, cost };
        spendBag(pid, bag);

        const now = useSimStore.getState().gameHours;
        const days = buildTimeDays(p, slotId, tier);
        spendTreasury(cost);
        set((s) => ({
          projects: [
            ...s.projects,
            { provinceId, slotId, startedAt: now, completesAt: now + days * 24, cost },
          ],
        }));
        useNotificationStore.getState().push({
          id: crypto.randomUUID(),
          gameDate: gameDate(now),
          category: 'ECONOMIC',
          severity: 'INFO',
          headline: `${DEV_SLOTS[slotId].name} ${['I', 'II', 'III', 'IV', 'V'][Math.min(4, tier)]} under construction — ${p.name}`,
          detail: `Done in ${turnWord(days)} (${gameDate(now + days * 24)}). Its economic effect then phases in over ${turnWord(DEV_TIME.rampDays)}.`,
        });
        return { ok: true, cost };
      },

      cancelProject: (provinceId, slotId) => {
        const project = get().projectFor(provinceId, slotId);
        if (!project) return { ok: false, reason: 'No project underway' };
        const p = getProvince(provinceId);
        const now = useSimStore.getState().gameHours;
        const span = Math.max(1, project.completesAt - project.startedAt);
        const progress = Math.max(0, Math.min(1, (now - project.startedAt) / span));
        // Half of the unbuilt share is salvageable; sunk works are sunk.
        const refund = Math.round(project.cost * (1 - progress) * 0.5);
        if (refund > 0) spendTreasury(-refund);
        set((s) => ({ projects: s.projects.filter((c) => c !== project) }));
        usePoliticsStore.getState().addResentment(provinceId, POLITICS.unrest.cancelBacklash);
        notifyEcon(
          'MEDIUM',
          `Construction abandoned — ${DEV_SLOTS[slotId].name}, ${p?.name ?? 'province'}`,
          `${money(refund)} recovered from the ${Math.round(progress * 100)}%-built site. The province seethes at the broken promise.`,
        );
        return { ok: true };
      },

      tickEconomy: (gameHours) => {
        get().tickConstruction(gameHours);
        get().tickFinance(gameHours);
        get().tickGrowth(gameHours);
      },

      tickConstruction: (gameHours) => {
        const s = get();
        if (s.projects.length === 0 && s.ramping.length === 0) return;

        const done = s.projects.filter((c) => gameHours >= c.completesAt);
        const rampedOut = s.ramping.some((r) => gameHours >= r.completedAt + RAMP_HOURS);

        if (done.length || rampedOut) {
          const built = { ...s.built };
          const builtAt = { ...s.builtAt };
          for (const c of done) {
            const prev = built[c.provinceId] ?? {};
            built[c.provinceId] = { ...prev, [c.slotId]: (prev[c.slotId] ?? 0) + 1 };
            builtAt[c.provinceId] = { ...builtAt[c.provinceId], [c.slotId]: [...(builtAt[c.provinceId]?.[c.slotId] ?? []), c.completesAt] };
            const p = getProvince(c.provinceId);
            useNotificationStore.getState().push({
              id: crypto.randomUUID(),
              gameDate: gameDate(gameHours),
              category: 'ECONOMIC',
              severity: 'INFO',
              headline: `${DEV_SLOTS[c.slotId].name} completed — ${p?.name ?? 'province'}`,
              detail: 'The works are delivered. Output ramps up as the new capacity comes online.',
            });
          }
          set({
            built,
            builtAt,
            projects: done.length ? s.projects.filter((c) => gameHours < c.completesAt) : s.projects,
            ramping: [
              ...s.ramping.filter((r) => gameHours < r.completedAt + RAMP_HOURS),
              ...done.map((c) => ({ provinceId: c.provinceId, slotId: c.slotId, completedAt: c.completesAt })),
            ],
          });
          get().recompute();
          lastRampRecomputeDay = Math.floor(gameHours / 24);
          return;
        }

        // Ramps still filling: refresh the ledger once per game-day so the
        // balance creeps up as new capacity comes online.
        const day = Math.floor(gameHours / 24);
        if (s.ramping.length && day !== lastRampRecomputeDay) {
          lastRampRecomputeDay = day;
          get().recompute();
        }
      },

      /* -- Growth: the world economy moves ------------------------------ */
      // Trend and cycle are closed-form in game time, so a day of growth costs
      // one exponential — no per-nation loop. Only the SCAR is stateful: war,
      // sanctions and separatist control compound damage onto the trend path,
      // and calm compounds recovery back toward whole.
      tickGrowth: (gameHours) => {
        const pid = useSessionStore.getState().playerNation;
        if (!pid) return;
        const g = get().growth;
        const days = Math.floor((gameHours - g.lastTick) / 24);
        if (days < 1) return;

        const actor = playerActor() ?? pid;
        const d = useDiplomacyStore.getState();
        // A war the guns have stopped in (a ceasefire holds, talks are open) no longer drags the economy.
        // A war weighs by the enemy's size against ours, a sanction by the output behind it (play test B2: a war on Cuba cost the USA what a war on China would).
        const wars = Object.keys(d.wars).filter((k) => k.split('|').includes(actor) && (d.peace[k]?.stage ?? 'CONTACT') === 'CONTACT')
          .reduce((n, k) => { const [a, b] = k.split('|'); return n + warSize(actor, a === actor ? b : a); }, 0);
        const sanctions = sanctionWeight(actor);
        const world = useWorldStore.getState();
        const insurgencies = Object.keys(usePoliticsStore.getState().breakaways).filter(
          (id) => world.provinces.get(Number(id))?.nationId === pid,
        ).length;

        const drag = strainDrag({ wars, sanctions, insurgencies });
        const years = yearsElapsed(gameHours);
        // A war that ENDED badly leaves a mark the ongoing drag does not
        // capture — the diplomacy layer queues it, the scar is ours to apply.
        const defeat = d.takePeaceEffect(actor) ?? 1;
        // ...and so does a city lost to a warhead (GDD 17, nuclearStore).
        const struck = useNuclearStore.getState().takeScarHit(pid) ?? 1;
        set({
          growth: {
            ...g,
            scar: advanceScar(g.scar * defeat * struck, drag, days),
            rate: growthRate(pid, years) - drag,
            lastTick: gameHours,
          },
        });
        get().recompute();

        // Close the books once a game-year: the player is told what the economy
        // actually did, in the same wire-dispatch language as everything else.
        // Measured GDP against GDP over whatever interval actually elapsed, so
        // the figure is true however the model's year and the calendar differ.
        const gdp = get().ledger?.gdp ?? 0;
        const year = gameYear(gameHours);
        if (year > g.lastYear || g.lastYearGdp === 0) {
          if (year > g.lastYear && g.lastYearGdp > 0) {
            const realised = gdp / g.lastYearGdp - 1;
            if (realised >= 0.03) gainPrestige(PRESTIGE.gain.growth, `the economy grew ${(realised * 100).toFixed(1)}%`);
            const up = realised >= 0.005;
            const down = realised <= -0.005;
            useNotificationStore.getState().push({
              id: crypto.randomUUID(),
              gameDate: gameDate(gameHours),
              category: 'ECONOMIC',
              severity: down ? 'MEDIUM' : 'INFO',
              headline: down
                ? `Recession — the economy contracted ${pct(Math.abs(realised), 1)}`
                : up
                  ? `The year closes — the economy grew ${pct(realised, 1)}`
                  : 'The year closes — the economy held flat',
              detail: down
                ? 'Output fell over the year. Receipts follow output: expect the balance to tighten before it eases.'
                : 'Output over the past year, measured against the year before. Tax receipts move with it.',
            });
          }
          set({ growth: { ...get().growth, lastYear: year, lastYearGdp: gdp } });
        }
      },

      tickFinance: (gameHours) => {
        const s = get();
        const fin = s.finance;
        // Bootstrap (fresh campaign or migrated save): don't back-accrue history.
        if (fin.lastAccrual === 0 && gameHours > 720) {
          set({ finance: { ...fin, lastAccrual: gameHours } });
          return;
        }
        const dt = Math.min(gameHours - fin.lastAccrual, 720); // ≤ a month per step
        if (dt < 24) return; // daily granularity
        if (!s.ledger || !useSessionStore.getState().playerNation) {
          set({ finance: { ...fin, lastAccrual: gameHours } });
          return;
        }
        const pid = useSessionStore.getState().playerNation!;

        const next: FinanceState = { ...fin, lastAccrual: gameHours };
        let needRecompute = false;

        // 1) Loans amortize (after grace) — retirements earn goodwill.
        if (fin.loans.length) {
          const { loans, retired } = amortizeLoans(fin.loans, gameHours, dt);
          next.loans = loans;
          for (const l of retired) {
            notifyEcon(
              'INFO',
              `Sovereign loan repaid in full — ${nationName(l.lender)}`,
              `${money(l.principal)} amortized over ${l.termYears} years. The books are clean.`,
            );
            if (l.kind === 'bilateral') useDiplomacyStore.getState().applyDelta(l.lender, pid, BILATERAL.repaidOpinion);
          }
          if (retired.length) needRecompute = true;
        }

        // 2) IMF tranches release quarterly through the disbursement window.
        if (next.imf?.active) {
          const due = imfTranchesDue(next.imf, gameHours);
          if (due > next.imf.released) {
            const size = imfTrancheSize(next.imf);
            const count = due - next.imf.released;
            spendTreasury(-size * count);
            next.imf = { ...next.imf, released: due, disbursed: next.imf.disbursed + size * count };
            next.loans = next.loans.map((l) =>
              l.kind === 'imf' ? { ...l, outstanding: l.outstanding + size * count } : l,
            );
            notifyEcon(
              'INFO',
              `IMF tranche released — ${money(size * count)}`,
              `Review ${due} of ${IMF.tranches} cleared. Conditionality holds.`,
            );
            if (due >= IMF.tranches) {
              next.imf = { ...next.imf, active: false };
              notifyEcon(
                'INFO',
                'IMF program completed',
                'The final review is cleared. Austerity conditionality lifts; the Fund anchor is withdrawn.',
              );
            }
            needRecompute = true;
          }
        }

        // 3) Bond-financed deficits accrue onto the live debt stock.
        const financing = s.financing;
        if (financing?.mode === 'bonds' && financing.needPerYear > 0) {
          next.debt = (fin.debt ?? s.ledger.debt) + financing.needPerYear * (dt / YEAR_HOURS);
        }

        // 3b) Spending the treasury cannot cover (a purchase, a decision, a month's upkeep) is not free credit: while the markets lend,
        //     what is missing becomes debt at today's rate and the treasury is back at nothing. Shut out, the treasury burns instead (step 6).
        const cash = useSimStore.getState().treasury;
        if (cash < 0 && financing?.access && s.ledger) {
          next.debt = (next.debt ?? fin.debt ?? s.ledger.debt) + -cash;
          spendTreasury(cash);
          if (gameHours < lastBorrowNote) lastBorrowNote = -1e9; // a new campaign's clock started over
          if (-cash > 0.005 * s.ledger.gdp && gameHours - lastBorrowNote > 90 * 24) {
            lastBorrowNote = gameHours;
            notifyEcon('HIGH', `Borrowing ${money(-cash)} to cover spending`, `The treasury ran dry and the bond market covered it. Debt is now ${((next.debt / s.ledger.gdp) * 100).toFixed(0)}% of a year's output; interest will rise with it.`);
          }
          needRecompute = true;
        }

        // 4) Default stigma lapses.
        if (fin.defaultUntil != null && gameHours >= fin.defaultUntil) {
          next.defaultUntil = undefined;
          needRecompute = true;
          notifyEcon('INFO', 'Default stigma fades', 'Markets will look at our paper again.');
        }

        // 5) Monthly repricing (rating follows the drifting debt stock).
        if (Math.floor(gameHours / 720) !== Math.floor(fin.lastAccrual / 720)) needRecompute = true;

        // 6) No silent bankruptcy (owner, after an 8-year run in which an
        // untouched India ran its treasury to −$1.3 trillion with nothing
        // happening): a state whose reserves have been gone for a quarter, with
        // the bond market shut, is not left to bleed. The Fund steps in with its
        // programme and its conditions — the same one the player may sign early.
        const dry = useSimStore.getState().treasury <= 0;
        if (dry) next.brokeSince = fin.brokeSince ?? gameHours;
        else next.brokeSince = undefined;
        const fundSteps = dry && !next.imf?.active && next.brokeSince !== undefined && gameHours - next.brokeSince >= BROKE_DAYS * 24 && s.financing?.mode === 'reserves';

        set({ finance: next });
        if (fundSteps) {
          const r = get().takeImfProgram();
          if (r.ok) notifyEcon('CRITICAL', 'The Fund steps in', 'The treasury has been empty for a quarter and no market will lend. An IMF programme is imposed: welfare and administration are cut until the books balance.');
          else if (needRecompute) get().recompute();
        } else if (needRecompute) get().recompute();
      },

      /* ---- sovereign finance actions ---------------------------------- */

      repayBonds: () => {
        const s = get();
        if (!s.ledger) return { ok: false, reason: 'No ledger' };
        const debt = s.finance.debt ?? s.ledger.debt;
        if (debt <= 0) return { ok: false, reason: 'No debt outstanding' };
        const chunk = Math.round(debt * BOND.repayChunkFrac);
        if (useSimStore.getState().treasury < chunk) return { ok: false, reason: `Needs ${money(chunk)}` };
        spendTreasury(chunk);
        set({ finance: { ...s.finance, debt: debt - chunk } });
        get().recompute();
        notifyEcon(
          'INFO',
          `Bond buyback — ${money(chunk)} retired`,
          'A tender offer takes paper out of the market. Creditors take note.',
        );
        return { ok: true };
      },

      takeImfProgram: () => {
        const s = get();
        const pid = useSessionStore.getState().playerNation;
        if (!pid || !s.ledger) return { ok: false, reason: 'No ledger' };
        if (!isSovereign(pid)) return { ok: false, reason: 'Only sovereign states deal with the Fund' };
        if (s.finance.imf?.active) return { ok: false, reason: 'A program is already active' };
        if (!imfEligible(s.ledger, useSimStore.getState().treasury))
          return { ok: false, reason: 'Not in fiscal distress — the Fund lends to crises, not comfort' };

        const now = useSimStore.getState().gameHours;
        const total = IMF.quotaGdpFrac * s.ledger.gdp;
        const size = total / IMF.tranches;
        spendTreasury(-size); // first tranche on signature
        const imf: ImfProgram = { startedAt: now, total, disbursed: size, released: 1, active: true };
        const loan: Loan = {
          id: crypto.randomUUID(),
          lender: 'IMF',
          principal: total,
          outstanding: size,
          rate: IMF.rate,
          startedAt: now,
          termYears: IMF.termYears,
          graceYears: IMF.graceYears,
          kind: 'imf',
        };
        set({ finance: { ...s.finance, imf, loans: [...s.finance.loans, loan] } });

        // The world reads the signature: the Fund's shareholders warm; capitals
        // structurally hostile to Washington read it as capitulation.
        const d = useDiplomacyStore.getState();
        useWorldStore.getState().nations.forEach((_n, id) => {
          if (id === pid || !isSovereign(id)) return;
          if ((IMF.imfPowers as readonly string[]).includes(id)) d.applyDelta(id, pid, IMF.signOpinion.powers);
          else if (baselineOpinion(id, 'USA') <= IMF.signOpinion.antiWestThreshold)
            d.applyDelta(id, pid, IMF.signOpinion.antiWest);
        });

        get().recompute();
        notifyEcon(
          'HIGH',
          `IMF stabilisation program signed — ${money(total)}`,
          `${money(size)} disbursed now; ${IMF.tranches - 1} quarterly tranches follow at ${(IMF.rate * 100).toFixed(1)}%. Conditionality: welfare −${Math.round((1 - IMF.austerity.socialMult) * 100)}%, administration −${Math.round((1 - IMF.austerity.adminMult) * 100)}% — the street will feel it.`,
        );
        return { ok: true };
      },

      exitImfProgram: () => {
        const s = get();
        const pid = useSessionStore.getState().playerNation;
        const imf = s.finance.imf;
        if (!pid || !imf?.active) return { ok: false, reason: 'No active program' };

        const loans = s.finance.loans.map((l) =>
          l.kind === 'imf'
            ? { ...l, principal: Math.max(1, imf.disbursed), rate: IMF.earlyExit.penaltyRate }
            : l,
        );
        set({ finance: { ...s.finance, imf: { ...imf, active: false }, loans } });

        const d = useDiplomacyStore.getState();
        for (const power of IMF.imfPowers) {
          if (power !== pid && isSovereign(power)) d.applyDelta(power, pid, IMF.earlyExit.powersOpinion);
        }
        get().recompute();
        notifyEcon(
          'HIGH',
          'IMF program abandoned',
          `Undrawn tranches are cancelled and the ${money(imf.disbursed)} drawn reprices to ${(IMF.earlyExit.penaltyRate * 100).toFixed(0)}%. Austerity ends; Western capitals cool.`,
        );
        return { ok: true };
      },

      listBilateralOffers: () => {
        const s = get();
        const pid = useSessionStore.getState().playerNation;
        if (!pid || !s.ledger || !isSovereign(pid)) return [];
        const d = useDiplomacyStore.getState();
        const candidates: { id: string; gdp: number }[] = [];
        useWorldStore.getState().nations.forEach((_n, id) => {
          if (id === pid || !isSovereign(id)) return;
          candidates.push({ id, gdp: getNationStat(id)?.gdp ?? 0 });
        });
        const lenders = new Set(
          s.finance.loans.filter((l) => l.kind === 'bilateral' && l.outstanding > 0).map((l) => l.lender),
        );
        return bilateralOffers(s.ledger, candidates, (lender) => d.opinionOf(lender, pid), lenders);
      },

      takeBilateralLoan: (lender) => {
        const s = get();
        const pid = useSessionStore.getState().playerNation;
        if (!pid || !s.ledger) return { ok: false, reason: 'No ledger' };
        const offer = get()
          .listBilateralOffers()
          .find((o) => o.lender === lender);
        if (!offer) return { ok: false, reason: 'No credit line on offer from them' };

        const now = useSimStore.getState().gameHours;
        const loan: Loan = {
          id: crypto.randomUUID(),
          lender: offer.lender,
          principal: offer.amount,
          outstanding: offer.amount,
          rate: offer.rate,
          startedAt: now,
          termYears: offer.termYears,
          graceYears: offer.graceYears,
          kind: 'bilateral',
        };
        spendTreasury(-offer.amount); // disbursed up-front
        set({ finance: { ...s.finance, loans: [...s.finance.loans, loan] } });

        // Credit binds the pair — and the lender's sworn rivals notice.
        const d = useDiplomacyStore.getState();
        d.applyDelta(pid, lender, BILATERAL.acceptOpinion.borrowerToLender);
        d.applyDelta(lender, pid, BILATERAL.acceptOpinion.lenderToBorrower);
        useWorldStore.getState().nations.forEach((_n, id) => {
          if (id === pid || id === lender || !isSovereign(id)) return;
          if (baselineOpinion(id, lender) <= BILATERAL.acceptOpinion.rivalThreshold)
            d.applyDelta(id, pid, BILATERAL.acceptOpinion.rivals);
        });

        get().recompute();
        notifyEcon(
          'INFO',
          `Sovereign loan signed — ${money(offer.amount)} from ${nationName(lender)}`,
          `${(offer.rate * 100).toFixed(1)}% over ${offer.termYears} years (${offer.graceYears}y grace), disbursed in full. Their rivals take note of the alignment.`,
        );
        return { ok: true };
      },

      repayLoan: (loanId) => {
        const s = get();
        const pid = useSessionStore.getState().playerNation;
        const loan = s.finance.loans.find((l) => l.id === loanId);
        if (!pid || !loan) return { ok: false, reason: 'No such loan' };
        if (useSimStore.getState().treasury < loan.outstanding)
          return { ok: false, reason: `Needs ${money(loan.outstanding)}` };
        spendTreasury(loan.outstanding);
        set({ finance: { ...s.finance, loans: s.finance.loans.filter((l) => l.id !== loanId) } });
        if (loan.kind === 'bilateral')
          useDiplomacyStore.getState().applyDelta(loan.lender, pid, BILATERAL.repaidOpinion);
        get().recompute();
        notifyEcon(
          'INFO',
          `Loan settled early — ${nationName(loan.lender)}`,
          `${money(loan.outstanding)} wired. ${loan.kind === 'bilateral' ? 'A debt honoured is remembered.' : 'The Fund closes the file.'}`,
        );
        return { ok: true };
      },

      repudiateLoan: (loanId) => {
        const s = get();
        const pid = useSessionStore.getState().playerNation;
        const loan = s.finance.loans.find((l) => l.id === loanId);
        if (!pid || !loan) return { ok: false, reason: 'No such loan' };
        if (loan.kind !== 'bilateral') return { ok: false, reason: 'Nobody repudiates the Fund and keeps a financial system' };

        const now = useSimStore.getState().gameHours;
        set({
          finance: {
            ...s.finance,
            loans: s.finance.loans.filter((l) => l.id !== loanId),
            defaultUntil: now + BILATERAL.repudiate.ratingCapYears * YEAR_HOURS,
          },
        });
        losePrestige(PRESTIGE.loss.default, 'repudiated a loan');
        const d = useDiplomacyStore.getState();
        d.applyDelta(loan.lender, pid, BILATERAL.repudiate.lenderOpinion);
        d.addCasusBelli(loan.lender, pid, BILATERAL.repudiate.casusBelli, 'unpaidDebt');
        d.worldReaction(pid, BILATERAL.repudiate.worldOpinion);
        get().recompute();
        notifyEcon(
          'CRITICAL',
          `Debts to ${nationName(loan.lender)} repudiated — ${money(loan.outstanding)} written off`,
          `They now hold a casus belli against us. World opinion falls, and markets cap us at ${BILATERAL.repudiate.ratingCap} for ${BILATERAL.repudiate.ratingCapYears} years.`,
        );
        return { ok: true };
      },

      autarky: false,
      setAutarky: (on) => set({ autarky: on }),

      reset: () => {
        set({ built: {}, builtAt: {}, projects: [], ramping: [], ledger: null, finance: FINANCE_ZERO, growth: GROWTH_ZERO, financing: null, autarky: false });
        setNetPerHour(0);
      },
    }),
    {
      name: 'aetherion.economy.v1',
      storage: deferredStorage(), // written on the autosave (lib/deferredStorage)
      version: 5,
      migrate: (persisted, version) => {
        const p = (persisted ?? {}) as Record<string, unknown>;
        if (version < 2) return { ...p, projects: [], ramping: [], finance: FINANCE_ZERO };
        if (version < 3) return { ...p, finance: FINANCE_ZERO, growth: GROWTH_ZERO };
        if (version < 4) return { ...p, growth: GROWTH_ZERO };
        // v5: tiers built before the table of developments have no finishing time; they count as finished at the start
        if (version < 5) return { ...p, builtAt: {} };
        return p;
      },
      partialize: (s) => ({ built: s.built, builtAt: s.builtAt, projects: s.projects, ramping: s.ramping, finance: s.finance, growth: s.growth, autarky: s.autarky }),
    },
  ),
);

/* ---- diplomacy → economy bridge --------------------------------------------
 * Treaties, sanctions and wars change trade revenue, so a diplomatic mutation
 * that touches what the ledger READS reprices it: treaties, sanctions, severed
 * ties, tariffs, annexations (they move provinces), the trade pattern's
 * revision, and which wars exist. Not opinion, and not who has joined a war —
 * neither is in the ledger, and measured, a coalition of thirty joining one
 * war rebuilt it thirty times in a day (~500ms). Compared by reference: the
 * store replaces each record when it changes it.
 *
 * Deferred a microtask: this module sits in an import cycle with
 * diplomacyStore (via the engine → aiScheduler), so the binding isn't
 * initialized at eval time. */
let lastDiplomacyRev = -1;
let seen: unknown[] = [];
let seenWars = '';
queueMicrotask(() =>
  useDiplomacyStore.subscribe((s) => {
    if (s.rev === lastDiplomacyRev) return;
    lastDiplomacyRev = s.rev;
    const inputs = [s.treaties, s.sanctions, s.severed, s.tariffs, s.annexations, s.tradeRev];
    const wars = Object.keys(s.wars).join(',');
    if (wars === seenWars && inputs.every((v, i) => v === seen[i])) return;
    seen = inputs;
    seenWars = wars;
    const eco = useEconomyStore.getState();
    if (eco.ledger) eco.recompute();
  }),
);
