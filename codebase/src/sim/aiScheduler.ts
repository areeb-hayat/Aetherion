/**
 * ============================================================================
 *  AETHERION — AI SCHEDULER  (time-sliced world simulation, main-thread side)
 * ============================================================================
 *  The architecture that keeps a 280-nation world cheap in a browser:
 *
 *    • DEPENDENCIES RUN NO AI — their foreign policy is their sovereign's
 *      (sim/sovereignty.effectiveForeignPolicyNation), so ~48 polities cost 0.
 *    • TIME-SLICING — work is budgeted per game-day and spread round-robin:
 *      a rotating window of provinces is scanned for unrest each day (plus the
 *      player's own, always), never the whole 49k-province world at once.
 *    • EVENT-DRIVEN RELATIONS — opinions are only touched when acted upon;
 *      the daily pass just DECAYS stored deltas toward baseline (grudges cool),
 *      which is O(sparse deltas), not O(N²).
 *    • LOD hooks — `thinkBudget` reserves the slot where full per-nation
 *      decision AI (great powers first) plugs in with the military system.
 *
 *  Driven by engineSingleton on worker snapshots; all game-time based, so real
 *  time and sim speed don't change outcomes.
 */
import { manpowerDay } from '@/store/manpower';
import { occupationSync, occupationWeek } from '@/store/occupation';
import { pillageBest } from '@/store/pillage';
import { resistanceWeek } from '@/store/resistance';
import { lossesDay } from '@/store/warLosses';
import { assimilationWeek } from '@/store/assimilation';
import { namesTurn } from '@/store/ownNames';
import { sweep } from '@/store/release';
import { standingWeek } from '@/store/standing';
import { usePolicyStore } from '@/store/policyStore';
import { goalsDay } from '@/store/goals';
import { aimsWeek } from '@/store/aims';
import { alliesSteps } from '@/store/allies';
import { plansDay } from '@/store/aiPlans';
import { greatMovesDay } from '@/store/greatMoves';
import { happeningsWeek } from '@/store/placeEvents';
import { frontPageWeek } from '@/store/frontPage';
import { unpaidWeek } from '@/store/unpaid';
import { homeWeek } from '@/store/home';
import { projectsWeek } from '@/store/projects';
import { producersWeek } from '@/store/producers';
import { victoriesSteps } from '@/store/victories';
import { filmWeek } from '@/store/film';
import { storiesWeek } from '@/store/stories';
import '@/store/nuclearLetters';
import { warFriendsWeek } from '@/store/warFriends';
import '@/store/atomHelp';
import { useWorldEvents, worldEventsWeek } from '@/store/worldEvents';
import { publishCommanders } from '@/store/command';
import { useTimeline } from '@/store/timeline';
import { useReputation } from '@/store/reputation';
import { tickPledges } from '@/store/pledges';
import { tickPretexts } from '@/store/pretexts';
import { tickAssaults } from '@/store/assault';
import { recoverBreakaways } from '@/store/politicsStore';
import { tickReign } from '@/store/reign';
import { useOrgStore } from '@/store/orgStore';
import { useWwpiStore } from '@/store/wwpiStore';
import { useWorldStore } from '@/store/worldStore';
import { useSessionStore } from '@/store/sessionStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { groundOf, useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useWarLedger } from '@/store/warLedger';
import { tickPrestige } from '@/store/prestige';
import { influenceSteps } from '@/store/influenceIncome';
import { courtingSteps } from '@/store/courting';
import { pressOn, warOpen } from '@/store/quarrel';
import { useSimStore } from '@/store/simStore';
import { gameDate } from '@/lib/format';

const nationName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
import { ACTING_POWERS, chooseMove } from '@/sim/aiForeignPolicy';
import { chooseOperation } from '@/sim/aiCovert';
import { effectiveForeignPolicyNation } from '@/sim/sovereignty';
import { useEconomyStore } from '@/store/economyStore';
import { isInsurgencyLevel } from '@/sim/unrest';
import { WAR } from '@/config/diplomacy';
import { BRIEFING } from '@/config/briefing';
import { composeBriefing } from '@/sim/briefing';
import { coalitionTick } from '@/sim/coalition';
import { statecraftSteps, tradersSteps } from '@/store/statecraft';
import { SECESSION } from '@/config/diplomacyDictionary';
import { POLITICS } from '@/config/autonomy';
import { useMoods } from '@/store/moods';
import { TURN_DAYS } from '@/config/stockpiles';
import '@/store/peaceTable';
import '@/store/dealDesk';
import '@/store/leases';
import { dialogueTick } from '@/sim/dialogueEngine';
import { yearsElapsed } from '@/sim/growth';
import { useBriefingStore } from '@/store/briefingStore';
import { useDilemmas } from '@/store/dilemmas';
import { PASS_DAY, useRegimeStore } from '@/store/regimeStore';
import { useCovertStore } from '@/store/covertStore';
import { useNuclearStore } from '@/store/nuclearStore';
import { useArmsStore } from '@/store/armsStore';
import { useMemoryStore } from '@/store/memoryStore';
import { useUnitStore } from '@/store/unitStore';
import { landWarSteps } from '@/store/landWar';
import { crewTurn } from '@/store/roadCrew';
import { damTurn } from '@/store/dams';
import { useRoadStore } from '@/store/roadStore';
import { buildingsDay, publishLate } from '@/store/buildings';
import { peoplesPolitics } from '@/store/peoplesTurn';
import { scorchWeek } from '@/store/aiNeeds';
import { proxyWeek } from '@/store/proxy';
import { seatsDay } from '@/store/seats';
import { pleasSteps } from '@/store/placeNeeds';
import { outrageTurn } from '@/store/outrage';
import { disastersWeek } from '@/store/disasters';
import { razeTurn } from '@/store/raze';
import { campsTurn } from '@/store/camps';
import { lawsTurn, peoplesSteps } from '@/store/peoples';
import { provincesSteps } from '@/store/provinceLife';
import { shieldsDay } from '@/store/shields';
import { bites, running, type Bits } from '@/sim/bits';
import '@/store/buildingWork';
import '@/store/researchGround';
import { tickResearch } from '@/store/research';
import { tickWarfare } from '@/store/warfare';
import { useStatsStore } from '@/store/statsStore';
import { airWarSteps } from '@/store/airWar';
import { navalWarSteps } from '@/store/navalWar';
import { marketWatchDay } from '@/store/marketWatch';
import { tradeBooks, tradeDay } from '@/store/tradeTurn';
import { chartCoasts } from '@/store/tradeLanes';
import { stockpilesDay } from '@/store/stockpiles';
import { tradeView } from '@/sim/tradeView';
import { publishTradeView, tradeOf, resetTrade } from '@/sim/trade';
import { resetPops } from '@/sim/popsView';
import { TRADE_MODEL } from '@/config/trade';
import { AI_STATE } from '@/config/aiDictionary';
import { aiSayDay, offerUs } from '@/store/aiStatecraft';
import { temperOf } from '@/store/aiTemper';
import { aimAs } from '@/store/tradeActs';
import { useNotificationStore } from '@/store/notificationStore';
import type { Severity } from '@/types';

/** Per-game-day work budgets. */
const BUDGET = {
  globalUnrestScan: 400, // rotating window over all land provinces
  playerUnrestScan: 800, // cap on the player's own provinces per day
  /** Powers that take a foreign-policy decision each game-day. At four a day
   *  the ~110 acting powers each think about once a month, which is the pace
   *  diplomacy moves at anyway — and it keeps the daily pass under a
   *  millisecond. */
  foreignPolicy: 4,
} as const;

let lastHours = -1;
let dayAccum = 0;
let landIds: number[] = [];
let landIdsKey = -1;
let playerIds: number[] = [];
let playerKey = '';

/** Dev-visible counters (window.__aiSched) proving the budget holds. */
const stats = { days: 0, scanned: 0, insurgencies: 0, decayed: 0, moves: 0 };
if (import.meta.env.DEV) (window as unknown as { __aiSched: typeof stats }).__aiSched = stats;

function landProvinceIds(): number[] {
  const world = useWorldStore.getState();
  if (landIdsKey !== world.provinceCount) {
    landIds = [];
    world.provinces.forEach((p) => {
      if (!p.isSea && p.nationId && (p.data.population || 0) > 0) landIds.push(p.id);
    });
    landIdsKey = world.provinceCount;
  }
  return landIds;
}

function playerProvinceIds(): number[] {
  const pid = useSessionStore.getState().playerNation ?? '';
  const world = useWorldStore.getState();
  // Keyed on the SOVEREIGNTY revision as well: a peace can hand the player
  // provinces or take them away, and an index built before one scans ground
  // that is no longer theirs while ignoring ground that is.
  const key = `${pid}:${world.provinceCount}:${world.sovereigntyRev}`;
  if (playerKey !== key) {
    // Filtered out of the land list rather than walked out of all 56k provinces
    // a second time: the player's provinces are a subset of it by definition,
    // and this pair of walks is the whole cost of a campaign's first game-day.
    const ids = landProvinceIds();
    playerIds = pid ? ids.filter((id) => world.provinces.get(id)?.nationId === pid) : [];
    playerKey = key;
  }
  return playerIds;
}

/** Scan a set of province ids for insurgency triggers. */
function scanUnrest(ids: number[], from: number, count: number): number {
  const world = useWorldStore.getState();
  const politics = usePoliticsStore.getState();
  const n = ids.length;
  if (n === 0) return 0;
  let scanned = 0;
  // A country comes apart a province at a time (spec 20.6): whoever lost one keeps the others for the next turns (config/autonomy revoltEvery).
  let torn: Map<string, number> | null = null;
  const turn = useSimStore.getState().gameHours - POLITICS.unrest.revoltEvery * TURN_DAYS * 24;
  for (let i = 0; i < Math.min(count, n); i++) {
    const p = world.provinces.get(ids[(from + i) % n]);
    if (!p) continue;
    scanned++;
    const u = politics.unrestOf(p);
    const over = isInsurgencyLevel(u);
    if (!over && politics.boiling[p.id] === undefined) continue;
    if (!politics.breakaways[p.id] && politics.boil(p.id, over)) {
      if (!torn) {
        torn = new Map();
        for (const [id, b] of Object.entries(politics.breakaways)) if (b.since > turn) { const o = world.provinces.get(Number(id))?.nationId ?? ''; torn.set(o, (torn.get(o) ?? 0) + 1); }
      }
      if ((torn.get(p.nationId) ?? 0) >= SECESSION.perTurn) continue;
      torn.set(p.nationId, (torn.get(p.nationId) ?? 0) + 1);
      politics.triggerInsurgency(p.id, u);
      stats.insurgencies++;
    }
  }
  return scanned;
}

/** One game-day of budgeted world work.
 *
 *  `day` is the CAMPAIGN date, not a counter of passes: every rotating window
 *  below is derived from it, so a reloaded save resumes the same rotation it
 *  was on and replaying a campaign reproduces it exactly. A session-lifetime
 *  counter made the world's diplomacy depend on how long the app had been
 *  open. */
function* dailyPass(day: number): Bits {
  stats.days++;

  // 1. Player's provinces first, on their own rotating window. Scanning from
  //    index 0 every day meant a nation with more provinces than the budget —
  //    China has 2,369 — never had its 801st province looked at ONCE. A large
  //    nation now cycles more slowly rather than partially, which is the whole
  //    point of a budget.
  const pids = playerProvinceIds();
  stats.scanned += scanUnrest(
    pids,
    pids.length ? (day * BUDGET.playerUnrestScan) % pids.length : 0,
    BUDGET.playerUnrestScan,
  );

  // 2. Rotating window over the whole world (the long tail of nations).
  yield;
  const ids = landProvinceIds();
  stats.scanned += scanUnrest(ids, ids.length ? (day * BUDGET.globalUnrestScan) % ids.length : 0, BUDGET.globalUnrestScan);

  // 3. Grudges cool: decay ALL stored opinion deltas toward baseline. The map
  //    is sparse (only pairs someone acted on), so this stays trivially cheap.
  yield;
  const deltas = useDiplomacyStore.getState().deltas;
  const keys = Object.keys(deltas);
  if (keys.length) {
    useDiplomacyStore.getState().decayBatch(keys, WAR.decayPerYear / 360);
    stats.decayed = keys.length;
  }

  // 4. The world conducts its own foreign policy: a rotating handful of the
  //    powers named in blocs.json each take at most one action from the same
  //    catalogue the player uses (sim/aiForeignPolicy). War is not on their
  //    menu until there is a military system to resolve one.
  const player = playerActor();
  const think = ACTING_POWERS.length ? (day * BUDGET.foreignPolicy) % ACTING_POWERS.length : 0;
  for (let i = 0; i < BUDGET.foreignPolicy && ACTING_POWERS.length > 0; i++) {
    const actor = ACTING_POWERS[(think + i) % ACTING_POWERS.length];
    // The player's nation is the PLAYER's. Without this the AI conducted its
    // diplomacy for it — a ten-year US campaign signed trade deals, sanctioned
    // China and declared war on Cuba in the player's name, 124 moves nobody
    // chose. A dependency the player speaks for is the player's too.
    if (player && effectiveForeignPolicyNation(actor) === player) continue;
    yield;
    // ...and, on the same think, its covert hand (GDD 19.1, sim/aiCovert):
    // at most one new operation, against someone it is hostile to.
    const op = chooseOperation(actor, day, player);
    if (op) useCovertStore.getState().launchFor(op.actor, op.kind, op.target, op.reach);
    const move = chooseMove(actor, day, player);
    if (!move) continue;
    if (move.action.effect.war && !warOpen(move.actor, move.target)) { pressOn(move.actor, move.target, groundOf(move.actor, move.target).words, true); continue; } // not yet: the quarrel goes a step further
    // goodwill toward us is put to us, not done to us (S11)
    if (move.target === player && move.action.id === 'improve') offerUs(move.actor, 'improve', move.motive);
    else useDiplomacyStore.getState().aiAct(move.actor, move.target, move.action.id, move.motive);
    if (move.action.id === 'sanctions') aimAs(move.actor, move.target, temperOf(move.actor).bold >= AI_STATE.aim.all, AI_STATE.aim.worth);
    stats.moves++;
  }
  yield* aiSayDay(day);
}

/* ---- the job queue: a game-day's phases, spread over the frames between ----
 *
 *  A whole game-day's work (~20 phases: the land war, the market, the AI's
 *  foreign policy, regimes...) used to run inside ONE snapshot callback, so at
 *  top speed one frame in ~20 carried 15-30ms and the rest carried nothing.
 *  Now every phase is a job on a FIFO queue and `pump` runs jobs until the
 *  frame's budget is spent. DETERMINISM: a job captures its own arguments
 *  (the day's clock, `dt`) when it is queued and the queue is strictly FIFO,
 *  so the sequence of state changes is the sequence the unsliced scheduler
 *  made, whatever the budget — a budget only moves WHERE the frame boundaries
 *  fall. `aiTick(h)` with no budget (headless checks, tests) drains
 *  everything and is byte-for-byte the old behaviour. */
/** A long job does its first part and hands back the rest, which runs next, before everything else that waits: the order is that of one long job. */
type Job = () => void | Job[];
let queue: Job[] = [];
let queueHead = 0;
/** Days of work the queue may fall behind before it stops being polite. */
const MAX_BACKLOG_DAYS = 2;
let pendingDays = 0;
export const jobStats = { pumps: 0, jobs: 0, maxPumpMs: 0, forced: 0, /** For measuring: told of every job and what it took. */ watch: null as ((job: Job, ms: number) => void) | null };

/** Run queued jobs until `budgetMs` of wall time is spent (always at least
 *  one). Returns the number of jobs still waiting. */
export function pumpAi(budgetMs = Infinity): number {
  const t0 = budgetMs === Infinity ? 0 : performance.now();
  jobStats.pumps++;
  running.id = jobStats.pumps;
  try { while (queueHead < queue.length) {
    const job = queue[queueHead++], at = jobStats.watch ? performance.now() : 0, rest = job();
    if (jobStats.watch) jobStats.watch(job, performance.now() - at);
    if (rest?.length) queue.splice(queueHead, 0, ...rest);
    jobStats.jobs++;
    if (budgetMs !== Infinity && performance.now() - t0 >= budgetMs) break;
  } } finally { running.id = 0; }
  if (queueHead >= queue.length) {
    queue = [];
    queueHead = 0;
    pendingDays = 0;
  }
  if (budgetMs !== Infinity) jobStats.maxPumpMs = Math.max(jobStats.maxPumpMs, performance.now() - t0);
  return queue.length - queueHead;
}

/** The monthly passes keep their own clocks (each runs when it is due), but they used to fall due on the same day, so one game-day in thirty
 *  cost five times the others and broke the frame. Each is offered the world only on its own day of the month (S0, docs/RUN_LOG.md). */
const onMonthDay = (today: number, offset: number, fn: Job): Job => () => { if (today % 30 === offset) fn(); };

/** Work that is done once a week and that nobody waits for on the last day has a day of its own, so that the week's work does not all fall on one day. Done as soon as that day is reached, however far the clock moved. */
const onWeekDay = (today: number, was: number, offset: number, fn: Job): Job => () => (Math.floor((today - offset) / 7) > Math.floor((was - offset) / 7) ? fn() : undefined);

/** Reset internal clocks (fresh campaign or engine restart). */
export function initAiScheduler(gameHours: number) {
  queue = [];
  queueHead = 0;
  pendingDays = 0;
  lastHours = gameHours;
  dayAccum = 0;
  lastTradePass = -1;
  resetTrade();
  // Memoised per game-DAY, so a new campaign or a loaded save on the same day
  // would otherwise be served the last campaign's classes.
  resetPops();
}

/** Advance the world to `gameHours` and do as much of the work as the budget allows; the rest waits for pumpAi. Says how many jobs are left. */
export function aiTick(gameHours: number, budgetMs = Infinity): number {
  if (lastHours < 0) {
    lastHours = gameHours;
    return 0;
  }
  const dt = gameHours - lastHours, dayBefore = Math.floor(lastHours / 24), dayNow = Math.floor(gameHours / 24);
  if (dt < 1) return queue.length - queueHead; // less than a game-hour: nothing to do
  lastHours = gameHours;

  const push = (j: Job) => void queue.push(j);
  push(() => { running.day++; });
  // Continuous processes (police decay, insurgency growth, wars advancing to
  // their conclusions, operations resolving, construction delivering + effect
  // ramps filling, sovereign finance accruing: bonds, loans, IMF tranches).
  push(() => usePoliticsStore.getState().tickPolitics(gameHours, dt));
  push(() => useDiplomacyStore.getState().tickWars(gameHours));
  push(onWeekDay(dayNow, dayBefore, 5, () => useMoods.getState().tick(gameHours)));
  push(() => useEconomyStore.getState().tickEconomy(gameHours));

  // Budgeted daily pass (catch up at most 3 days per call after a long stall).
  dayAccum += dt;
  if (dayAccum >= 24) {
    const whole = Math.floor(dayAccum / 24);
    dayAccum -= whole * 24;
    const today = Math.floor(gameHours / 24);
    // Catch up at most 3 days after a long stall — the most RECENT three, so
    // the world resumes on today's rotation rather than an old one.
    for (let i = Math.min(3, whole) - 1; i >= 0; i--) push(bites(() => dailyPass(today - i)));
    pendingDays++;
    // Who else fights (GDD Ch.05). Runs only for wars in their first three
    // days, so it costs nothing on an ordinary game-day.
    push(() => coalitionTick(gameHours, yearsElapsed(gameHours), ACTING_POWERS));
    // The Global Stability Monitor (GDD 4.2): how near is a general war.
    push(() => useWwpiStore.getState().tickWwpi(gameHours));
    // Votes close, and what they decided starts to bite (the UN and clubs).
    push(() => useOrgStore.getState().tickOrgs(gameHours));
    // What the world is asking the player (GDD Ch.06): offers lapse, and at
    // most one new one is made a day.
    push(() => dialogueTick(gameHours, ACTING_POWERS));
    // Who is still in charge (GDD Ch.21). Monthly off the campaign clock, and
    // it returns immediately on the other twenty-nine days.
    // The evidence against every covert operation (GDD 19.1), and whoever is
    // caught. Before the regime pass, so a coup the sponsor was exposed
    // funding is not one it gets credit for.
    push(() => useCovertStore.getState().tickCovert(gameHours));
    // Weapons programmes advance, and the world answers what it learns
    // (GDD Ch.17).
    push(bites(() => useNuclearStore.getState().nuclearDay(gameHours)));
    // Arms deliveries land, and sellers decide whether to keep sending parts
    // (GDD Ch.09).
    push(() => useArmsStore.getState().tickArms(gameHours));
    push(() => useMemoryStore.getState().tickMemory(gameHours));
    // The player's standing before the world: peace and a solvent state earn a little each month (store/prestige).
    push(() => {
      const me = playerActor();
      if (!me) return;
      const atWar = Object.keys(useDiplomacyStore.getState().wars).some((pk) => pk.split('|').includes(me));
      tickPrestige(gameHours, atWar, useSimStore.getState().treasury >= 0);
    });
    push(() => useUnitStore.getState().tickUnits(gameHours));
    // Roads and highways laid between districts open (slice 12b).
    push(() => {
      if (useRoadStore.getState().tick(gameHours)) useEconomyStore.getState().recompute(); crewTurn();
      if (Math.floor(gameHours / 24) % 7 === 0) damTurn(gameHours);
    });
    // Buildings finish, are repaired or ruined; a month's worth of what they add up to (P-040).
    // Three jobs, not one: on the first day of a campaign each has a month's work for every country.
    push(() => tickResearch(gameHours));
    push(() => tickWarfare(gameHours));
    push(bites(() => shieldsDay(gameHours)));
    push(bites(function* () {
      if (yield* buildingsDay(gameHours)) useEconomyStore.getState().recompute();
    }));
    // The campaign's history, once a month (feeds the statistics page only).
    push(onMonthDay(today, 15, () => useStatsStore.getState().tick(gameHours)));
    // The player's wars, fought on the map (WAR_MODEL slice 3).
    push(() => publishCommanders(gameHours));
    push(() => useTimeline.getState().watch(gameHours));
    push(() => useReputation.getState().watch(gameHours));
    push(() => tickPledges(gameHours));
    push(() => tickPretexts(gameHours));
    push(() => { tickAssaults(gameHours); });
    push(() => { recoverBreakaways(gameHours); });
    push(() => useDilemmas.getState().tick(gameHours));
    push(() => tickReign(gameHours));
    push(bites(() => statecraftSteps(gameHours, false))); // pacts, ultimatums, calls, talks others host, coalitions (S7): once a turn
    push(() => useWarLedger.getState().sync(gameHours)); // the war ledger opens and closes its records off the diplomacy store's wars (S1)
    // the war's day in the spec's order (section 0): the air first, then the sea, then the land battles under the sky they won
    push(bites(() => airWarSteps(gameHours)));
    push(bites(() => navalWarSteps(gameHours)));
    push(bites(() => landWarSteps(gameHours)));
    // the ground taken, the people called up, the regions, and what the player left to others (S12)
    push(() => seatsDay(gameHours)); // a fallen capital: the government moves (store/seats)
    push(() => { occupationSync(useUnitStore.getState().control); if (occupationWeek(gameHours, pillageBest)) resistanceWeek(gameHours); assimilationWeek(gameHours); namesTurn(); sweep(); manpowerDay(gameHours); lossesDay(gameHours); });
    for (const job of [() => usePolicyStore.getState().turn(gameHours), () => standingWeek(gameHours), () => goalsDay(gameHours), () => homeWeek(gameHours), () => unpaidWeek(gameHours)]) push(() => { job(); });
    push(bites(() => pleasSteps(gameHours))); // what a place asks us for (store/placeNeeds)
    // these two keep no count of their own: once a turn, or help is paid for and friends turn cold seven times over
    push(onWeekDay(dayNow, dayBefore, 0, () => proxyWeek(gameHours)));
    push(onWeekDay(dayNow, dayBefore, 5, () => warFriendsWeek()));
    // what everybody's voice in the world brings in, and whom they court with it (store/influenceIncome): on the first day, for the last one has the week's reckoning
    push(onWeekDay(dayNow, dayBefore, 1, bites(() => influenceSteps(gameHours))));
    push(onWeekDay(dayNow, dayBefore, 1, bites(courtingSteps)));
    push(() => plansDay(gameHours, useWorldEvents.getState().luck)); // what each of the others is after (store/aiPlans)
    push(() => { greatMovesDay(gameHours); frontPageWeek(gameHours); happeningsWeek(gameHours); });
    push(onWeekDay(dayNow, dayBefore, 3, bites(() => alliesSteps(gameHours))));
    push(() => aimsWeek(gameHours)); // what this start set out to do (store/aims)
    // ...then the great works, ours and theirs, and the count of who is winning (docs/SPEC_SHIP.md 9 and 10)
    push(() => lawsTurn(gameHours));
    push(onWeekDay(dayNow, dayBefore, 2, bites(() => peoplesSteps(gameHours)))); // who lives where (store/peoples)
    push(onWeekDay(dayNow, dayBefore, 4, () => scorchWeek(Math.floor(gameHours / 168)))); // what a country leaves the enemy (store/aiNeeds)
    push(bites(() => peoplesPolitics(gameHours))); // who asks to leave, and what governments do (store/peoplesTurn)
    for (const job of [() => razeTurn(gameHours), () => outrageTurn(gameHours), () => disastersWeek(gameHours), () => campsTurn(gameHours)]) push(() => { job(); }); // towns razed and founded, and what the world does about it (store/raze, store/outrage)
    push(bites(() => provincesSteps(gameHours))); // where each country grows (store/provinceLife)
    for (const job of [() => projectsWeek(gameHours), onWeekDay(dayNow, dayBefore, 0, () => producersWeek(gameHours)), bites(() => victoriesSteps(gameHours)), () => filmWeek(gameHours), () => storiesWeek(gameHours), () => worldEventsWeek(gameHours)]) push(job);
    // ...then, once a turn, trade: what still sails, by which way, and what is smuggled (S8). It reads who is blockaded; it never decides it.
    push(() => { const me = playerActor(); chartCoasts(me && !ACTING_POWERS.includes(me) ? [me, ...ACTING_POWERS] : ACTING_POWERS, 2); });
    push(() => tradeDay(gameHours));
    // ...and the market prices what the wars took off it (GDD 14.2).
    push(() => marketWatchDay(gameHours));
    // ...and, once a turn, every depot takes in what is made and bought and gives out what is burnt (brief 3).
    push(() => publishLate(gameHours));
    push(bites(() => stockpilesDay(gameHours)));
    push(bites(() => tradersSteps(gameHours))); // offers, orders, arms and used arms, with the stocks as they now stand
    if (today % 30 === PASS_DAY) push(bites(() => useRegimeStore.getState().regimesDay(gameHours)));
    // Has our own service found a plot against us yet? (GDD 26.6) Daily,
    // because a warning that waits for the monthly pass is a month late.
    push(() => useRegimeStore.getState().watchPlots(gameHours));
    // ...and how the wars are ENDING (GDD Ch.28). Every ten days: contact,
    // ceasefires decaying, tracks closing, treaties ratified or voted down, and
    // reparations paid. Ordered after the regime pass because a treaty is
    // ratified against the legitimacy that pass just published.
    push(() => useDiplomacyStore.getState().tickPeace(gameHours));
    // Who trades with whom (GDD Ch.11), and who answers a tariff with one.
    push(onMonthDay(today, 20, () => tradePass(gameHours)));
    push(onMonthDay(today, 25, () => fileBriefing(gameHours)));
  }

  // A campaign that cannot keep up (a long stall, a slow machine) catches up
  // in full rather than lag further behind: past the backlog, drain.
  if (pendingDays > MAX_BACKLOG_DAYS) {
    jobStats.forced++;
    return pumpAi();
  }
  return pumpAi(budgetMs);
}

/** The trade pass (GDD Ch.11).
 *
 *  Two jobs, both monthly and both cheap. It PUBLISHES the current view, so
 *  that `diplomacyStore` — which cannot import the module that builds one
 *  without a cycle — can still answer "what could they cut off?" for GDD 6.2's
 *  compliance term. And it lets the world answer a tariff.
 *
 *  Off the CAMPAIGN clock like every other window in this scheduler. */
let lastTradePass = -1;
function tradePass(gameHours: number) {
  const due = lastTradePass < 0 ? 0 : lastTradePass + TRADE_MODEL.everyDays * 24;
  if (gameHours < due) return;
  lastTradePass = gameHours;

  // Re-form the pattern against everything the world has done since the last
  // pass — the one place the matrix is allowed to cost what it costs.
  useDiplomacyStore.getState().refreshTrade();
  const view = tradeView();
  publishTradeView(view);
  tradeBooks();

  // RETALIATION. A tariff is answered by a tariff, at a share of what was
  // levied — not the whole of it, because matching exactly is an escalation and
  // most states stop short of one. Deterministic, like everything else here: a
  // replayed campaign starts the same trade wars on the same days.
  const d = useDiplomacyStore.getState();
  const T = TRADE_MODEL.tariff;
  const answers: { me: string; them: string; rate: number }[] = [];
  for (const [key, rate] of Object.entries(d.tariffs)) {
    const at = key.indexOf('>');
    const levier = key.slice(0, at);
    const target = key.slice(at + 1);
    // The target answers. If the target is the PLAYER, it does not — the player
    // answers for themselves, and a game that retaliated on their behalf would
    // be playing the interesting move for them.
    const player = useSessionStore.getState().playerNation;
    if (target === player || target === playerActor()) continue;
    const want = Math.min(TRADE_MODEL.tariff.max, rate * T.retaliationShare);
    if (want <= d.tariffOn(target, levier)) continue;
    // ...but only where there is something to answer with. A tariff on a
    // partner that buys nothing from you is a gesture nobody responds to.
    const theirs = tradeOf(target, view).partners.find((p) => p.id === levier);
    if (!theirs || theirs.share < T.retaliationFloor) continue;
    answers.push({ me: target, them: levier, rate: want });
  }
  for (const a of answers) {
    useDiplomacyStore.getState().setTariff(a.me, a.them, a.rate);
    const player = useSessionStore.getState().playerNation;
    if (a.them === player || a.them === playerActor()) {
      useNotificationStore.getState().push({
        id: crypto.randomUUID(),
        gameDate: gameDate(gameHours),
        category: 'ECONOMIC',
        severity: 'MEDIUM',
        headline: `${nationName(a.me)} answers our tariff`,
        detail: `A ${Math.round(a.rate * 100)}% duty on our goods. Both sides now sell less to the other, which is what a trade war is.`,
      });
    }
  }
}

/** The standing report, on its cadence.
 *
 *  Off the CAMPAIGN CLOCK, like every other window in this scheduler: a
 *  reloaded save has to be due for its next briefing at the same moment it was
 *  before, and a replayed campaign must file the same briefings on the same
 *  days. `lastFiled` starts at -1 so the first one lands a month in rather
 *  than on day one, when there is nothing yet to report. */
function fileBriefing(gameHours: number) {
  const player = useSessionStore.getState().playerNation;
  if (!player) return;
  const b = useBriefingStore.getState();
  const due = b.lastFiled < 0 ? BRIEFING.everyDays * 24 : b.lastFiled + BRIEFING.everyDays * 24;
  if (gameHours < due) return;

  const previous = b.history[0];
  const report = composeBriefing(player, gameHours, b.sinceOpinion ?? undefined, b.lastFiled);
  useBriefingStore.getState().file(report, { ...useDiplomacyStore.getState().deltas });

  // It arrives as one dispatch carrying its own worst line, so a month in which
  // the treasury started running out does not read like a month in which
  // nothing happened. The panel holds the rest.
  //
  // But a BRIEFING reports state and the WIRE reports change, and the toast is
  // on the wire. A country three months from insolvency is three months from
  // insolvency every month until it is not; shouting it twelve times a year at
  // CRITICAL is how a player learns to dismiss the one that matters. So the
  // dispatch carries the report's severity only when the report has ESCALATED
  // or found something new to say. Standing bad news still lands — quietly,
  // and in full, in the panel.
  const escalated =
    !previous || previous.headline !== report.headline || SEVERITY_RANK[report.severity] > SEVERITY_RANK[previous.severity];
  useNotificationStore.getState().push({
    id: crypto.randomUUID(),
    gameDate: report.date,
    category: 'GLOBAL',
    severity: escalated ? report.severity : 'INFO',
    headline: `Briefing — ${report.date}`,
    detail: report.headline,
  });
}

const SEVERITY_RANK: Record<Severity, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1, INFO: 0 };
