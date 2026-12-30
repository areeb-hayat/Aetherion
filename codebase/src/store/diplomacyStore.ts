/**
 * ============================================================================
 *  AETHERION — DIPLOMACY STORE  (sparse relationship state + the action engine)
 * ============================================================================
 *  Holds only DEVIATIONS from the derived baselines (sim/diplomacy.ts): directed
 *  opinion deltas, treaties, sanctions, severed ties, wars and casus belli — all
 *  sparse maps, persisted with the campaign. `opinionOf` composes baseline +
 *  delta + treaty/sanction modifiers on demand, so no NxN matrix ever exists.
 *
 *  `act` is the single choke point for diplomatic actions: it validates the
 *  action's requirements AND the counterparty's consent, prices it against the
 *  treasury, applies the effects, sets the cooldown, and fires a notification.
 *  The AI scheduler reuses the same primitives later.
 */
import { work } from '@/sim/buildingChannel';
import { newLandAt, settleShare } from '@/sim/homeChannel';
import { create } from 'zustand';
import { running } from '@/sim/bits';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import {
  ACTION_BY_ID, DONE_TO_US,
  type ActionDef,
  TREATY_LABEL,
  SANCTION_LABEL,
  type TreatyType,
  type SanctionType,
  bindsToFight,
} from '@/config/diplomacy';
import { RELATION, DIPLO_CALIBRATION, GROUNDS, PACTS, TABLE, VERBS, VERB_PRICE, WAR_COST, type GroundId } from '@/config/diplomacyDictionary';
import { statecraft } from '@/sim/statecraftChannel';
import { sanctionAimOf } from '@/sim/tradeChannel';
import { amongThem, FREE, minds, netLoss, warTide, type Agreed, type TermItem } from '@/sim/peaceTerms';
import { feel, freshness, goodwill, moveTrust } from '@/store/bonds';
import {
  pairKey,
  pactPartnersOf,
  dirKey,
  baselineOpinion,
  clampOpinion,
  modifierOpinion,
  stance,
  hostilityCasusBelli,
  inDefencePact,
  BLOC_POWERS,
  type PairMods,
} from '@/sim/diplomacy';
import { effectiveForeignPolicyNation, controls, sovereignOf, isSovereign } from '@/sim/sovereignty';
import { useSessionStore } from '@/store/sessionStore';
import { declareBlock } from '@/sim/escalationChannel';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useNotificationStore, WORLD_DESK } from '@/store/notificationStore';
import { endReign } from '@/store/reign';
import { nationLedger } from '@/sim/nationLedger';
import {
  advanceWar,
  belligerents,
  newWar,
  outcomeOf,
  recoverExhaustion,
  sideOf,
  wearinessOf,
  type Side,
  type War,
  type WarOutcome,
} from '@/sim/war';
import { WAR_RULES } from '@/config/war';
import { COALITION } from '@/config/coalition';
import { DIALOGUE } from '@/config/dialogue';
import { PEACE, TRACKS, type Track, type Channel } from '@/config/peace';
import { TRADE_MODEL } from '@/config/trade';
import { liveDependency } from '@/sim/trade';
import {
  type Peace,
  type PeaceView,
  type Terms,
  allAgreed,
  closure,
  erodePressure,
  findChannel,
  humiliation,
  openingGaps,
  ratifies,
  exhaustionOf,
  frontFor,
  stabilityDecay,
  tablePressure,
  termsOf,
  trackAgreed,
  willTalk,
} from '@/sim/peace';
import { cachedLegitimacy, familyOf } from '@/sim/regime';
import { governmentFor } from '@/sim/economy';
import { treatyVerdict, type DiplomacyView } from '@/sim/dialogue';
import { TERRITORY } from '@/config/territory';
import {
  spoilsFrom,
  occupationUnrest,
  claimExpired,
  type Annexation,
  spoilsFromOccupation,
} from '@/sim/territory';
import { getNationStat } from '@/features/menu/nationStats';
import { yearsElapsed } from '@/sim/growth';
import { warningOf, tiesFrom, hasBackchannel, humintDepth, coverage as intelCoverage } from '@/sim/intelligence';
import { spendTreasury } from '@/engine/engineSingleton';
import { gameDate, money } from '@/lib/format';
import type { Severity } from '@/types';
import { noteMemory, epochalOpinion } from '@/sim/memoryChannel';
import { fearOpinion, fearOpinionAtMost } from '@/sim/fearChannel';
import { mapFront, occupiedBy } from '@/sim/controlChannel';
import { NEUTRALS, MEDIATION } from '@/config/neutrality';
import { GAME } from '@/config/victories';
import { turnsText } from '@/lib/turnText';
import { priceOf } from '@/config/influence';
import { QUARREL } from '@/config/quarrel';
import { embargoHook, quarrelOf } from '@/store/quarrelState';
import { lacksInfluence, payInfluence } from '@/store/influence';
import { PRESTIGE, prestigeOf, spendPrestige, gainPrestige, losePrestige } from '@/store/prestige';
import { peaceFelt } from '@/store/warMood';
import { aiMoney, aiPay, aiReceive } from '@/store/aiTreasury';
import { useAllies } from '@/store/allyState';

export interface ActResult {
  ok: boolean;
  reason?: string;
}

export interface Availability {
  ok: boolean;
  reason?: string;
  cost: number;
  /** Hours until the cooldown lapses (0 when ready). */
  cooldownHours: number;
  /** Plain words the screen shows beside the button (a war with no grounds says what it costs). */
  note?: string;
  /** Standing a war costs us. */
  prestige?: number;
  /** Influence the act costs (config/influence). */
  influence?: number;
}

/** Why we would fight, how good the world finds it (0 to 1), in words. */
export interface Ground { id: GroundId; good: number; words: string }
/** What starting this war costs before the first shot (D2 WAR_COST). */
export interface WarPrice { ground: Ground; size: number; prestige: number; stability: number; turns: number; anger: number; /** Steps of the quarrel skipped. */ skip: number; says: string }

interface DiplomacyState {
  /** Directed opinion deviations from baseline: "A>B" → −200..200. */
  deltas: Record<string, number>;
  /** Undirected treaties: "A|B" → treaty types in force. */
  treaties: Record<string, TreatyType[]>;
  /** Directed sanctions: "A>B" → sanction types A imposes on B. */
  sanctions: Record<string, SanctionType[]>;
  /** Tariffs `A` levies on goods from `B`, keyed "A>B", 0..TRADE_MODEL.tariff.max
   *  (GDD Ch.11). Bilateral policy, so it lives on the same shelf as treaties
   *  and sanctions rather than in the economy store — which also keeps
   *  `sim/tradeView` free of an import cycle. */
  tariffs: Record<string, number>;
  /** The trade pattern's revision. The gravity matrix in `sim/trade` is
   *  memoised against it, and rebuilding that matrix costs ~35ms, so what turns
   *  this decides what the model costs.
   *
   *  It turns on the monthly TRADE PASS, and on a tariff — nothing else.
   *  Measured: keyed on every treaty, sanction and war as well, the world's own
   *  diplomacy rebuilt it several times a game-day and put the 95th-percentile
   *  day at 61.9ms against a 16.7ms frame. That was also the wrong MODEL, not
   *  merely the expensive one: trade patterns do not re-form on the day a
   *  sanction is announced, they re-form over months, which is exactly what a
   *  monthly pass says. A tariff is the exception because the player sets one
   *  and has to see what it did. */
  tradeRev: number;
  /** Peace processes in flight, by war pair key (GDD Ch.28). Sparse: a war
   *  appears here only once somebody has opened contact, and a record OUTLIVES
   *  its war — the reparations schedule runs for years after the signature. */
  peace: Record<string, Peace>;
  lastPeaceTick: number;
  /** A humiliating treaty ratified by decree ties the leader's prestige to it
   *  (GDD 28.6). regimeStore reads it; it cannot be pushed there, because
   *  regimeStore already reads this store and a call back would be a cycle. */
  /** `span`: it fades over so many hours. `war`: a war without a good reason, not a bitter peace. */
  regimeEffects: Record<string, { amount: number; until: number; span?: number; war?: boolean }>;
  /** Undirected severed diplomatic ties. */
  severed: Record<string, true>;
  /** Undirected active wars: a FRONT and two exhausted countries (sim/war).
   *  It used to be `true` — a flag that cut trade and then sat there for ever. */
  wars: Record<string, War>;
  /** Exhaustion still fading after a war ended: nation → 0..1. A country does
   *  not walk out of a war rested. */
  warFatigue: Record<string, number>;
  /** gameHours of the last war advance (daily granularity). */
  lastWarTick: number;
  /** Campaign year of the last revanchist-claim sweep. In the STATE and not a
   *  module variable, for the reason `dailyPass` learned the hard way: module
   *  state makes the world depend on how long the app has been open, and a
   *  reloaded save resumes on a different footing than it left. */
  lastClaimSweep: number;
  /** One-shot economic consequences of a peace: nation -> multiplier on its
   *  growth scar. Consumed by economyStore's daily growth tick, which is what
   *  owns the scar — a queue rather than a call, so the two stores stay free
   *  of an import cycle and the order stays deterministic. */
  peaceEffects: Record<string, number>;
  /** Every province that has changed hands, provinceId → who lost it, who
   *  holds it and when (sim/territory). This is the campaign's whole deviation
   *  from the world as shipped: `world.json` is never rewritten, and replaying
   *  this record over a fresh load reproduces the map exactly. */
  annexations: Record<number, Annexation>;
  /** Directed casus belli: "A>B" → human-readable justification. */
  casusBelli: Record<string, string>;
  /** What kind of reason each one is (config/diplomacyDictionary GROUNDS). */
  grounds: Record<string, GroundId>;
  /** "A>B:actionId" → gameHours at which the action is usable again. */
  cooldowns: Record<string, number>;
  /** Bumped on every mutation — UI/overlay subscription key. */
  rev: number;

  opinionOf: (a: string, b: string) => number;
  /** Is `opinionOf(a, b)` above `floor`? The same answer, without working out who fears whom when it is already no. */
  opinionAbove: (a: string, b: string, floor: number) => boolean;
  pairMods: (a: string, b: string) => PairMods;
  hasCasusBelli: (a: string, b: string) => boolean;
  availability: (actionId: string, target: string) => Availability;
  /** `share`: how much of the act is done (sanctions aimed at some goods only), 0 to 1: it is taken that much less badly. */
  /** `share`: how much of the act it is (sanctions on some goods only); `sum`: the money we chose to send, where that is ours to choose. */
  act: (actionId: string, target: string, share?: number, sum?: number) => ActResult;
  /** The AI scheduler's entry point: an acting power moves. Same effects and
   *  cooldowns as the player's `act`, no treasury (AI treasuries aren't
   *  modelled) and a dispatch only when the player is on the receiving end. */
  aiAct: (actor: string, target: string, actionId: string, motive?: string) => void;
  addCasusBelli: (a: string, b: string, reason: string, kind?: GroundId) => void;
  dropCasusBelli: (a: string, b: string) => void;
  /** A treaty ends: its term is up, notice has run, or somebody tore it up. */
  endTreaty: (a: string, b: string, treaty: TreatyType) => void;
  /** Terms both sides signed at the table go to be ratified; the guns stop meanwhile. */
  tableAgreed: (pairKey: string, agreed: Agreed, now: number) => boolean;
  applyDelta: (a: string, b: string, v: number) => void;
  /** The same for many countries at once: what they all think of `b` moves by `v`, written once. */
  applyDeltas: (who: readonly string[], b: string, v: number) => void;
  /** The WORLD reacts to an outrage: every other sovereign's opinion of
   *  `target` shifts by `amount` (sparse deltas — they cool via decayBatch). */
  worldReaction: (target: string, amount: number) => void;
  /** A government has changed hands: pull every delta the world holds ABOUT
   *  `id` toward the structural baseline by `factor` (sim/regime, GDD Ch.21).
   *  A new government in Ankara is not the old one, and every capital knows it.
   *
   *  Directed — what `id` thinks of everyone else is its own to carry forward —
   *  and one mutation for the whole thing. Doing it as one `applyDelta` per key
   *  copied the entire delta map per key and notified every subscriber with it;
   *  on a month when nine governments fell at once it took a single game-day to
   *  267ms against a 16.7ms frame. */
  regimeAmnesty: (id: string, factor: number) => void;
  /** Scheduler: move a batch of deltas toward 0 (grudges cool). */
  decayBatch: (keys: string[], amount: number) => void;
  /** Scheduler: advance every war a day at a time, and make peace when one
   *  ends. The only stateful thing the diplomacy layer does. */
  tickWars: (gameHours: number) => void;
  /** A power enters a war that was already being fought (sim/coalition
   *  decides; this commits it). Adds it to the side, moves the opinion of both
   *  camps, and files a dispatch. */
  joinWar: (pairKey: string, side: Side, id: string, bound: boolean, reason: string, now: number) => void;
  /** Many powers enter a war at once against one that has used nuclear
   *  weapons (GDD Ch.17). One write, not a hundred — and the gratitude is owed
   *  to the VICTIM they came to help, not passed round all hundred of them,
   *  which is what `joinWar` one by one did: measured, it seeded ~650 treaties
   *  in eight years out of a hundred states suddenly fond of each other. */
  intervene: (pairKey: string, side: Side, ids: string[]) => void;
  /** Something outside the daily advance has changed a war — a nuclear strike
   *  (GDD Ch.17). Pure `fn`, so the arithmetic stays in sim/. */
  bendWar: (pairKey: string, fn: (w: War) => War) => void;
  /** A power that was BOUND to fight has stayed home. `clause` distinguishes a
   *  defensive clause validly invoked (a small, forgivable cost) from a pact
   *  simply broken — which is paid to every partner it has, not only to the
   *  one it failed. GDD 5.3, the Ally Honor System. */
  standAside: (id: string, abandoned: string, clause: boolean, reason: string, now: number) => void;
  /** Record the aggressor's share of global support once the coalitions have
   *  settled (GDD 5.2 — what decides who sanctions whom). */
  setWarSupport: (pairKey: string, support: number) => void;
  /** Both sides have agreed to STOP FIGHTING (GDD Ch.06 + 28.4). This freezes
   *  the front and opens the peace process at its ceasefire stage; it does not
   *  end the war, because a ceasefire is not a peace and the difference is the
   *  whole of Ch.28. The war is still there, and it comes back if the talks
   *  fall over. */
  agreeCeasefire: (pairKey: string, opener: string, now: number) => boolean;

  /* -- the peace process (GDD Ch.28) -------------------------------------- */
  /** Signal willingness to talk (GDD 28.2). Finds the most deniable channel
   *  available and opens the pipeline at CONTACT. Returns the channel used, or
   *  null if there is no war to end or talks are already running. */
  openContact: (pairKey: string, opener: string, now: number) => Channel | null;
  /** Accept the other side's position on one track (GDD 28.5). Closes it
   *  immediately — on THEIR terms, which the settlement then reflects. */
  concedeTrack: (pairKey: string, track: Track, who: string) => boolean;
  /** Sign the ceasefire on for another term (GDD 28.4: ceasefires are
   *  time-limited "and require explicit renewal"). */
  renewCeasefire: (pairKey: string, now: number) => boolean;
  /** Walk away from the table. The ceasefire lapses and the war resumes. */
  abandonTalks: (pairKey: string, who: string, now: number) => boolean;
  /** The scheduler hook: advance every process, pay every instalment. */
  tickPeace: (gameHours: number) => void;

  /* -- tariffs (GDD Ch.11) ------------------------------------------------- */
  /** Set the tariff `me` levies on goods from `them`, 0..max. Clamped, and it
   *  costs the relationship in proportion. */
  setTariff: (me: string, them: string, rate: number) => void;
  /** The tariff `me` levies on `them`, 0 if none. */
  tariffOn: (me: string, them: string) => number;
  /** Turn the trade revision, so the gravity matrix re-forms. The scheduler's
   *  monthly pass calls it; nothing else should. */
  refreshTrade: () => void;
  /** The view `sim/peace` needs, assembled from this store and Ch.21. */
  peaceView: () => PeaceView;
  /** Hand back every province `holder` took from `claimant` — an ultimatum
   *  complied with, and the only route by which annexed ground goes home. */
  returnAnnexations: (holder: string, claimant: string) => number;
  /** Where `id` stands: whether it is fighting anyone, and how heavily its
   *  wars (current and just-ended) weigh on its provinces. One call, one pass —
   *  the unrest scan asks this for hundreds of provinces a game-day. */
  warStanding: (id: string) => { atWar: boolean; weariness: number };
  /** economyStore: take the one-shot scar owed to `id`, if any. */
  takePeaceEffect: (id: string) => number | null;
  /** Unrest a conquered province adds for resenting its new flag, 0 if it has
   *  never changed hands. Asked once per province by the unrest scan, so it is
   *  a lookup and nothing more. */
  occupationUnrest: (provinceId: number, gameHours: number) => number;
  /** Replay the annexation record onto a freshly loaded world — the borders a
   *  resumed campaign left behind. Called between `setWorld` and the renderer's
   *  first palette, so a saved conquest is on screen from the first frame. */
  applyAnnexations: () => void;
  reset: () => void;
}

/** The diplomatic state as the pure scorers in `sim/dialogue` want to read it.
 *  Built from a state snapshot rather than from `getState()` so it can be used
 *  inside a `set` without reading a half-applied store. */
function storeView(s: DiplomacyState): DiplomacyView {
  return {
    opinionOf: s.opinionOf,
    treatiesOf: (a, b) => s.pairMods(a, b).treaties,
    wars: Object.values(s.wars),
    annexations: s.annexations,
    hasCasusBelli: s.hasCasusBelli,
    dependencyOf: liveDependency,
    trustOf: statecraft().trust,
  };
}

/** The nation that conducts the player's foreign policy (self, or sovereign). */
export function playerActor(): string | null {
  const pid = useSessionStore.getState().playerNation;
  return pid ? effectiveForeignPolicyNation(pid) : null;
}

/** How long a peace binds the two who signed it. In a peace of ours it goes by the length of the campaign. */
const truceHours = (a: string, b: string): number => { const us = playerActor(); return (WAR_RULES.truceYears * 360 * 24) / (us && (a === us || b === us) ? GAME.truce : 1); };
const nationName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;

function notify(severity: Severity, headline: string, detail?: string, id: string = crypto.randomUUID()) {
  useNotificationStore.getState().push({
    id,
    gameDate: gameDate(useSimStore.getState().gameHours),
    category: 'DIPLOMATIC',
    severity,
    headline,
    detail,
  });
}

/** Apply one action's effects to the sparse relationship state. The single
 *  place the world's diplomacy actually changes — the player's `act` and the
 *  AI's `aiAct` share it, so a denunciation means the same thing whoever makes
 *  it. Pure: it derives the next state from the current one. */
/** GDD 27.3's weekly bleed with every bystander, for a war with no grounds:
 *  set so that by the first day such a war COULD end (`minimumDays`) the
 *  aggressor has already lost what a finished conquest costs it
 *  (`conquerorStanding`) — and it keeps bleeding at that rate. */
const unprovokedBleed = () => WAR_RULES.opinion.conquerorStanding / (WAR_RULES.minimumDays / 7);

const NO_ITEMS: readonly never[] = [];
const DIPLO_MOST = DIPLO_CALIBRATION.biggestMove;

/** A friendly act that warms them. Asking for help is friendly and still costs a little of their regard. */
const isWarm = (def: ActionDef) => def.kind === 'positive' && (def.effect.opinionThem ?? 0) >= 0;
/** The part of an act the feelings store keeps, and what the act does beyond feelings. Returns how the other leader bent it. */
function feelIt(def: ActionDef, actor: string, them: string, share = 1): number {
  const bend = statecraft().bend(them, def.id) * share;
  feel(actor, them, def.id, isWarm(def), bend);
  return bend;
}

/** How much of a usual act of help a sum is. */
export const aidShare = (sum: number, usual: number): number => Math.min(2, Math.sqrt(sum / Math.max(1, usual)));
export interface Foreseen { /** What they think of us, before and after; and we of them. */ theirs: [number, number]; ours: [number, number]; trust: number; prestige: number }
/** What an act of ours would do to how the two countries stand, without doing it. */
export function foresee(actionId: string, target: string, part = 1): Foreseen | null {
  const def = ACTION_BY_ID.get(actionId), me = playerActor(), them = effectiveForeignPolicyNation(target), s = useDiplomacyStore.getState();
  if (!def || !me || me === them) return null;
  const row = VERBS[def.id], share = freshness(me, them, def.id) * part, warm = isWarm(def), next = { ...s, ...applyEffects(s, def, me, them, useSimStore.getState().gameHours, statecraft().bend(them, def.id)) };
  const paper = (x: Pick<DiplomacyState, 'treaties' | 'sanctions' | 'severed' | 'wars'>): number => { const pk = pairKey(me, them), a = x.sanctions[dirKey(me, them)] ?? [], b = x.sanctions[dirKey(them, me)] ?? []; return modifierOpinion({ treaties: x.treaties[pk] ?? [], sanctions: [...a, ...b], severed: !!x.severed[pk], atWar: !!x.wars[pk], spared: s.pairMods(me, them).spared }); };
  const side = (a: string, b: string, by: number): [number, number] => {
    const kind = warm ? Math.min(RELATION.goodwillMost - goodwill(a, b), by * share) : 0;
    const now = s.opinionOf(a, b), raw = (next.deltas[dirKey(a, b)] ?? 0) - (s.deltas[dirKey(a, b)] ?? 0) + paper(next) - paper(s) + kind;
    return [now, clampOpinion(now + raw)];
  };
  return { theirs: side(them, me, (row.regard ?? 0) * statecraft().bend(them, def.id)), ours: side(me, them, row.ours ?? 0), trust: (row.trust ?? 0) * ((row.trust ?? 0) > 0 ? share : 1),
    prestige: (row.prestige ?? 0) + (def.effect.addTreaty ? (def.effect.addTreaty === 'ALLIANCE' ? PRESTIGE.gain.alliance : PRESTIGE.gain.treaty) : 0) - (def.effect.war ? warPrice(me, them, !!def.effect.undeclared).prestige : 0) };
}

/** The best reason `a` has to fight `b` now: what is on record, open hatred, or what the state of the world gives. */
export function groundOf(a: string, b: string): Ground {
  const ea = effectiveForeignPolicyNation(a), eb = effectiveForeignPolicyNation(b), s = useDiplomacyStore.getState(), k = dirKey(ea, eb);
  const all: Ground[] = [{ id: 'none', good: 0, words: GROUNDS.none.words }];
  const add = (id: GroundId, words: string = GROUNDS[id].words) => all.push({ id, good: GROUNDS[id].good, words });
  if (s.casusBelli[k]) add(s.grounds[k] ?? 'incident', s.casusBelli[k]);
  if (hostilityCasusBelli(s.opinionOf(ea, eb))) add('hostility');
  const live = statecraft().liveGround(ea, eb);
  if (live) add(live);
  return all.reduce((x, y) => (y.good > x.good ? y : x));
}
/** How big a war is for the country that starts it: their side's output against ours. */
export function warSize(actor: string, them: string): number {
  const ours = getNationStat(actor)?.gdp ?? 0, theirs = getNationStat(them)?.gdp ?? 0, [lo, hi] = WAR_COST.size;
  return ours > 0 ? Math.max(lo, Math.min(hi, Math.sqrt(theirs / ours))) : hi;
}
/** To answer an attack or a friend's call skips nothing. */
export const QUARREL_ANSWERS: ReadonlySet<GroundId> = new Set<GroundId>(['attacked', 'defendAlly', 'coalition', 'authorised', 'theirTroops', 'struckBase', 'shipSunk', 'blockade']);
export function warPrice(actor: string, them: string, undeclared = false): WarPrice {
  const ground = groundOf(actor, them), size = warSize(actor, them), bad = undeclared ? Math.max(0.5, 1 - ground.good) : 1 - ground.good;
  const resuming = statecraft().resuming(actor, them);
  const skip = QUARREL_ANSWERS.has(ground.id) ? 0 : 3 - (quarrelOf(actor, them)?.step ?? 0);
  const prestige = Math.round((WAR_COST.prestige + WAR_COST.noReason * bad) * Math.max(WAR_COST.prestigeFloor, Math.min(1, size))) + (resuming ? WAR_COST.resume.prestige : 0) + skip * QUARREL.skip.standing;
  const stability = Math.round(WAR_COST.stability * bad * size);
  const says = `Our reason: ${ground.words}. It costs ${prestige} standing${stability > 0 ? ` and ${stability} stability at home for ${WAR_COST.stabilityTurns} turns` : ''}.${skip > 0 ? ` We skip ${skip === 1 ? 'one step' : `${skip} steps`} of a quarrel, and the world sees it: ${skip * QUARREL.skip.standing} of that.` : ''}${ground.id === 'none' ? ' Every country thinks less of us, and the war counts as unprovoked: build a reason first (a border dispute, a claim, an ultimatum) to avoid it.' : ''}${resuming ? ' It also tears up the settlement we signed with them.' : ''}`;
  return { ground, size, prestige, stability, skip, turns: WAR_COST.stabilityTurns, anger: Math.min(1, size + WAR_COST.angerNoReason * bad), says };
}
let restsOwn: unknown = null, restsRun = 0;
/** What countries think of each other, to be added to: one copy for each run of the world's work (sim/bits). */
let feltOwn: unknown = null, feltRun = 0;
function ownDeltas(deltas: Record<string, number>): Record<string, number> {
  if (running.id && feltRun === running.id && feltOwn === deltas) return deltas;
  const mine = { ...deltas }; feltOwn = mine; feltRun = running.id;
  return mine;
}
function applyEffects(
  s: DiplomacyState,
  def: ActionDef,
  actor: string,
  them: string,
  now: number,
  bend = 1,
): Partial<DiplomacyState> {
  const pk = pairKey(actor, them);
  const dk = dirKey(actor, them);
  // Copy-on-write: each of these maps holds thousands of keys by mid-campaign,
  // and an ordinary action touches one or two of them. Copying all seven for
  // every AI move was the daily pass's single largest cost — and handing back
  // the SAME object for a map that did not change is what lets the readers
  // that key on its identity (the trade favour map, the industry pass) skip
  // work an unrelated action used to trigger.
  const e = def.effect;
  let deltas = s.deltas;
  // A friendly act is goodwill, which is capped and fades by itself (store/bonds, `feelIt`); a hostile one is a grudge, kept here.
  if (!isWarm(def) && (e.opinionSelf || e.opinionThem)) {
    deltas = ownDeltas(s.deltas);
    if (e.opinionSelf) deltas[dirKey(actor, them)] = (deltas[dirKey(actor, them)] ?? 0) + e.opinionSelf;
    if (e.opinionThem) deltas[dirKey(them, actor)] = (deltas[dirKey(them, actor)] ?? 0) + Math.max(-DIPLO_MOST, e.opinionThem * bend);
  }

  let treaties = s.treaties;
  if (e.addTreaty || e.removeTreaty || e.war) {
    let list = s.treaties[pk] ?? [];
    if (e.addTreaty && !list.includes(e.addTreaty)) list = [...list, e.addTreaty];
    if (e.removeTreaty) list = list.filter((t) => t !== e.removeTreaty);
    if (e.war) list = []; // war voids every treaty
    const was = s.treaties[pk] ?? [];
    if (list.length !== was.length || list.some((t, i) => t !== was[i])) {
      treaties = { ...s.treaties };
      if (list.length) treaties[pk] = list;
      else delete treaties[pk];
    }
  }

  let sanctions = s.sanctions;
  if (e.addSanction || e.removeSanction) {
    let mine = s.sanctions[dk] ?? [];
    if (e.addSanction && !mine.includes(e.addSanction)) mine = [...mine, e.addSanction];
    if (e.removeSanction) mine = mine.filter((x) => x !== e.removeSanction);
    const was = s.sanctions[dk] ?? [];
    if (mine.length !== was.length || mine.some((t, i) => t !== was[i])) {
      sanctions = { ...s.sanctions };
      if (mine.length) sanctions[dk] = mine;
      else delete sanctions[dk];
    }
  }

  let severed = s.severed;
  if (e.sever || e.restore) {
    severed = { ...s.severed };
    if (e.sever) severed[pk] = true;
    if (e.restore) delete severed[pk];
  }

  let wars = s.wars;
  let peace = s.peace;
  let casusBelli = s.casusBelli;
  let grounds = s.grounds;
  if (e.war) {
    wars = { ...s.wars };
    casusBelli = { ...s.casusBelli };
    // A new war tears up what was left of the last peace. Left standing, it froze the new war: the daily pass skips a war with a peace on it.
    if (peace[pk]) { peace = { ...peace }; delete peace[pk]; }
    // GDD Ch.22: war on a state you were sworn not to attack, or sworn to
    // defend, is a structural betrayal — an epochal memory, not a grudge.
    const sworn = (s.treaties[pk] ?? []).filter((t) => t === 'NAP' || bindsToFight([t]));
    if (sworn.length > 0 || inDefencePact(actor, them)) {
      noteMemory({ kind: 'BETRAYAL', victim: them, perpetrator: actor, what: `War declared on a state it was bound to by ${sworn.length ? sworn.map((t) => (t === 'NAP' ? 'a non-aggression pact' : 'alliance')).join(' and ') : 'a defence pact'}` });
    }
    // GDD 19's Strategic Warning Index, read off the world as it stood the
    // moment BEFORE the declaration — embassies still open, treaties intact.
    const warning = quarrelOf(actor, them)?.step === 3 ? 1 : warningOf(them, actor, yearsElapsed(now), tiesFrom(s)); // (in a Crisis both have called up their reserves)
    const cause = groundOf(actor, them);
    wars[pk] = { ...newWar(actor, them, now, warning), cause: cause.good };
    // GDD Ch.27: an attack with no declaration AND no grounds is unprovoked,
    // and the world counts every week of it. Grounds are read as they stood
    // the moment before: a standing claim, or hostility deep enough to be one.
    if (e.undeclared || actor === effectiveForeignPolicyNation(useSessionStore.getState().playerNation ?? '')) {
      if (!s.hasCasusBelli(actor, them) && !statecraft().liveGround(actor, them)) wars[pk] = { ...wars[pk], unprovoked: true };
    }
    // GDD Ch.07's PROTECTED STATUS: no grounds make a war on a benevolent
    // neutral anything but unprovoked — "diplomatically catastrophic".
    if (NEUTRALS[them] === 'BENEVOLENT') wars[pk] = { ...wars[pk], unprovoked: true };
    // An unprovoked-feeling attack hands THEM a standing justification.
    casusBelli[dirKey(them, actor)] = 'War of aggression against them';
    grounds = { ...s.grounds, [dirKey(them, actor)]: 'attacked' };
  }

  let cooldowns = s.cooldowns;
  if (def.cooldownDays > 0) {
    // one copy for each run of the world's work, without what has already passed
    if (!running.id || restsRun !== running.id || restsOwn !== cooldowns) { cooldowns = Object.fromEntries(Object.entries(cooldowns).filter(([, until]) => until > now)); restsOwn = cooldowns; restsRun = running.id; }
    cooldowns[`${dk}:${def.id}`] = now + def.cooldownDays * 24;
  }

  // NB: no `tradeRev` bump. A treaty or a sanction does move trade, and the
  // monthly pass is where it is picked up — see the field's own comment.
  return { deltas, treaties, sanctions, severed, wars, peace, casusBelli, grounds, cooldowns, rev: s.rev + 1 };
}

/** A war has ended. Settle it: terms, resentment, the world's opinion of a
 *  conqueror, and a dispatch that says what actually happened.
 *
 *  Indemnities move the PLAYER's treasury only. AI treasuries are not
 *  modelled, so charging one would be theatre — what an AI loser really pays
 *  is the scar and the standing, both of which are applied to everyone. */

/* ============================================================================
 *  THE PEACE PROCESS  (GDD Ch.28)
 * ==========================================================================*/

/** The talks are over and the war is not. Fires when a ceasefire's stability
 *  runs out, or when somebody walks away.
 *
 *  GDD 28.4 prices this deliberately: letting a ceasefire lapse "loses 20
 *  global alignment", because the world has just watched a state agree to stop
 *  and then not stop. */
function collapseTalks(
  get: () => DiplomacyState,
  set: (partial: Partial<DiplomacyState> | ((s: DiplomacyState) => Partial<DiplomacyState>)) => void,
  pk: string,
  blame: string | null,
  now: number,
  why: string,
) {
  const s = get();
  const talks = s.peace[pk];
  const war = s.wars[pk];
  set((st) => {
    const peace = { ...st.peace };
    delete peace[pk];
    const deltas = { ...st.deltas };
    if (blame) {
      const t = effectiveForeignPolicyNation(blame);
      useWorldStore.getState().nations.forEach((_n, id) => {
        if (id === t || !isSovereign(id)) return;
        const k = dirKey(id, t);
        deltas[k] = (deltas[k] ?? 0) + PEACE.ceasefire.collapseStanding;
      });
    }
    // GDD Ch.07: a mediator whose talks fail "may absorb blame from both
    // sides".
    if (talks?.mediator && war) {
      for (const side of [war.attacker, war.defender]) {
        const k = dirKey(side, talks.mediator);
        deltas[k] = (deltas[k] ?? 0) + MEDIATION.blame;
      }
    }
    return { peace, deltas, rev: st.rev + 1 };
  });
  if (!war || !talks) return;
  if (talks.mediator) statecraft().hosted(pk, talks.mediator, false);
  const involved = playerActor() === war.attacker || playerActor() === war.defender;
  pushWarDispatch(
    involved ? 'CRITICAL' : 'LOW',
    `The ceasefire between ${nationName(war.attacker)} and ${nationName(war.defender)} has collapsed`,
    `${blame ? `${nationName(blame)} ` : ''}${why}. The front is moving again, and both sides have had time to rest.`,
    now,
  );
}

/** Would `who` rather concede this track than go on? The AI's side of GDD
 *  28.5, and it is the same test the player is making: a track you are losing
 *  anyway is one you give away to get the rest.
 *
 *  Deterministic and deliberately narrow — a state concedes only when it is
 *  BOTH the losing side and out of road. A model that let a winner concede
 *  would be modelling generosity, which is not what ends wars. */
function wouldConcede(war: War, who: string, track: Track, gap: number): boolean {
  const side = sideOf(war, who);
  if (!side) return false;
  if (trackAgreed(gap)) return false;
  const losing = frontFor(war, side) < -WAR_RULES.milestones.breakthrough;
  const spent = exhaustionOf(war, side) >= WAR_RULES.breakingPoint;
  if (!losing && !spent) return false;
  // Recognition is the cheapest thing to sign away and territory the dearest,
  // so a state gives them up in that order as it runs out of options.
  const desperation = (losing ? 0.5 : 0) + (spent ? 0.5 : 0);
  return desperation >= PEACE.framework.concessionCost[track] * 2;
}


/** The treaty is ratified. The war ends on the terms the TABLE agreed, which is
 *  not the same thing as the terms the front would have taken — that difference
 *  is what the whole of GDD 28.5 exists to produce.
 *
 *  What follows the signature is GDD 28.7: reparations become a schedule rather
 *  than a cheque, and it runs for a decade, during which it can be broken. */
function signTreaty(
  get: () => DiplomacyState,
  set: (partial: Partial<DiplomacyState> | ((s: DiplomacyState) => Partial<DiplomacyState>)) => void,
  pk: string,
  war: War,
  terms: Terms,
  now: number,
) {
  // The war is over. Everyone who fought walks out tired — the same bookkeeping
  // `tickWars` does for a war that ended at the front, done here because this
  // one ended at a table.
  set((st) => {
    const wars = { ...st.wars };
    delete wars[pk];
    const warFatigue = { ...st.warFatigue };
    for (const side of ['attacker', 'defender'] as const) {
      const spent = side === 'attacker' ? war.attackerExhaustion : war.defenderExhaustion;
      for (const id of belligerents(war, side)) {
        const mine = id === war[side] ? spent : spent * COALITION.allyWearinessShare;
        warFatigue[id] = Math.max(warFatigue[id] ?? 0, mine);
      }
    }
    return { wars, warFatigue, rev: st.rev + 1 };
  });

  const agreed = get().peace[pk]?.agreed, host = get().peace[pk]?.mediator;
  if (host) statecraft().hosted(pk, host, true);
  if (agreed) return settleTable(get, set, pk, war, agreed, now);

  const outcome: WarOutcome = terms.winner
    ? { kind: 'capitulation', winner: terms.winner, loser: terms.loser! }
    : { kind: 'negotiated' };
  makePeace(get, set, war, outcome, now, { terms });

  const player = playerActor();
  const involved = player === war.attacker || player === war.defender;
  const shame = terms.loser ? humiliation(terms, terms.loser) : 0;

  set((st) => {
    const peace = { ...st.peace };
    const talks = peace[pk];
    if (!talks) return {};

    // GDD 28.7's schedule. The bill `makePeace` computed was paid as a lump;
    // what is scheduled here is the LONG-TERM part, which is what a defeated
    // economy actually plans around — and what an economic collapse inside the
    // next decade can break.
    const each = terms.loser
      ? Math.max(0, (getNationStat(terms.loser)?.gdp ?? 0) *
          WAR_RULES.indemnity.negotiated * terms.indemnityShare /
          ((PEACE.normalization.years * 360) / PEACE.normalization.everyDays))
      : 0;
    // GDD Ch.07: the host of a signed peace — "huge prestige gain; boosts
    // own international standing". Every capital watched it work.
    let deltas = st.deltas;
    if (talks.mediator) {
      deltas = { ...st.deltas };
      const host = talks.mediator;
      useWorldStore.getState().nations.forEach((_n, id) => {
        if (id === host || !isSovereign(id)) return;
        const k = dirKey(id, host);
        deltas[k] = (deltas[k] ?? 0) + MEDIATION.success;
      });
    }
    peace[pk] = {
      ...talks,
      stage: 'NORMALIZATION',
      since: now,
      schedule:
        each > 0 && terms.loser && terms.winner
          ? {
              payer: terms.loser,
              payee: terms.winner,
              each,
              paid: 0,
              of: Math.round((PEACE.normalization.years * 360) / PEACE.normalization.everyDays),
              nextAt: now + PEACE.normalization.everyDays * 24,
            }
          : undefined,
    };

    // GDD 28.6: an autocracy ratifies by decree, "but the leader's personal
    // prestige is now tied to the treaty. If the treaty is widely seen as
    // humiliating, it accelerates coup risk." Ch.21 is what makes that a real
    // sentence rather than a nice one — `regimeStore` reads this.
    const regimeEffects = { ...st.regimeEffects };
    if (terms.loser && shame > 0 && familyOf(governmentFor(terms.loser)) === 'CLOSED') {
      regimeEffects[terms.loser] = {
        amount: PEACE.ratification.decreeHumiliation * shame,
        until: now + PEACE.ratification.decreeHumiliationYears * 360 * 24,
      };
    }
    return { peace, regimeEffects, deltas, rev: st.rev + 1 };
  });

  const t = get().peace[pk];
  const sch = t?.schedule;
  pushWarDispatch(
    involved ? 'CRITICAL' : 'LOW',
    `${nationName(war.attacker)} and ${nationName(war.defender)} sign a peace`,
    terms.winner
      ? `${nationName(terms.loser!)} accepts terms${
          sch ? `, with reparations of ${money(sch.each)} a quarter for ${PEACE.normalization.years} years` : ''
        }.${terms.recognised ? ' The settlement is formally recognised, and the claim goes with it.' : ' The claim is not renounced.'}`
      : 'Neither side imposed terms on the other. The war is over and the quarrel that started it is closed.',
    now,
  );
}

/** The terms two sides wrote themselves (spec 20.3): ground, money, and what store/statecraft carries out (zones kept free of troops,
 *  limits on arms, a vassal, a new government, prisoners). The war is already off the board. */
function settleTable(
  get: () => DiplomacyState,
  set: (partial: Partial<DiplomacyState> | ((s: DiplomacyState) => Partial<DiplomacyState>)) => void,
  pk: string,
  war: War,
  agreed: Agreed,
  now: number,
) {
  const { items, binding } = agreed;
  const other = (id: string) => (id === war.attacker ? war.defender : war.attacker);
  // land goes to the other principal, or to a friend who fought beside it; what is to go free passes through its hands
  const moved = [war.attacker, war.defender].flatMap((from) => { const land = items.filter((t) => t.kind === 'province' && t.from === from), to = (t: TermItem) => (t.to && t.to !== FREE ? t.to : other(from)); return [...new Set(land.map(to))].map((x) => ({ from, to: x, pids: land.filter((t) => to(t) === x).map((t) => t.pid!), recognised: items.some((t) => t.kind === 'recognise' && t.from === from) })); });
  for (const m of moved) useWorldStore.getState().transfer(m.pids, m.to);
  const rest = Math.max(0, ...items.filter((t) => t.kind === 'truce').map((t) => (t.share ?? 1) * TABLE.truceYears * 8640));
  const pay = items.find((t) => t.kind === 'reparations');
  const each = pay ? Math.max(0, (getNationStat(pay.from)?.gdp ?? 0) * WAR_RULES.indemnity.negotiated * (pay.share ?? 1) / ((PEACE.normalization.years * 360) / PEACE.normalization.everyDays)) : 0;
  set((s) => {
    const deltas = { ...s.deltas }, casusBelli = { ...s.casusBelli }, grounds = { ...s.grounds }, annexations = { ...s.annexations }, cooldowns = { ...s.cooldowns }, peace = { ...s.peace };
    const bump = (a: string, b: string, v: number) => { deltas[dirKey(a, b)] = (deltas[dirKey(a, b)] ?? 0) + v; };
    for (const [a, b] of [[war.attacker, war.defender], [war.defender, war.attacker]]) {
      bump(a, b, WAR_RULES.opinion.negotiatedThaw);
      // a settlement of limited aims settles the aim and nothing else: both keep their reasons, and nothing binds them to peace
      if (binding) { delete casusBelli[dirKey(a, b)]; delete grounds[dirKey(a, b)]; cooldowns[`${dirKey(a, b)}:declare_war`] = now + Math.max(truceHours(a, b), rest); }
    }
    for (const m of moved) {
      bump(m.from, m.to, TERRITORY.revanchism.opinion);
      noteMemory({ kind: 'INVASION', victim: m.from, perpetrator: effectiveForeignPolicyNation(m.to), what: 'Territory signed away after a war' });
      for (const id of m.pids) { if (annexations[id]?.from === m.to) delete annexations[id]; else annexations[id] = { from: m.from, to: m.to, since: now }; }
      if (!m.recognised) { casusBelli[dirKey(m.from, m.to)] = `${m.pids.length} province${m.pids.length === 1 ? '' : 's'} taken by ${nationName(m.to)}`; grounds[dirKey(m.from, m.to)] = 'annexed'; }
    }
    if (each > 0) peace[pk] = { ...peace[pk], stage: 'NORMALIZATION', since: now, schedule: { payer: pay!.from, payee: other(pay!.from), each, paid: 0, of: Math.round((PEACE.normalization.years * 360) / PEACE.normalization.everyDays), nextAt: now + PEACE.normalization.everyDays * 24 } };
    else delete peace[pk];
    return { deltas, casusBelli, grounds, annexations, cooldowns, peace, rev: s.rev + 1 };
  });
  statecraft().signed(pk, war.attacker, war.defender, items, binding, now);
  void get;
}

/** How a war finished, beyond who won it.
 *
 *  `terms` are a NEGOTIATED settlement (GDD Ch.28) — what the tracks actually
 *  agreed, which is not the same as what the front would have taken. `frozen`
 *  is GDD 28.8's frozen conflict: the guns stopped and nothing was agreed. */
/** The same treaty in the words ratification reads: whose loss it is, and how much of one. */
function tableTerms(agreed: Pick<Agreed, 'items'>, war: War, rejections = 0): Terms {
  const f = { held: () => true, weight: () => 1, total: () => 100 };
  const a = netLoss(war.attacker, agreed.items, f), d = netLoss(war.defender, agreed.items, f), loser = a > 0 || d > 0 ? (a > d ? war.attacker : war.defender) : null;
  return { winner: loser ? (loser === war.attacker ? war.defender : war.attacker) : null, loser, territoryFront: 0, indemnityShare: 0, recognised: agreed.items.some((t) => t.kind === 'recognise'), concessionWeight: Math.min(0.5, Math.max(a, d, 0) / 150) * (loser ? minds(warTide.of(pairKey(war.attacker, war.defender), loser), rejections) : 1) };
}
/** Whose parliament or generals would turn these terms down, and in what words; null: they pass on both sides. */
export function votedDown(pk: string, items: Agreed['items']): { who: string; says: string } | null {
  const s = useDiplomacyStore.getState(), war = s.wars[pk]; if (!war) return null; const terms = tableTerms({ items }, war, s.peace[pk]?.rejections ?? 0), view = s.peaceView();
  for (const who of [war.attacker, war.defender]) { const r = ratifies(who, terms, view); if (!r.passed) return { who, says: r.reason }; } return null;
}

interface PeaceOpts {
  terms?: Terms;
  frozen?: boolean;
}

function makePeace(
  get: () => DiplomacyState,
  set: (partial: Partial<DiplomacyState> | ((s: DiplomacyState) => Partial<DiplomacyState>)) => void,
  war: War,
  outcome: WarOutcome,
  now: number,
  opts: PeaceOpts = {},
) {
  if (outcome.kind === 'ongoing') return;
  const player = playerActor();
  const involved = player === war.attacker || player === war.defender;
  const name = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
  const { opinion, indemnity, defeatScar } = WAR_RULES;
  const negotiated = outcome.kind === 'negotiated';
  const decisive = outcome.kind === 'conquest';
  const winner = negotiated ? null : outcome.winner;
  const loser = negotiated ? null : outcome.loser;
  const share = opts.terms ? opts.terms.indemnityShare : 1;
  const bill = loser
    ? Math.max(0, (getNationStat(loser)?.gdp ?? 0) * (decisive ? indemnity.decisive : indemnity.negotiated) * share)
    : 0;

  // -- the border moves ---------------------------------------------------
  // Oriented toward the WINNER: `war.front` runs toward the aggressor's aims,
  // so a victorious defender reads it backwards. A winner whose front never
  // advanced takes nothing, which is the ordinary shape of a capitulation —
  // the enemy gave out at home while the line stood at the border.
  // A NEGOTIATED settlement writes its own territory clause: the front is what
  // the winner could have taken, and the table is where it finds out what it
  // actually gets. Absent a process, the front decides, as it always did.
  const winnerFront = opts.terms
    ? opts.terms.territoryFront
    : winner
      ? winner === war.attacker
        ? war.front
        : -war.front
      : 0;
  // A war fought on the map transfers what was actually taken (WAR_MODEL
  // slice 3), within the same limits; any other war, what the front implies.
  const taken = winner && loser ? occupiedBy(winner, loser) : [];
  const spoils = winner && loser ? (taken.length ? spoilsFromOccupation(loser, winnerFront, taken) : spoilsFrom(winner, loser, winnerFront)) : [];
  const annexed = spoils.length > 0;
  if (annexed) {
    // The world first, so every stat, index and palette rebuilt from here on
    // sees the new map; the record second, as the campaign's memory of it.
    useWorldStore.getState().transfer(spoils, winner!);
  }

  // ONE mutation for the whole settlement. Done as four (`applyDelta`,
  // `worldReaction`, the cooldowns, the scar) it copied the whole opinion map
  // four times and bumped `rev` four times on the same day, and the day a war
  // ended cost a hundred milliseconds.
  set((s) => {
    const deltas = { ...s.deltas };
    const bump = (a: string, b: string, v: number) => {
      const k = dirKey(a, b);
      deltas[k] = (deltas[k] ?? 0) + v;
    };

    if (opts.frozen) {
      // GDD 28.8's FROZEN CONFLICT. Nothing was agreed, so there is nothing to
      // be relieved about: "the most diplomatically unstable outcome — it
      // creates a perpetual low-level tension modifier between the two
      // nations." Both sides keep their claim, below.
      bump(war.attacker, war.defender, PEACE.frozen.tension);
      bump(war.defender, war.attacker, PEACE.frozen.tension);
    } else if (negotiated) {
      // Both sides stopped, and agreed to. Relief, not friendship.
      bump(war.attacker, war.defender, opinion.negotiatedThaw);
      bump(war.defender, war.attacker, opinion.negotiatedThaw);
    } else {
      // The loser resents the whole coalition that beat it, the principal most.
      const winningSide: Side = winner === war.attacker ? 'attacker' : 'defender';
      for (const id of belligerents(war, winningSide)) {
        bump(loser!, id, id === winner ? opinion.resentment : opinion.resentment / 2);
      }
      // The world has watched a state take what it wanted by force.
      if (decisive) {
        const t = effectiveForeignPolicyNation(winner!);
        useWorldStore.getState().nations.forEach((_n, id) => {
          if (id === t || !isSovereign(id)) return;
          bump(id, t, opinion.conquerorStanding);
        });
      }
    }

    // Taking territory is a different act from winning a war, and the world
    // reads it as one.
    if (annexed) {
      const t = effectiveForeignPolicyNation(winner!);
      bump(loser!, winner!, TERRITORY.revanchism.opinion);
      // ...and a conquest is remembered past every grudge (GDD Ch.22).
      noteMemory({ kind: 'INVASION', victim: loser!, perpetrator: t, what: 'Territory taken by force' });
      useWorldStore.getState().nations.forEach((_n, id) => {
        if (id === t || !isSovereign(id)) return;
        bump(id, t, TERRITORY.worldStanding);
      });
    }

    // The fighting is over, the grievance that started it is spent, and the
    // treaty binds both sides for a term (WAR_RULES.truceYears).
    //
    // Unless nothing was signed. A FROZEN CONFLICT settles nothing, so it
    // clears nothing: both sides keep the quarrel they started with and the
    // truce is a quarter the length. This is the whole reason the peace
    // process is worth going through.
    const truceUntil =
      now + truceHours(war.attacker, war.defender) * (opts.frozen ? PEACE.frozen.truceShare : 1);
    const casusBelli = { ...s.casusBelli }, grounds = { ...s.grounds };
    if (!opts.frozen) {
      delete casusBelli[dirKey(war.attacker, war.defender)];
      delete casusBelli[dirKey(war.defender, war.attacker)];
    }
    // But a peace that MOVED THE BORDER leaves a new grievance in place of the
    // old one, and a specific one: named ground, held by a named state,
    // satisfied by taking it back. This is the difference between a quarrel
    // that renews itself out of nothing and one a peace actually settled.
    //
    // ...unless the loser formally RECOGNISED the outcome at the table. That is
    // what the recognition track is for and the only thing it does: a peace
    // whose loser signed away the claim does not leave one behind. It is also
    // the hardest track to close, which is why most treaties leave one anyway.
    if (annexed && !(opts.terms && opts.terms.recognised)) {
      casusBelli[dirKey(loser!, winner!)] =
        `${spoils.length} province${spoils.length === 1 ? '' : 's'} annexed by ${nationName(winner!)}`;
      grounds[dirKey(loser!, winner!)] = 'annexed';
    }
    const cooldowns = { ...s.cooldowns };
    cooldowns[`${dirKey(war.attacker, war.defender)}:declare_war`] = truceUntil;
    cooldowns[`${dirKey(war.defender, war.attacker)}:declare_war`] = truceUntil;

    // The defeated economy carries the war for a generation (economyStore's
    // growth tick applies it — the scar is its to own).
    const peaceEffects = loser
      ? { ...s.peaceEffects, [loser]: (s.peaceEffects[loser] ?? 1) * defeatScar }
      : s.peaceEffects;

    const annexations = { ...s.annexations };
    for (const id of spoils) annexations[id] = { from: loser!, to: winner!, since: now };

    return { deltas, casusBelli, grounds, cooldowns, peaceEffects, annexations, rev: s.rev + 1 };
  });
  void get;

  if (opts.frozen) {
    pushWarDispatch(
      involved ? 'HIGH' : 'LOW',
      `The war between ${name(war.attacker)} and ${name(war.defender)} has frozen`,
      'Both sides have run out of the means to go on. Nothing was signed and nothing is settled: each still claims what it claimed, and either can start again.',
      now,
    );
    return;
  }

  if (negotiated) {
    pushWarDispatch(
      involved ? 'HIGH' : 'LOW',
      `${name(war.attacker)} and ${name(war.defender)} make peace`,
      'A settlement is signed. The front stands roughly where it began, and the quarrel that started the war is closed with it.',
      now,
    );
    return;
  }

  // Beaten in a war the player did not start: the reign ends with it.
  // A treaty the government itself signed at the table does not end it: that is what the table is for.
  if (winner && loser) peaceFelt(winner, loser);
  if (loser && war.defender === loser && !opts.terms) endReign(loser, 'conquest', `${name(winner!)} has beaten us.`, now);

  // a treaty argued out at the table is paid by its schedule (signTreaty), not by a cheque on top of it
  const cheque = opts.terms ? 0 : bill;
  if (player === loser) { spendTreasury(cheque, 'peace'); losePrestige(PRESTIGE.loss.warLost, 'lost a war'); }
  else if (player === winner) { spendTreasury(-cheque, 'peace'); gainPrestige(PRESTIGE.gain.warWon, 'won a war'); }

  // What the map actually shows tomorrow is the part worth naming first.
  const ceded = annexed
    ? ` ${spoils.length} province${spoils.length === 1 ? '' : 's'} pass${spoils.length === 1 ? 'es' : ''} to ${name(winner!)}, and ${name(loser!)} will want ${spoils.length === 1 ? 'it' : 'them'} back.`
    : ' The border stands where it did.';

  pushWarDispatch(
    involved ? 'CRITICAL' : 'LOW',
    decisive
      ? `${name(winner!)} defeats ${name(loser!)}`
      : `${name(loser!)} sues for peace: ${name(winner!)} has won`,
    (decisive
      ? `The front reached its limit. ${name(loser!)} accepts terms and pays ${money(bill)} in reparations.`
      : `${name(loser!)} can no longer carry the war and accepts terms, paying ${money(bill)}. The front never moved far; the country behind it gave out.`) + ceded,
    now,
  );
}

/** A war that is only reported when it starts and when it ends is a war nobody
 *  watched. This files on the moments a wire desk would: the border broken, a
 *  decision in sight, and a country reaching the point where it will take any
 *  terms offered.
 *
 *  Only on a CROSSING — the front passing a threshold between yesterday and
 *  today. A war that sits at +76 for two years files once, not seven hundred
 *  times, and the check on the notification log would catch it if it did. */
export function reportProgress(before: War, after: War, now: number) {
  const player = playerActor();
  const involved = player === after.attacker || player === after.defender;
  const { breakthrough, decisive } = WAR_RULES.milestones;
  const name = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;

  const crossed = (level: number) =>
    (before.front < level && after.front >= level) || (before.front > -level && after.front <= -level);

  // The world's other wars file only at the decisive mark. Thirty simultaneous
  // wars each filing every breakthrough would bury the one being fought in the
  // player's own provinces, which is the only one they can do anything about.
  for (const [level, headline, detail] of [
    [
      breakthrough,
      'breaks through',
      'The line has given way and the fighting has moved onto open ground.',
    ],
    [
      decisive,
      'closes on a decision',
      'The front is within reach of the line. Whatever is going to be settled by force is about to be.',
    ],
  ] as [number, string, string][]) {
    if (!crossed(level)) continue;
    if (!involved && level !== decisive) continue;
    const gaining = after.front > before.front ? after.attacker : after.defender;
    const losing = gaining === after.attacker ? after.defender : after.attacker;
    // the side that is losing hears plainly what is at stake: beaten in a war it did not start, the reign is over (makePeace)
    const last = level === decisive && player === losing;
    pushWarDispatch(
      last ? 'CRITICAL' : involved ? 'HIGH' : 'LOW',
      last ? `We are close to losing the war with ${name(gaining)}` : `${name(gaining)} ${headline} against ${name(losing)}`,
      last ? `${losing === after.defender ? 'If they get much further we are beaten, and our time in office is over.' : 'If they get much further they set the terms.'} Drive them back, or talk of peace: a treaty we sign ourselves lets us go on.` : detail,
      now,
    );
  }

  // And at home, which is where most wars are actually decided.
  const { wearyEnough, breakingPoint } = WAR_RULES;
  for (const side of ['attacker', 'defender'] as const) {
    const was = side === 'attacker' ? before.attackerExhaustion : before.defenderExhaustion;
    const is = side === 'attacker' ? after.attackerExhaustion : after.defenderExhaustion;
    const who = after[side];
    if (was < breakingPoint && is >= breakingPoint) {
      pushWarDispatch(
        player === who ? 'CRITICAL' : involved ? 'HIGH' : 'LOW',
        `${name(who)} is at breaking point`,
        'The country can no longer carry the war. It will accept almost any terms that stop the fighting.',
        now,
      );
    } else if (was < wearyEnough && is >= wearyEnough && involved) {
      pushWarDispatch(
        player === who ? 'HIGH' : 'MEDIUM',
        `War weariness grips ${name(who)}`,
        'Patience at home is running out. If the other side tires too, the guns can stop.',
        now,
      );
    }
  }
}

/** A claim to lost ground does not stand for ever. Once every province a pair
 *  lost has passed out of living politics (`TERRITORY.revanchism.years`), the
 *  grievance goes with it — otherwise the map accumulates permanent quarrels
 *  and the world drifts, over a long campaign, toward everyone at war with
 *  everyone.
 *
 *  Swept once per campaign YEAR, off the campaign clock and with the marker in
 *  persisted state, so a reloaded save resumes the sweep it was on. */
function expireClaims(
  get: () => DiplomacyState,
  set: (partial: (s: DiplomacyState) => Partial<DiplomacyState>) => void,
  now: number,
) {
  const year = Math.floor(now / (360 * 24));
  const { annexations, casusBelli, lastClaimSweep } = get();
  if (year === lastClaimSweep) return;
  set(() => ({ lastClaimSweep: year }));
  // Youngest loss per aggrieved pair — the claim stands as long as the most
  // recent seizure does.
  const freshest = new Map<string, number>();
  for (const a of Object.values(annexations)) {
    const k = dirKey(a.from, a.to);
    if (!(freshest.get(k)! >= a.since)) freshest.set(k, a.since);
  }
  let changed = false;
  const next = { ...casusBelli };
  for (const [k, since] of freshest) {
    if (!next[k] || !claimExpired({ from: '', to: '', since }, now)) continue;
    delete next[k];
    changed = true;
  }
  if (changed) set((s) => ({ casusBelli: next, rev: s.rev + 1 }));
}

function pushWarDispatch(severity: Severity, headline: string, detail: string, now: number) {
  useNotificationStore.getState().push({
    id: crypto.randomUUID(),
    gameDate: gameDate(now),
    category: 'MILITARY',
    severity,
    headline,
    detail,
  });
}

export const useDiplomacyStore = create<DiplomacyState>()(
  persist(
    (set, get) => ({
      deltas: {},
      treaties: {},
      sanctions: {},
      tariffs: {},
      tradeRev: 0,
      peace: {},
      lastPeaceTick: -1,
      regimeEffects: {},
      severed: {},
      wars: {},
      warFatigue: {},
      lastWarTick: 0,
      lastClaimSweep: -1,
      peaceEffects: {},
      annexations: {},
      casusBelli: {},
      grounds: {},
      cooldowns: {},
      rev: 0,

      pairMods: (a, b) => {
        const s = get();
        const pk = pairKey(a, b);
        // Called many thousands of times a game-day (every supply and war pass
        // asks it per pair): no array is built unless there is something in it.
        const s1 = s.sanctions[dirKey(a, b)];
        const s2 = s.sanctions[dirKey(b, a)];
        const spared = (s1?.includes('SANCTIONS') ? 1 - sanctionAimOf(dirKey(a, b)) : 0) + (s2?.includes('SANCTIONS') ? 1 - sanctionAimOf(dirKey(b, a)) : 0);
        return {
          spared,
          treaties: s.treaties[pk] ?? NO_ITEMS,
          sanctions: s1 && s2 ? [...s1, ...s2] : s1 ?? s2 ?? NO_ITEMS,
          severed: !!s.severed[pk],
          atWar: !!s.wars[pk],
        };
      },

      opinionOf: (a, b) => {
        const ea = effectiveForeignPolicyNation(a);
        const eb = effectiveForeignPolicyNation(b);
        if (ea === eb) return 100;
        const s = get();
        return clampOpinion(
          baselineOpinion(ea, eb) + (s.deltas[dirKey(ea, eb)] ?? 0) + modifierOpinion(s.pairMods(ea, eb)) + epochalOpinion(ea, eb) + fearOpinion(ea, eb),
        );
      },

      opinionAbove: (a, b, floor) => {
        const ea = effectiveForeignPolicyNation(a);
        const eb = effectiveForeignPolicyNation(b);
        const s = get();
        if (ea !== eb && clampOpinion(baselineOpinion(ea, eb) + (s.deltas[dirKey(ea, eb)] ?? 0) + modifierOpinion(s.pairMods(ea, eb)) + epochalOpinion(ea, eb) + fearOpinionAtMost(ea, eb)) <= floor) return false;
        return s.opinionOf(a, b) > floor;
      },

      hasCasusBelli: (a, b) => {
        const ea = effectiveForeignPolicyNation(a);
        const eb = effectiveForeignPolicyNation(b);
        return hostilityCasusBelli(get().opinionOf(ea, eb)) || !!get().casusBelli[dirKey(ea, eb)];
      },

      availability: (actionId, target) => {
        const none: Availability = { ok: false, cost: 0, cooldownHours: 0 };
        const def = ACTION_BY_ID.get(actionId);
        const pid = useSessionStore.getState().playerNation;
        if (!def || !pid) return { ...none, reason: 'Unavailable' };

        // A polity without its own diplomacy cannot act at all.
        if (controls(pid).diplomacy === 'none') {
          return { ...none, reason: `Foreign affairs are conducted by ${nationName(sovereignOf(pid))}` };
        }
        // Limited diplomacy (free association) can't take aggressive actions.
        if (controls(pid).diplomacy === 'limited' && def.kind !== 'positive') {
          return { ...none, reason: 'Your association compact bars hostile measures' };
        }

        const actor = effectiveForeignPolicyNation(pid);
        const them = effectiveForeignPolicyNation(target);
        if (actor === them) return { ...none, reason: 'Not a foreign power' };

        const s = get();
        const pk = pairKey(actor, them);
        const dk = dirKey(actor, them);
        const req = def.requires ?? {};
        const mods = s.pairMods(actor, them);
        const myOpinion = s.opinionOf(actor, them);
        const theirOpinion = s.opinionOf(them, actor);

        const ledger = nationLedger(pid);
        // War with no grounds is allowed, and heavy: a share of the treasury, then the world's anger (see act).
        const price = def.effect.war ? warPrice(actor, them, !!def.effect.undeclared) : null;
        // a war is paid for in standing, not money: prestige (store/prestige)
        const prestige = price?.prestige ?? 0;
        // to court a small country costs a great one little: the price follows the size of whom we court
        const size = Math.max(VERB_PRICE.least, Math.min(1, Math.sqrt((nationLedger(them)?.gdp ?? 0) / Math.max(1, ledger?.gdp ?? 1))));
        const cost = Math.round((ledger?.revenue.total ?? 0) * def.costFrac * size);

        const ready = s.cooldowns[`${dk}:${actionId}`] ?? 0;
        const now = useSimStore.getState().gameHours;
        const cooldownHours = Math.max(0, ready - now);
        const influence = def.effect.war ? 0 : priceOf(actionId);
        const base = price ? { cost, cooldownHours, prestige, influence, note: price.says } : { cost, cooldownHours, prestige: undefined, influence, note: statecraft().verbNote(actor, them, actionId) ?? undefined };
        const blocked = def.effect.war ? statecraft().warBlock(actor, them) : statecraft().verbBlock(actor, them, actionId);
        if (blocked) return { ...none, ...base, reason: blocked };

        // A country with some name left may stake all of it on a war; one with none is not followed into one.
        if (prestige > 0 && prestigeOf() < PRESTIGE.trustFloor) return { ...none, ...base, reason: `Nobody would follow us into a war: it needs a standing of ${PRESTIGE.trustFloor} (ours is ${Math.round(prestigeOf())})` };
        if (mods.atWar && !def.effect.war) return { ...none, ...base, reason: 'You are at war' };
        if (cooldownHours > 0) return { ...none, ...base, reason: 'Recently attempted' };
        if (req.severed && !mods.severed) return { ...none, ...base, reason: 'Ties are not severed' };
        if (req.notSevered && mods.severed) return { ...none, ...base, reason: 'We broke off relations: rebuild them first' };
        if (req.treaty && !mods.treaties.includes(req.treaty))
          return { ...none, ...base, reason: `It needs a ${TREATY_LABEL[req.treaty].toLowerCase()} first` };
        if (req.noTreaty && mods.treaties.includes(req.noTreaty))
          return { ...none, ...base, reason: `${TREATY_LABEL[req.noTreaty]} already in force` };
        if (req.sanction && !(s.sanctions[dk] ?? []).includes(req.sanction))
          return { ...none, ...base, reason: `No ${SANCTION_LABEL[req.sanction].toLowerCase()} in force` };
        if (req.noSanction && (s.sanctions[dk] ?? []).includes(req.noSanction))
          return { ...none, ...base, reason: `${SANCTION_LABEL[req.noSanction]} already in force` };
        if (req.minOpinion != null && myOpinion < req.minOpinion)
          return { ...none, ...base, reason: 'Relations are too cold' };
        if (req.maxOpinion != null && myOpinion > req.maxOpinion)
          return { ...none, ...base, reason: 'Relations are too warm' };
        // Counterparty consent for treaties: they must feel at least as warmly.
        if (def.effect.addTreaty && theirOpinion < (req.minOpinion ?? 0))
          return { ...none, ...base, reason: `${nationName(them)} declines: they do not trust us enough` };
        if (def.effect.war && def.effect.undeclared) {
          // GDD Ch.27: nothing on paper stops an attack. A truce is the one
          // thing that does — the peace treaty's term (WAR_RULES.truceYears).
          if (s.wars[pk]) return { ...none, ...base, reason: 'Already at war' };
          const truce = s.cooldowns[`${dk}:declare_war`] ?? 0;
          if (truce > now) return { ...none, ...base, reason: `A peace treaty binds us for ${turnsText(Math.ceil((truce - now) / 168))}` };
          const locked = declareBlock(actor, them, true); // GDD 4.1 escalation locks
          if (locked) return { ...none, ...base, reason: locked };
        } else if (def.effect.war) {
          if (s.wars[pk]) return { ...none, ...base, reason: 'Already at war' };
          if (mods.treaties.includes('NAP')) return { ...none, ...base, reason: 'A non-aggression pact binds you' };
          if (mods.treaties.includes('ALLIANCE')) return { ...none, ...base, reason: 'You are allied' };
          if (bindsToFight(mods.treaties)) return { ...none, ...base, reason: 'We are sworn to defend them' };
          const locked = declareBlock(actor, them, false); // GDD 4.1 escalation locks
          if (locked) return { ...none, ...base, reason: locked };
        }
        const poor = lacksInfluence(actor, influence);
        if (poor) return { ...none, ...base, reason: poor };
        // (what aid costs is ours to choose: a full treasury is not asked for)
        if (cost > 0 && actionId !== 'crisis_aid' && useSimStore.getState().treasury < cost)
          return { ...none, ...base, reason: `It costs ${money(cost)}, more than we have` };

        return { ok: true, ...base };
      },

      act: (actionId, target, share = 1, sum) => {
        const avail = get().availability(actionId, target);
        if (!avail.ok) return { ok: false, reason: avail.reason };
        // we name the sum: twice the warmth takes four times the money, and more than twice nobody feels
        if (actionId === 'crisis_aid') { sum ??= avail.cost; if (sum <= 0) return { ok: false, reason: 'Name a sum' }; if (useSimStore.getState().treasury < sum) return { ok: false, reason: `It costs ${money(sum)}, more than we have` }; share = aidShare(sum, avail.cost); avail.cost = sum; }
        const def = ACTION_BY_ID.get(actionId)!;
        const pid = useSessionStore.getState().playerNation!;
        const actor = effectiveForeignPolicyNation(pid);
        const them = effectiveForeignPolicyNation(target);
        const now = useSimStore.getState().gameHours;

        // A TREATY BINDS BOTH SIDES, so the other side has to agree to it.
        //
        // This was the mirror of the hole GDD Ch.06 was written to close, and
        // it was the easier one to miss: the AI could never offer the player a
        // treaty, and the player could sign one on the AI's behalf by pressing
        // a button. Signing an alliance with China was a button, and China had
        // no say in it. Same verdict function either way — which is what makes
        // this an offer rather than a trick.
        const wants = def.effect.addTreaty;
        if (wants) {
          const v = treatyVerdict(actor, them, wants, storeView(get()));
          if (!v.accept) {
            // Asking and being told no is not free. That is what stops an
            // alliance offer from being a costless reroll every cooldown.
            set((s) => ({
              deltas: {
                ...s.deltas,
                [dirKey(them, actor)]:
                  (s.deltas[dirKey(them, actor)] ?? 0) + DIALOGUE.treaty.refusalOpinion,
              },
              cooldowns: { ...s.cooldowns, [`${dirKey(actor, them)}:${actionId}`]: now + (def.cooldownDays ?? 0) * 24 },
              rev: s.rev + 1,
            }));
            notify(
              'INFO',
              `${nationName(them)} declines`,
              `They will not sign: ${v.reason}. The approach is remembered.`,
            );
            return { ok: false, reason: `They decline: ${v.reason}` };
          }
        }

        if (avail.cost > 0) spendTreasury(avail.cost, 'diplomacy');
        if (avail.influence) payInfluence(actor, avail.influence, { why: `${def.label}: ${nationName(them)}`, at: now });
        if (avail.prestige) spendPrestige(avail.prestige, def.effect.war ? `declared war on ${nationName(them)}` : def.label);
        const price = def.effect.war ? warPrice(actor, them, !!def.effect.undeclared) : null;
        const groundless = !!price && price.ground.id === 'none';
        const worth = VERBS[def.id]?.prestige ?? 0;
        if (worth > 0) gainPrestige(worth, def.label.toLowerCase()); else if (worth < 0) losePrestige(-worth, def.label.toLowerCase());
        if (def.effect.addTreaty) gainPrestige(def.effect.addTreaty === 'ALLIANCE' ? PRESTIGE.gain.alliance : PRESTIGE.gain.treaty, def.effect.addTreaty === 'ALLIANCE' ? 'sealed an alliance' : 'signed a treaty');

        const bend = feelIt(def, actor, them, share), ends = def.id === 'embargo' ? embargoHook.before(actor, them) : null;
        set((s) => applyEffects(s, def, actor, them, now, bend));
        if (ends) embargoHook.falls(actor, them, ends);
        if (price && price.skip > 0) get().worldReaction(actor, price.skip * QUARREL.skip.world);
        if (price) {
          // the country asks why: a bad reason is felt at home for a while, in proportion to the war
          if (price.stability > 0) set((s) => ({ regimeEffects: { ...s.regimeEffects, [actor]: { amount: price.stability, until: now + price.turns * 7 * 24, span: price.turns * 7 * 24, war: true } } }));
          statecraft().warBegan(pairKey(actor, them), actor, them, price.ground.id);
        } else statecraft().verbDone(actor, them, def.id);
        // A war nobody can justify: every other nation's opinion of us drops at once.
        if (groundless) set((s) => {
          const deltas = { ...s.deltas };
          for (const id of useWorldStore.getState().nations.keys()) if (id !== actor && id !== them) deltas[dirKey(id, actor)] = (deltas[dirKey(id, actor)] ?? 0) + WAR_RULES.noGrounds.worldOpinion * price!.anger;
          return { deltas, rev: s.rev + 1 };
        });

        const themName = nationName(them);
        const sev: Severity = def.effect.war ? 'CRITICAL' : def.kind === 'negative' ? 'HIGH' : 'INFO';
        notify(
          sev,
          def.effect.war ? `War declared on ${themName}` : `${def.label} — ${themName}`,
          price ? `${price.says} Treaties with them are void.` : def.blurb,
        );
        return { ok: true };
      },

      aiAct: (actor, target, actionId, motive) => {
        const def = ACTION_BY_ID.get(actionId);
        if (!def) return;
        const a = effectiveForeignPolicyNation(actor);
        const b = effectiveForeignPolicyNation(target);
        if (a === b) return;
        const now = useSimStore.getState().gameHours;
        const ground = def.effect.war ? groundOf(a, b).id : 'none';
        // whoever acts of its own accord has made sure it can pay; an answer to what somebody did takes what there is. (What we agree to at the table is paid there.)
        if (!def.effect.war && a !== playerActor()) payInfluence(a, priceOf(actionId));
        const bend = feelIt(def, a, b), ends = def.id === 'embargo' ? embargoHook.before(a, b) : null;
        set((s) => applyEffects(s, def, a, b, now, bend));
        if (ends) embargoHook.falls(a, b, ends);
        if (def.effect.war) statecraft().warBegan(pairKey(a, b), a, b, ground); else statecraft().verbDone(a, b, def.id);

        // The world is busy everywhere. What is aimed AT the player is news;
        // between two other powers, only the structural moves are — an alliance
        // or economic warfare, not every trade deal and warm word.
        const pid = useSessionStore.getState().playerNation;
        const me = pid ? effectiveForeignPolicyNation(pid) : null;
        if (me === b) {
          const sev: Severity = def.kind === 'negative' ? 'HIGH' : 'INFO';
          // A war on US says how much we saw coming (GDD 19, SWI) — the one
          // number that explains the first month of it.
          const ready = def.effect.war ? get().wars[pairKey(a, b)]?.ready : undefined;
          const warned =
            ready === undefined
              ? ''
              : ready >= 0.66
                ? ' Our services saw it coming; the army is in position.'
                : ready >= 0.33
                  ? ' Our services gave partial warning; the army is still moving up.'
                  : ' It came without warning. Our forces will fight the first weeks before they are dug in.';
          notify(
            sev,
            `${nationName(a)} ${DONE_TO_US[def.id] ?? `to us: ${def.label.toLowerCase()}`}`,
            `${motive ? `${nationName(a)} is ${motive}.` : def.blurb}${warned}`,
            // pressure can be answered in kind from its own notice (features/notifications/noticeChoices)
            def.kind === 'negative' && !def.effect.war ? `act:${a}:${def.id}:${now}` : undefined,
          );
          return;
        }
        // A war between two other powers is not world-desk filler — it is the
        // largest thing that can happen without the player in it.
        if (def.effect.war) {
          if (me === a) return;
          useNotificationStore.getState().push({
            id: crypto.randomUUID(),
            gameDate: gameDate(now),
            category: 'MILITARY',
            severity: 'HIGH',
            headline: `${nationName(a)} declares war on ${nationName(b)}`,
            detail: motive
              ? `${nationName(a)} is ${motive}. The world watches to see who else is drawn in.`
              : 'The world watches to see who else is drawn in.',
          });
          return;
        }
        const structural = def.effect.addTreaty === 'ALLIANCE' || !!def.effect.addSanction || !!def.effect.sever;
        if (!structural || me === a) return;
        notify(
          'LOW',
          def.effect.addTreaty === 'ALLIANCE'
            ? `${nationName(a)} and ${nationName(b)} conclude an alliance`
            : `${nationName(a)} moves against ${nationName(b)}: ${def.label.toLowerCase()}`,
          WORLD_DESK,
        );
      },

      addCasusBelli: (a, b, reason, kind = 'incident') =>
        set((s) => {
          const k = dirKey(a, b), had = s.casusBelli[k] ? GROUNDS[s.grounds[k] ?? 'incident'].good : -1;
          if (had > GROUNDS[kind].good) return {}; // a better reason already stands
          return { casusBelli: { ...s.casusBelli, [k]: reason }, grounds: { ...s.grounds, [k]: kind }, rev: s.rev + 1 };
        }),
      dropCasusBelli: (a, b) =>
        set((s) => {
          const casusBelli = { ...s.casusBelli }, grounds = { ...s.grounds };
          delete casusBelli[dirKey(a, b)]; delete grounds[dirKey(a, b)];
          return { casusBelli, grounds, rev: s.rev + 1 };
        }),

      endTreaty: (a, b, treaty) =>
        set((s) => {
          const pk = pairKey(a, b), list = s.treaties[pk];
          if (!list?.includes(treaty)) return {};
          const treaties = { ...s.treaties }, left = list.filter((t) => t !== treaty);
          if (left.length) treaties[pk] = left; else delete treaties[pk];
          return { treaties, rev: s.rev + 1 };
        }),

      tableAgreed: (pk, agreed, now) => {
        const s = get(), war = s.wars[pk];
        if (!war || s.peace[pk]?.stage === 'NORMALIZATION') return false;
        if (!s.peace[pk]) {
          const { channel, mediator } = findChannel(war, agreed.by, s.peaceView());
          set((st) => ({ peace: { ...st.peace, [pk]: { war: pk, stage: 'CEASEFIRE', since: now, opener: agreed.by, channel, mediator, stability: 1, gaps: openingGaps(war), conceded: {}, rejections: 0, hardline: [], pressure: tablePressure(war) } } }));
        }
        set((st) => ({ peace: { ...st.peace, [pk]: { ...st.peace[pk], stage: 'RATIFICATION', since: now, stability: 1, agreed } }, rev: st.rev + 1 }));
        return true;
      },

      applyDelta: (a, b, v) =>
        set((s) => { const deltas = ownDeltas(s.deltas), k = dirKey(a, b); deltas[k] = (deltas[k] ?? 0) + v; return { deltas, rev: s.rev + 1 }; }),
      applyDeltas: (who, b, v) => {
        if (who.length) set((s) => { const deltas = ownDeltas(s.deltas); for (const a of who) deltas[dirKey(a, b)] = (deltas[dirKey(a, b)] ?? 0) + v; return { deltas, rev: s.rev + who.length }; });
      },

      worldReaction: (target, amount) =>
        set((s) => {
          const t = effectiveForeignPolicyNation(target);
          const deltas = { ...s.deltas };
          useWorldStore.getState().nations.forEach((_n, id) => {
            if (id === t || !isSovereign(id)) return; // dependencies follow their sovereign
            const k = dirKey(id, t);
            deltas[k] = (deltas[k] ?? 0) + amount;
          });
          return { deltas, rev: s.rev + 1 };
        }),

      regimeAmnesty: (id, factor) =>
        set((s) => {
          const suffix = `>${id}`;
          const deltas = { ...s.deltas };
          let touched = 0;
          for (const k of Object.keys(deltas)) {
            if (!k.endsWith(suffix)) continue;
            const next = deltas[k] * factor;
            if (Math.abs(next) < 0.5) delete deltas[k];
            else deltas[k] = next;
            touched++;
          }
          return touched > 0 ? { deltas, rev: s.rev + 1 } : {};
        }),

      takePeaceEffect: (id) => {
        const v = get().peaceEffects[id];
        if (v == null) return null;
        set((s) => {
          const peaceEffects = { ...s.peaceEffects };
          delete peaceEffects[id];
          return { peaceEffects };
        });
        return v;
      },

      warStanding: (id) => {
        const s = get();
        let weariness = s.warFatigue[id] ?? 0;
        let atWar = false;
        for (const war of Object.values(s.wars)) {
          // Co-belligerents count: a state that sent an army is at war, and its
          // provinces feel it (at a share — see sim/war.wearinessOf).
          if (!sideOf(war, id)) continue;
          atWar = true;
          const w = wearinessOf(war, id);
          if (w > weariness) weariness = w;
        }
        return { atWar, weariness: weariness * (1 - work.duty(id, 'weary')) };
      },

      /* -- wars advance, and wars end ----------------------------------- */
      tickWars: (gameHours) => {
        const s = get();
        const days = Math.floor((gameHours - s.lastWarTick) / 24);
        if (days < 1) return;
        // After a long stall, advance at most a season in one step — a war
        // should not be decided by the tab having been in the background.
        const step = Math.min(days, 90);

        const years = yearsElapsed(gameHours);
        const wars = { ...s.wars };
        const fatigue = { ...s.warFatigue };
        const ended: { war: War; outcome: WarOutcome }[] = [];
        const forced: { pk: string; spent: string }[] = [];

        for (const [pk, war] of Object.entries(wars)) {
          // GDD 28.4: a preliminary ceasefire freezes the line of contact, and
          // it is "mechanically enforced" — the front does not move at all
          // while one holds. What DOES happen is that both sides catch their
          // breath, which is exactly what makes a collapsed ceasefire dangerous:
          // they come back to it with something left.
          const talks = s.peace[pk];
          if (talks && talks.stage !== 'CONTACT') {
            const heal = (v: number) =>
              recoverExhaustion(v, step * PEACE.ceasefire.recoveryMult);
            wars[pk] = {
              ...war,
              attackerExhaustion: heal(war.attackerExhaustion),
              defenderExhaustion: heal(war.defenderExhaustion),
            };
            continue;
          }

          const advanced = advanceWar(war, step, years);
          // A war fought with units on the map (WAR_MODEL slice 3) takes its
          // front from the provinces actually held; its exhaustion still
          // comes from the war model.
          const held = mapFront(pk);
          const next = held === undefined ? advanced : { ...advanced, front: held };
          let outcome = outcomeOf(next, gameHours);
          const mine = playerActor();
          if (
            outcome.kind === 'ongoing' && war.attacker !== mine && war.defender !== mine &&
            gameHours - war.since > WAR_RULES.stalemateDays * 24 && Math.abs(next.front) < WAR_RULES.stalemateFront
          ) outcome = { kind: 'negotiated' };
          // Beaten in the field, their country is ours to deal with: the war goes on until we name our terms or march on (playtest 2026-12-24: it ended by
          // itself with 24 provinces, and Kabul was never asked about).
          if (outcome.kind === 'conquest' && outcome.winner === mine) {
            wars[pk] = next;
            if (Math.abs(war.front) < 100) pushWarDispatch('CRITICAL', `${nationName(outcome.loser)} is beaten in the field`, 'How it ends is ours to choose: name our terms at the peace table (War, Wars), or march on.', gameHours);
            continue;
          }
          // Spent, a country is forced to the table, not out of the war: the player's wars end by talks (spec 20.3).
          if ((outcome.kind === 'capitulation' || outcome.kind === 'negotiated') && (war.attacker === mine || war.defender === mine)) {
            wars[pk] = next;
            if (!s.peace[pk] || s.peace[pk].stage === 'CONTACT') forced.push({ pk, spent: next.attackerExhaustion >= next.defenderExhaustion ? next.attacker : next.defender });
            continue;
          }
          if (outcome.kind === 'ongoing') {
            wars[pk] = next;
            reportProgress(war, next, gameHours);
            continue;
          }
          delete wars[pk];
          ended.push({ war: next, outcome });
          // Everyone who fought walks out tired, principals most of all — the
          // same share the weariness model uses while the war is running.
          for (const side of ['attacker', 'defender'] as const) {
            const spent = side === 'attacker' ? next.attackerExhaustion : next.defenderExhaustion;
            for (const id of belligerents(next, side)) {
              const mine = id === next[side] ? spent : spent * COALITION.allyWearinessShare;
              fatigue[id] = Math.max(fatigue[id] ?? 0, mine);
            }
          }
        }

        // Old wars fade from the national memory over years, not months.
        const fighting = new Set<string>();
        for (const w of Object.values(wars)) {
          for (const id of belligerents(w, 'attacker')) fighting.add(id);
          for (const id of belligerents(w, 'defender')) fighting.add(id);
        }
        for (const id of Object.keys(fatigue)) {
          if (fighting.has(id)) continue;
          const healed = recoverExhaustion(fatigue[id], step);
          if (healed < 0.01) delete fatigue[id];
          else fatigue[id] = healed;
        }

        // `rev` is what the economy bridge reprices on, so bump it only when a
        // war STARTS or ENDS. A front moving half a point is not a repricing
        // event, and bumping daily had the ledger rebuilt every game-day for
        // the whole campaign.
        // GDD 27.3: "Every week of unprovoked aggression bleeds alignment with
        // fence-sitting nations." One mutation for every unprovoked war's
        // weeks turned since the last tick.
        const WEEK = 7 * 24;
        const bleeding = Object.values(wars).filter(
          (w) => w.unprovoked && Math.floor((gameHours - w.since) / WEEK) > Math.floor((s.lastWarTick - w.since) / WEEK),
        );
        let bled: Record<string, number> | null = null;
        if (bleeding.length) {
          bled = { ...s.deltas };
          for (const w of bleeding) {
            const weeks = Math.floor((gameHours - w.since) / WEEK) - Math.max(0, Math.floor((s.lastWarTick - w.since) / WEEK));
            const bound = new Set([...belligerents(w, 'attacker'), ...belligerents(w, 'defender'), ...pactPartnersOf(w.attacker)]);
            useWorldStore.getState().nations.forEach((_n, id) => {
              if (bound.has(id) || !isSovereign(id) || effectiveForeignPolicyNation(id) !== id) return;
              const k = dirKey(id, w.attacker);
              bled![k] = (bled![k] ?? 0) + unprovokedBleed() * weeks * Math.min(1, warSize(w.attacker, w.defender));
            });
          }
        }
        set({
          wars,
          warFatigue: fatigue,
          lastWarTick: gameHours,
          ...(bled ? { deltas: bled } : {}),
          ...(ended.length ? { rev: s.rev + 1 } : {}),
        });
        for (const f of forced) {
          if (get().agreeCeasefire(f.pk, f.spent, gameHours)) pushWarDispatch('CRITICAL', `${nationName(f.spent)} can fight no longer`, 'The country is spent and the guns have stopped. The war is not over: it ends when terms are signed.', gameHours);
        }
        // GDD 28.8. A war that exhausted itself with nobody at the table has
        // not been settled — it has stopped. Before this it produced a clean
        // negotiated peace for free, which made the whole of Ch.28 optional.
        for (const e of ended) {
          const frozen = e.outcome.kind === 'negotiated' && !s.peace[pairKey(e.war.attacker, e.war.defender)];
          makePeace(get, set, e.war, e.outcome, gameHours, { frozen });
        }
        // A war that ended by conquest or capitulation takes its talks with it.
        if (ended.length) {
          set((st) => {
            const peace = { ...st.peace };
            let dropped = false;
            for (const e of ended) {
              const pk = pairKey(e.war.attacker, e.war.defender);
              // A ratified treaty leaves its SCHEDULE behind; anything else goes.
              if (peace[pk] && peace[pk].stage !== 'NORMALIZATION') {
                delete peace[pk];
                dropped = true;
              }
            }
            return dropped ? { peace } : {};
          });
        }
        expireClaims(get, set, gameHours);
      },

      intervene: (pk, side, ids) =>
        set((st) => {
          const w = st.wars[pk];
          if (!w || ids.length === 0) return {};
          const fresh = ids.filter((id) => !sideOf(w, id));
          const principal = side === 'attacker' ? w.attacker : w.defender;
          const foes = belligerents(w, side === 'attacker' ? 'defender' : 'attacker');
          const deltas = { ...st.deltas };
          const bump = (a: string, b: string, v: number) => {
            const k = dirKey(a, b);
            deltas[k] = (deltas[k] ?? 0) + v;
          };
          for (const id of fresh) {
            bump(principal, id, COALITION.honor.gratitude);
            bump(id, principal, COALITION.honor.gratitude / 2);
            for (const f of foes) {
              bump(f, id, COALITION.honor.enmity);
              bump(id, f, COALITION.honor.enmity);
            }
          }
          const next: War =
            side === 'attacker'
              ? { ...w, attackerAllies: [...w.attackerAllies, ...fresh] }
              : { ...w, defenderAllies: [...w.defenderAllies, ...fresh] };
          return { wars: { ...st.wars, [pk]: next }, deltas, rev: st.rev + 1 };
        }),

      bendWar: (pk, fn) =>
        set((st) => (st.wars[pk] ? { wars: { ...st.wars, [pk]: fn(st.wars[pk]) }, rev: st.rev + 1 } : {})),

      joinWar: (pk, side, id, bound, reason, now) => {
        const war = get().wars[pk];
        if (!war || sideOf(war, id)) return;
        const friends = belligerents(war, side);
        const foes = belligerents(war, side === 'attacker' ? 'defender' : 'attacker');

        set((st) => {
          const w = st.wars[pk];
          if (!w) return st;
          const next: War =
            side === 'attacker'
              ? { ...w, attackerAllies: [...w.attackerAllies, id] }
              : { ...w, defenderAllies: [...w.defenderAllies, id] };
          const deltas = { ...st.deltas };
          const bump = (a: string, b: string, v: number) => {
            const k = dirKey(a, b);
            deltas[k] = (deltas[k] ?? 0) + v;
          };
          // Both camps remember it, and both directions of each pair: coming to
          // someone's aid is a thing they feel about you AND a thing you feel
          // about having done.
          for (const f of friends) {
            bump(f, id, COALITION.honor.gratitude);
            bump(id, f, COALITION.honor.gratitude / 2);
          }
          for (const f of foes) {
            bump(f, id, COALITION.honor.enmity);
            bump(id, f, COALITION.honor.enmity);
          }
          return { wars: { ...st.wars, [pk]: next }, deltas, rev: st.rev + 1 };
        });

        const player = playerActor();
        const involved = !!sideOf(get().wars[pk] ?? war, player ?? '');
        pushWarDispatch(
          player === id ? 'CRITICAL' : involved ? 'HIGH' : 'LOW',
          `${nationName(id)} enters the war ${side === 'defender' ? 'for' : 'against'} ${nationName(war.defender)}`,
          `${nationName(id)} is ${reason}.${bound ? ' Its defence pact left it no choice it was willing to take.' : ''}`,
          now,
        );
      },

      standAside: (id, abandoned, clause, reason, now) => {
        const H = COALITION.honor;
        set((st) => {
          const deltas = { ...st.deltas };
          const bump = (a: string, b: string, v: number) => {
            const k = dirKey(a, b);
            deltas[k] = (deltas[k] ?? 0) + v;
          };
          if (clause) {
            // A clause validly invoked is a disappointment, not a betrayal, and
            // only the partner it was owed to feels it.
            bump(abandoned, id, H.clauseInvoked);
          } else {
            // A pact simply broken is paid to EVERYONE who holds one with this
            // state. That is what makes it a reputation rather than a quarrel,
            // and it is the whole reason a treaty is worth anything here.
            bump(abandoned, id, H.abandoned);
            moveTrust(abandoned, id, -PACTS.ALLIANCE.trust);
            const saw = (partner: string) => { bump(partner, id, H.betrayal); moveTrust(partner, id, -PACTS.TRADE.trust); };
            for (const partner of pactPartnersOf(id)) saw(partner);
            for (const [pk, list] of Object.entries(st.treaties)) {
              if (!bindsToFight(list)) continue;
              const [a, b] = pk.split('|');
              const partner = a === id ? b : b === id ? a : null;
              if (partner) saw(partner);
            }
          }
          return { deltas, rev: st.rev + 1 };
        });

        if (clause) return; // a clause is not news
        pushWarDispatch(
          playerActor() === abandoned ? 'CRITICAL' : 'MEDIUM',
          `${nationName(id)} abandons ${nationName(abandoned)}`,
          `Bound by treaty and with no clause to invoke, ${nationName(id)} stays home: ${reason}. Its other allies have seen what its word is worth.`,
          now,
        );
      },


      tickPeace: (gameHours) => {
        const s = get();
        const due = s.lastPeaceTick < 0 ? 0 : s.lastPeaceTick + PEACE.everyDays * 24;
        if (gameHours < due) return;

        const F = PEACE.framework;
        const C = PEACE.ceasefire;
        const R = PEACE.ratification;
        const peace = { ...s.peace };
        const view = s.peaceView();
        const player = playerActor();
        // Things that must happen OUTSIDE the peace map's own mutation.
        const collapses: { pk: string; blame: string | null; why: string }[] = [];
        /** Instalments actually paid this pass — GDD 28.7's "bilateral
         *  alignment begins recovering", which happens only while the schedule
         *  is being honoured. */
        const paidThisPass: { payer: string; payee: string }[] = [];
        const signed: { pk: string; war: War; terms: Terms }[] = [];
        const notes: { severity: Severity; headline: string; detail: string }[] = [];

        /* -- 1. Somebody opens talks (GDD 28.2) ----------------------------
         * Both sides have to want out. One side willing and the other not is
         * not a peace process, it is a war with an offer in it — and that is
         * what the Diplomatic Post's ceasefire card already is. */
        for (const [pk, war] of Object.entries(s.wars)) {
          if (peace[pk]) continue;
          if (war.attacker === player || war.defender === player) continue; // the player is asked, not moved
          if (!willTalk(war, war.attacker) || !willTalk(war, war.defender)) continue;
          // Whoever is hurting more reaches out first.
          const opener =
            war.attackerExhaustion >= war.defenderExhaustion ? war.attacker : war.defender;
          const { channel, mediator } = findChannel(war, opener, view);
          peace[pk] = {
            war: pk,
            stage: 'CEASEFIRE',
            since: gameHours,
            opener,
            channel,
            mediator,
            stability: 1,
            gaps: openingGaps(war),
            conceded: {},
            rejections: 0,
            hardline: [],
            pressure: tablePressure(war),
          };
          notes.push({
            severity: 'LOW',
            headline: `${nationName(war.attacker)} and ${nationName(war.defender)} agree a ceasefire`,
            detail: mediator
              ? `The front is frozen, with ${nationName(mediator)} hosting the talks.`
              : 'The front is frozen while they talk.',
          });
        }

        /* -- 2. Every process advances ------------------------------------- */
        for (const [pk, talks] of Object.entries(peace)) {
          const war = s.wars[pk];

          if (talks.stage === 'NORMALIZATION') {
            // GDD 28.7's reparations schedule. Handled below, where the money is.
            continue;
          }

          if (!war) {
            // The war ended some other way while the talks ran (a conquest, or
            // a coalition finishing it). There is nothing left to negotiate.
            delete peace[pk];
            continue;
          }

          const days = (gameHours - talks.since) / 24;

          if (talks.stage === 'CONTACT') {
            // Does the other side answer? They answer if they want out too.
            const foe = talks.opener === war.attacker ? war.defender : war.attacker;
            if (willTalk(war, foe)) {
              peace[pk] = {
                ...talks,
                stage: 'CEASEFIRE',
                since: gameHours,
                stability: 1,
                pressure: tablePressure(war),
              };
            } else if (days >= PEACE.contact.windowDays) {
              // Silence is a refusal, and it is the answer GDD 28.2 says the
              // side that asked was afraid of.
              delete peace[pk];
              notes.push({
                severity: talks.opener === player ? 'HIGH' : 'INFO',
                headline: `${nationName(foe)} will not talk`,
                detail: 'The approach went unanswered. The war goes on, and everybody knows who asked.',
              });
            }
            continue;
          }

          /* -- stability decays while the grievances stand (GDD 6.3) ------ */
          let next: Peace = talks;

          if (talks.stage === 'CEASEFIRE') {
            // One pass at the ceasefire itself — the monitoring is agreed and
            // the table is set — then the political issues open.
            next = { ...next, stage: 'FRAMEWORK', since: gameHours };
          } else if (talks.stage === 'FRAMEWORK') {
            const step = closure(next.pressure);
            const gaps = { ...next.gaps };
            for (const t of TRACKS) {
              if (next.conceded[t]) continue;
              gaps[t] = Math.max(0, gaps[t] - step);
            }
            // ...and a side that is out of road gives a track away outright.
            const conceded = { ...next.conceded };
            for (const id of [war.attacker, war.defender]) {
              if (id === player) continue; // the player concedes for themselves
              // A delegation whose treaty was voted down comes back with a
              // mandate not to give anything else away (GDD 28.6).
              if (next.hardline.includes(id)) continue;
              for (const t of TRACKS) {
                if (conceded[t] || !wouldConcede(war, id, t, gaps[t])) continue;
                conceded[t] = id;
                gaps[t] = 0;
              }
            }
            next = { ...next, gaps, conceded };

            // (our own war is signed for by us, at the table: nothing is agreed over our heads)
            const ours = war.attacker === player || war.defender === player;
            if (allAgreed(next) && (!ours || next.agreed)) {
              next = { ...next, stage: 'RATIFICATION', since: gameHours, agreed: next.agreed ?? amongThem.terms(pk, gameHours) ?? undefined };
            } else if (days >= F.deadlockDays) {
              // GDD 28.1: deadlock "returns to preliminary ceasefire stage, NOT
              // war". The process falls back; the guns stay quiet — for now.
              next = {
                ...next,
                stage: 'CEASEFIRE',
                since: gameHours,
                stability: next.stability + F.deadlockStability,
              };
              notes.push({
                severity: war.attacker === player || war.defender === player ? 'HIGH' : 'INFO',
                headline: `Talks between ${nationName(war.attacker)} and ${nationName(war.defender)} have deadlocked`,
                detail: 'The delegations are still in the building and no longer speaking. The ceasefire holds, and holds worse.',
              });
            }
          } else if (talks.stage === 'RATIFICATION' && days >= R.days) {
            const terms = next.agreed ? tableTerms(next.agreed, war, next.rejections) : termsOf(next, war);
            const a = ratifies(war.attacker, terms, view);
            const b = ratifies(war.defender, terms, view);
            if (a.passed && b.passed) {
              signed.push({ pk, war, terms });
              continue;
            }
            // GDD 28.6: a failed ratification sends it back to Stage 4.
            const refuser = a.passed ? war.defender : war.attacker;
            const reason = a.passed ? b.reason : a.reason;
            const rejections = next.rejections + 1;
            if (rejections > R.maxRejections) {
              // Three failed votes is not a negotiation any more. The talks are
              // over and the war is exactly where it was left.
              collapses.push({
                pk,
                blame: null,
                why: `could not ratify a treaty in ${rejections} attempts`,
              });
              continue;
            }
            const gaps = { ...next.gaps };
            for (const t of TRACKS) gaps[t] = Math.max(gaps[t], R.rejectionReopen);
            next = {
              ...next,
              agreed: undefined,
              stage: 'FRAMEWORK',
              since: gameHours,
              gaps,
              conceded: {},
              rejections,
              hardline: R.hardensOnRejection && !next.hardline.includes(refuser)
                ? [...next.hardline, refuser]
                : next.hardline,
            };
            notes.push({
              severity: refuser === player || war.attacker === player || war.defender === player ? 'HIGH' : 'INFO',
              headline: `${nationName(refuser)} has not ratified the treaty`,
              detail: `${reason} The delegations go back to the table, and this time they are not authorised to give anything away.`,
            });
          }

          // The clock the whole process runs against. It runs on what is still
          // unresolved, so a working negotiation slows it and a deadlocked one
          // does not — which is the whole difference between the two.
          next = {
            ...next,
            pressure: erodePressure(next.pressure),
            stability: Math.min(1, next.stability - stabilityDecay(next)),
          };
          if (next.stability <= C.collapseAt && next.stage !== 'RATIFICATION') {
            collapses.push({
              pk,
              blame: null,
              why: 'let the ceasefire lapse with nothing agreed',
            });
            continue;
          }
          peace[pk] = next;
        }

        /* -- 3. GDD 28.7: the reparations schedule ------------------------- */
        for (const [pk, talks] of Object.entries(peace)) {
          const sch = talks.schedule;
          if (talks.stage !== 'NORMALIZATION' || !sch) continue;
          if (gameHours < sch.nextAt) continue;
          if (sch.paid >= sch.of) {
            delete peace[pk];
            continue;
          }
          // Can the payer actually pay? The player's treasury is real; an AI
          // treasury is not modelled, so a defeated economy is read off its
          // books — which is the same approximation the compliance engine makes
          // and is named the same way.
          const broke =
            sch.payer === player
              ? useSimStore.getState().treasury < sch.each
              : (nationLedger(sch.payer)?.balance ?? 0) < 0 &&
                (nationLedger(sch.payer)?.debtToGdp ?? 0) > 1.5;
          if (broke) {
            // GDD 28.7: "missed payment = treaty breach notification; creditor
            // can invoke enforcement clause."
            delete peace[pk];
            const deltas: Record<string, number> = {};
            deltas[dirKey(sch.payee, sch.payer)] = PEACE.normalization.breachStanding;
            set((st) => {
              const d = { ...st.deltas };
              for (const [k, v] of Object.entries(deltas)) d[k] = (d[k] ?? 0) + v;
              const casusBelli = { ...st.casusBelli }, grounds = { ...st.grounds };
              if (PEACE.normalization.breachRestoresClaim) {
                casusBelli[dirKey(sch.payee, sch.payer)] = `reparations unpaid by ${nationName(sch.payer)}`;
                grounds[dirKey(sch.payee, sch.payer)] = 'unpaidDebt';
              }
              return { deltas: d, casusBelli, grounds, rev: st.rev + 1 };
            });
            notes.push({
              severity: sch.payer === player || sch.payee === player ? 'HIGH' : 'INFO',
              headline: `${nationName(sch.payer)} has defaulted on its reparations`,
              detail: `The schedule agreed with ${nationName(sch.payee)} is broken. The treaty that settled the war no longer settles it.`,
            });
            continue;
          }
          // those who fought beside the winner get their part of each payment (store/allies)
          const parts = Object.entries(useAllies.getState().shares[pk] ?? {}), left = 1 - parts.reduce((t, [, x]) => t + x, 0);
          const sum = sch.payer === player ? sch.each : Math.min(sch.each, Math.max(0, aiMoney(sch.payer))); // (a poor country pays what it has: nothing comes from nowhere)
          if (sch.payer === player) spendTreasury(sum, 'peace'); else aiPay(sch.payer, sum);
          for (const [n, part] of [[sch.payee, left] as [string, number], ...parts]) if (n === player) spendTreasury(-sum * part, 'peace'); else if (n !== sch.payer) aiReceive(n, sum * part);
          paidThisPass.push({ payer: sch.payer, payee: sch.payee });
          peace[pk] = {
            ...talks,
            schedule: { ...sch, paid: sch.paid + 1, nextAt: gameHours + PEACE.normalization.everyDays * 24 },
          };
        }

        set((st) => {
          const deltas = { ...st.deltas };
          for (const { payer, payee } of paidThisPass) {
            const k = dirKey(payee, payer);
            deltas[k] = (deltas[k] ?? 0) + PEACE.normalization.thawPerPayment;
          }
          return { peace, deltas, lastPeaceTick: gameHours, rev: st.rev + 1 };
        });

        for (const c of collapses) collapseTalks(get, set, c.pk, c.blame, gameHours, c.why);
        for (const sg of signed) signTreaty(get, set, sg.pk, sg.war, sg.terms, gameHours);
        for (const n of notes) {
          pushWarDispatch(n.severity, n.headline, n.detail, gameHours);
        }
      },

      peaceView: () => {
        const s = get();
        return {
          opinionOf: s.opinionOf,
          neutrals: BLOC_POWERS,
          declaredNeutrals: Object.keys(NEUTRALS).filter((id) => isSovereign(id)),
          alliedTo: (a, b) => inDefencePact(a, b) || bindsToFight(s.pairMods(a, b).treaties),
          legitimacyOf: cachedLegitimacy,
          familyOf: (id) => familyOf(governmentFor(id)),
          // GDD 28.2: "Completely deniable. High intercept risk." Deep enough
          // to reach their leadership, AND their counter-intelligence does not
          // see us better than we see them — otherwise the message is read on
          // the way in and published, which is a public statement with extra
          // embarrassment, so it is not offered as a private route at all.
          backchannel: (a, b) => {
            const y = yearsElapsed(useSimStore.getState().gameHours);
            const ties = tiesFrom(s);
            return (
              hasBackchannel(a, b, y, ties) &&
              intelCoverage(b, a, 'HUMINT', y, ties) * 100 < humintDepth(a, b, y, ties)
            );
          },
        };
      },

      setTariff: (me, them, rate) => {
        const next = Math.max(0, Math.min(TRADE_MODEL.tariff.max, rate));
        const key = dirKey(me, them);
        set((st) => {
          const before = st.tariffs[key] ?? 0;
          if (next === before || (next > before && statecraft().dutyBlock(me, them))) return {};
          const tariffs = { ...st.tariffs };
          if (next <= 0) delete tariffs[key];
          else tariffs[key] = next;
          // They notice, in proportion. A tariff is not an embargo, but it is
          // not nothing either.
          const deltas = { ...st.deltas };
          const dk2 = dirKey(them, me);
          deltas[dk2] = (deltas[dk2] ?? 0) + (next - before) * TRADE_MODEL.tariff.opinionPerPoint;
          return { tariffs, deltas, tradeRev: st.tradeRev + 1, rev: st.rev + 1 };
        });
      },

      tariffOn: (me, them) => get().tariffs[dirKey(me, them)] ?? 0,

      /** The monthly trade pass: re-form the pattern against whatever the world
       *  has done since. */
      refreshTrade: () => set((st) => ({ tradeRev: st.tradeRev + 1 })),

      openContact: (pk, opener, now) => {
        const s = get();
        const war = s.wars[pk];
        if (!war || s.peace[pk] || !sideOf(war, opener)) return null;
        const { channel, mediator } = findChannel(war, opener, s.peaceView());
        set((st) => {
          const deltas = { ...st.deltas };
          // A PUBLIC statement is the one that admits in front of everybody
          // that you want to stop, and the world prices it. The deniable
          // channels are deniable precisely because they cost nothing.
          const cost = PEACE.contact.standing[channel];
          if (cost !== 0) {
            useWorldStore.getState().nations.forEach((_n, id) => {
              if (id === opener || !isSovereign(id)) return;
              const k = dirKey(id, opener);
              deltas[k] = (deltas[k] ?? 0) + cost;
            });
          }
          return {
            deltas,
            peace: {
              ...st.peace,
              [pk]: {
                war: pk,
                stage: 'CONTACT',
                since: now,
                opener,
                channel,
                mediator,
                stability: 1,
                gaps: openingGaps(war),
                conceded: {},
                rejections: 0,
                hardline: [],
                pressure: tablePressure(war),
              },
            },
            rev: st.rev + 1,
          };
        });
        return channel;
      },

      concedeTrack: (pk, track, who) => {
        const t = get().peace[pk];
        if (!t || t.stage !== 'FRAMEWORK' || t.conceded[track]) return false;
        set((st) => ({
          peace: {
            ...st.peace,
            [pk]: {
              ...st.peace[pk],
              gaps: { ...st.peace[pk].gaps, [track]: 0 },
              conceded: { ...st.peace[pk].conceded, [track]: who },
            },
          },
          rev: st.rev + 1,
        }));
        return true;
      },

      renewCeasefire: (pk, now) => {
        const t = get().peace[pk];
        if (!t || t.stage === 'CONTACT' || t.stage === 'NORMALIZATION') return false;
        set((st) => ({
          peace: { ...st.peace, [pk]: { ...st.peace[pk], stability: 1, since: now } },
          rev: st.rev + 1,
        }));
        return true;
      },

      abandonTalks: (pk, who, now) => {
        const t = get().peace[pk];
        if (!t || t.stage === 'NORMALIZATION') return false;
        collapseTalks(get, set, pk, who, now, 'walked away from the table');
        return true;
      },

      agreeCeasefire: (pk, opener, now) => {
        const s = get();
        const war = s.wars[pk];
        if (!war) return false;

        // This used to END the war outright — a ceasefire and a peace treaty
        // were the same object. GDD 28.4 is clear that they are not: a
        // preliminary ceasefire freezes the front and OPENS the negotiation.
        // What follows can still collapse, deadlock or be voted down, and if it
        // does, the war is waiting where it was left.
        const existing = s.peace[pk];
        if (existing) {
          if (existing.stage !== 'CONTACT') return false;
          set((st) => ({
            peace: {
              ...st.peace,
              [pk]: {
                ...st.peace[pk],
                stage: 'CEASEFIRE',
                since: now,
                stability: 1,
                pressure: tablePressure(war),
              },
            },
            rev: st.rev + 1,
          }));
        } else {
          const { channel, mediator } = findChannel(war, opener, s.peaceView());
          set((st) => ({
            peace: {
              ...st.peace,
              [pk]: {
                war: pk,
                stage: 'CEASEFIRE',
                since: now,
                opener,
                channel,
                mediator,
                stability: 1,
                gaps: openingGaps(war),
                conceded: {},
                rejections: 0,
                hardline: [],
                pressure: tablePressure(war),
              },
            },
            rev: st.rev + 1,
          }));
        }
        const t = get().peace[pk];
        pushWarDispatch(
          playerActor() === war.attacker || playerActor() === war.defender ? 'HIGH' : 'LOW',
          `Ceasefire between ${nationName(war.attacker)} and ${nationName(war.defender)}`,
          `The front is frozen where it stands and talks begin${
            t?.mediator ? `, hosted by ${nationName(t.mediator)}` : ''
          }. Nothing is settled yet, and a ceasefire that settles nothing does not last.`,
          now,
        );
        return true;
      },

      returnAnnexations: (holder, claimant) => {
        const back: number[] = [];
        for (const [pid, a] of Object.entries(get().annexations)) {
          if (a.to === holder && a.from === claimant) back.push(Number(pid));
        }
        if (back.length === 0) return 0;
        useWorldStore.getState().transfer(back, claimant);
        set((s) => {
          const annexations = { ...s.annexations };
          for (const id of back) delete annexations[id];
          // The claim is satisfied — that is the whole point of giving it back.
          const casusBelli = { ...s.casusBelli };
          delete casusBelli[dirKey(claimant, holder)];
          return { annexations, casusBelli, rev: s.rev + 1 };
        });
        return back.length;
      },

      setWarSupport: (pk, support) =>
        set((st) => (st.wars[pk] ? { wars: { ...st.wars, [pk]: { ...st.wars[pk], support } } } : st)),

      occupationUnrest: (provinceId, gameHours) => {
        const a = get().annexations[provinceId];
        // a people like ours settles sooner, a proud one later (S12, 22.1)
        if (!a) return 0;
        // ...or as soon as it is won over (store/assimilation), and its way adds to it or calms it meanwhile
        const v = occupationUnrest(a, a.since + (gameHours - a.since) / settleShare(a.from, a.to)), l = newLandAt(provinceId);
        return l && v > 0 ? Math.max(0, Math.min(v, TERRITORY.resentmentUnrest * (1 - l.heart)) + l.mood) : v;
      },

      applyAnnexations: () => {
        const { annexations } = get();
        // Grouped by new owner: `transfer` bumps the sovereignty revision once
        // per call, and a resumed campaign should cost one bump per holder,
        // not one per province.
        const byOwner = new Map<string, number[]>();
        for (const [pid, a] of Object.entries(annexations)) {
          const list = byOwner.get(a.to);
          if (list) list.push(Number(pid));
          else byOwner.set(a.to, [Number(pid)]);
        }
        const world = useWorldStore.getState();
        for (const [owner, ids] of byOwner) world.transfer(ids, owner);
      },

      decayBatch: (keys, amount) =>
        set((s) => {
          if (keys.length === 0) return s;
          // One fresh table, filled key by key. Written in place, two hundred whole numbers turning into fractions on the same day (a country
          // that annoyed everybody at once) made the engine lay the whole table out again for each: over 100 ms (S11).
          // (Two hundred of 444 turned at once in a world war, and even the fresh table took 60 ms: without a prototype it is a plain dictionary from the first key.)
          const by = new Set(keys), deltas = Object.create(null) as Record<string, number>;
          for (const k of Object.keys(s.deltas)) {
            const v = s.deltas[k];
            if (!by.has(k)) deltas[k] = v;
            else if (Math.abs(v) > amount) deltas[k] = v - Math.sign(v) * amount;
          }
          return { deltas, rev: s.rev + 1 };
        }),

      reset: () => {
        // Hand every conquered province back to the country the world gave it to, or a new campaign inherits the last one's borders.
        // (An annexation remembers only the last loser: land that changed hands twice went to the wrong country.)
        useWorldStore.getState().restoreBorders();

        set((s) => ({
          deltas: {},
          treaties: {},
          sanctions: {},
          severed: {},
          wars: {},
          warFatigue: {},
          lastWarTick: 0,
          lastClaimSweep: -1,
          peaceEffects: {},
          annexations: {},
          casusBelli: {},
          grounds: {},
          cooldowns: {},
          peace: {},
          lastPeaceTick: -1,
          regimeEffects: {},
          tariffs: {},
          tradeRev: s.tradeRev + 1,
          rev: s.rev + 1,
        }));
      },
    }),
    {
      name: 'aetherion.diplomacy.v1',
      storage: deferredStorage(), // written on the autosave (lib/deferredStorage)
      version: 7,
      migrate: (persisted, version) => {
        // v1 -> v2: a war was a flag; it is now a front and two exhausted
        // countries. A save mid-war resumes it at the border, unspent — the
        // only honest reading of a flag that carried no history.
        if (version < 2) {
          const p = persisted as { wars?: Record<string, unknown> };
          const wars: Record<string, War> = {};
          for (const pk of Object.keys(p?.wars ?? {})) {
            const [a, b] = pk.split('|');
            wars[pk] = newWar(a, b, 0);
          }
          return {
            ...(persisted as object),
            wars,
            warFatigue: {},
            lastWarTick: 0,
            lastClaimSweep: -1,
            peaceEffects: {},
            annexations: {},
          };
        }
        // v2 -> v3: a peace can move the border. No save from v2 ever did, so
        // an empty record is the whole migration.
        let out = persisted as Record<string, unknown>;
        if (version < 3) out = { ...out, annexations: {}, lastClaimSweep: -1 };
        // v3 -> v4: a war has co-belligerents. A save from v3 was fought by two
        // countries, and resuming it that way is the only honest reading.
        if (version < 4) {
          const wars = { ...((out.wars as Record<string, War>) ?? {}) };
          for (const k of Object.keys(wars)) {
            wars[k] = { ...wars[k], attackerAllies: [], defenderAllies: [] };
          }
          out = { ...out, wars };
        }
        // v4 -> v5: a war ends through a PROCESS (GDD Ch.28). No save from v4
        // has one in flight, so empty records are the whole migration — and a
        // war resumed from v4 simply starts its pipeline when someone opens
        // contact, which is what would have happened anyway.
        if (version < 5) out = { ...out, peace: {}, lastPeaceTick: -1, regimeEffects: {} };
        // v5 -> v6: trade is bilateral (GDD Ch.11). Nobody levied a tariff
        // before there were any, so an empty map is the whole migration.
        if (version < 6) out = { ...out, tariffs: {}, tradeRev: 0 };
        // v6 -> v7: a reason for war has a kind (S7). An old one reads as an incident until something better stands.
        if (version < 7) out = { ...out, grounds: {} };
        return out;
      },
      partialize: (s) => ({
        deltas: s.deltas,
        treaties: s.treaties,
        sanctions: s.sanctions,
        severed: s.severed,
        wars: s.wars,
        warFatigue: s.warFatigue,
        lastWarTick: s.lastWarTick,
        lastClaimSweep: s.lastClaimSweep,
        peaceEffects: s.peaceEffects,
        annexations: s.annexations,
        casusBelli: s.casusBelli,
        grounds: s.grounds,
        cooldowns: s.cooldowns,
        peace: s.peace,
        lastPeaceTick: s.lastPeaceTick,
        regimeEffects: s.regimeEffects,
        tariffs: s.tariffs,
      }),
    },
  ),
);

/** Player-facing summary used by the Relations tab + stance helpers. */
export function stanceOf(target: string): ReturnType<typeof stance> {
  const actor = playerActor();
  const store = useDiplomacyStore.getState();
  return stance(actor ? store.opinionOf(actor, target) : 0);
}
