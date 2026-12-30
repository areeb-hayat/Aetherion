/**
 * ============================================================================
 *  AETHERION — REGIME STORE  (who is in charge, and how long they last)
 * ============================================================================
 *  Sparse, like every other ledger in this game: a nation appears here only
 *  once something has HAPPENED to its government. Everything else — when a
 *  country next votes, how legitimate its government is today — is derived on
 *  demand from `sim/regime` and the world as it stands.
 *
 *    regimes    nation → the government that came in, when, and by what route
 *    plots      nation → gameHours the barracks started talking (GDD 21.1)
 *    loyalty    nation → loyalty BOUGHT and not yet spent; decays
 *    purged     nation → unrest a purge is still costing, and until when
 *    history    the campaign's record of every change, newest first
 *
 *  `tickRegimes` is the scheduler hook, on a monthly cadence off the CAMPAIGN
 *  clock — a reloaded save is due for its next pass at the same moment it was
 *  before, and a replayed campaign changes the same governments on the same
 *  days.
 */
import { peoples } from '@/sim/peoples';
import { whole, type Bits } from '@/sim/bits';
import { coupDue, coupHook } from '@/store/moveState';
import { PRESTIGE, losePrestige } from '@/store/prestige';
import { turnWord } from '@/lib/turnText';
import { useEmblemStore } from '@/store/emblemStore';
import { usePeopleStore } from '@/store/peopleStore';
import '@/store/fear';
import { useOverseasStore } from '@/store/overseas';
import { useRefugeeStore } from '@/store/refugees';
import { onRegimeChange, useTransition } from '@/store/transition';
import { useSecurity } from '@/store/security';
import { useObjectives } from '@/store/objectives';
import { prideOf } from '@/sim/moods';
import { useDilemmas } from '@/store/dilemmas';
import { expireShadow, aiShadowMonth } from '@/store/shadow';
import { resolveCoup, onCoupWon, onCoupFailed } from '@/store/coups';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { REGIME } from '@/config/regime';
import { YEAR_HOURS, devIndex } from '@/config/economy';
import {
  type RegimeFacts,
  coupPressure,
  electionResult,
  holdsElections,
  familyOf,
  legitimacyOf,
  loyaltyOf,
  plotting,
  setLegitimacyCache,
  setPurgeUnrest,
  successorOf,
  termYears,
} from '@/sim/regime';
import { perCapitaFor, governmentFor, setGovernmentOverride } from '@/sim/economy';
import { useMemoryStore } from '@/store/memoryStore';
import { growthRate, yearsElapsed } from '@/sim/growth';
import { boostRate } from '@/store/boosts';
import { useWorldStore } from '@/store/worldStore';
import { useSessionStore } from '@/store/sessionStore';
import { changeOfGovernment } from '@/store/reign';
import { useSimStore } from '@/store/simStore';
import { spendTreasury } from '@/engine/engineSingleton';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useEconomyStore, sanctionWeight } from '@/store/economyStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { popsFor } from '@/sim/popsView';
import { covertEffectsOf, sponsorOf } from '@/sim/covert';
import { siegeLegitimacy } from '@/sim/siegeChannel';
import { plotWatch } from '@/sim/intelligence';
import { useCovertStore } from '@/store/covertStore';
import { COVERT_RULES } from '@/config/covert';
import { officerMilitancy, cloutMilitancy } from '@/sim/pops';
import { usePolicyStore } from '@/store/policyStore';
import { policyEffects } from '@/sim/policy';
import { homePolitics } from '@/sim/homeChannel';
import { effectsOf } from '@/sim/buildingChannel';
import { reviewPolicy } from '@/sim/policyAI';
import { platformShift, forecast } from '@/sim/election';
import { liveFoodShock, liveGoodsShock } from '@/sim/trade';
import { DIALS } from '@/config/policy';
import { POP_LABEL } from '@/config/pops';
import { useNotificationStore } from '@/store/notificationStore';
import { nationLedger } from '@/sim/nationLedger';
import { useMarket } from '@/store/stockTrade';
import { gameDate, money } from '@/lib/format';
import { statecraft } from '@/sim/statecraftChannel';
import type { EventCategory, Severity } from '@/types';

const C = REGIME.coup;
const E = REGIME.election;

export type CameBy = 'election' | 'struggle' | 'coup' | 'consolidation';

export interface Regime {
  government: string;
  /** gameHours this government took power. */
  since: number;
  came: CameBy;
  /** gameHours this KIND of government began, where that was earlier: another leader of the same junta is still the same junta. */
  kindSince?: number;
}

/** A government put in by a treaty or a demand (S7). It takes office at once, with a new person at its head. */
export function imposeGovernment(id: string, to: string, at: number, why: string): void {
  const from = governmentFor(id);
  usePeopleStore.getState().vacate(id, 'head', 'dismissed', at, why);
  if (from === to) return;
  useRegimeStore.setState((s) => ({ regimes: { ...s.regimes, [id]: { government: to, since: at, came: 'consolidation' } }, history: [{ id, at, date: gameDate(at), from, to, came: 'consolidation' as const, why }, ...s.history].slice(0, 40), rev: s.rev + 1 }));
  useRegimeStore.getState().syncOverrides();
  onRegimeChange(id, from, to, 'consolidation', at);
  useDiplomacyStore.getState().regimeAmnesty(id, E.grudgeRelief);
  if (id === playerActor()) useEconomyStore.getState().recompute();
}

/** Where nobody votes, the inner circle has put somebody else in our place (store/home). The kind of government stays; the person, the ministers and some laws go. */
export function fallAtTop(id: string, at: number, why: string): void {
  const gov = governmentFor(id), platform = platformShift('struggle', popsFor(id, at), familyOf(gov), usePolicyStore.getState().levelsOf(id));
  statecraft().newLeader(id);
  for (const st of platform.steps) usePolicyStore.getState().apply(id, st.dial, st.to, at, 'A new government takes office.', true);
  useRegimeStore.setState((s) => ({ regimes: { ...s.regimes, [id]: { government: gov, since: at, came: 'struggle', kindSince: s.regimes[id]?.kindSince ?? s.regimes[id]?.since ?? inPowerSince(id, s.regimes) } }, history: [{ id, at, date: gameDate(at), from: gov, to: gov, came: 'struggle' as const, why }, ...s.history].slice(0, 40), rev: s.rev + 1 }));
  useRegimeStore.getState().syncOverrides();
  onRegimeChange(id, gov, gov, 'struggle', at);
  useDiplomacyStore.getState().regimeAmnesty(id, E.grudgeRelief);
  suePeace(id, at);
  changeOfGovernment(id, 'struggle', why, at);
  homePolitics().fell(id, 'struggle', platform.steps.map((x) => x.dial), at);
  if (id === playerActor()) useEconomyStore.getState().recompute();
}

export interface RegimeChange {
  id: string;
  at: number;
  date: string;
  from: string;
  to: string;
  came: CameBy;
  /** One plain sentence about why, for the panel and the briefing. */
  why: string;
}

interface Purge {
  unrest: number;
  until: number;
}

interface RegimeState {
  regimes: Record<string, Regime>;
  plots: Record<string, number>;
  /** nation → gameHours the player's home service found its plot (GDD 26.6).
   *  Only ever set for the player's own nation. */
  plotSeen: Record<string, number>;
  loyalty: Record<string, number>;
  purged: Record<string, Purge>;
  /** Each government's support as last worked out (net of any war): what ratifies a treaty. Saved, so a loaded game votes the same. */
  support: Record<string, number>;
  history: RegimeChange[];
  lastPass: number;
  rev: number;

  /** Everything `sim/regime` needs about a nation, from figures that are cheap
   *  to read for ANY of them. Built identically for the player and the AI. */
  factsFor: (id: string, gameHours: number) => RegimeFacts;
  /** When `id` next faces its voters, in gameHours — or null if it never does. */
  nextElection: (id: string) => number | null;
  /** How far along a plot is, 0..1, or null if there is none. */
  plotProgress: (id: string, gameHours: number) => number | null;

  /** GDD 21.1's emergency levers, during a plot. */
  /** Is `id`'s plot known to the player? Always, for anyone else's (the
   *  briefing reports the world's coups after the fact); for the player's own
   *  only once the home service has seen it (GDD 26.6). */
  plotVisible: (id: string) => boolean;
  /** The daily watch: has our service found the plot yet? */
  watchPlots: (gameHours: number) => void;
  payOfficers: () => { ok: boolean; reason?: string };
  purge: () => { ok: boolean; reason?: string };

  tickRegimes: (gameHours: number) => void;
  /** The same in small bites, for the scheduler. */
  regimesDay: (gameHours: number) => Bits;
  /** Re-feed sim/economy and sim/regime after a hydrate or a change. */
  syncOverrides: () => void;
  /** Publish every government's legitimacy for the systems that cannot ask for
   *  it directly — GDD 28.6's ratification, above all. */
  publishLegitimacy: (gameHours: number, known?: ReadonlyMap<string, RegimeFacts>) => void;
  reset: () => void;
}

/** Day of the thirty on which every government is looked at (sim/aiScheduler). */
export const PASS_DAY = 10;
const nationName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
/** What a state spends past its income, its trade in goods counted, as a share of its economy. */
const gapOf = (id: string): number => { const l = nationLedger(id); return l && l.gdp > 0 ? -(l.balance + (useMarket.getState().tradeNet[id] ?? 0)) / l.gdp : 0; };

function notify(category: EventCategory, severity: Severity, headline: string, detail?: string) {
  useNotificationStore.getState().push({
    id: crypto.randomUUID(),
    gameDate: gameDate(useSimStore.getState().gameHours),
    category,
    severity,
    headline,
    detail,
  });
}

/** Deterministic [0,1) from a nation code — the campaign's electoral calendar.
 *  Without it every democracy in the world votes on the same day in year four,
 *  which is both absurd and unreadable: the wire would file eighty election
 *  results in one month and nothing for the next forty-seven. */
function hash01(id: string): number {
  let h = 2166136261;
  const s = id + '#term';
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

/** When the government of `id` took power.
 *
 *  A nation that has never changed hands is treated as PART-WAY through its
 *  first term, staggered by the hash above, so campaign year four is not a
 *  global election day.
 *
 *  A regime that holds no elections has no term to be part-way through, and
 *  reading its start as day one handed every autocracy on the board a full
 *  honeymoon it had not earned — Cuba opened the campaign more legitimate than
 *  Sweden. They are instead placed a staggered decade or two in the past, which
 *  is both truer and what makes anti-incumbency bite on them at all. */
const SETTLED_YEARS = 20;
function inPowerSince(id: string, regimes: Record<string, Regime>): number {
  const rec = regimes[id];
  if (rec) return rec.since;
  const term = termYears(governmentFor(id));
  if (term > 0) return -hash01(id) * term * YEAR_HOURS;
  return -(0.5 + 0.5 * hash01(id)) * SETTLED_YEARS * YEAR_HOURS;
}

/** Provinces `id` has lost at a peace table this campaign. */
function provincesLost(id: string): number {
  let n = 0;
  for (const a of Object.values(useDiplomacyStore.getState().annexations)) if (a.from === id) n++;
  return n;
}

export const useRegimeStore = create<RegimeState>()(
  persist(
    (set, get) => ({
      regimes: {},
      plots: {},
      plotSeen: {},
      loyalty: {},
      purged: {},
      support: {},
      history: [],
      lastPass: -1,
      rev: 0,

      factsFor: (id, gameHours) => {
        const d = useDiplomacyStore.getState();
        const { atWar, weariness } = d.warStanding(id);

        // The front, oriented toward THIS nation: `war.front` is positive when
        // the attacker is winning, so a defender reads it upside down.
        let front = 0;
        for (const war of Object.values(d.wars)) {
          if (war.attacker === id || war.attackerAllies.includes(id)) front = war.front;
          else if (war.defender === id || war.defenderAllies.includes(id)) front = -war.front;
          else continue;
          break;
        }

        const sanctioners = sanctionWeight(id); // by the output behind them: one great market shut hurts more than twenty small ones (S7)

        const world = useWorldStore.getState();
        let insurgencies = 0;
        for (const pid of Object.keys(usePoliticsStore.getState().breakaways)) {
          if (world.provinces.get(Number(pid))?.nationId === id) insurgencies++;
        }

        // Growth and the treasury: the player's are LIVE (the campaign has been
        // moving them for years); an AI power has no modelled treasury, so it
        // is read off its own growth path and its books.
        const player = useSessionStore.getState().playerNation;
        const eco = useEconomyStore.getState();
        const isPlayer = id === player || id === playerActor();
        const growth = ((isPlayer && eco.growth.lastTick > 0 ? eco.growth.felt ?? eco.growth.rate : growthRate(id, yearsElapsed(gameHours))) + boostRate(id, gameHours));
        const ledger = isPlayer && eco.ledger ? eco.ledger : nationLedger(id);
        const fiscalCrisis = isPlayer
          ? useSimStore.getState().treasury < 0 || !!eco.finance.stopped?.pay
          : (ledger?.balance ?? 0) < 0 && (ledger?.debtToGdp ?? 0) > 1;

        const sore = d.regimeEffects[id], still = sore && gameHours < sore.until ? sore.amount * (sore.span ? (sore.until - gameHours) / sore.span : 1) : 0;

        return {
          who: id,
          government: governmentFor(id),
          dev: devIndex(perCapitaFor(id)),
          growth,
          atWar,
          warWeariness: weariness,
          front,
          provincesLost: provincesLost(id),
          insurgencies,
          sanctioners,
          fiscalCrisis,
          yearsInPower: Math.max(0, (gameHours - inPowerSince(id, get().regimes)) / YEAR_HOURS),
          // Rented loyalty, plus what the dials are worth to the apparatus.
          boughtLoyalty: (get().loyalty[id] ?? 0) + policyEffects(id).loyalty,
          policy: policyEffects(id, familyOf(governmentFor(id))).legitimacy + effectsOf(id).legitimacy + siegeLegitimacy(id, gameHours),
          earned: homePolitics().credit(id), ranks: peoples.home(id),
          humiliation: still, badWar: !!sore?.war, pride: prideOf(id),
          // Who would actually do it (GDD Ch.13).
          officerMilitancy: officerMilitancy(popsFor(id, gameHours)),
          // Foreign operations against it (GDD 19.1), off the runtime channel
          // covertStore publishes.
          ...(() => {
            const c = covertEffectsOf(id);
            return { meddling: c.legitimacy, electionMeddling: c.electionSwing, subversion: c.loyalty };
          })(),
        };
      },

      nextElection: (id) => {
        const gov = governmentFor(id);
        if (!holdsElections(gov)) return null;
        // counted at the monthly pass, so the day told is the day it happens
        const due = Math.ceil((inPowerSince(id, get().regimes) + termYears(gov) * YEAR_HOURS) / 24);
        return (Math.ceil((due - PASS_DAY) / REGIME.everyDays) * REGIME.everyDays + PASS_DAY) * 24;
      },

      plotProgress: (id, gameHours) => {
        const since = get().plots[id];
        if (since == null) return null;
        return Math.max(0, Math.min(1, (gameHours - since) / (C.plotDays * 24)));
      },

      /* -- GDD 21.1's emergency levers ---------------------------------- */

      plotVisible: (id) => {
        const s = get();
        if (s.plots[id] == null) return false;
        const player = useSessionStore.getState().playerNation;
        if (id !== player && id !== playerActor()) return true;
        return s.plotSeen[id] != null;
      },

      watchPlots: (gameHours) => {
        const s = get();
        const me = playerActor() ?? useSessionStore.getState().playerNation;
        if (!me) return;
        const since = s.plots[me];
        if (since == null || s.plotSeen[me] != null) return;
        // Who is paying for it, if anyone — the plotters then have a foreign
        // service's tradecraft (sim/covert, GDD 21.1's foreign-funded coup).
        const sponsor = sponsorOf(useCovertStore.getState().ops, me, 'COUP', gameHours);
        const watch = plotWatch(me, sponsor, yearsElapsed(gameHours));
        const warning = Math.max(C.plotDays * watch, C.minWarningDays);
        if (gameHours < since + (C.plotDays - warning) * 24) return;

        set({ plotSeen: { ...s.plotSeen, [me]: gameHours }, rev: s.rev + 1 });
        // It moves at the first regime pass on or after the plot's full run.
        const ripe = since + C.plotDays * 24;
        const passes = Math.max(0, Math.ceil((ripe - s.lastPass) / (REGIME.everyDays * 24)));
        const movesAt = s.lastPass + passes * REGIME.everyDays * 24;
        const days = Math.max(1, Math.round((movesAt - gameHours) / 24));
        const facts = get().factsFor(me, gameHours);
        notify(
          'DOMESTIC',
          'CRITICAL',
          'A coup is being planned',
          `Our services report senior officers meeting without us. Loyalty stands at ${Math.round(loyaltyOf(facts))}. We have about ${turnWord(days)}.${
            sponsor ? ' Foreign money is behind it.' : ''
          }`,
        );
      },

      payOfficers: () => {
        const player = useSessionStore.getState().playerNation;
        if (!player) return { ok: false, reason: 'No nation' };
        const revenue = (useEconomyStore.getState().ledger ?? nationLedger(player))?.revenue.total ?? 0;
        const cost = Math.round(revenue * C.payOfficersCost);
        if (cost > 0 && useSimStore.getState().treasury < cost) {
          return { ok: false, reason: `It costs ${money(cost)}, more than we have` };
        }
        if (cost > 0) spendTreasury(cost, 'home');
        set((s) => ({
          loyalty: { ...s.loyalty, [player]: Math.min(60, (s.loyalty[player] ?? 0) + C.payOfficersLoyalty) },
          rev: s.rev + 1,
        }));
        notify('DOMESTIC', 'INFO', 'The officers are paid', `${money(cost)} in back pay, allowances and promotions.`);
        return { ok: true };
      },

      purge: () => {
        const player = useSessionStore.getState().playerNation;
        if (!player) return { ok: false, reason: 'No nation' };
        const now = useSimStore.getState().gameHours;
        set((s) => ({
          loyalty: { ...s.loyalty, [player]: Math.min(60, (s.loyalty[player] ?? 0) + C.purgeLoyalty) },
          purged: {
            ...s.purged,
            [player]: { unrest: C.purgeUnrest, until: now + C.purgeUnrestYears * YEAR_HOURS },
          },
          rev: s.rev + 1,
        }));
        get().syncOverrides();
        // The world sees it, and a purge is not a domestic matter to anyone
        // watching from outside.
        useDiplomacyStore.getState().worldReaction(playerActor() ?? player, C.purgeStanding);
        notify(
          'DOMESTIC',
          'MEDIUM',
          'The officer corps is purged',
          'The plot is broken and the barracks are quiet. The streets are not, and the world is watching.',
        );
        return { ok: true };
      },

      /* -- the monthly pass --------------------------------------------- */

      tickRegimes: (gameHours) => whole(get().regimesDay(gameHours)),
      regimesDay: function* (gameHours) {
        const s = get();
        const due = s.lastPass < 0 ? REGIME.everyDays * 24 : s.lastPass + REGIME.everyDays * 24;
        if (gameHours < due) return;

        const player = useSessionStore.getState().playerNation;
        const actor = playerActor();
        const world = useWorldStore.getState();

        // Everyone with a foreign policy, plus the player. The same set every
        // other world system runs over.
        const candidates = new Set<string>(ACTING_POWERS);
        if (player) candidates.add(actor ?? player);

        const regimes = { ...s.regimes };
        const plots = { ...s.plots };
        const plotSeen = { ...s.plotSeen };
        const loyalty = { ...s.loyalty };
        const purged = { ...s.purged };
        const changes: RegimeChange[] = [], bought: string[] = [];
        let playerChanged = false;

        // Bought loyalty is rented: it drains whether or not it was needed.
        const drain = (REGIME.everyDays / C.loyaltyDecayDays) * C.payOfficersLoyalty;
        for (const id of Object.keys(loyalty)) {
          const next = loyalty[id] - drain;
          if (next <= 0.5) delete loyalty[id];
          else loyalty[id] = next;
        }
        for (const [id, p] of Object.entries(purged)) if (gameHours >= p.until) delete purged[id];

        const change = (id: string, to: string, came: CameBy, why: string) => {
          const from = governmentFor(id);
          if (came !== 'consolidation') statecraft().newLeader(id); // before anybody's money is thanked for it
          // GDD 21.1: "foreign powers may have funded the coup, gaining deep
          // influence over the new regime" — and a vote someone else bought is
          // the same debt at a lower price. Only an operation never blown: an
          // exposed sponsor is the last thing a new government wants to owe.
          const kind = came === 'coup' ? 'COUP' : came === 'election' ? 'ELECTION' : null;
          const sponsor = kind ? sponsorOf(useCovertStore.getState().ops, id, kind, gameHours) : null;
          if (kind && sponsor) {
            useDiplomacyStore.getState().applyDelta(id, sponsor, COVERT_RULES.gratitude[kind] ?? 0);
            if (sponsor === player || sponsor === actor) {
              notify(
                'INTELLIGENCE',
                'HIGH',
                `${nationName(id)}: the government we paid for takes office`,
                'Nobody else knows whose money it was. They do.',
              );
            }
          }
          // GDD 13.2: a change of government shifts the policy dials — an elected
          // opposition runs on the classes' grievances, a junta on its own.
          const platform = platformShift(came, popsFor(id, gameHours), familyOf(from), usePolicyStore.getState().levelsOf(id));
          for (const st of platform.steps) usePolicyStore.getState().apply(id, st.dial, st.to, gameHours, 'A new government takes office.', true);
          if (platform.steps.length > 0 && (id === player || id === actor)) {
            notify(
              'DOMESTIC',
              'MEDIUM',
              'The new government changes course',
              platform.steps
                .map((st) => `${DIALS[st.dial].label} ${st.to > st.from ? 'up' : 'down'}${st.because ? ` for the ${POP_LABEL[st.because].toLowerCase()}` : ''}`)
                .join('; ') + '.',
            );
          }
          regimes[id] = { government: to, since: gameHours, came };
          delete plots[id];
          delete plotSeen[id];
          delete loyalty[id];
          changes.push({ id, at: gameHours, date: gameDate(gameHours), from, to, came, why });
          onRegimeChange(id, from, to, came, gameHours);
          if (id === player || id === actor) playerChanged = true;
          if (id === player && came === 'coup') losePrestige(PRESTIGE.loss.coup, 'a coup toppled the government');
          if (came === 'coup' || came === 'election') { changeOfGovernment(id, came, why, gameHours); homePolitics().fell(id, came, platform.steps.map((x) => x.dial), gameHours); }
          known.delete(id);
        };

        // Facts built for this pass, handed on to `publishLegitimacy` so the
        // month's figures are not built twice. A government that changed or
        // was re-elected is dropped: its tenure, and so its standing, moved.
        const known = new Map<string, RegimeFacts>();
        for (const id of candidates) {
          if (!world.nations.has(id)) continue;
          yield;
          const facts = get().factsFor(id, gameHours);
          known.set(id, facts);

          /* -- a junta that lasted stops being a junta -------------------- */
          // The CLOSED path needs an ending or it is an oscillator: a junta's
          // legitimacy sits structurally beneath the coup line, so without this
          // it is overthrown by the next junta forever. A coup that holds the
          // country for a decade is not remembered as a coup.
          if (facts.government === C.installs && (gameHours - (regimes[id]?.kindSince ?? inPowerSince(id, regimes))) / YEAR_HOURS >= C.consolidateYears) {
            change(id, C.consolidatesInto, 'consolidation', 'The generals have taken off their uniforms and made themselves the state.');
            continue;
          }

          /* -- the barracks ---------------------------------------------- */
          // An army that has just taken the capital does not immediately take
          // it again, and a government sworn in last month has not yet had time
          // to be worth removing. A junta is held clear right through to its
          // consolidation, because a junta IS the army — see `settleYears`.
          const grace = facts.government === C.installs ? C.consolidateYears + 1 : C.settleYears;
          const due = id !== player && id !== actor && coupDue(id), pressure = facts.yearsInPower < grace ? 0 : coupPressure(facts);
          if (due || plotting(pressure)) {
            const since = due ? -1e9 : plots[id];
            if (since == null) {
              plots[id] = gameHours;
              // The player learns of it when the home service finds it —
              // `watchPlots`, daily. Nobody else is told anything.
            } else if (gameHours - since >= C.plotDays * 24) {
              const coup = resolveCoup(id, gameHours);
              if (coup.success || due) {
                change(id, successorOf(), 'coup', coupReason(facts));
                if (due) bought.push(id);
                onCoupWon(id, coup.leader, gameHours);
              } else {
                // The plot is crushed: the leader is gone, the officer corps purged.
                delete plots[id];
                delete plotSeen[id];
                purged[id] = { unrest: C.purgeUnrest, until: gameHours + C.purgeUnrestYears * YEAR_HOURS };
                onCoupFailed(id, coup.leader, gameHours);
                if (id === player || id === actor) notify('DOMESTIC', 'HIGH', 'The coup fails', `${coup.leader.view.name} is arrested; the officer corps is purged.`);
              }
              continue;
            }
          } else if (plots[id] != null) {
            delete plots[id];
            const known = plotSeen[id] != null;
            delete plotSeen[id];
            if ((id === player || id === actor) && known) {
              notify('DOMESTIC', 'MEDIUM', 'The plot has dissolved', 'The officers have gone back to their posts.');
            }
          }

          /* -- the ballot box -------------------------------------------- */
          if (!holdsElections(facts.government)) continue;
          const dueAt = inPowerSince(id, regimes) + termYears(facts.government) * YEAR_HOURS;
          if (gameHours < dueAt) continue;

          const result = electionResult(facts, cloutMilitancy(popsFor(id, gameHours), familyOf(facts.government)));
          if (result.held) {
            // Returned to office: the term simply restarts. No dispatch — a
            // government being re-elected is not news anywhere but at home,
            // and the briefing says it there.
            regimes[id] = { government: facts.government, since: gameHours, came: 'election' };
            known.delete(id);
            homePolitics().returned(id, gameHours);
            if (id === player || id === actor) {
              notify(
                'DOMESTIC',
                'INFO',
                'The government is returned',
                `Re-elected with ${result.margin.toFixed(0)} points to spare.${
                  result.rigged ? ' The count was not close because it was not clean.' : ''
                }`,
              );
            }
          } else {
            change(
              id,
              facts.government,
              'election',
              `They lost the vote: only ${legitimacyOf(facts)} in 100 stood behind the government.`,
            );
          }
        }

        /* -- every other government reviews its dials ------------------------ */
        // Same dials, same rules as the player's panel (GDD 13/21): an AI power
        // rations when food runs short, taxes when the treasury is empty, spends
        // when an election is not safe, and tightens when the barracks stir.
        for (const [id, facts] of known) {
          if (id === player || id === actor) continue;
          yield;
          const pops = popsFor(id, gameHours);
          const family = familyOf(facts.government);
          const dueAt = holdsElections(facts.government) ? inPowerSince(id, regimes) + termYears(facts.government) * YEAR_HOURS : null;
          const moves = reviewPolicy({
            family,
            levels: usePolicyStore.getState().levelsOf(id),
            pops,
            fiscalCrisis: facts.fiscalCrisis,
            gap: gapOf(id),
            atWar: facts.atWar,
            front: facts.front,
            foodShock: liveFoodShock(id),
            goodsShock: liveGoodsShock(id),
            coupPressure: coupPressure(facts),
            yearsToVote: dueAt == null ? null : Math.max(0, (dueAt - gameHours) / YEAR_HOURS),
            margin: dueAt == null ? 99 : forecast(facts, pops, family).margin,
          });
          for (const m of moves) {
            const cur = usePolicyStore.getState().levelsOf(id)[m.dial];
            usePolicyStore.getState().apply(id, m.dial, cur + m.delta, gameHours, m.why);
          }
        }

        set((st) => ({
          regimes,
          plots,
          plotSeen,
          loyalty,
          purged,
          lastPass: gameHours,
          history: [...changes, ...st.history].slice(0, 40),
          rev: st.rev + changes.length + 1,
        }));
        for (const id of bought) coupHook.done(id);
        yield; // each of these is a piece of its own: together they held the picture for a fifth of a second
        get().syncOverrides();
        yield;
        get().publishLegitimacy(gameHours, known);
        yield;
        useEmblemStore.getState().tick(gameHours);
        yield;
        usePeopleStore.getState().tick(gameHours);
        yield;
        useOverseasStore.getState().tick(gameHours);
        yield;
        yield* useRefugeeStore.getState().month(gameHours);
        yield;
        useTransition.getState().tick(gameHours);
        yield;
        useSecurity.getState().tick(gameHours);
        yield;
        useObjectives.getState().tick(gameHours);
        yield;
        useDilemmas.getState().tick(gameHours);
        yield;
        expireShadow(gameHours);
        aiShadowMonth(gameHours);

        // A change of government resets the world's ledger about a country
        // partway toward its structural baseline: a new government in Ankara is
        // not the old one, and every capital knows it. Grudges fade and so does
        // goodwill — an election is not a free amnesty.
        for (const c of changes) {
          useDiplomacyStore.getState().regimeAmnesty(c.id, E.grudgeRelief);
          // GDD 28.8's REGIME COLLAPSE ENDING: "the new regime may immediately
          // seek peace as a political necessity, accepting terms the previous
          // regime would have refused." A government that did not start the war
          // is not the government that has to be seen winning it.
          suePeace(c.id, gameHours);
          announce(c, player, actor);
        }
        // The player's own tax capacity and every province's governance
        // grievance have just changed underneath the ledger.
        if (playerChanged) useEconomyStore.getState().recompute();
      },

      syncOverrides: () => {
        const s = get();
        setGovernmentOverride(Object.entries(s.regimes).map(([id, r]) => [id, r.government] as const));
        // A new framework wakes or lays to rest what the old ones did (Ch.22).
        useMemoryStore.getState().publish();
        setPurgeUnrest(Object.entries(s.purged).map(([id, p]) => [id, p.unrest] as const));
        setLegitimacyCache(Object.entries(s.support));
        usePolicyStore.getState().publish();
      },

      publishLegitimacy: (gameHours, known) => {
        // What GDD 28.6 ratifies a treaty against. Computed here because this
        // is where the facts live, and read through `sim/regime` because
        // `diplomacyStore` cannot import this store back.
        //
        // NET OF THE WAR, and that is the load-bearing part. A government's
        // standing is dragged down by a war more than by anything else in the
        // model, so judging its peace treaty on the figure the war produced
        // said: a country that has fought hard enough to want peace is too
        // weak to sign one. Measured, India and Pakistan sat below every
        // ratification bar there is and sent the same treaty back three times
        // until the talks collapsed — twice, out of two attempts.
        //
        // A war-weary public does not punish a government for ENDING the war;
        // GDD 28.6 says what they punish is a settlement seen as insufficient,
        // and that is `humiliation`, which is measured on the terms. So the war
        // being ended is not held against the government ending it.
        const s = get();
        const player = useSessionStore.getState().playerNation;
        const ids = new Set<string>(ACTING_POWERS);
        if (player) ids.add(playerActor() ?? player);
        const support = Object.fromEntries([...ids].map((id) => [id, legitimacyOf({ ...(known?.get(id) ?? s.factsFor(id, gameHours)), atWar: false, warWeariness: 0, front: 0 })]));
        set({ support });
        setLegitimacyCache(Object.entries(support));
      },

      reset: () => {
        set({ regimes: {}, plots: {}, plotSeen: {}, loyalty: {}, purged: {}, support: {}, history: [], lastPass: -1, rev: 0 });
        usePolicyStore.getState().reset();
        get().syncOverrides();
      },
    }),
    {
      name: 'aetherion-regime',
      version: 2,
      // v1 -> v2: plots are now SEEN by the home service before the player
      // knows of them. A plot already under way in an older save was already
      // announced, so it counts as seen.
      migrate: (persisted, version) => {
        const p = persisted as { plots?: Record<string, number>; plotSeen?: Record<string, number> };
        if (version < 2) return { ...p, plotSeen: { ...(p.plots ?? {}) } };
        return p;
      },
      storage: deferredStorage(), // written on the autosave (lib/deferredStorage)
      partialize: (s) => ({
        regimes: s.regimes,
        plots: s.plots,
        plotSeen: s.plotSeen,
        loyalty: s.loyalty,
        purged: s.purged,
        support: s.support,
        history: s.history,
        lastPass: s.lastPass,
      }),
      onRehydrateStorage: () => (state) => state?.syncOverrides(),
    },
  ),
);

/* -- helpers ----------------------------------------------------------------- */

/** The wire. A regime change at home is the loudest thing that can happen to a
 *  player; one abroad is news in proportion to who it happened to, and most of
 *  them are not news at all. "Never pad" governs here as everywhere. */
function announce(c: RegimeChange, player: string | null, actor: string | null) {
  const mine = c.id === player || c.id === actor;
  const name = nationName(c.id);
  if (mine) {
    // a vote lost or a coup is told by store/reign and the card about the new government
    if (c.came === 'consolidation') {
      notify(
        'DOMESTIC',
        'HIGH',
        'The junta has become the state',
        'The uniforms are gone and the emergency is over, on paper. Nobody is going to be asked about it.',
      );
    }
    return;
  }
  // Abroad: a coup anywhere is worth a line; a consolidation or an election
  // result only where the country is large enough that the player's world moves
  // with it. "Never pad" governs here as everywhere.
  const gdp = nationLedger(c.id)?.gdp ?? 0;
  const major = gdp >= 1e12;
  if (c.came === 'coup') {
    notify('GLOBAL', major ? 'HIGH' : 'MEDIUM', `Coup in ${name}`, `${c.why} The army governs.`);
  } else if (!major) {
    return;
  } else if (c.came === 'consolidation') {
    notify('GLOBAL', 'MEDIUM', `The junta in ${name} has made itself the state`, c.why);
  } else {
    notify('GLOBAL', 'MEDIUM', `${name} votes out its government`, c.why);
  }
}

/** A new government asks for talks in every war it has just inherited. It does
 *  not get them for free — the other side still has to want out (`willTalk`),
 *  which is the CONTACT stage doing its job. */
function suePeace(id: string, now: number) {
  const d = useDiplomacyStore.getState();
  for (const [pk, war] of Object.entries(d.wars)) {
    if (war.attacker !== id && war.defender !== id) continue;
    if (d.peace[pk]) continue;
    d.openContact(pk, id, now);
  }
}

function coupReason(f: RegimeFacts): string {
  if (f.atWar && f.front < 0) return 'The army has removed the government that lost its war.';
  if (f.fiscalCrisis) return 'The army has removed a government that could no longer pay its bills.';
  if (f.growth < 0) return 'The army has removed a government presiding over a collapsing economy.';
  return 'The army has removed a government it no longer answered to.';
}
