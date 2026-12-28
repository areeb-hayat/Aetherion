/**
 * ============================================================================
 *  AETHERION — NUCLEAR PROGRAMMES  (GDD Ch.17)
 * ============================================================================
 *  Which states are building a bomb, how far they have got, and how far each
 *  capital has LEARNED they have got (only the last stage each one has already
 *  responded to is stored — what it knows is computed, `sim/nuclear.knownStage`).
 *
 *  The world answers each stage as it learns of it, through systems that
 *  already exist: opinion; at weaponisation, sanctions from those already
 *  cool; at delivery, grounds for a pre-emptive strike for every nuclear
 *  power, and an ultimatum to the player from the strongest; at the test,
 *  embargo from everyone who is not an ally.
 *
 *  FIRST USE (`strike`): warheads land on the enemy's front or capital, and
 *  the world answers in one step — every power that is not our ally joins the
 *  war against us, the victim or the power whose umbrella covers it strikes
 *  back in kind, world trade falls 20–40%, and the provinces hit carry fallout
 *  for thirty years.
 *
 *  DOCTRINE (`doctrinePass`): an AI state fires first only to survive — the war
 *  is taking its land and will be lost — and never against anyone who could
 *  answer in kind. The player is warned first.
 *
 *  MOTIVE (`motivePass`, and the test in `respond`): an AI state begins a
 *  programme of its own when it loses land to a nuclear power, or learns a
 *  state it is hostile to has tested — unless an umbrella covers it, it has no
 *  uranium, or it is not sovereign.
 *
 *  THE WAY BACK (`reviewMotives`, `pressure`): a programme ends when its
 *  reason does, or under an ultimatum — from the player (`demandHalt`) or from
 *  the strongest nuclear power that has seen its missiles.
 */
import { whole, type Bits } from '@/sim/bits';
import { holdsGround } from '@/store/zoneHold';
import { recordStrike } from '@/store/strikeStore';
import { aiAtom, atomPace, buysFuel, fuelNeed, stationsOf } from '@/store/atom';
import { depot } from '@/sim/stockChannel';
import { atomFuel, hotTurns, programmeStage, seenNuclear } from '@/sim/nuclearChannel';
import { aimsOf, applyBlast, blastZones, nukeReaches } from '@/store/nukeBlast';
import { zoneWords } from '@/store/zoneStrike';
import { zoneById, type Zone } from '@/sim/zones';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { statecraft } from '@/sim/statecraftChannel';
import { WORLD } from '@/config/diplomacyDictionary';
import { FIRST_USE, NUCLEAR, NUKE_BLAST, STAGES, type NuclearStage, type StrikeKind } from '@/config/nuclear';
import { DIALOGUE } from '@/config/dialogue';
import {
  advanceProgramme,
  knownStage,
  newProgramme,
  publishNuclear,
  strikeWar,
  answererFor,
  facingDefeat,
  doctrineKind,
  frontAgainst,
  underUmbrella,
  motiveGone,
  type Motive,
  type MotiveView,
  deepenTradeDrop,
  type Programme,
  type Fallout,
  type TradeShock,
} from '@/sim/nuclear';
import { sideOf, type Side } from '@/sim/war';
import { compliance, type DiplomacyView } from '@/sim/dialogue';
import { dependencyOn } from '@/sim/trade';
import { tradeView, withheldBy } from '@/sim/tradeView';
import { armsHeldBy } from '@/store/armsStore';
import { epochalGrievance } from '@/sim/memoryChannel';
import { claimExpired } from '@/sim/territory';
import { pairKey, isRival, sharesAnyBloc } from '@/sim/diplomacy';
import { landBorder } from '@/store/unitStore';
import { TERRITORY } from '@/config/territory';
import { tiesFrom, sharersOf, coverage } from '@/sim/intelligence';
import type { Discipline } from '@/config/intelligence';
import { stance } from '@/sim/diplomacy';
import { forcesOf, invalidateForces } from '@/sim/military';
import { yearsElapsed } from '@/sim/growth';
import { isSovereign } from '@/sim/sovereignty';
import { ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { told } from '@/store/aiPlans';
import { getNationStat } from '@/features/menu/nationStats';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useDialogueStore } from '@/store/dialogueStore';
import { priceOf } from '@/config/influence';
import { lacksInfluence, payInfluence } from '@/store/influence';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';
import { waitsOn } from '@/store/works';
import { ATOM, atomBill } from '@/sim/worksChannel';
import { compact, gameDate } from '@/lib/format';
import type { Severity } from '@/types';

interface NuclearState {
  programmes: Record<string, Programme>;
  /** `${observer}>${nation}` → the last stage that observer has answered. */
  responded: Record<string, number>;
  /** Warheads each state has fired this campaign. */
  spent: Record<string, number>;
  /** Every province a warhead has landed on (GDD 17's "fallout modifiers on
   *  affected province nodes"). The latest detonation wins a province. */
  fallout: Record<number, Fallout>;
  /** The fall in world trade the last detonation left. */
  tradeShock: TradeShock | null;
  /** One-shot multipliers on a nation's growth scar — what a strike destroyed
   *  of its economy. Consumed by economyStore, like a peace's. */
  scarHits: Record<string, number>;
  /** MOTIVE: gameHours of the last annexation already read for a defeat. */
  lastLossSeen: number;
  /** MOTIVE: why each AI programme began. A seeded one (Iran's) has none,
   *  and so no reason that can go away. */
  motives: Record<string, Motive>;
  /** `${issuer}>${target}` → gameHours before which the same demand to halt a
   *  programme may not be made again. */
  demanded: Record<string, number>;
  /** DOCTRINE: war pair key → gameHours a warning to the player lapses. */
  warned: Record<string, number>;
  /** DOCTRINE: wars in which a state has already fired first. Once a war. */
  fired: Record<string, true>;
  rev: number;

  /** Can the player begin one, and if not, why not. */
  canStart: () => { ok: boolean; reason?: string };
  start: () => { ok: boolean; reason?: string };
  setHalted: (halted: boolean) => void;
  /** Test the weapon we kept secret: the whole world hears it, and fears us in full. */
  testNow: () => { ok: boolean; reason?: string };
  /** Can the player demand `target` dismantle its programme, and why not. */
  canDemand: (target: string) => { ok: boolean; reason?: string };
  /** The player's ultimatum to halt `target`'s programme. */
  demandHalt: (target: string) => { ok: boolean; outcome?: 'comply' | 'negotiate' | 'defy'; reason?: string };
  /** Comply with GDD 17's ultimatum: the programme is dismantled. */
  dismantle: (nation: string) => void;
  /** What a programme costs its owner a year, $. */
  costPerYear: (nation: string) => number;
  /** Can the player fire on `foe`, and if not, why not. */
  canStrike: (kind: StrikeKind, foe: string) => { ok: boolean; reason?: string };
  /** GDD 17's first use. */
  strike: (kind: StrikeKind, foe: string, zone?: number) => { ok: boolean; reason?: string };
  takeScarHit: (id: string) => number | null;
  tickNuclear: (gameHours: number) => void;
  /** The same in small bites, for the scheduler. */
  nuclearDay: (gameHours: number) => Bits;
  publish: () => void;
  reset: () => void;
}

const DAY = 24;
const nationName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const now = () => useSimStore.getState().gameHours;

function notify(severity: Severity, headline: string, detail?: string) {
  useNotificationStore.getState().push({
    id: crypto.randomUUID(),
    gameDate: gameDate(now()),
    category: 'MILITARY',
    severity,
    headline,
    detail,
  });
}

/** Programmes already under way when the campaign opens. Iran's enrichment
 *  has been public for two decades; seeded most of the way through stage 1,
 *  begun far enough back that the world's services already know. */
function seeded(): Record<string, Programme> {
  const yearsIn = STAGES[1].years * 0.8;
  return {
    IRN: { nation: 'IRN', stage: 1, progress: yearsIn / STAGES[1].years, began: { 1: -yearsIn * 360 * DAY }, warheads: 0 },
  };
}

/** Last daily pass — outside persisted state for the same reason covert's is. */
let lastTick = -1;
let covMonth = -1;
const covCache = new Map<string, number>();

export const useNuclearStore = create<NuclearState>()(
  persist(
    (set, get) => ({
      programmes: seeded(),
      responded: {},
      spent: {},
      fallout: {},
      tradeShock: null,
      scarHits: {},
      lastLossSeen: 0,
      motives: {},
      demanded: {},
      warned: {},
      fired: {},
      rev: 0,

      canStart: () => {
        const me = playerActor();
        if (!me) return { ok: false, reason: 'No nation' };
        if (!isSovereign(me)) return { ok: false, reason: 'Only a free country can' };
        if (get().programmes[me]) return { ok: false, reason: 'A programme is already under way' };
        if (forcesOf(me).warheads > 0) return { ok: false, reason: 'We are already a nuclear power' };
        if (buysFuel(me) && depot.of(me, 'URANIUM') < NUCLEAR.fuel.start) return { ok: false, reason: `Our ground has no uranium: buy at least ${NUCLEAR.fuel.start} t first. Only close friends sell it` };
        if (!stationsOf(me).length) return { ok: false, reason: 'It is worked out in a nuclear power station: build one first' };
        return { ok: true };
      },

      start: () => {
        const c = get().canStart();
        if (!c.ok) return c;
        const me = playerActor()!;
        set((s) => ({ programmes: { ...s.programmes, [me]: newProgramme(me, now()) }, rev: s.rev + 1 }));
        return { ok: true };
      },

      setHalted: (halted) => {
        const me = playerActor();
        const p = me ? get().programmes[me] : undefined;
        if (!me || !p || p.stage >= 4) return;
        set((s) => ({ programmes: { ...s.programmes, [me]: { ...p, halted } }, rev: s.rev + 1 }));
      },

      testNow: () => {
        const me = playerActor(), p = me ? get().programmes[me] : undefined;
        if (!me || !p?.secret) return { ok: false, reason: 'We have no weapon waiting for a test' };
        reveal(me);
        notify('CRITICAL', 'Our first nuclear test succeeds', `${STAGES[4].about} Expect the world to cut its trade with us, and to think twice before it attacks us.`);
        return { ok: true };
      },

      dismantle: (nation) => {
        const p = get().programmes[nation];
        if (!p || (p.stage >= 4 && !p.secret)) return;
        const programmes = { ...get().programmes };
        delete programmes[nation];
        set((s) => ({ programmes, rev: s.rev + 1 }));
        get().publish();
      },

      canStrike: (kind, foe) => {
        const me = playerActor();
        if (!me) return { ok: false, reason: 'No nation' };
        const d = useDiplomacyStore.getState();
        const war = d.wars[pairKey(me, foe)];
        if (!war) return { ok: false, reason: 'We are not at war with them' };
        const talks = d.peace[pairKey(me, foe)];
        if (talks && talks.stage !== 'CONTACT') return { ok: false, reason: 'A ceasefire holds' };
        const need = FIRST_USE.warheads[kind];
        const have = forcesOf(me).warheads;
        if (have <= 0) return { ok: false, reason: 'We have no nuclear weapons' };
        if (have < need) return { ok: false, reason: `It takes ${need} warheads; we have ${have}` };
        return { ok: true };
      },

      strike: (kind, foe, zone) => {
        const c = get().canStrike(kind, foe);
        if (!c.ok) return c;
        const z = zone === undefined ? undefined : zoneById(zone);
        if (z && !nukeReaches(playerActor()!, z)) return { ok: false, reason: 'Nothing of ours that carries a warhead reaches it' };
        release(playerActor()!, foe, kind, false, undefined, z);
        return { ok: true };
      },

      takeScarHit: (id) => {
        const v = get().scarHits[id];
        if (v == null) return null;
        const scarHits = { ...get().scarHits };
        delete scarHits[id];
        set({ scarHits });
        return v;
      },

      canDemand: (target) => {
        const me = playerActor();
        if (!me) return { ok: false, reason: 'No nation' };
        if (!isSovereign(me)) return { ok: false, reason: 'Only a free country can' };
        const p = get().programmes[target];
        if (!p || (get().responded[`${me}>${target}`] ?? 0) < 1) return { ok: false, reason: 'We know of no programme to demand an end to' };
        if (p.stage >= 4) return { ok: false, reason: 'They have tested. Nobody gives the bomb up after that' };
        if ((get().demanded[`${me}>${target}`] ?? -Infinity) > now()) return { ok: false, reason: 'We have asked recently; asking again is weakness' };
        const poor = lacksInfluence(me, priceOf('demand')); if (poor) return { ok: false, reason: poor };
        return { ok: true };
      },

      demandHalt: (target) => {
        const c = get().canDemand(target);
        if (!c.ok) return c;
        payInfluence(playerActor()!, priceOf('demand'), { why: `Demanded an end to a weapons programme: ${useWorldStore.getState().nations.get(target)?.name ?? target}`, at: now() });
        return { ok: true, outcome: pressure(playerActor()!, target) };
      },

      costPerYear: (nation) => NUCLEAR.costOfGdp * (getNationStat(nation)?.gdp ?? 0),

      tickNuclear: (gameHours) => whole(get().nuclearDay(gameHours)),
      nuclearDay: function* (gameHours) {
        if (lastTick >= 0 && gameHours - lastTick < DAY) return;
        const days = lastTick < 0 ? 0 : (gameHours - lastTick) / DAY;
        lastTick = gameHours;
        const s = get();
        const ids = Object.keys(s.programmes);
        if (ids.length === 0) return;
        const me = playerActor();

        /* -- the work ------------------------------------------------------- */
        const programmes = { ...s.programmes };
        let changed = false;
        for (const id of ids) {
          if (id !== me && !programmes[id].halted) aiAtom(id, programmes[id]);
          const { next, entered } = advanceProgramme(programmes[id], id === me && waitsOn(ATOM) ? 0 : days, gameHours, (stage) => atomPace(id, stage), id === me);
          if (next !== programmes[id]) {
            programmes[id] = next;
            changed = true;
          }
          for (const stage of entered) announce(id, stage, me);
          yield;
        }
        /* -- what the world has learned, and how it answers ------------------ */
        const d = useDiplomacyStore.getState();
        const ties = tiesFrom(d);
        const years = yearsElapsed(gameHours);
        // A service's reach into a country moves over years, not days, and
        // asking a hundred services about every programme daily was ~2.5ms of
        // the day's 16.7 (measured). Memoised for the game-month.
        const month = Math.floor(gameHours / (30 * DAY));
        if (month !== covMonth) {
          covMonth = month;
          covCache.clear();
        }
        const coverageThisMonth = (a: string, b: string, disc: Discipline) => {
          const k = `${a}>${b}>${disc}`;
          let c = covCache.get(k);
          if (c === undefined) {
            c = coverage(a, b, disc, years, ties);
            covCache.set(k, c);
          }
          return c;
        };
        const observers = new Set<string>(ACTING_POWERS);
        if (me) observers.add(me);
        const responded = { ...s.responded }, finders: string[] = [];
        let issuer: string | null = null;
        let issuerDeterrence = 0;
        const aiIssuers = new Map<string, string[]>();

        for (const id of ids) {
          const p = programmes[id];
          const allies = new Set(sharersOf(id, ties));
          for (const obs of observers) {
            if (obs === id || !isSovereign(obs)) continue;
            const key = `${obs}>${id}`;
            const had = responded[key] ?? 0;
            if (had >= p.stage) continue;
            const knows = knownStage(obs, p, gameHours, years, ties, coverageThisMonth);
            if (knows <= had) continue;
            responded[key] = knows;
            changed = true;
            yield;
            for (let st = had + 1; st <= knows; st++) {
              respond(obs, id, st as NuclearStage, allies.has(obs), me, !!p.secret);
              if (st === 4 && p.secret) finders.push(obs);
              // GDD 17 stage 3: "superpower ultimata". To an AI state too (THE
              // WAY BACK): every nuclear power that has seen the missiles and is
              // not its ally is a candidate to issue one.
              if (st === 3 && id !== me && obs !== me && !p.ultimatum && !allies.has(obs) && forcesOf(obs, years).deterrence > 0) {
                aiIssuers.set(id, [...(aiIssuers.get(id) ?? []), obs]);
              }
              if (st === 3 && id === me && obs !== me && !p.ultimatum) {
                const deterrence = forcesOf(obs, years).deterrence;
                if (deterrence > issuerDeterrence) {
                  issuer = obs;
                  issuerDeterrence = deterrence;
                }
              }
            }
          }
        }

        if (finders.length) notify('HIGH', `${finders.length > 3 ? `${finders.length} countries have` : `${finders.map(nationName).join(' and ')} ${finders.length === 1 ? 'has' : 'have'}`} found out that we have the bomb`, 'We never tested it, so the rest of the world does not know. Those who do think worse of us, and think twice before they attack us.');
        if (issuer && me && programmes[me]) {
          programmes[me] = { ...programmes[me], ultimatum: true };
          const at = gameHours;
          useDialogueStore.getState().open({
            id: crypto.randomUUID(),
            kind: 'ULTIMATUM',
            from: issuer,
            to: me,
            demand: 'HALT_PROGRAMME',
            at,
            expires: at + DIALOGUE.expiryDays.ULTIMATUM * DAY,
            headline: `${nationName(issuer)} demands we dismantle our nuclear weapons programme`,
            detail: `${nationName(issuer)} has watched our missile tests and will not wait for a warhead to be fitted to one.`,
            consequence: 'Comply and the programme is dismantled. Defy them and they have grounds for a pre-emptive strike.',
          });
        }

        // Of the candidates, the one most likely to be obeyed issues it — and
        // only if it expects to be: the dialogue engine's rule for every
        // ultimatum (a power issues a demand when it believes it will be met).
        // Measured, the strongest deterrent was the wrong test: Russia and the
        // United States both sit at its ceiling, and the tie fell to the alphabet.
        const aiIssuer = new Map<string, string>();
        if (aiIssuers.size > 0) {
          const view = complianceView();
          for (const [id, cands] of aiIssuers) {
            if (!programmes[id]) continue;
            let best: string | null = null;
            let bestP: number = DIALOGUE.ultimatum.negotiate;
            for (const obs of cands) {
              const c = compliance(obs, id, 'HALT_PROGRAMME', view).probability;
              if (c > bestP) {
                bestP = c;
                best = obs;
              }
            }
            // Asked once, at the missiles, whoever answers.
            programmes[id] = { ...programmes[id], ultimatum: true };
            changed = true;
            if (best) aiIssuer.set(id, best);
          }
        }
        // Merged, not replaced: a rival's test can start a programme (MOTIVE)
        // in the middle of this pass, and it is in the store, not in this copy.
        if (changed) set((st) => ({ programmes: { ...st.programmes, ...programmes }, responded, rev: st.rev + 1 }));
        get().publish();
        yield;
        for (const [id, obs] of aiIssuer) pressure(obs, id);
        motivePass();
        yield;
        reviewMotives(gameHours);
        doctrinePass(gameHours);
      },

      publish: () => {
        const d = useDiplomacyStore.getState();
        const arsenal = new Map<string, number>();
        const isolated = new Set<string>();
        for (const p of Object.values(get().programmes)) {
          if (p.warheads > 0) arsenal.set(p.nation, p.warheads);
          if (p.stage >= 4 && !p.secret) {
            const embargoed = Object.entries(d.sanctions).some(
              ([k, list]) => k.endsWith(`>${p.nation}`) && list.includes('EMBARGO'),
            );
            if (embargoed) isolated.add(p.nation);
          }
        }
        const s = get();
        publishNuclear(arsenal, isolated, s.spent, s.fallout, s.tradeShock);
      },

      reset: () => {
        covMonth = -1;
        covCache.clear();
        set({ programmes: seeded(), responded: {}, spent: {}, fallout: {}, tradeShock: null, scarHits: {}, lastLossSeen: 0, motives: {}, demanded: {}, warned: {}, fired: {}, rev: 0 });
        lastReview = -1;
        lastTick = -1;
        get().publish();
      },
    }),
    {
      name: 'aetherion-nuclear',
      version: 5,
      storage: deferredStorage(), // written on the autosave (lib/deferredStorage)
      // v1 had no first use: nothing fired, nothing to carry.
      migrate: (persisted, version) => {
        const p = persisted as Partial<NuclearState>;
        const v4 = { lastLossSeen: 0, motives: {}, demanded: {} };
        if (version < 2) return { ...p, spent: {}, fallout: {}, tradeShock: null, scarHits: {}, warned: {}, fired: {}, ...v4 };
        // v2 had no doctrine; v3 no motive.
        if (version < 3) return { ...p, warned: {}, fired: {}, ...v4 };
        if (version < 4) return { ...p, ...v4 };
        // v4 kept the motive as a sentence; there is nothing to review in one.
        if (version < 5) return { ...p, motives: {}, demanded: {} };
        return p;
      },
      partialize: (s) => ({
        programmes: s.programmes,
        responded: s.responded,
        spent: s.spent,
        fallout: s.fallout,
        tradeShock: s.tradeShock,
        scarHits: s.scarHits,
        warned: s.warned,
        fired: s.fired,
        lastLossSeen: s.lastLossSeen,
        motives: s.motives,
        demanded: s.demanded,
      }),
      onRehydrateStorage: () => (state) => state?.publish(),
    },
  ),
);

programmeStage.of = (nation) => { const p = useNuclearStore.getState().programmes[nation]; return p && !p.halted ? p.stage : 0; };

/** A weapon nobody outside was sure of is out in the open, by a test or by its use: the world answers it as one it has just heard. */
function reveal(nation: string): void {
  const s = useNuclearStore.getState(), p = s.programmes[nation];
  if (!p?.secret) return;
  const { secret: _, ...open } = p, responded = { ...s.responded };
  for (const k of Object.keys(responded)) if (k.endsWith(`>${nation}`)) responded[k] = Math.min(3, responded[k]);
  useNuclearStore.setState({ programmes: { ...s.programmes, [nation]: { ...open, began: { ...p.began, 4: now(), ...(p.stage === 5 ? { 5: now() } : {}) } } }, responded, rev: s.rev + 1 });
  useNuclearStore.getState().publish();
}
seenNuclear.open = (n) => !useNuclearStore.getState().programmes[n]?.secret;
seenNuclear.share = (obs, n) => (obs === n || seenNuclear.open(n) ? 1 : (useNuclearStore.getState().responded[`${obs}>${n}`] ?? 0) >= 4 ? NUCLEAR.secret.awe : 0);
atomFuel.list = () => Object.values(useNuclearStore.getState().programmes).flatMap((p): [string, number][] => { const t = p.stage === 1 && !p.halted ? fuelNeed(p.nation) : 0; return t > 0 ? [[p.nation, t]] : []; });

/** A stage reached. The player hears of its own; the world hears of a test. */
function announce(id: string, stage: NuclearStage, me: string | null) {
  if (id === me) {
    notify(
      stage >= 4 ? 'CRITICAL' : 'HIGH',
      stage === 4 ? 'Our first nuclear weapon is ready' : stage === 5 ? 'We have a nuclear deterrent' : `Our weapons programme reaches ${STAGES[stage].label.toLowerCase()}`,
      stage === 4 ? 'Nobody outside knows: we have not tested it. Keep it secret, or test it so that everyone fears it.' : STAGES[stage].about,
    );
  } else if (stage === 4) {
    notify('CRITICAL', `${nationName(id)} tests a nuclear weapon`, 'Every seismograph on earth recorded it. The world will not trade with them the same way again.');
  }
}

/** `obs` has just learned `nation` reached `stage`. GDD 17's response column. */
function respond(obs: string, nation: string, stage: NuclearStage, ally: boolean, me: string | null, secret = false) {
  const d = useDiplomacyStore.getState();
  const R = NUCLEAR.response[stage], found = secret && stage === 4;
  if (R.opinion) d.applyDelta(obs, nation, (ally ? R.opinion / 2 : R.opinion) * (found ? NUCLEAR.secret.opinion : 1));

  const ai = obs !== me;
  if (obs === me && stage <= 3) {
    notify('HIGH', `Our services detect ${nationName(nation)}'s weapons programme`, `${STAGES[stage].label}: ${STAGES[stage].about}`);
  }
  if (ally) return; // allies grumble; they do not punish

  if ((stage === NUCLEAR.sanctionAtStage || found) && ai) {
    const band = stance(d.opinionOf(obs, nation)).id;
    if (band === 'COOL' || band === 'TENSE' || band === 'HOSTILE') {
      d.aiAct(obs, nation, 'sanctions', 'answering a nuclear weapons programme');
    }
  }
  if (stage === NUCLEAR.casusBelliAtStage && forcesOf(obs).deterrence > 0) {
    d.addCasusBelli(obs, nation, 'A nuclear weapons programme within reach of us', 'nuclear');
  }
  if (stage === 4 && ai) {
    if (!found) d.aiAct(obs, nation, 'embargo', 'isolating a state that has tested a nuclear weapon');
    // MOTIVE: a RIVAL of the state that has just tested wants its own
    // (India's 1974 test, and Pakistan) — one on the record's list of
    // rivalries, or one at war with it. Hostility alone is not enough: the
    // programme's own answer turns most of the world hostile, and measured,
    // that had 27 states from Mexico to New Zealand answering Iran's test.
    if (isRival(obs, nation) || !!d.wars[pairKey(obs, nation)]) {
      considerProgramme(obs, { kind: 'RIVAL', other: nation });
    }
  }
}

/* -- first use ------------------------------------------------------------------ */

/** Warheads land: `by` fires `kind` on `victim`. `retaliation` is the answer
 *  in kind — it hurts as much, but it is not FIRST use, so the world does not
 *  turn on whoever gives it (GDD 17 names only the first). `pk` is the war it
 *  is fired in — an ally answering for a victim is not a principal of it. */
function release(by: string, victim: string, kind: StrikeKind, retaliation: boolean, pk = pairKey(by, victim), zone?: Zone): void {
  const d = useDiplomacyStore.getState();
  const war = d.wars[pk];
  if (!war) return;
  const side = sideOf(war, by);
  if (!side) return;
  const at = now();
  const me = playerActor();
  reveal(by);
  const { provinces } = useWorldStore.getState();

  // Tactical warheads land on the front: the victim's ground nearest whoever
  // it is fighting there, which is the striker's principal.
  const facing = side === 'attacker' ? war.attacker : war.defender;
  const aims = zone ? [zone] : aimsOf(by, kind, victim, facing);
  let killed = 0, theirs = 0;
  const fallout = { ...useNuclearStore.getState().fallout }, hit: number[] = [];
  for (const aim of aims) {
    const zones = blastZones(kind, aim, zone ? NUKE_BLAST[kind].zones : NUKE_BLAST[kind].each);
    for (const [id, k] of applyBlast(by, kind, zones, at)) {
      const was = fallout[id], own = zones.filter((z) => z.p === id).map((z) => z.id), holder = provinces.get(id)?.nationId;
      killed += k;
      if (holder === victim) theirs += k;
      if (!hit.includes(id)) hit.push(id);
      // what still burned there from before stays on the record
      fallout[id] = { kind: was && was.kind === 'STRATEGIC' ? 'STRATEGIC' : kind, at, by, killed: k + (was?.at === at ? was.killed : 0), zones: [...new Set([...(was?.zones ?? []).filter((z) => hotTurns(id, z, at) > 0), ...own])] };
      // a country that has nothing to do with this war has been bombed too
      if (holder && holder !== victim && holder !== by && !useDiplomacyStore.getState().wars[pairKey(by, holder)]) useDiplomacyStore.getState().applyDelta(holder, by, FIRST_USE.bystander);
    }
    recordStrike({ kind: 'nuke', side: by, against: victim, targetPid: aim.p, targetZone: aim.id, zones: zones.map((z) => z.id), unitType: kind, at, outcome: 'hit', note: `${kind === 'TACTICAL' ? 'A small warhead' : 'A large warhead'} on ${zoneWords(aim)}` });
  }
  d.bendWar(pk, (w) => strikeWar(w, kind, side));

  // What it destroyed of the victim's economy: the output of the people it
  // killed, as a share of the country's. economyStore applies it to the scar,
  // and only the player's economy carries one.
  const pop = getNationStat(victim)?.population ?? 0;
  const lost = pop > 0 ? Math.min(0.9, theirs / pop) : 0;

  useNuclearStore.setState((s) => ({
    spent: { ...s.spent, [by]: (s.spent[by] ?? 0) + FIRST_USE.warheads[kind] },
    fallout,
    tradeShock: deepenTradeDrop(s.tradeShock, kind, at),
    scarHits: lost > 0 ? { ...s.scarHits, [victim]: (s.scarHits[victim] ?? 1) * (1 - lost) } : s.scarHits,
    rev: s.rev + 1,
  }));
  invalidateForces();
  useNuclearStore.getState().publish();

  const where = hit.map((id) => provinces.get(id)?.name ?? `#${id}`).join(', ');
  if (by === me) {
    notify('CRITICAL', `We use nuclear weapons against ${nationName(victim)}`,
      `${where}: about ${compact(killed)} dead. World trade is falling.`);
  } else if (victim === me) {
    notify('CRITICAL', `${nationName(by)} strikes us with nuclear weapons`,
      `${where}: about ${compact(killed)} dead. The fallout will be with us for a generation.`);
  } else {
    notify('CRITICAL', `${nationName(by)} uses nuclear weapons against ${nationName(victim)}`,
      `${where}: about ${compact(killed)} dead.`);
  }

  if (!retaliation) answerFirstUse(by, victim, kind, pk);
}

/** GDD 17: "any nuclear first use, even tactical, immediately triggers" — the
 *  world's answer, in one step. */
function answerFirstUse(by: string, victim: string, kind: StrikeKind, pk: string): void {
  const d = useDiplomacyStore.getState();
  const ties = tiesFrom(d);
  const at = now();
  const mine = new Set(sharersOf(by, ties));
  const player = playerActor();

  // Opinion, everywhere, in one write. Our own allies feel half — and stay out.
  d.worldReaction(by, FIRST_USE.worldOpinion);
  statecraft().shame(by, WORLD.infamy.nuclear);
  for (const id of mine) d.applyDelta(id, by, -FIRST_USE.worldOpinion / 2);

  // "Phase 5 international intervention": everyone else joins the war against
  // the striker. Quietly, one by one, then one dispatch for the lot.
  const war = useDiplomacyStore.getState().wars[pk];
  if (!war) return;
  const against: Side = sideOf(war, by) === 'attacker' ? 'defender' : 'attacker';
  const now0 = useDiplomacyStore.getState().wars[pk] ?? war;
  const willing = ACTING_POWERS.filter(
    (id) => id !== by && id !== player && !mine.has(id) && isSovereign(id) && !sideOf(now0, id),
  );
  // Not everyone fights: those with a reason do (owner decision, config FIRST_USE.maxJoin).
  const reason = (id: string): number =>
    (sharesAnyBloc(id, victim) ? 3 : 0) + (landBorder(id, by) ? 2 : 0) + (landBorder(id, victim) ? 1.5 : 0) + (isRival(id, by) ? 1 : 0) - d.opinionOf(id, by) / 100;
  const joined = [...willing].sort((a, b) => reason(b) - reason(a) || (a < b ? -1 : 1)).slice(0, FIRST_USE.maxJoin);
  // The player's foreign policy is the player's: the world goes to war, the
  // player is told and decides for itself.
  useDiplomacyStore.getState().intervene(pk, against, joined);
  if (joined.length) {
    const named = joined.slice(0, 6).map(nationName).join(', ');
    notify('CRITICAL', `${joined.length} nations join the war against ${nationName(by)}`,
      `No state may use nuclear weapons and keep its place in the world. ${named}${joined.length > 6 ? ' and the rest' : ''} are now at war with ${nationName(by)}.`);
  }

  // "All allied nuclear states mobilize their deterrent forces": the victim
  // strikes back in kind if it can; if it cannot, the strongest nuclear power
  // whose umbrella covers it does. A power that is ALSO the striker's ally is
  // not going to fire on it for them.
  const after = useDiplomacyStore.getState().wars[pk];
  if (!after) return;
  const answerer = answererFor(by, victim, kind, ties);
  if (answerer && answerer !== victim) {
    // An umbrella that fires is in the war (it will already be, unless it
    // was busy elsewhere).
    if (!sideOf(after, answerer)) {
      useDiplomacyStore.getState().joinWar(pk, against, answerer, true, `honouring its nuclear guarantee to ${nationName(victim)}`, at);
    }
    notify('CRITICAL', `Nuclear umbrella invoked: ${nationName(answerer)} answers for ${nationName(victim)}`,
      `${nationName(answerer)} has put its nuclear forces at the service of its ally.`);
  }
  if (answerer) release(answerer, by, kind, true, pk);
}

/* -- doctrine: when an AI state fires first ------------------------------------- */

/** Daily. Every war with a nuclear-armed AI principal that is losing ground is
 *  tested against config/nuclear DOCTRINE; the cheap tests come first, and the
 *  war is run forward only for a state already losing land. */
function doctrinePass(now: number): void {
  const d = useDiplomacyStore.getState();
  const me = playerActor();
  const years = yearsElapsed(now);
  let ties: ReturnType<typeof tiesFrom> | null = null;

  for (const [pk, war] of Object.entries(d.wars)) {
    const s = useNuclearStore.getState();
    if (s.fired[pk]) continue;
    const talks = d.peace[pk];
    if (talks && talks.stage !== 'CONTACT') continue; // a ceasefire holds
    for (const id of [war.attacker, war.defender]) {
      if (id === me) continue; // the player decides for itself
      const kind = doctrineKind(forcesOf(id).warheads);
      if (!kind) continue;
      if (frontAgainst(war, id) < TERRITORY.minFront) continue;
      const foe = id === war.attacker ? war.defender : war.attacker;
      ties ??= tiesFrom(d);
      // GDD 4.1's nuclear shadow: anyone who could answer in kind, and it
      // does not fire. Asked before the war is run forward, which is the
      // dear question.
      if (answererFor(id, foe, kind, ties, true)) continue;
      if (!facingDefeat(war, id, now, years)) continue;

      // The player is told first. Silence or refusal is the answer.
      if (foe === me) {
        const lapses = s.warned[pk];
        if (lapses === undefined) {
          warnPlayer(id, foe, pk, now);
          continue;
        }
        if (now < lapses) continue;
      }
      useNuclearStore.setState((st) => ({ fired: { ...st.fired, [pk]: true } }));
      release(id, foe, kind, false, pk);
      break;
    }
  }
}

function warnPlayer(from: string, to: string, pk: string, at: number): void {
  const expires = at + DIALOGUE.expiryDays.ULTIMATUM * DAY;
  useNuclearStore.setState((s) => ({ warned: { ...s.warned, [pk]: expires } }));
  useDialogueStore.getState().open({
    id: crypto.randomUUID(),
    kind: 'ULTIMATUM',
    from,
    to,
    demand: 'HALT_ADVANCE',
    war: pk,
    at,
    expires,
    headline: `${nationName(from)} threatens to use nuclear weapons`,
    detail: `${nationName(from)} is losing the war and its land with it. Its government has told us, through every channel it has, that it will not lose it.`,
    consequence: 'Comply and a ceasefire freezes the front where it stands. Refuse, or let the deadline pass, and they fire.',
  });
}

/* -- motive: why an AI state begins a programme ---------------------------------- */

/** MOTIVE's restraints, then the decision. True if it began one. */
function considerProgramme(id: string, motive: Motive): boolean {
  if (id === playerActor() || !isSovereign(id)) return false;
  const s = useNuclearStore.getState();
  if (s.programmes[id] || forcesOf(id).warheads > 0) return false;
  if (!holdsGround(id, NUCLEAR.needsUranium, false)) return false;
  if (underUmbrella(id, tiesFrom(useDiplomacyStore.getState()))) return false;
  useNuclearStore.setState((st) => ({
    programmes: { ...st.programmes, [id]: newProgramme(id, now()) },
    motives: { ...st.motives, [id]: motive },
    rev: st.rev + 1,
  }));
  // Nobody is told: the programme is heard when its signature reaches
  // someone's services, on the same clock as any other.
  return true;
}

/** Has it the ground for a bomb, and nobody who would use his for it? */
export const couldSeekBomb = (id: string): boolean => !useNuclearStore.getState().programmes[id] && holdsGround(id, NUCLEAR.needsUranium, false) && !underUmbrella(id, tiesFrom(useDiplomacyStore.getState()));
/** Its plan is a bomb of its own (store/aiPlans). */
export const seekBomb = (id: string, other: string): boolean => considerProgramme(id, { kind: 'RIVAL', other });
Object.assign(told, { couldSeekBomb, seekBomb });

/** Daily: has anyone lost land to a nuclear power since the last pass? The
 *  annexation record is the peace's (diplomacyStore), so this reads only the
 *  annexations newer than the last one it saw. */
function motivePass(): void {
  const s = useNuclearStore.getState();
  let newest = s.lastLossSeen;
  const losers = new Map<string, string>();
  for (const a of Object.values(useDiplomacyStore.getState().annexations)) {
    if (a.since <= s.lastLossSeen) continue;
    if (a.since > newest) newest = a.since;
    if (forcesOf(a.to).warheads > 0 && !losers.has(a.from)) losers.set(a.from, a.to);
  }
  if (newest !== s.lastLossSeen) useNuclearStore.setState({ lastLossSeen: newest });
  for (const [loser, winner] of [...losers].sort(([x], [y]) => (x < y ? -1 : 1))) {
    considerProgramme(loser, { kind: 'DEFEAT', other: winner });
  }
}

/* -- the way back ------------------------------------------------------------------ */

/** GDD 6.2's compliance view, read here rather than from the dialogue engine,
 *  which imports this store. */
function complianceView(): DiplomacyView {
  const d = useDiplomacyStore.getState();
  return {
    opinionOf: d.opinionOf,
    treatiesOf: (a, b) => d.pairMods(a, b).treaties,
    wars: Object.values(d.wars),
    annexations: d.annexations,
    hasCasusBelli: d.hasCasusBelli,
    dependencyOf: (a, b) => dependencyOn(a, b, tradeView()),
    withheldBy,
    armsHeldBy,
    epochal: epochalGrievance,
  };
}

/** An ultimatum to dismantle `target`'s programme, answered at once on the
 *  compliance formula. Comply: dismantled. Negotiate: frozen. Defy: the issuer
 *  has grounds for war. */
function pressure(issuer: string, target: string): 'comply' | 'negotiate' | 'defy' {
  const d = useDiplomacyStore.getState();
  const U = DIALOGUE.ultimatum;
  const verdict = compliance(issuer, target, 'HALT_PROGRAMME', complianceView()).verdict;
  const me = playerActor();
  useNuclearStore.setState((s) => ({
    demanded: { ...s.demanded, [`${issuer}>${target}`]: now() + DIALOGUE.expiryDays.ULTIMATUM * 4 * DAY },
  }));
  const told = me === issuer || (me !== null && (useNuclearStore.getState().responded[`${me}>${target}`] ?? 0) >= 1);

  if (verdict === 'comply') {
    useNuclearStore.getState().dismantle(target);
    d.worldReaction(target, U.complianceStanding);
    if (told) notify('HIGH', `${nationName(target)} dismantles its weapons programme`,
      `${nationName(issuer)} demanded it, and ${nationName(target)} has opened its sites to inspectors.`);
  } else if (verdict === 'negotiate') {
    const p = useNuclearStore.getState().programmes[target];
    if (p) useNuclearStore.setState((s) => ({ programmes: { ...s.programmes, [target]: { ...p, halted: true } }, rev: s.rev + 1 }));
    if (told) notify('MEDIUM', `${nationName(target)} freezes its weapons programme`,
      `Under pressure from ${nationName(issuer)} the work stops. What was built is kept.`);
  } else {
    d.addCasusBelli(issuer, target, 'A weapons programme it refused to give up', 'refusedUltimatum');
    d.worldReaction(target, U.defianceStanding);
    if (told) notify('HIGH', `${nationName(target)} refuses to give up its weapons programme`,
      `${nationName(issuer)} now has grounds for war over it.`);
  }
  return verdict;
}

/** Monthly: has the reason any AI programme began gone away? */
let lastReview = -1;
function reviewMotives(now: number): void {
  const month = Math.floor(now / (30 * DAY));
  if (month === lastReview) return;
  lastReview = month;
  const s = useNuclearStore.getState();
  const d = useDiplomacyStore.getState();
  const ties = tiesFrom(d);
  const me = playerActor();
  for (const [id, motive] of Object.entries(s.motives).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const p = useNuclearStore.getState().programmes[id];
    if (!p || p.stage >= 4 || id === me) continue;
    const view: MotiveView = {
      underUmbrella: underUmbrella(id, ties),
      stillHolds: (loser, holder) =>
        Object.values(d.annexations).some((a) => a.from === loser && a.to === holder && !claimExpired(a, now)),
      armed: (x) => !!useNuclearStore.getState().programmes[x] || forcesOf(x).warheads > 0,
      atWar: (a, b) => !!d.wars[pairKey(a, b)],
    };
    const gone = motiveGone(id, motive, view);
    if (!gone) continue;
    useNuclearStore.getState().dismantle(id);
    useNuclearStore.setState((st) => {
      const motives = { ...st.motives };
      delete motives[id];
      return { motives };
    });
    const known = me !== null && (useNuclearStore.getState().responded[`${me}>${id}`] ?? 0) >= 1;
    if (!known) continue;
    const why =
      gone === 'UMBRELLA' ? 'A nuclear power is now bound to defend it, and the bomb is no longer worth what it costs.'
        : gone === 'DEFEAT' ? `The provinces it lost to ${nationName(motive.other)} are no longer in question.`
          : `${nationName(motive.other)} has given up its own.`;
    notify('HIGH', `${nationName(id)} abandons its weapons programme`, why);
  }
}

/** What the player's programme costs a turn while it runs, and each warhead past the deterrent as it is made: a bill like any other (store/works). */
atomBill.next = (nation) => {
  const p = nation === playerActor() ? useNuclearStore.getState().programmes[nation] : undefined;
  if (!p || p.halted) return null;
  const each = p.stage <= 4 ? (useNuclearStore.getState().costPerYear(nation) * 7) / 360 : ((NUCLEAR.arsenalGrowthPerYear * 7) / 360) * atomPace(nation, 5) * NUCLEAR.warhead.cost;
  return each > 0 ? { id: ATOM, nation, since: p.began[1] ?? 0, money: each, bag: {}, cause: 'nuclear', paid: () => {} } : null;
};
