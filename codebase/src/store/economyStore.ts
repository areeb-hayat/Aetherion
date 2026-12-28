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
import { atHome, newLandLost } from '@/sim/homeChannel';
import { laidOn, pactsOf } from '@/sim/pairIndex';
import { afterWarPerYear } from '@/store/manpower';
import { guardBill } from '@/store/occupation';
import { settlingBill } from '@/store/assimilation';
import { securityCostPerYear } from '@/store/security';
import { agentBill } from '@/store/agentCost';
import { turnWord } from '@/lib/turnText';
import { PRESTIGE, losePrestige, gainPrestige } from '@/store/prestige';
import { isKnockedOut, anyKnockedOut, blockadeCut, anyBlockade } from '@/sim/damageChannel';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import type { InfraLevels, NationLedger, Loan, ImfProgram, FinancingSummary, Severity } from '@/types';
import { signOfSlot } from '@/config/signs';
import { DEV_SLOTS, DEV_TIME, type DevSlotId } from '@/config/infrastructure';
import { getProvince, useWorldStore } from '@/store/worldStore';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useDiplomacyStore, playerActor, warSize } from '@/store/diplomacyStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { tradeView } from '@/sim/tradeView';
import { tradeOf, tradeShare, tariffRevenue } from '@/sim/trade';
import { tradeKeptOf } from '@/sim/tradeChannel';
import { sanctionedSectors, weightOfSectors } from '@/store/tradeState';
import { popsFor } from '@/sim/popsView';
import { strikeLoss } from '@/sim/pops';
import { setAusterity } from '@/sim/regime';
import { nuclearIsolated, worldTradeDrop } from '@/sim/nuclearChannel';
import { useNuclearStore } from '@/store/nuclearStore';
import { NUCLEAR } from '@/config/nuclear';
import { growthMultiplier, populationNow } from '@/sim/nationLedger';
import { commodityPosition, pricedResourceOutput } from '@/sim/market';
import { industryGdpMult } from '@/sim/industry';
import { forcesOf } from '@/sim/military';
import { strainDrag, advanceScar, growthRate, yearsElapsed } from '@/sim/growth';
import { computeLedger, provinceGdp, perCapitaFor, type LedgerMods } from '@/sim/economy';
import { getNationStat } from '@/features/menu/nationStats';
import {
  baseInfra,
  mergeLevels,
  tierLift,   upkeepCost,
  buildCost,
  buildTimeDays,
  buildBlock,
} from '@/sim/infrastructure';
import { effectsOf, outputOf, anyHurt, work } from '@/sim/buildingChannel';
import { occupationMult } from '@/sim/occupationChannel';
import { controllerOf } from '@/store/unitStore';
import { raisedUpkeepPerYear, manpowerDrag } from '@/store/recruit';
import { OCCUPIED } from '@/config/hardWar';
import { powerMult } from '@/sim/powerChannel';
import { SLOT_KIND } from '@/config/buildings';
import { GROWTH, TAX, TRADE, YEAR_HOURS, RATING_ORDER, RATING_INTEREST, devIndex, type CreditRating } from '@/config/economy';
import { BOND, IMF, BILATERAL, UNPAID } from '@/config/finance';
import { LOAN } from '@/config/dealsDictionary';
import { warm } from '@/store/bonds';
import {
  marketAccess,
  loanInterestPerYear,
  principalDuePerYear,
  amortizeLoans,
  imfEligible,
  imfTranchesDue,
  imfTrancheSize,
} from '@/sim/finance';
import { baselineOpinion } from '@/sim/diplomacy';
import { isSovereign } from '@/sim/sovereignty';
import { POLITICS } from '@/config/autonomy';
import { setNetPerHour, spendTreasury } from '@/engine/engineSingleton';
import { gameDate, gameYear, money, pct } from '@/lib/format';
import { LINKS, LINK_RULES } from '@/config/roads';
import { roadWorth } from '@/sim/roads';
import { useRoadStore } from '@/store/roadStore';
import { SLOT_CODE } from '@/config/developments';
import { stockToBuild, outputScale } from '@/sim/developments';
import { priceEach, priceSays, startWork, stopWork } from '@/store/works';
import { jobKinds, officesSlow } from '@/sim/worksChannel';
import { WORKS_RULES } from '@/config/works';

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
  /** What we were last told, and the one that has stood since then. */
  toldRating?: CreditRating; newRating?: { is: CreditRating; since: number };
  /** Repudiation stigma: rating capped at CCC until this gameHour. */
  defaultUntil?: number;
  /** One-shot flag so the reserves-burning alarm fires once per crisis. */
  crisisNotified?: boolean;
  /** Bonds sold a turn, until this hour: an order of ours like any other. `opened`: the real yearly borrowing a campaign begins with has been signed. */
  order?: { perTurn: number; until: number };
  opened?: boolean;
  /** The turn we last sold an amount at once. */
  soldAt?: number;
  /** What we have stopped paying (config/finance UNPAID): the share of it that is not paid, and since when. */
  stopped?: Partial<Record<Unpaid, { share: number; since: number }>>;
}

export type Unpaid = 'pay' | 'welfare' | 'offices' | 'interest';
const TURN_H = 168;
const FINANCE_ZERO: FinanceState = { debt: null, loans: [], imf: null, lastAccrual: 0 };

/** Persisted growth state — the ONLY path-dependent part of the world economy.
 *  Trend and cycle are closed-form in game time (sim/growth), so all that has
 *  to survive a reload is the damage the campaign itself has done. */
export interface GrowthState {
  /** Multiplier on the trend path: 1 = unharmed, floored by GROWTH.scarFloor. */
  scar: number;
  /** Last realised annual rate (trend + cycle - strain), for the HUD. */
  rate: number;
  /** The rate as the country has lived it: its average over about a year. One bad week is not a bad year. */
  felt?: number;
  /** gameHours of the last growth advance (daily granularity). */
  lastTick: number;
  /** Campaign year last reported to the player, and the GDP it closed on. */
  lastYear: number;
  lastYearGdp: number;
}

/** What went into the last ledger, place by place, for whoever shows a province's own books (store/provinceBooks). */
export interface PlaceExtra { gdp: number; trade: number; taxBase: number; upkeep: number }
export interface BookParts { ledger: NationLedger; base: NationLedger; taxRate: number; places: Map<number, PlaceExtra> }
let bookParts: BookParts | null = null;
export const lastBooks = (): BookParts | null => bookParts;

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
  /** A site hit while it was being built: it is lost, and what was paid with it. */
  loseProject: (provinceId: number, slotId: DevSlotId) => boolean;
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
  /** Sell bonds: an amount at once, or so much a turn for a number of turns (0 ends the order). */
  sellBonds: (amount: number) => FinanceResult;
  orderBonds: (perTurn: number, turns: number) => FinanceResult;
  /** Stop paying something, a share of it, or pay it again (0). */
  stopPaying: (what: Unpaid, share: number) => void;
  takeImfProgram: () => FinanceResult;
  exitImfProgram: () => FinanceResult;
  /** Write a loan another country has agreed to (store/dealDesk) into the books, and take the money. */
  bookLoan: (loan: Loan) => void;
  /** Strike a loan out: forgiven, or broken off. */
  dropLoan: (loanId: string) => void;
  /** New terms, or a payment missed. */
  changeLoan: (loanId: string, to: Partial<Loan>) => void;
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

function notifyEcon(severity: Severity, headline: string, detail?: string) {
  useNotificationStore.getState().push({
    id: crypto.randomUUID(),
    gameDate: gameDate(useSimStore.getState().gameHours),
    category: 'ECONOMIC', kind: 'money',
    severity,
    headline,
    detail,
  });
}

const nationName = (id: string) =>
  id === 'IMF' ? 'the International Monetary Fund' : (useWorldStore.getState().nations.get(id)?.name ?? id);

/** What our trade income is multiplied by: trade agreements add to it, weighted by HOW MUCH OF OUR TRADE ACTUALLY RUNS THROUGH THEM (GDD Ch.11), and
 *  everything that stops goods (sanctions, wars, blockades, closed straits and borders, duties on what we sell) leaves only the share that still moves.
 *  That share is worked out for every nation the same way, once a turn (store/tradeTurn, slice S8). */
function tradeMultFor(actor: string, myGdp: number): number {
  if (myGdp <= 0) return 1;
  const view = tradeView();
  let boost = 0;
  for (const [other, list] of pactsOf(useDiplomacyStore.getState().treaties, actor)) {
    if (!list.includes('TRADE')) continue;
    boost += TRADE.treatyBoost * Math.max(0, Math.min(1, tradeShare(actor, other, view)));
  }
  return (1 + Math.min(TRADE.treatyBoostCap, boost)) * tradeKeptOf(actor);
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

/** Turns a new rating must stand before it is reported. */
const RATING_HOLDS = 4;
const ratingIdx = (r: CreditRating) => RATING_ORDER.indexOf(r);

/** What weighs on the economy: its wars, the sanctions against it, the provinces in revolt, together and one by one. */
export interface Strain { wars: number; sanctions: number; insurgencies: number; each: { says: string; weighs: Partial<Record<'wars' | 'sanctions' | 'insurgencies', number>> }[] }
export function strainOf(nation: string): Strain {
  const actor = nation === useSessionStore.getState().playerNation ? playerActor() ?? nation : nation, d = useDiplomacyStore.getState(), world = useWorldStore.getState(), each: Strain['each'] = [];
  // A war the guns have stopped in (a ceasefire holds, talks are open) no longer drags the economy.
  // A war weighs by the enemy's size against ours, a sanction by the output behind it (play test B2: a war on Cuba cost the USA what a war on China would).
  for (const k of Object.keys(d.wars)) if (k.split('|').includes(actor) && (d.peace[k]?.stage ?? 'CONTACT') === 'CONTACT') { const [a, b] = k.split('|'), them = a === actor ? b : a; each.push({ says: `The war with ${world.nations.get(them)?.name ?? them}`, weighs: { wars: warSize(actor, them) } }); }
  const sanctions = sanctionWeight(actor), insurgencies = Object.keys(usePoliticsStore.getState().breakaways).filter((id) => world.provinces.get(Number(id))?.nationId === nation).length;
  if (sanctions) each.push({ says: 'Sanctions against us', weighs: { sanctions } });
  if (insurgencies) each.push({ says: `${insurgencies} province${insurgencies > 1 ? 's' : ''} in revolt`, weighs: { insurgencies } });
  return { wars: each.reduce((n, x) => n + (x.weighs.wars ?? 0), 0), sanctions, insurgencies, each };
}

/** How heavily the world's sanctions sit on `actor`: one unit for each GROWTH.sanctionUnit of its output behind them. */
let worldOutput = { rev: -1, v: 1 };
export function sanctionWeight(actor: string): number {
  const w = useWorldStore.getState();
  if (worldOutput.rev !== w.sovereigntyRev) worldOutput = { rev: w.sovereigntyRev, v: [...w.nations.keys()].reduce((n, id) => n + (getNationStat(id)?.gdp ?? 0), 0) || 1 };
  const unit = GROWTH.sanctionUnit * worldOutput.v;
  let n = 0;
  for (const [from, list] of laidOn(useDiplomacyStore.getState().sanctions, actor)) {
    if (!list.length) continue;
    // sanctions aimed at some goods only weigh as much as those goods do
    n += ((getNationStat(from)?.gdp ?? 0) / unit) * (list.includes('EMBARGO') ? 1 : weightOfSectors(sanctionedSectors(from, actor)));
  }
  return n;
}

/** The interest of a year that is not being paid; it is added to what we owe. */
let owedInterest = 0;
/** Why nobody buys our bonds, or null. */
const bondBlock = (s: EconomyState): string | null => (!s.ledger ? 'Our books are not ready' : !marketAccess(s.ledger.creditRating, s.ledger.debtToGdp, !!s.finance.imf?.active) ? 'Nobody buys our bonds: they do not trust us to pay back' : null);

const slotJob = (pid: number, slot: DevSlotId) => `slot:${pid}:${slot}`;
jobKinds.slot = {
  until: (id) => { const [, pid, slot] = id.split(':'); return useEconomyStore.getState().projectFor(Number(pid), slot as DevSlotId)?.completesAt ?? null; },
  shift: (ids, h) => useEconomyStore.setState((s) => ({ projects: s.projects.map((c) => (ids.has(slotJob(c.provinceId, c.slotId)) ? { ...c, startedAt: c.startedAt + h, completesAt: c.completesAt + h } : c)) })),
  name: (id) => { const [, pid, slot] = id.split(':'); return `${DEV_SLOTS[slot as DevSlotId].name} in ${getProvince(Number(pid))?.name ?? ''}`; }, pid: (id) => Number(id.split(':')[1]),
};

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
        const had = get().finance; let fin = had;
        const unpaid = (k: Unpaid) => had.stopped?.[k]?.share ?? 0;
        const now = useSimStore.getState().gameHours;
        const marketYears = yearsElapsed(now);
        const grown = growthMultiplier(pid, get().growth.scar), people = populationNow(pid); // those who live here today, as every other country's books count them
        const market = commodityPosition(pid, stat.resourceTotals, people * stat.gdpPerCapita * grown, marketYears);
        const imfActive = !!fin.imf?.active;
        // The Fund's conditionality is felt by the classes before the ledger
        // reads them (sim/pops); set it here, where the flag is decided.
        setAusterity(imfActive || unpaid('welfare') > 0 ? [pid] : []);
        const defaulted = fin.defaultUntil != null && now < fin.defaultUntil;
        const hole = Math.max(0, -useSimStore.getState().treasury);
        const cut = (a: number | undefined, share: number) => (share > 0 ? (a ?? 1) * (1 - share) : a);
        officesSlow.of = (n) => (n === pid && unpaid('offices') > 0 ? UNPAID.offices.slower : 0);

        // Live finance threaded into the ledger builder: real debt stock, loan
        // interest, IMF conditionality/anchor, default stigma, treaty trade.
        const mods: LedgerMods = {
          // What the armed forces actually cost — the Hardware Registry's
          // figure, not a flat share of GDP (sim/military).
          // ...plus what the player's own raised units cost to keep (it used to leave the treasury unseen, month by month)
          militarySpend: (forcesOf(pid, marketYears, get().growth.scar).budget + raisedUpkeepPerYear(pid)) * (1 - UNPAID.pay.saves * unpaid('pay')) + securityCostPerYear(pid) + agentBill(pid) * 52 + guardBill(pid) + settlingBill(pid) + afterWarPerYear(pid),
          debt: fin.debt ?? undefined,
          // ...and a treasury below zero costs interest at today's rate
          extraInterest: fin.loans.length || hole ? loanInterestPerYear(fin.loans) + hole * RATING_INTEREST[fin.lastRating ?? 'B'] : undefined,
          socialMult: cut(imfActive ? IMF.austerity.socialMult : undefined, unpaid('welfare')),
          adminMult: cut(imfActive ? IMF.austerity.adminMult : undefined, UNPAID.offices.saves * unpaid('offices')),
          taxMult: unpaid('offices') > 0 ? 1 - UNPAID.offices.tax : undefined,
          ratingFloor: imfActive ? IMF.ratingFloor : undefined,
          // A default caps the rating; so does GDD 17's "credit collapse" — a
          // nuclear test the world has answered with an embargo.
          ratingCap: unpaid('interest') > 0
            ? UNPAID.interest.cap
            : defaulted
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
          gdpMult: grown * market.termsOfTrade * industryGdpMult(pid) * occupationMult(pid) * (1 - manpowerDrag(pid, stat.population)) * powerMult(pid) * atHome(pid).output * (1 - newLandLost(pid)),
        };

        // Base ledger (matches the pre-game dossier — approximated infra line).
        const base = computeLedger(
          {
            id: pid,
            population: people,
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
        const places = new Map<number, PlaceExtra>(), lifts = new Map<number, number>();
        const add = (at: number, gdp: number, trade: number, taxBase: number, upkeep: number) => { let v = places.get(at); if (!v) places.set(at, (v = { gdp: 0, trade: 0, taxBase: 0, upkeep: 0 })); v.gdp += gdp; v.trade += trade; v.taxBase += taxBase; v.upkeep += upkeep; extraGdp += gdp; extraTrade += trade; extraTaxBase += taxBase; extraUpkeep += upkeep; };
        // a tier's return follows its price like a building's (E2): the shares in config/infrastructure are the reference economy's
        const sc = outputScale(perCapitaFor(pid));
        const dev = base.development;
        for (const [idStr, built] of Object.entries(get().built)) {
          const p = getProvince(Number(idStr));
          if (!p || controllerOf(p.id) !== pid) continue;
          const share = p.nationId === pid ? 1 : OCCUPIED.yield;
          const bl = baseInfra(p, dev);
          const cur = mergeLevels(bl, built);
          const g0 = provinceGdp(pid, p.data.population, p.data.economy.resourceOutput, grown);
          const up = tierLift(p, bl, cur, g0 * sc); lifts.set(p.id, up.f);
          add(p.id, up.gdp * share, up.trade * TRADE.baseShare * share, up.tax * share, upkeepCost(p, cur) - upkeepCost(p, bl));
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
          add(a, 0, 0, 0, (link.cost * def.upkeep) / 2); add(b, 0, 0, 0, (link.cost * def.upkeep) / 2);
          if (isKnockedOut(a, 'RAIL') || isKnockedOut(b, 'RAIL')) continue;
          const ramp = Math.max(0, Math.min(1, (now - link.since) / (LINK_RULES.rampDays * 24)));
          for (const q of [pa, pb]) { const g = roadWorth(provinceGdp(pid, q.data.population, q.data.economy.resourceOutput, grown), link.tier, link.cost); add(q.id, g * def.gdp * ramp, g * def.trade * TRADE.baseShare * ramp, 0, 0); }
        }

        // Buildings of config/buildings (P-040): their output, trade and upkeep, as published
        // by store/buildings (damage, power shortage and ramp already applied).
        const bld = effectsOf(pid);
        extraGdp += bld.gdp + bld.known;
        extraTrade += bld.trade + bld.visitors * tradeKeptOf(pid);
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
          const hold = (1 - frac) * (p.nationId === pid ? 1 : OCCUPIED.yield) * (lifts.get(p.id) ?? 1);
          add(p.id, -(e.gdpPerTier ?? 0) * g0 * hold * sc, -(e.tradePerTier ?? 0) * g0 * TRADE.baseShare * hold * sc, -(e.taxPerTier ?? 0) * g0 * hold * sc, 0);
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
            debtInterest: base.spending.debtInterest * work.interest(pid), // a central bank (config/buildingWork)
            total: base.spending.total + extraUpkeep - base.spending.debtInterest * (1 - work.interest(pid)),
          },
          balance: 0,
        };
        if (unpaid('interest') > 0) { owedInterest = ledger.spending.debtInterest; ledger.spending = { ...ledger.spending, debtInterest: 0, total: ledger.spending.total - owedInterest }; } else owedInterest = 0;
        ledger.balance = ledger.revenue.total - ledger.spending.total;
        bookParts = { ledger, base, taxRate: effTaxRate, places };

        // What the treasury feels: the balance, what falls due on loans, and the bonds we have ordered sold. Nothing is borrowed that we did not order:
        // a gap that no order covers comes out of the treasury, below zero if it must (docs/SPEC_CLEAR_PLAY.md 5b).
        const loanService = unpaid('interest') > 0 ? 0 : principalDuePerYear(fin.loans, now);
        const need = -ledger.balance + loanService, half = unpaid('welfare');
        const due = {
          pay: (forcesOf(pid, marketYears, get().growth.scar).budget + raisedUpkeepPerYear(pid)) * UNPAID.pay.saves,
          welfare: half >= 1 ? computeLedger({ id: pid, population: people, provinceCount: stat.provinceCount, resourceOutput: pricedResourceOutput(stat.resourceTotals, marketYears, pid) }, { ...mods, socialMult: imfActive ? IMF.austerity.socialMult : undefined }).spending.social : ledger.spending.social / (1 - half),
          offices: (ledger.spending.admin / (1 - UNPAID.offices.saves * unpaid('offices'))) * UNPAID.offices.saves,
          interest: owedInterest || ledger.spending.debtInterest,
        };
        const access = marketAccess(ledger.creditRating, ledger.debtToGdp, imfActive);
        // many countries live on borrowing every year: a campaign opens with that borrowing signed, as an order we may change or stop
        if (!fin.opened) fin = { ...fin, opened: true, debt: fin.debt ?? ledger.debt, ...(need > 0 && access && !fin.order ? { order: { perTurn: (need * TURN_H) / YEAR_HOURS, until: now + BOND.turns * TURN_H } } : {}) };
        const bonds = fin.order && access && now < fin.order.until ? (fin.order.perTurn * YEAR_HOURS) / TURN_H : 0;
        const financing: FinancingSummary = {
          due,          mode: need <= 0 ? 'surplus' : bonds > 0 ? 'bonds' : 'reserves', access, needPerYear: Math.max(0, need), bondIssuancePerYear: bonds, loanServicePerYear: loanService, treasuryDriftPerYear: bonds - need,
        };

        // Rating-change + crisis alarms (one-shot, driven by state deltas).
        let nextFin = fin;
        const told = fin.toldRating ?? fin.lastRating ?? ledger.creditRating, held = told === ledger.creditRating ? undefined : fin.newRating?.is === ledger.creditRating ? fin.newRating : { is: ledger.creditRating, since: now };
        if (fin.toldRating !== told || fin.newRating !== held) nextFin = { ...nextFin, toldRating: told, newRating: held };
        // only a rating that has held for some turns is news: it can swing for a week and be back
        if (held && now - held.since >= RATING_HOLDS * 168) {
          const up = ratingIdx(ledger.creditRating) < ratingIdx(told);
          nextFin = { ...nextFin, toldRating: ledger.creditRating, newRating: undefined };
          notifyEcon(
            up ? 'INFO' : 'HIGH',
            `Lenders trust us ${up ? 'more' : 'less'}: ${told} becomes ${ledger.creditRating}`,
            up
              ? 'Our books look better. Borrowing gets cheaper.'
              : 'Our books look worse. Every new loan costs more.',
          );
        }
        if (fin.lastRating !== ledger.creditRating) nextFin = { ...nextFin, lastRating: ledger.creditRating };
        if (need > 0 && !access && !fin.crisisNotified) {
          notifyEcon(
            'CRITICAL',
            'Nobody will lend to us',
            `Our bonds find no buyers. The gap eats ${money((need * TURN_H) / YEAR_HOURS)} a turn. Raise taxes, cut costs, or ask the world fund or a friend for a loan.`,
          );
          nextFin = { ...nextFin, crisisNotified: true };
        } else if ((need <= 0 || access) && fin.crisisNotified) {
          nextFin = { ...nextFin, crisisNotified: false };
        }

        set(nextFin === had ? { ledger, financing } : { ledger, financing, finance: nextFin });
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

        const cost = buildCost(p, slotId, tier), days = buildTimeDays(p, slotId, tier);
        // materials (and whatever else the row asks of the depot) to build it: config/developments
        const bag = stockToBuild(SLOT_CODE[slotId], tier + 1);
        const went = startWork({ id: slotJob(provinceId, slotId), kind: 'slot', nation: pid, cost, bag, days });
        if (!went.ok) return { ok: false, reason: went.reason, cost };

        const now = useSimStore.getState().gameHours;
        set((s) => ({
          projects: [
            ...s.projects,
            { provinceId, slotId, startedAt: now, completesAt: now + days * 24, cost },
          ],
        }));
        useNotificationStore.getState().push({
          id: crypto.randomUUID(),
          gameDate: gameDate(now),
          category: 'ECONOMIC', kind: 'said',
          severity: 'INFO',
          headline: `Works begin in ${p.name}: ${DEV_SLOTS[slotId].name.toLowerCase()}, step ${tier + 1}`,
          detail: `${priceSays(priceEach(cost, bag, days))} It pays in full ${turnWord(DEV_TIME.rampDays)} later.`,
        });
        return { ok: true, cost };
      },

      loseProject: (provinceId, slotId) => {
        const project = get().projectFor(provinceId, slotId);
        if (!project) return false;
        stopWork(slotJob(provinceId, slotId), 0);
        set((s) => ({ projects: s.projects.filter((c) => c !== project) }));
        return true;
      },

      cancelProject: (provinceId, slotId) => {
        const project = get().projectFor(provinceId, slotId);
        if (!project) return { ok: false, reason: 'Nothing is being built' };
        const p = getProvince(provinceId);
        const now = useSimStore.getState().gameHours;
        const span = Math.max(1, project.completesAt - project.startedAt);
        const progress = Math.max(0, Math.min(1, (now - project.startedAt) / span));
        const refund = stopWork(slotJob(provinceId, slotId), WORKS_RULES.back);
        set((s) => ({ projects: s.projects.filter((c) => c !== project) }));
        usePoliticsStore.getState().addResentment(provinceId, POLITICS.unrest.cancelBacklash);
        notifyEcon(
          'MEDIUM',
          `Works stopped in ${p?.name ?? 'a province'}: ${DEV_SLOTS[slotId].name.toLowerCase()}`,
          `${money(refund)} comes back; ${Math.round(progress * 100)}% was built. The province is angry at the broken promise.`,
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
              category: 'ECONOMIC', kind: 'works',
              severity: 'INFO',
              headline: `Works finished in ${p?.name ?? 'a province'}: ${DEV_SLOTS[c.slotId].name.toLowerCase()}`,
              detail: 'It starts small and pays more each turn.', sign: signOfSlot(c.slotId),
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
        const strain = strainOf(pid);
        const drag = strainDrag(strain);
        const years = yearsElapsed(gameHours);
        // A war that ENDED badly leaves a mark the ongoing drag does not
        // capture — the diplomacy layer queues it, the scar is ours to apply.
        const defeat = d.takePeaceEffect(actor) ?? 1;
        const rate = growthRate(pid, years) - drag, felt = g.felt ?? growthRate(pid, years);
        // ...and so does a city lost to a warhead (GDD 17, nuclearStore).
        const struck = useNuclearStore.getState().takeScarHit(pid) ?? 1;
        set({
          growth: {
            ...g,
            scar: advanceScar(g.scar * defeat * struck, drag, days),
            rate,
            felt: felt + (rate - felt) * Math.min(1, (days * 24) / YEAR_HOURS),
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
              category: 'ECONOMIC', kind: 'money',
              severity: down ? 'MEDIUM' : 'INFO',
              headline: down
                ? `A bad year: we made ${pct(Math.abs(realised), 1)} less`
                : up
                  ? `The year ends: we made ${pct(realised, 1)} more`
                  : 'The year ends: we made as much as last year',
              detail: down
                ? 'Taxes follow what we make, so money will be tighter for a while.'
                : 'Taxes follow what we make.',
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
              `Loan from ${nationName(l.lender)} paid back`,
              `${money(l.principal)} over ${l.termYears} years. We owe them nothing.`,
            );
            if (l.kind === 'bilateral') warm(l.lender, pid, LOAN.repaid);
          }
          if (retired.length) needRecompute = true;
        }

        // 2) IMF tranches release quarterly through the disbursement window.
        if (next.imf?.active) {
          const due = imfTranchesDue(next.imf, gameHours);
          if (due > next.imf.released) {
            const size = imfTrancheSize(next.imf);
            const count = due - next.imf.released;
            spendTreasury(-size * count, 'loans');
            next.imf = { ...next.imf, released: due, disbursed: next.imf.disbursed + size * count };
            next.loans = next.loans.map((l) =>
              l.kind === 'imf' ? { ...l, outstanding: l.outstanding + size * count } : l,
            );
            notifyEcon(
              'INFO',
              `The world fund pays out ${money(size * count)}`,
              `Part ${due} of ${IMF.tranches}. We must keep our spending down.`,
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

        // 3) What we ordered sold is owed from now on; so is the interest we do not pay.
        const sold = (s.financing?.bondIssuancePerYear ?? 0) * (dt / YEAR_HOURS), grows = sold + (fin.stopped?.interest ? owedInterest * (dt / YEAR_HOURS) : 0);
        if (grows > 0) next.debt = (fin.debt ?? s.ledger.debt) + grows;
        if (fin.order && gameHours >= fin.order.until) {
          next.order = undefined;
          needRecompute = true;
          notifyEcon('HIGH', 'Our bond order has run out', `It brought ${money(fin.order.perTurn)} a turn. Sign a new one under Get money, or do without.`);
        }
        const late = fin.stopped?.interest;
        if (late && !fin.defaultUntil && gameHours - late.since >= UNPAID.interest.defaultAfter * TURN_H) {
          next.defaultUntil = gameHours + BILATERAL.repudiate.ratingCapYears * YEAR_HOURS;
          needRecompute = true;
          losePrestige(PRESTIGE.loss.default, 'stopped paying our debts');
          useDiplomacyStore.getState().worldReaction(pid, BILATERAL.repudiate.worldOpinion);
          notifyEcon('CRITICAL', 'We are in default', `We have paid no interest for ${UNPAID.interest.defaultAfter} turns. The world likes us less, and for ${BILATERAL.repudiate.ratingCapYears} years nobody trusts us beyond ${BILATERAL.repudiate.ratingCap}.`);
        }

        // 4) Default stigma lapses.
        if (fin.defaultUntil != null && gameHours >= fin.defaultUntil) {
          next.defaultUntil = undefined;
          needRecompute = true;
          notifyEcon('INFO', 'Default stigma fades', 'Markets will look at our paper again.');
        }

        // 5) Monthly repricing (rating follows the drifting debt stock).
        if (Math.floor(gameHours / 720) !== Math.floor(fin.lastAccrual / 720)) needRecompute = true;

        set({ finance: next });
        if (needRecompute) get().recompute();
      },

      /* ---- sovereign finance actions ---------------------------------- */

      repayBonds: () => {
        const s = get();
        if (!s.ledger) return { ok: false, reason: 'Our books are not ready' };
        const debt = s.finance.debt ?? s.ledger.debt;
        if (debt <= 0) return { ok: false, reason: 'No debt outstanding' };
        const chunk = Math.round(debt * BOND.repayChunkFrac);
        if (useSimStore.getState().treasury < chunk) return { ok: false, reason: `Needs ${money(chunk)}` };
        spendTreasury(chunk, 'loans');
        set({ finance: { ...s.finance, debt: debt - chunk } });
        get().recompute();
        notifyEcon(
          'INFO',
          `We bought back ${money(chunk)} of our debt`,
          'We owe less, and lenders notice.',
        );
        return { ok: true };
      },

      sellBonds: (amount) => {
        const s = get(), why = bondBlock(s);
        if (why || !s.ledger) return { ok: false, reason: why ?? 'Our books are not ready' };
        const most = BOND.mostAtOnce * s.ledger.gdp;
        if (!(amount > 0)) return { ok: false, reason: 'Pick an amount' };
        if (amount > most * 1.0001) return { ok: false, reason: `Buyers take ${money(most)} at once at the most` };
        const now = useSimStore.getState().gameHours, week = Math.floor(now / TURN_H);
        if (s.finance.soldAt === week) return { ok: false, reason: 'We sold bonds this turn already: again next turn' };
        spendTreasury(-amount, 'loans');
        set({ finance: { ...s.finance, soldAt: week, debt: (s.finance.debt ?? s.ledger.debt) + amount } });
        get().recompute();
        return { ok: true };
      },
      orderBonds: (perTurn, turns) => {
        const s = get();
        if (perTurn <= 0 || turns <= 0) { set({ finance: { ...s.finance, order: undefined } }); get().recompute(); return { ok: true }; }
        const why = bondBlock(s);
        if (why || !s.ledger) return { ok: false, reason: why ?? 'Our books are not ready' };
        const most = Math.max(BOND.mostPerTurn * s.ledger.gdp, s.finance.order?.perTurn ?? 0);
        if (perTurn > most * 1.0001) return { ok: false, reason: `Buyers take ${money(most)} a turn at the most` };
        set({ finance: { ...s.finance, order: { perTurn, until: useSimStore.getState().gameHours + Math.min(BOND.longest, Math.round(turns)) * TURN_H } } });
        get().recompute();
        return { ok: true };
      },
      stopPaying: (what, share) => {
        const f = get().finance, stopped = { ...f.stopped };
        if (share > 0) stopped[what] = { share: Math.min(1, share), since: stopped[what]?.since ?? useSimStore.getState().gameHours }; else delete stopped[what];
        set({ finance: { ...f, stopped } });
        get().recompute();
      },

      takeImfProgram: () => {
        const s = get();
        const pid = useSessionStore.getState().playerNation;
        if (!pid || !s.ledger) return { ok: false, reason: 'Our books are not ready' };
        if (!isSovereign(pid)) return { ok: false, reason: 'Only free countries can ask the world fund' };
        if (s.finance.imf?.active) return { ok: false, reason: 'We have such a loan already' };
        if (!imfEligible(s.ledger, useSimStore.getState().treasury))
          return { ok: false, reason: 'We are not in trouble: the fund lends only to countries that are' };

        const now = useSimStore.getState().gameHours;
        const total = IMF.quotaGdpFrac * s.ledger.gdp;
        const size = total / IMF.tranches;
        spendTreasury(-size, 'loans'); // first tranche on signature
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
          `The world fund lends us ${money(total)}`,
          `${money(size)} now and ${IMF.tranches - 1} more parts, one each quarter, at ${(IMF.rate * 100).toFixed(1)}% a year. We must cut welfare by ${Math.round((1 - IMF.austerity.socialMult) * 100)}% and offices by ${Math.round((1 - IMF.austerity.adminMult) * 100)}%, and people will feel it.`,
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

      bookLoan: (loan) => {
        spendTreasury(-loan.principal, 'loans');
        set((s) => ({ finance: { ...s.finance, loans: [...s.finance.loans, loan] } }));
        get().recompute();
      },
      dropLoan: (loanId) => {
        set((s) => ({ finance: { ...s.finance, loans: s.finance.loans.filter((l) => l.id !== loanId) } }));
        get().recompute();
      },
      changeLoan: (loanId, to) => {
        set((s) => ({ finance: { ...s.finance, loans: s.finance.loans.map((l) => (l.id === loanId ? { ...l, ...to } : l)) } }));
        get().recompute();
      },

      repayLoan: (loanId) => {
        const s = get();
        const pid = useSessionStore.getState().playerNation;
        const loan = s.finance.loans.find((l) => l.id === loanId);
        if (!pid || !loan) return { ok: false, reason: 'No such loan' };
        // paid back almost at once, a loan costs a fee and earns little thanks: borrowing for its own sake buys nothing
        const ran = Math.min(1, (useSimStore.getState().gameHours - loan.startedAt) / (loan.termYears * YEAR_HOURS));
        const fee = loan.kind === 'bilateral' && useSimStore.getState().gameHours - loan.startedAt < LOAN.early.under * 168 ? LOAN.early.fee * loan.principal : 0;
        if (useSimStore.getState().treasury < loan.outstanding + fee)
          return { ok: false, reason: `Needs ${money(loan.outstanding + fee)}` };
        spendTreasury(loan.outstanding + fee, 'loans');
        set({ finance: { ...s.finance, loans: s.finance.loans.filter((l) => l.id !== loanId) } });
        if (loan.kind === 'bilateral') warm(loan.lender, pid, LOAN.repaid * ran);
        get().recompute();
        notifyEcon(
          'INFO',
          `Loan from ${nationName(loan.lender)} paid back early`,
          `${money(loan.outstanding)} paid${fee ? `, and ${money(fee)} for paying it off early` : ''}. ${loan.kind === 'bilateral' ? 'A debt honoured is remembered.' : 'The world fund is satisfied.'}`,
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
          `We refuse to pay ${nationName(loan.lender)} back: ${money(loan.outstanding)} struck off`,
          `They have a reason for war against us. The world likes us less, and for ${BILATERAL.repudiate.ratingCapYears} years nobody trusts us beyond ${BILATERAL.repudiate.ratingCap}.`,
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
