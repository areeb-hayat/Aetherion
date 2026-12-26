/**
 * ============================================================================
 *  AETHERION — POLITICS STORE  (unrest relief, insurgencies, independence)
 * ============================================================================
 *  The sparse internal-politics ledger: everything here is a DEVIATION from the
 *  derived baseline (sim/unrest.ts computes unrest on demand; sim/independence
 *  prices the roads out of — and back into — dependency). Persisted with the
 *  campaign.
 *
 *    police       provinceId → decaying unrest relief the player bought
 *    autonomy     provinceId → local-autonomy grant (revocable by reintegration)
 *    breakaways   provinceId → active separatist insurgency (de-facto region)
 *    ops          provinceId → the ONE operation running there (nothing lands
 *                 instantly: police surges, devolution, suppression and all
 *                 three reintegration paths take game time to resolve)
 *    resentment   provinceId → reintegration residue: + seethes, − (goodwill) calms
 *    support      dependency nation → independence-movement support 0..100
 *    tension      dependency nation → friction with its sovereign 0..100
 *    campaigns    dependency nation → active support drip from a funded push
 *    pendingReferendums  dependency nation → a scheduled independence vote
 *    independent  polities that won independence this campaign (overrides the
 *                 static NE map via sim/sovereignty.setIndependentOverride)
 *
 *  `tickPolitics` is the scheduler hook: it advances every operation, decays
 *  police relief and resentment, grows insurgencies, drips campaign support,
 *  resolves scheduled referendums, and grinds wars of independence.
 */
import { controllerOf } from '@/store/unitStore';
import { soldiersCalm } from '@/store/soldiersAt';
import { turnWord } from '@/lib/turnText';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import type { Province } from '@/types';
import { POLITICS } from '@/config/autonomy';
import { purgeUnrestOf } from '@/sim/regime';
import { covertEffectsOf } from '@/sim/covert';
import { popsFor } from '@/sim/popsView';
import { popUnrest, cloutMilitancy } from '@/sim/pops';
import { familyOf } from '@/sim/regime';
import { governmentFor } from '@/sim/economy';
import { YEAR_HOURS } from '@/config/economy';
import { provinceUnrest, nationShould, type UnrestPart } from '@/sim/unrest';
import { felt, prideOf } from '@/sim/moods';
import { TURN_DAYS } from '@/config/stockpiles';
import {
  canCallReferendum,
  referendumOdds,
  referendumPasses,
  reintegrationOdds,
  supportDriftPerYear,
  warProgressPerMonth,
} from '@/sim/independence';
import { isDependency, sovereignOf, setIndependentOverride } from '@/sim/sovereignty';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore, getProvince } from '@/store/worldStore';
import { useEconomyStore } from '@/store/economyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { nationLedger, populationNow } from '@/sim/nationLedger';
import { spendTreasury } from '@/engine/engineSingleton';
import { falloutUnrestAt } from '@/sim/nuclearChannel';
import { devUnrestOf, outputOf } from '@/sim/buildingChannel';
import { siegeUnrestAt } from '@/sim/siegeChannel';
import { SLOT_KIND } from '@/config/buildings';
import { gameDate, money } from '@/lib/format';
import type { EventCategory, Severity } from '@/types';

export interface Breakaway {
  since: number; // gameHours when the insurgency ignited
  strength: number; // 0..100 — 0 = re-controlled, 100 = entrenched de-facto state
  entrenched?: boolean;
}

export interface IndependenceWar {
  since: number;
  progress: number; // −100 (crushed) .. +100 (liberated)
}

/** Every province lever is an OPERATION that runs on the campaign clock. */
export type OpKind =
  | 'police'
  | 'devolve'
  | 'suppress'
  | 'reintegrate_referendum'
  | 'reintegrate_political'
  | 'reintegrate_force';

export type ReintegrationPath = 'referendum' | 'political' | 'force';

export interface ProvinceOp {
  kind: OpKind;
  provinceId: number;
  startedAt: number; // gameHours
  completesAt: number; // gameHours
}

export const OP_LABEL: Record<OpKind, string> = {
  police: 'More police',
  devolve: 'Home rule',
  suppress: 'Fighting the rebels',
  reintegrate_referendum: 'The vote on coming back',
  reintegrate_political: 'Talking them back',
  reintegrate_force: 'Taking it by force',
};

/** 0..1 completion of an operation at `now` (gameHours). */
export const opProgress = (op: ProvinceOp, now: number): number =>
  Math.max(0, Math.min(1, (now - op.startedAt) / Math.max(1, op.completesAt - op.startedAt)));

export interface LeverResult {
  ok: boolean;
  reason?: string;
}

interface Campaign {
  endsAt: number; // gameHours
  perHour: number; // support gained per game-hour while active
}

interface PendingReferendum {
  calledAt: number;
  resolvesAt: number;
}

interface PoliticsState {
  police: Record<number, number>;
  autonomy: Record<number, true>;
  breakaways: Record<number, Breakaway>;
  ops: Record<number, ProvinceOp>;
  resentment: Record<number, number>;
  support: Record<string, number>;
  tension: Record<string, number>;
  campaigns: Record<string, Campaign>;
  pendingReferendums: Record<string, PendingReferendum>;
  independent: Record<string, true>;
  independenceWars: Record<string, IndependenceWar>;
  lastReferendum: Record<string, number>;
  lastReintegration: Record<number, number>; // failed-vote cooldown
  rev: number;

  /** Live unrest for a province, with the full context assembled. */
  /** Unrest of a province; `parts` is filled with its causes. */
  unrestOf: (p: Province, parts?: UnrestPart[]) => number;

  /* -- province levers (owner only; all start a timed operation) ---------- */
  policeProvince: (provinceId: number) => LeverResult;
  grantAutonomy: (provinceId: number) => LeverResult;
  suppressInsurgency: (provinceId: number) => LeverResult;
  startReintegration: (provinceId: number, path: ReintegrationPath) => LeverResult;
  /** Stand down the operation underway (no refund — the money is spent).
   *  Walking back a promise adds resentment per POLITICS.cancel. */
  cancelOp: (provinceId: number) => LeverResult;
  /** External grievance hook (broken investment promises, future events). */
  addResentment: (provinceId: number, amount: number) => void;

  /* -- dependency independence (player-as-dependency) --------------------- */
  fundCampaign: () => LeverResult;
  callReferendum: () => LeverResult;
  declareIndependence: () => LeverResult;

  /* -- scheduler hooks ----------------------------------------------------- */
  triggerInsurgency: (provinceId: number, unrest: number) => void;
  /** Provinces over the edge, and since when: they rise once they have boiled long enough. True when it is time. */
  boiling: Record<number, number>;
  boil: (provinceId: number, over: boolean) => boolean;
  tickPolitics: (gameHours: number, dtHours: number) => void;

  reset: () => void;
}

const U = POLITICS.unrest;
const I = POLITICS.independence;
const T = POLITICS.timing;
const R = POLITICS.reintegration;

/** Police relief drains ~5 points per 30 game-days. */
const POLICE_DECAY_PER_HOUR = 5 / (30 * 24);
/** Unchecked insurgency strengthens ~0.25/game-day. */
const INSURGENCY_GROWTH_PER_HOUR = 0.25 / 24;
/** One full suppression operation knocks this much strength off an insurgency. */
const SUPPRESS_HIT = 45;

const nationName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;

function notify(category: EventCategory, severity: Severity, headline: string, detail?: string, about?: string[]) {
  useNotificationStore.getState().push({
    id: crypto.randomUUID(),
    gameDate: gameDate(useSimStore.getState().gameHours),
    category,
    severity,
    headline,
    detail,
    ...(about ? { about } : {}),
  });
}

/** Per-nation ledger facts unrest needs (dev index, tax share, government),
 *  memoized per game-day so scheduler batches don't recompute ledgers 400×. */
interface NationFacts {
  dev: number;
  taxShare: number;
  gov: string;
}
/** War standing per nation, memoized for a game-day. The unrest scan asks for
 *  it once per province — up to 1,200 a day — and each answer walks every war
 *  in the world. Without this the whole daily pass ran five times slower. */
let warMemoDay = -1;
const warMemo = new Map<string, { atWar: boolean; weariness: number; attacked: boolean }>();
function warStandingOf(id: string, gameHours: number) {
  // Per game-DAY, like nationFacts above, and for the same reason: this is
  // asked once per province and a day's scan touches over a thousand. Keying
  // it on the diplomacy revision as well meant a string allocation per
  // province and a cache that emptied several times a day for nothing — a war
  // does not turn between two provinces of the same scan.
  const day = Math.floor(gameHours / 24);
  if (day !== warMemoDay) {
    warMemoDay = day;
    warMemo.clear();
  }
  let f = warMemo.get(id);
  if (!f) {
    const d = useDiplomacyStore.getState(), w = d.warStanding(id);
    f = { ...w, attacked: w.atWar && Object.values(d.wars).some((x) => x.defender === id) };
    warMemo.set(id, f);
  }
  return f;
}

let ledgerMemoDay = -1;
const ledgerMemo = new Map<string, NationFacts>();
function nationFacts(id: string, gameHours: number): NationFacts {
  const day = Math.floor(gameHours / 24);
  if (day !== ledgerMemoDay) {
    ledgerMemoDay = day;
    ledgerMemo.clear();
  }
  let f = ledgerMemo.get(id);
  if (!f) {
    const led = useEconomyStore.getState().ledger;
    const l = led && led.id === id ? led : nationLedger(id);
    f = l
      ? { dev: l.development, taxShare: l.gdp > 0 ? l.revenue.total / l.gdp : 0.16, gov: l.government }
      : { dev: 0.3, taxShare: 0.16, gov: 'Republic' };
    ledgerMemo.set(id, f);
  }
  return f;
}

/** What the population's anger adds to a province, memoised for a game-day
 *  alongside the ledger and war lookups above and for exactly the same reason. */
let popMemoDay = -1;
const popMemo = new Map<string, number>();
function popPressureOf(id: string, gameHours: number): number {
  const day = Math.floor(gameHours / 24);
  if (day !== popMemoDay) {
    popMemoDay = day;
    popMemo.clear();
  }
  let v = popMemo.get(id);
  if (v === undefined) {
    const pops = popsFor(id, gameHours);
    v = popUnrest(pops, familyOf(nationFacts(id, gameHours).gov));
    popMemo.set(id, v);
  }
  return v;
}

/** What the state of the nation calls for in every province, before people get used to it (sim/unrest nationShould); and what they feel today (sim/moods). */
export function nationPressure(id: string, gameHours: number, parts?: UnrestPart[]): number {
  const war = warStandingOf(id, gameHours), eco = useEconomyStore.getState(), ours = useSessionStore.getState().playerNation === id;
  return nationShould({
    atWar: war.atWar, warWeariness: war.weariness, attacked: war.attacked, pride: prideOf(id), purge: purgeUnrestOf(id), popPressure: popPressureOf(id, gameHours),
    austerity: ours && !!eco.finance.imf?.active, fiscalCrisis: ours && eco.financing?.mode === 'reserves' && useSimStore.getState().treasury < 0,
  }, parts);
}
let nationMemoDay = -1;
const nationMemo = new Map<string, number>();
function nationMood(id: string, gameHours: number): number {
  const day = Math.floor(gameHours / 24), ours = useSessionStore.getState().playerNation === id;
  if (day !== nationMemoDay) { nationMemoDay = day; nationMemo.clear(); }
  let v = ours ? undefined : nationMemo.get(id); // our own is asked anew: a loan taken this minute shows this minute
  if (v === undefined) nationMemo.set(id, (v = felt('nation', id, nationPressure(id, gameHours))));
  return v;
}

/** Drop what was remembered for the day: another campaign has been opened. */
export const forgetMoods = (): void => { nationMemoDay = popMemoDay = ledgerMemoDay = warMemoDay = -1; };

/** How much of a nation's political weight is unhappy (GDD Ch.13). Read by the
 *  briefing and the panel; the same memo as above. */
export function nationMilitancy(id: string, gameHours: number): number {
  const pops = popsFor(id, gameHours);
  return cloutMilitancy(pops, familyOf(governmentFor(id)));
}

/** Yearly revenue basis for pricing levers (player's live ledger preferred). */
function playerRevenue(): number {
  const pid = useSessionStore.getState().playerNation;
  if (!pid) return 0;
  const led = useEconomyStore.getState().ledger;
  const l = led && led.id === pid ? led : nationLedger(pid);
  return l?.revenue.total ?? 0;
}

/** What an act in one province costs: a share of a year's income, less for a small part of a big country. */
export function leverPrice(costFrac: number, provinceId?: number): number {
  const p = provinceId === undefined ? undefined : getProvince(provinceId), all = p?.nationId ? populationNow(p.nationId) : 0;
  const share = p && all > 0 ? Math.min(1, (U.provincesPriced * p.data.population) / all) : 1;
  return Math.round(playerRevenue() * costFrac * share);
}
function payLever(costFrac: number, provinceId?: number): { ok: boolean; reason?: string; cost: number } {
  const cost = leverPrice(costFrac, provinceId);
  if (cost > 0 && useSimStore.getState().treasury < cost)
    return { ok: false, reason: `It costs ${money(cost)}, more than we have`, cost };
  if (cost > 0) spendTreasury(cost, 'home');
  return { ok: true, cost };
}


export const usePoliticsStore = create<PoliticsState>()(
  persist(
    (set, get) => ({
      police: {},
      autonomy: {},
      breakaways: {},
      ops: {},
      resentment: {},
      boiling: {},
      support: {},
      tension: {},
      campaigns: {},
      pendingReferendums: {},
      independent: {},
      independenceWars: {},
      lastReferendum: {},
      lastReintegration: {},
      rev: 0,

      unrestOf: (p, parts) => {
        if (!p.nationId || p.isSea) return 0;
        const s = get();
        const gameHours = useSimStore.getState().gameHours;
        const facts = nationFacts(p.nationId, gameHours);
        const pid = useSessionStore.getState().playerNation;
        const owned = pid === p.nationId;

        // Player-nation extras: investment hope from works underway, durable
        // relief from delivered economic tiers, and the national fiscal mood.
        let levels;
        let activeProjectProgress: number[] | undefined;
        let builtEconTiers: number | undefined;
        if (owned) {
          const eco = useEconomyStore.getState();
          levels = eco.levels(p.id);
          for (const c of eco.projects) {
            if (c.provinceId !== p.id) continue;
            (activeProjectProgress ??= []).push(
              Math.max(0, Math.min(1, (gameHours - c.startedAt) / Math.max(1, c.completesAt - c.startedAt))),
            );
          }
          const b = eco.built[p.id];
          // a tier that war has knocked out calms nobody until it is put right (config/buildings DAMAGE)
          if (b) builtEconTiers = (b.infrastructure ?? 0) * outputOf(p.id, SLOT_KIND.infrastructure) + (b.industry ?? 0) * outputOf(p.id, SLOT_KIND.industry) + (b.port ?? 0) * outputOf(p.id, SLOT_KIND.port) + (b.special ?? 0) * outputOf(p.id, SLOT_KIND.special);
        }

        return provinceUnrest(p, {
          nationDev: facts.dev,
          taxShare: facts.taxShare,
          government: facts.gov,
          levels,
          policeRelief: s.police[p.id] ?? 0,
          soldiers: soldiersCalm(p.id, p.nationId),
          autonomyGranted: !!s.autonomy[p.id],
          resentment: s.resentment[p.id] ?? 0,
          // the war, the anger that lingers, the classes and the money, as people feel them today
          nation: nationMood(p.nationId, gameHours),
          // Ground taken in a war is held at a price. Not memoized per nation
          // like the two above: this is a per-PROVINCE fact and a direct
          // lookup in a record that is empty in most campaigns.
          occupation: useDiplomacyStore.getState().occupationUnrest(p.id, gameHours),
          // Fallout from a nuclear strike (GDD Ch.17): the same kind of
          // per-province lookup, in a record that is empty unless one fell.
          fallout: falloutUnrestAt(p.id, gameHours),
          activeProjectProgress,
          builtEconTiers,
          devUnrest: devUnrestOf(p.id, p.nationId) + siegeUnrestAt(p.id),
          gameHours,
        }, parts);
      },

      policeProvince: (provinceId) => {
        const p = getProvince(provinceId);
        const pid = useSessionStore.getState().playerNation;
        if (!p || p.nationId !== pid) return { ok: false, reason: 'Not our land' };
        if (controllerOf(provinceId) !== pid) return { ok: false, reason: 'The enemy holds it' };
        if (get().ops[provinceId]) return { ok: false, reason: 'Something is under way here already' };
        const pay = payLever(U.policeCostFrac, provinceId);
        if (!pay.ok) return pay;
        const now = useSimStore.getState().gameHours;
        set((s) => ({
          ops: {
            ...s.ops,
            [provinceId]: { kind: 'police', provinceId, startedAt: now, completesAt: now + T.policeDays * 24 },
          },
          rev: s.rev + 1,
        }));
        notify('DOMESTIC', 'INFO', `More police go to ${p.name}`, `They arrive over ${turnWord(T.policeDays)}. Unrest falls, then creeps back when they leave.`);
        return { ok: true };
      },

      grantAutonomy: (provinceId) => {
        const p = getProvince(provinceId);
        const pid = useSessionStore.getState().playerNation;
        if (!p || p.nationId !== pid) return { ok: false, reason: 'Not our land' };
        if (controllerOf(provinceId) !== pid) return { ok: false, reason: 'The enemy holds it' };
        if (get().autonomy[provinceId]) return { ok: false, reason: 'Already autonomous' };
        if (get().ops[provinceId]) return { ok: false, reason: 'Something is under way here already' };
        const now = useSimStore.getState().gameHours;
        set((s) => ({
          ops: {
            ...s.ops,
            [provinceId]: { kind: 'devolve', provinceId, startedAt: now, completesAt: now + T.devolveDays * 24 },
          },
          rev: s.rev + 1,
        }));
        notify('DOMESTIC', 'INFO', `Devolution statute drafted for ${p.name}`, `Autonomy takes effect in ~${turnWord(T.devolveDays)} once the statute passes.`);
        return { ok: true };
      },

      suppressInsurgency: (provinceId) => {
        const p = getProvince(provinceId);
        const pid = useSessionStore.getState().playerNation;
        if (!p || p.nationId !== pid) return { ok: false, reason: 'Not our land' };
        if (controllerOf(provinceId) !== pid) return { ok: false, reason: 'The enemy holds it' };
        const b = get().breakaways[provinceId];
        if (!b) return { ok: false, reason: 'Nobody is in revolt there' };
        if (b.entrenched)
          return { ok: false, reason: 'It runs itself like a country: let them vote, talk them back or take it by force' };
        if (get().ops[provinceId]) return { ok: false, reason: 'Something is under way here already' };
        const pay = payLever(U.policeCostFrac * 2, provinceId);
        if (!pay.ok) return pay;
        const now = useSimStore.getState().gameHours;
        set((s) => ({
          ops: {
            ...s.ops,
            [provinceId]: { kind: 'suppress', provinceId, startedAt: now, completesAt: now + T.suppressDays * 24 },
          },
          rev: s.rev + 1,
        }));
        notify('DOMESTIC', 'MEDIUM', `We fight the rebels in ${p.name}`, `It takes ${turnWord(T.suppressDays)}. They cannot grow while it runs.`);
        return { ok: true };
      },

      startReintegration: (provinceId, path) => {
        const p = getProvince(provinceId);
        const pid = useSessionStore.getState().playerNation;
        if (!p || p.nationId !== pid) return { ok: false, reason: 'Not our land' };
        if (controllerOf(provinceId) !== pid) return { ok: false, reason: 'The enemy holds it' };
        const s = get();
        const entrenched = !!s.breakaways[provinceId]?.entrenched;
        if (!s.autonomy[provinceId] && !entrenched)
          return { ok: false, reason: 'It has no home rule to end' };
        if (s.ops[provinceId]) return { ok: false, reason: 'Something is under way here already' };
        const now = useSimStore.getState().gameHours;
        if (path === 'referendum') {
          const retry = (s.lastReintegration[provinceId] ?? -Infinity) + R.retryCooldownDays * 24 - now;
          if (retry > 0)
            return { ok: false, reason: `They will not vote again for ${turnWord(Math.ceil(retry / 24))}` };
        }
        const costFrac =
          path === 'referendum' ? R.referendumCostFrac : path === 'political' ? R.politicalCostFrac : R.forceCostFrac;
        const pay = payLever(costFrac, provinceId);
        if (!pay.ok) return pay;
        const days = path === 'referendum' ? R.referendumDays : path === 'political' ? R.politicalDays : R.forceDays;
        const kind: OpKind = `reintegrate_${path}`;
        set((st) => ({
          ops: { ...st.ops, [provinceId]: { kind, provinceId, startedAt: now, completesAt: now + days * 24 } },
          rev: st.rev + 1,
        }));
        if (path === 'referendum')
          notify('DOMESTIC', 'INFO', `${p.name} will vote on coming back`, `The vote is on ${gameDate(now + days * 24)}. A calm province votes to return, an angry one does not.`);
        else if (path === 'political')
          notify('DOMESTIC', 'INFO', `Talks begin with ${p.name}`, `They take ${turnWord(days)}. It is dear but certain, and some anger stays.`);
        else
          notify('MILITARY', 'HIGH', `Our troops go to take ${p.name} back`, `It takes ${turnWord(days)}. The world is watching.`);
        return { ok: true };
      },

      cancelOp: (provinceId) => {
        const op = get().ops[provinceId];
        if (!op) return { ok: false, reason: 'Nothing is under way there' };
        const p = getProvince(provinceId);
        const name = p?.name ?? 'the province';
        const backlash = POLITICS.cancel[op.kind] ?? 0;
        set((s) => {
          const ops = { ...s.ops };
          delete ops[provinceId];
          const resentment = { ...s.resentment };
          if (backlash > 0) resentment[provinceId] = (resentment[provinceId] ?? 0) + backlash;
          return { ops, resentment, rev: s.rev + 1 };
        });
        switch (op.kind) {
          case 'police':
            notify('DOMESTIC', 'LOW', `The extra police leave ${name}`, 'They go home early, and the calm fades.');
            break;
          case 'devolve':
            notify('DOMESTIC', 'MEDIUM', `We take back the promise of home rule to ${name}`, 'The people there feel betrayed.');
            break;
          case 'suppress':
            notify('DOMESTIC', 'MEDIUM', `We stop fighting the rebels in ${name}`, 'The job is not done. They grow again.');
            break;
          default:
            notify('DOMESTIC', 'MEDIUM', `We give up on bringing ${name} back`, 'Those who stood up for us there are left alone, and anger stays.');
        }
        return { ok: true };
      },

      addResentment: (provinceId, amount) => {
        if (!amount) return;
        set((s) => ({
          resentment: { ...s.resentment, [provinceId]: (s.resentment[provinceId] ?? 0) + amount },
          rev: s.rev + 1,
        }));
      },

      fundCampaign: () => {
        const pid = useSessionStore.getState().playerNation;
        if (!pid || !isDependency(pid)) return { ok: false, reason: 'We are free already' };
        if (get().campaigns[pid]) return { ok: false, reason: 'The campaign is running already' };
        const pay = payLever(I.campaignCostFrac);
        if (!pay.ok) return pay;
        const now = useSimStore.getState().gameHours;
        set((s) => ({
          campaigns: {
            ...s.campaigns,
            [pid]: { endsAt: now + T.campaignDays * 24, perHour: I.campaignPush / (T.campaignDays * 24) },
          },
          tension: { ...s.tension, [pid]: Math.min(100, (s.tension[pid] ?? 0) + 5) },
          rev: s.rev + 1,
        }));
        notify('DOMESTIC', 'INFO', 'Independence campaign funded', `Support grows over the next ${turnWord(T.campaignDays)}.`);
        return { ok: true };
      },

      callReferendum: () => {
        const pid = useSessionStore.getState().playerNation;
        if (!pid || !isDependency(pid)) return { ok: false, reason: 'We are free already' };
        const s = get();
        if (s.pendingReferendums[pid]) return { ok: false, reason: 'A vote is set already' };
        const support = s.support[pid] ?? 0;
        if (!canCallReferendum(support))
          return { ok: false, reason: `Needs ${I.referendumThreshold}% support (at ${Math.round(support)}%)` };
        const now = useSimStore.getState().gameHours;
        const last = s.lastReferendum[pid] ?? -Infinity;
        if (now - last < 2 * YEAR_HOURS) return { ok: false, reason: 'Too soon after the last vote' };

        const resolvesAt = now + T.referendumLeadDays * 24;
        set((st) => ({
          pendingReferendums: { ...st.pendingReferendums, [pid]: { calledAt: now, resolvesAt } },
          lastReferendum: { ...st.lastReferendum, [pid]: now },
          rev: st.rev + 1,
        }));
        notify('DIPLOMATIC', 'MEDIUM', 'A vote on independence is called', `The vote is on ${gameDate(resolvesAt)}. Support on the day decides it.`);
        return { ok: true };
      },

      declareIndependence: () => {
        const pid = useSessionStore.getState().playerNation;
        if (!pid || !isDependency(pid)) return { ok: false, reason: 'We are free already' };
        if (get().independenceWars[pid]) return { ok: false, reason: 'The war is on already' };
        const now = useSimStore.getState().gameHours;
        const sov = sovereignOf(pid);
        set((s) => {
          const pendingReferendums = { ...s.pendingReferendums };
          delete pendingReferendums[pid]; // a UDI supersedes any scheduled vote
          return {
            independenceWars: { ...s.independenceWars, [pid]: { since: now, progress: 0 } },
            tension: { ...s.tension, [pid]: 100 },
            pendingReferendums,
            rev: s.rev + 1,
          };
        });
        useDiplomacyStore.getState().addCasusBelli(sov, pid, 'Unilateral declaration of independence', 'secession');
        notify('MILITARY', 'CRITICAL', `${nationName(pid)} declares independence`, `${nationName(sov)} moves to restore control. A war of independence begins.`);
        return { ok: true };
      },

      boil: (provinceId, over) => {
        const now = useSimStore.getState().gameHours, since = get().boiling[provinceId];
        if (!over) { if (since !== undefined) set((s) => { const { [provinceId]: _, ...rest } = s.boiling; return { boiling: rest }; }); return false; }
        if (since !== undefined) return now - since >= U.boilTurns * TURN_DAYS * 24;
        set((s) => ({ boiling: { ...s.boiling, [provinceId]: now } }));
        const p = getProvince(provinceId);
        if (p?.nationId === useSessionStore.getState().playerNation) notify('DOMESTIC', 'HIGH', `${p.name} is close to revolt`, `Unless it calms down, it rises in ${turnWord(U.boilTurns * TURN_DAYS)}. More police works fastest; its card says what they are angry about.`);
        return false;
      },

      triggerInsurgency: (provinceId, unrest) => {
        const p = getProvince(provinceId);
        if (!p || get().breakaways[provinceId]) return;
        const now = useSimStore.getState().gameHours;
        set((s) => ({
          breakaways: { ...s.breakaways, [provinceId]: { since: now, strength: Math.min(90, U.freshRevolt + Math.max(0, unrest - U.insurgencyThreshold)) } },
          boiling: Object.fromEntries(Object.entries(s.boiling).filter(([k]) => Number(k) !== provinceId)),
          rev: s.rev + 1,
        }));
        const pid = useSessionStore.getState().playerNation;
        // Another country's revolt is not our news: it shows on the map, not in the inbox.
        if (p.nationId === pid) notify('DOMESTIC', 'CRITICAL', `Revolt in ${p.name}`, 'Rebels hold the province. Fight them, or calm the people who help them.');
      },

      tickPolitics: (gameHours, dtHours) => {
        if (dtHours <= 0) return;
        const s = get();
        let mutated = false;
        let independentChanged = false;

        // Copy-on-entry working maps (all sparse; a handful of entries each).
        const police = { ...s.police };
        const autonomy = { ...s.autonomy };
        const breakaways = { ...s.breakaways };
        const ops = { ...s.ops };
        const resentment = { ...s.resentment };
        const support = { ...s.support };
        const tension = { ...s.tension };
        const campaigns = { ...s.campaigns };
        const pendingReferendums = { ...s.pendingReferendums };
        const independent = { ...s.independent };
        const independenceWars = { ...s.independenceWars };
        const lastReintegration = { ...s.lastReintegration };

        const sliceStart = gameHours - dtHours;

        // Hours of this slice each province spent under active suppression —
        // insurgent growth is paused for exactly that portion (step 3).
        const suppressedHours: Record<number, number> = {};

        // 1. Operations advance; some act continuously, all resolve on completion.
        for (const op of Object.values(s.ops)) {
          const id = op.provinceId;
          const p = getProvince(id);
          const name = p?.name ?? 'the province';
          const activeHours = Math.max(0, Math.min(gameHours, op.completesAt) - Math.max(op.startedAt, sliceStart));

          if (op.kind === 'police' && activeHours > 0) {
            police[id] = Math.min(60, (police[id] ?? 0) + (U.policeRelief / (T.policeDays * 24)) * activeHours);
            mutated = true;
          }

          if (op.kind === 'suppress') {
            suppressedHours[id] = activeHours;
            const b = breakaways[id];
            if (!b) {
              delete ops[id]; // insurgency ended some other way — stand down
              mutated = true;
              continue;
            }
            if (activeHours > 0) {
              // ...and is that much harder to put down.
              const funded = 1 + covertEffectsOf(getProvince(id)?.nationId ?? '').insurgencyBoost;
              const strength = b.strength - (SUPPRESS_HIT / funded / (T.suppressDays * 24)) * activeHours;
              if (strength <= 0) {
                delete breakaways[id];
                delete ops[id];
                // Post-conflict garrison: enough relief to keep it below the trigger.
                police[id] = Math.min(60, (police[id] ?? 0) + U.policeRelief * 2);
                notify('DOMESTIC', 'MEDIUM', `The revolt in ${name} is over`, 'We hold it again. Build there or give home rule, or they will rise again.');
                mutated = true;
                continue;
              }
              breakaways[id] = { ...b, strength };
              mutated = true;
            }
          }

          if (gameHours < op.completesAt || !ops[id]) continue;

          // -- resolution ----------------------------------------------------
          delete ops[id];
          mutated = true;
          switch (op.kind) {
            case 'police':
              notify('DOMESTIC', 'LOW', `The extra police leave ${name}`, 'The calm they brought fades with time.');
              break;
            case 'devolve':
              autonomy[id] = true;
              notify('DOMESTIC', 'INFO', `${name} gets home rule`, 'It will stay calmer for good. We can always bring it back later.');
              break;
            case 'suppress':
              notify('DOMESTIC', 'MEDIUM', `The fighting in ${name} is over`, 'The rebels are weaker but still there. Once more could finish them.');
              break;
            case 'reintegrate_referendum': {
              const entrenched = !!breakaways[id]?.entrenched;
              const unrest = p ? get().unrestOf(p) : 50;
              const odds = reintegrationOdds(unrest, entrenched);
              if (referendumPasses(`rein:${id}`, op.completesAt, odds)) {
                delete autonomy[id];
                delete breakaways[id];
                resentment[id] = R.referendumGoodwill;
                notify('DOMESTIC', 'HIGH', `${name} votes to come back`, 'It comes back of its own will and stays calm for years.');
              } else {
                resentment[id] = (resentment[id] ?? 0) + R.failBacklash;
                lastReintegration[id] = gameHours;
                notify('DOMESTIC', 'MEDIUM', `${name} votes to stay apart`, 'The vote fails and separatist feeling hardens. They will not vote again for now.');
              }
              break;
            }
            case 'reintegrate_political':
              delete autonomy[id];
              delete breakaways[id];
              resentment[id] = R.politicalResentment;
              notify('DOMESTIC', 'HIGH', `${name} comes back by agreement`, 'Those who gained from home rule are angry for a while.');
              break;
            case 'reintegrate_force': {
              delete autonomy[id];
              delete breakaways[id];
              resentment[id] = R.forceResentment;
              const pid = useSessionStore.getState().playerNation;
              if (pid) useDiplomacyStore.getState().worldReaction(pid, -R.aggressorWorldAnger);
              notify('MILITARY', 'CRITICAL', `${name} retaken by force`, 'The people there are angry, and the whole world has seen it.');
              break;
            }
          }
        }

        // 2. Police relief decays (including what ops just added).
        for (const k of Object.keys(police)) {
          const id = Number(k);
          const nv = police[id] - POLICE_DECAY_PER_HOUR * dtHours;
          if (nv > 0.5) police[id] = nv;
          else delete police[id];
          mutated = true;
        }

        // 3. Insurgencies strengthen while unaddressed (paused under suppression,
        //    including the hours an op covered before completing mid-slice).
        for (const [k, b] of Object.entries(breakaways)) {
          const id = Number(k);
          if (b.entrenched) continue;
          const growHours = Math.max(0, dtHours - (suppressedHours[id] ?? 0));
          if (growHours <= 0) continue;
          // Foreign money and arms (GDD 19.1, "boosts rebel strength 10–40%",
          // sim/covert): a funded insurgency grows that much faster. Applied
          // first to province UNREST instead, it turned every simmering
          // province into a rebellion — breakaways went from 82 to 862 in two
          // years. Money and guns sustain an insurgency; they do not start one.
          const funded = 1 + covertEffectsOf(getProvince(id)?.nationId ?? '').insurgencyBoost;
          const strength = Math.min(100, b.strength + INSURGENCY_GROWTH_PER_HOUR * funded * growHours);
          if (strength >= 100) {
            breakaways[id] = { ...b, strength: 100, entrenched: true };
            notify('DOMESTIC', 'HIGH', `${getProvince(id)?.name ?? 'A province'} now runs itself`, 'It works like a country. Let them vote, talk them back or take it by force.', [getProvince(id)?.nationId ?? '']);
          } else {
            breakaways[id] = { ...b, strength };
          }
          mutated = true;
        }

        // 4. Wars of independence grind toward liberation or suppression.
        for (const [natId, w] of Object.entries(independenceWars)) {
          const sov = sovereignOf(natId);
          const progress = w.progress + (warProgressPerMonth(natId, sov) / (30 * 24)) * dtHours;
          if (progress >= 100) {
            delete independenceWars[natId];
            independent[natId] = true;
            independentChanged = true;
            useDiplomacyStore.getState().applyDelta(sov, natId, -40);
            useDiplomacyStore.getState().applyDelta(natId, sov, -25);
            notify('MILITARY', 'CRITICAL', `${nationName(natId)} wins its independence`, `${nationName(sov)} withdraws. The two will be bitter for decades.`);
          } else if (progress <= -100) {
            delete independenceWars[natId];
            support[natId] = 20;
            notify('MILITARY', 'HIGH', `The war for independence is lost`, `${nationName(sov)} restores control over ${nationName(natId)}. The movement is broken for now.`);
          } else {
            independenceWars[natId] = { ...w, progress };
          }
          mutated = true;
        }

        // 5. Funded campaigns drip support over their window.
        for (const [natId, c] of Object.entries(campaigns)) {
          const activeHours = Math.max(0, Math.min(gameHours, c.endsAt) - sliceStart);
          if (activeHours > 0) {
            support[natId] = Math.min(100, (support[natId] ?? 0) + c.perHour * activeHours);
            mutated = true;
          }
          if (gameHours >= c.endsAt) {
            delete campaigns[natId];
            mutated = true;
          }
        }

        // 6. Movement support drifts for the player's dependency.
        const pid = useSessionStore.getState().playerNation;
        if (pid && isDependency(pid) && !independenceWars[pid]) {
          const drift = (supportDriftPerYear(pid) / YEAR_HOURS) * dtHours;
          const cur = support[pid] ?? 0;
          const nv = Math.min(100, cur + drift);
          if (nv !== cur) {
            support[pid] = nv;
            mutated = true;
          }
        }

        // 7. Scheduled independence referendums resolve on their set date.
        for (const [natId, pr] of Object.entries(pendingReferendums)) {
          if (gameHours < pr.resolvesAt) continue;
          delete pendingReferendums[natId];
          mutated = true;
          const sov = sovereignOf(natId);
          const sup = support[natId] ?? 0;
          const relations = 30 - (tension[natId] ?? 0); // warm start, cools as you push
          const odds = referendumOdds(natId, sup, relations);
          if (referendumPasses(natId, pr.resolvesAt, odds)) {
            independent[natId] = true;
            independentChanged = true;
            // An amicable divorce: the ex-sovereign stays warm.
            useDiplomacyStore.getState().applyDelta(sov, natId, 12);
            useDiplomacyStore.getState().applyDelta(natId, sov, 12);
            notify('DIPLOMATIC', 'HIGH', `${nationName(natId)} votes for independence`, `${nationName(sov)} accepts it. The country now has its own army and its own foreign affairs.`);
          } else {
            tension[natId] = Math.min(100, (tension[natId] ?? 0) + 15);
            notify('DIPLOMATIC', 'MEDIUM', 'The vote is not accepted', `${nationName(sov)} rejects the result. Feelings harden and the two grow apart.`);
          }
        }

        // 8. Reintegration residue decays toward 0 (grudges and goodwill fade).
        const rDecay = (R.resentmentDecayPerYear / YEAR_HOURS) * dtHours;
        for (const k of Object.keys(resentment)) {
          const id = Number(k);
          const v = resentment[id];
          const nv = Math.abs(v) <= rDecay ? 0 : v - Math.sign(v) * rDecay;
          if (Math.abs(nv) < 0.5) delete resentment[id];
          else resentment[id] = nv;
          mutated = true;
        }

        if (mutated) {
          set({
            police,
            autonomy,
            breakaways,
            ops,
            resentment,
            support,
            tension,
            campaigns,
            pendingReferendums,
            independent,
            independenceWars,
            lastReintegration,
            rev: s.rev + 1,
          });
          if (independentChanged) setIndependentOverride(Object.keys(independent));
        }
      },

      reset: () => {
        set((s) => ({
          police: {},
          autonomy: {},
          breakaways: {},
          ops: {},
          resentment: {},
          boiling: {},
          support: {},
          tension: {},
          campaigns: {},
          pendingReferendums: {},
          independent: {},
          independenceWars: {},
          lastReferendum: {},
          lastReintegration: {},
          rev: s.rev + 1,
        }));
        setIndependentOverride([]);
      },
    }),
    {
      name: 'aetherion.politics.v1',
      storage: deferredStorage(), // written on the autosave (lib/deferredStorage)
      version: 2,
      migrate: (persisted, version) => {
        const p = (persisted ?? {}) as Record<string, unknown>;
        if (version < 2) {
          delete p.lastCampaignPush; // replaced by the campaigns drip
          return {
            ...p,
            ops: {},
            resentment: {},
            campaigns: {},
            pendingReferendums: {},
            lastReintegration: {},
          };
        }
        return p;
      },
      partialize: (s) => ({
        police: s.police,
        autonomy: s.autonomy,
        breakaways: s.breakaways,
        ops: s.ops,
        resentment: s.resentment,
        boiling: s.boiling,
        support: s.support,
        tension: s.tension,
        campaigns: s.campaigns,
        pendingReferendums: s.pendingReferendums,
        independent: s.independent,
        independenceWars: s.independenceWars,
        lastReferendum: s.lastReferendum,
        lastReintegration: s.lastReintegration,
      }),
      onRehydrateStorage: () => (state) => {
        // Campaign history must correct the static NE map as soon as we load.
        if (state) setIndependentOverride(Object.keys(state.independent));
      },
    },
  ),
);

/** Monthly: an AI government puts its own revolts down once the unrest that fed them has eased (long runs: a coup in Iran made all 217 of its provinces
 *  secede for good, and by year twelve a tenth of the world was in permanent revolt, because only the player could ever end an insurgency).
 *  A calm province's insurgency loses RECOVER.perMonth strength a month and ends at zero. Ours lose theirs the same way, unless they already run themselves. */
export const RECOVER = { perMonth: 12 };
let lastRecoverMonth = -1;
export function resetRecover() { lastRecoverMonth = -1; }
export function recoverBreakaways(gameHours: number): number {
  const month = Math.floor(gameHours / 720);
  if (month === lastRecoverMonth) return 0;
  const first = lastRecoverMonth < 0;
  lastRecoverMonth = month;
  if (first) return 0;
  const s = usePoliticsStore.getState();
  const me = useSessionStore.getState().playerNation;
  let next: typeof s.breakaways | null = null;
  let ended = 0;
  for (const [k, b] of Object.entries(s.breakaways)) {
    const p = getProvince(Number(k));
    if (!p || !p.nationId || s.ops[Number(k)] || (p.nationId === me && b.entrenched)) continue; // ours too: calm the people and the rebels lose them
    if (s.unrestOf(p) >= POLITICS.unrest.pacifyThreshold) continue;
    next ??= { ...s.breakaways };
    const strength = b.strength - RECOVER.perMonth;
    if (strength <= 0) { delete next[Number(k)]; ended++; if (p.nationId === me) notify('DOMESTIC', 'MEDIUM', `The revolt in ${p.name} dies down`, 'The people are calm and no longer hide the rebels. We hold it again.'); } else next[Number(k)] = { ...b, strength };
  }
  if (next) usePoliticsStore.setState((st) => ({ breakaways: next!, rev: st.rev + 1 }));
  return ended;
}
