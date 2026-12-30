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
 *  USE (`fire`): only from something that is loaded and gets there (store/warheads). A bomber may be shot down on the way, a missile never. Whoever sees it coming answers before it lands; ours is asked
 *  (`incoming`). Every government judges it by itself: whom it fell on, whether it was the first or an answer, and who did it (`judge`).
 *
 *  DOCTRINE (`doctrinePass`): a state fires first only when the last of its land is about to fall. The player is warned first.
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
import { ruin, useBuildingStore, type Site } from '@/store/buildings';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { WAR_RULES } from '@/config/war';
import { reachBetween } from '@/sim/war';
import { whole, type Bits } from '@/sim/bits';
import { holdsGround } from '@/store/zoneHold';
import { recordStrike } from '@/store/strikeStore';
import { aiAtom } from '@/store/atom';
import { goingOn, ground, stopResearch } from '@/store/research';
import { arsenalOf, arrives, enrichers, inStore, loadedOf, made, orderOf, resetWarheads, shooters, spend, useWarheads, warheadPlants, warheadsOf, warheadsWeek, type Carrier, type Pile } from '@/store/warheads';
import { hotTurns, seenNuclear, winterNow } from '@/sim/nuclearChannel';
import { aimsAt, applyBlast, blastRings, downwind } from '@/store/nukeBlast';
import { zoneWords } from '@/store/zoneStrike';
import { zoneById, type Zone } from '@/sim/zones';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { statecraft } from '@/sim/statecraftChannel';
import { WORLD } from '@/config/diplomacyDictionary';
import { DOCTRINE, FIRST_USE, JUDGED, KINDS, NUCLEAR, NUCLEAR_TECHS, STAGES, START_ARSENAL, STRIKE_LABEL, type NuclearStage, type StrikeKind } from '@/config/nuclear';
import { DIALOGUE } from '@/config/dialogue';
import {
  angerOf,
  howBad,
  reachStage,
  knownStage,
  newProgramme,
  publishNuclear,
  strikeWar,
  answererFor,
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
import { capitalProvinceOf } from '@/sim/territory';
import { roll } from '@/sim/luck';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { provincesOf } from '@/store/worldStore';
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
import { compact, gameDate } from '@/lib/format';
import type { Severity } from '@/types';

/** A weapon on its way to us that we saw coming: it lands when we have answered. */
export interface Incoming { by: string; kind: StrikeKind; zone: number; pk: string; answer: boolean; carrier: Carrier['what'] }

interface NuclearState {
  programmes: Record<string, Programme>;
  /** `${observer}>${nation}` → the last stage that observer has answered. */
  responded: Record<string, number>;
  /** Every weapon used in the world so far. */
  used: { at: number; by: string; on: string; kind: StrikeKind; town: boolean }[];
  incoming: Incoming[];
  /** `${a}>${b}` → gameHours an embargo over the use of one ends. */
  bans: Record<string, number>;
  /** What we were asked about already (store/nuclearLetters). */
  asked: Record<string, true>;
  /** Those we gave our word to that we would give the bomb up, and when. */
  renounced: Record<string, { to: string; at: number }>;
  /** The step of nuclear winter the world was last told of. */
  winter: number;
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

  /** Test the weapon we kept secret: the whole world hears it, and fears us in full. */
  testNow: () => { ok: boolean; reason?: string };
  /** Can the player demand `target` dismantle its programme, and why not. */
  canDemand: (target: string) => { ok: boolean; reason?: string };
  /** The player's ultimatum to halt `target`'s programme. */
  demandHalt: (target: string) => { ok: boolean; outcome?: 'comply' | 'negotiate' | 'defy'; reason?: string };
  /** Comply with GDD 17's ultimatum: the programme is dismantled. */
  dismantle: (nation: string) => void;
  /** Can the player fire on `foe`, and if not, why not. */
  canStrike: (kind: StrikeKind, foe: string) => { ok: boolean; reason?: string };
  /** GDD 17's first use. */
  strike: (kind: StrikeKind, foe: string, zone: number, carrier?: string) => { ok: boolean; reason?: string; says?: string };
  /** Our word on what is flying at us: answer with everything, with one, or not at all; then it lands. */
  meet: (how: 'all' | 'one' | 'none') => void;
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
  return { IRN: { nation: 'IRN', stage: 1, began: { 1: -2 * 360 * DAY } } };
}
const fresh = () => ({ programmes: seeded(), responded: {}, used: [], incoming: [], bans: {}, asked: {}, renounced: {}, winter: 0, fallout: {}, tradeShock: null, scarHits: {}, lastLossSeen: 0, motives: {}, demanded: {}, warned: {}, fired: {}, rev: 0 });
/** How far a country has come, read off what it does (config STAGES). */
export function stageNow(n: string): number {
  const have = warheadsOf(n); if (have >= NUCLEAR.minimumDeterrent) return 5;
  if (have >= 1) return 4;
  const plants = warheadPlants(n, true); if (plants.some((s) => (orderOf(s.id)?.n ?? 0) !== 0 && !!orderOf(s.id))) return 3;
  if (plants.length || NUCLEAR_TECHS.slice(1).some((id) => goingOn(n, id))) return 2;
  return goingOn(n, 'enrichment') || enrichers(n, true).length ? 1 : 0;
}
const oldPower = (n: string): boolean => n in START_ARSENAL;

/** Last daily pass — outside persisted state for the same reason covert's is. */
let lastTick = -1;
let covMonth = -1;
const covCache = new Map<string, number>();

export const useNuclearStore = create<NuclearState>()(
  persist(
    (set, get) => ({
      ...fresh(),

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
        for (const id of NUCLEAR_TECHS) if (goingOn(nation, id)) stopResearch(id, nation);
        for (const s of [...enrichers(nation, true), ...warheadPlants(nation, true)]) ruin(s.id, now());
        useWarheads.setState((w) => ({ fuel: { ...w.fuel, [nation]: 0 }, store: { ...w.store, [nation]: {} }, loaded: Object.fromEntries(Object.entries(w.loaded).filter(([, l]) => l.of !== nation)), rev: w.rev + 1 }));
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
        const of = loadedOf(me);
        if (!warheadsOf(me)) return { ok: false, reason: 'We have no nuclear weapons' };
        if (!arsenalOf(me)[kind]) return { ok: false, reason: 'We have none of these' };
        if (!of.some(([, l]) => l.kind === kind)) return { ok: false, reason: 'None of these is loaded: put one in a silo, on a missile submarine or on a bomber' };
        return { ok: true };
      },

      strike: (kind, foe, zone, carrier) => {
        const c = get().canStrike(kind, foe);
        if (!c.ok) return c;
        const me = playerActor()!, z = zoneById(zone);
        if (!z) return { ok: false, reason: 'There is no such zone' };
        const with_ = shooters(me, kind, z), at = with_.find((x) => x.id === carrier) ?? with_[0];
        if (!at) return { ok: false, reason: 'Nothing that is loaded with one reaches it' };
        return { ok: true, says: fire(me, foe, at, z, pairKey(me, foe), answering(me, foe)) };
      },

      meet: (how) => {
        const me = playerActor(), blows = get().incoming; if (!me || !blows.length) return;
        if (how !== 'none') for (const by of new Set(blows.map((b) => b.by))) answerAll(me, by, blows.find((b) => b.by === by)!, how === 'all' ? Infinity : 1);
        landIncoming();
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

      tickNuclear: (gameHours) => whole(get().nuclearDay(gameHours)),
      nuclearDay: function* (gameHours) {
        if (lastTick >= 0 && gameHours - lastTick < DAY) return;
        lastTick = gameHours;
        landIncoming(); // whatever nobody answered has landed
        warheadsWeek(captured);
        guests.week(gameHours);
        const me = playerActor();
        fade(gameHours);
        winterTold(gameHours);
        // ours begins when we do
        if (me && !oldPower(me) && !get().programmes[me] && stageNow(me) > 0) begin(me);
        const s = get();
        const ids = Object.keys(s.programmes);

        /* -- the work ------------------------------------------------------- */
        const programmes = { ...s.programmes };
        let changed = false;
        for (const id of ids) {
          if (id !== me && !programmes[id].halted) aiAtom(id, true);
          const stage = stageNow(id);
          // we laid it all aside before there was anything to show
          if (id === me && !stage && programmes[id].stage <= 2) { set((st) => { const p = { ...st.programmes }; delete p[id]; return { programmes: p, rev: st.rev + 1 }; }); delete programmes[id]; continue; }
          const { next, entered } = reachStage(programmes[id], stage, gameHours);
          if (next !== programmes[id]) { programmes[id] = next; changed = true; }
          // the others test theirs: it is made to be feared
          if (id !== me && entered.includes(4)) { const { secret: _, ...open } = programmes[id]; programmes[id] = open; }
          for (const st of entered) announce(id, st, me);
          yield;
        }
        for (const id of Object.keys(START_ARSENAL)) if (id !== me && isSovereign(id)) { aiAtom(id, false); yield; }
        ids.splice(0, ids.length, ...ids.filter((id) => programmes[id]));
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
            const sees = p.open ? p.stage : knownStage(obs, p, gameHours, years, ties, coverageThisMonth);
            if (sees <= had) continue;
            responded[key] = sees;
            changed = true;
            yield;
            for (let st = had + 1; st <= sees; st++) {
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
        letters.day(gameHours);
      },

      publish: () => {
        const d = useDiplomacyStore.getState();
        const isolated = new Set<string>();
        for (const p of Object.values(get().programmes)) {
          if (p.stage >= 4 && !p.secret) {
            const embargoed = Object.entries(d.sanctions).some(
              ([k, list]) => k.endsWith(`>${p.nation}`) && list.includes('EMBARGO'),
            );
            if (embargoed) isolated.add(p.nation);
          }
        }
        const s = get();
        publishNuclear(isolated, s.used, s.fallout, s.tradeShock);
      },

      reset: () => {
        covMonth = -1;
        covCache.clear();
        set(fresh()); resetWarheads();
        lastReview = -1;
        lastTick = -1;
        get().publish();
      },
    }),
    {
      name: 'aetherion-nuclear',
      version: 6,
      storage: deferredStorage(), // written on the autosave (lib/deferredStorage)
      migrate: () => fresh() as unknown as NuclearState, // a campaign from before the warheads were things begins with today's
      partialize: (s) => ({
        programmes: s.programmes,
        responded: s.responded,
        used: s.used, incoming: s.incoming, bans: s.bans, asked: s.asked, renounced: s.renounced, winter: s.winter,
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

/** A country begins: the clock of who finds out runs from here. Whoever gave its word breaks it. */
function begin(nation: string): void {
  const s = useNuclearStore.getState(), word = s.renounced[nation];
  useNuclearStore.setState({ programmes: { ...s.programmes, [nation]: newProgramme(nation, now()) }, rev: s.rev + 1, ...(word ? { renounced: Object.fromEntries(Object.entries(s.renounced).filter(([k]) => k !== nation)) } : {}) });
  if (word) { useDiplomacyStore.getState().applyDelta(word.to, nation, -60); if (nation === playerActor()) notify('HIGH', `${nationName(word.to)} says we broke our word`, 'We promised to give the bomb up, and we have begun again.'); }
}
/** Everybody may know: nobody has to find it out. */
export function goOpenly(nation: string): void { const s = useNuclearStore.getState(), p = s.programmes[nation]; if (p) useNuclearStore.setState({ programmes: { ...s.programmes, [nation]: { ...p, open: true } }, rev: s.rev + 1 }); }
export const giveWord = (nation: string, to: string): void => { useNuclearStore.getState().dismantle(nation); useNuclearStore.setState((s) => ({ renounced: { ...s.renounced, [nation]: { to, at: now() } } })); };
/** Told by store/atomHelp: an ally's bombs on another's land, and whose trust a blow of ours breaks. */
export const guests: { week: (h: number) => void; broken: (on: string) => string[] } = { week: () => {}, broken: () => [] };
/** The letters of store/nuclearLetters, which reads this store. */
export const letters: { day: (h: number) => void; found: (nation: string, stage: NuclearStage) => void; used: (by: string, on: string, kind: StrikeKind) => void } = { day: () => {}, found: () => {}, used: () => {} };
made.told = (nation, kind) => { if (nation === playerActor() && warheadsOf(nation) > 1) notify('INFO', `Ready: ${STRIKE_LABEL[kind].toLowerCase()}`, `We hold ${warheadsOf(nation)} warheads. A warhead does nothing until it is loaded.`); };
/** Weapon fuel and warheads in a plant or a silo that changed hands. */
function captured(from: string, to: string, what: { fuel: number; pile: Pile; pid: number }): void {
  const n = KINDS.reduce((a, k) => a + (what.pile[k] ?? 0), 0), me = playerActor();
  useWarheads.setState((s) => ({ store: { ...s.store, [to]: Object.fromEntries(KINDS.map((k) => [k, (inStore(to)[k] ?? 0) + (what.pile[k] ?? 0)])) }, rev: s.rev + 1 }));
  if (from !== me && to !== me) return;
  const got = [n ? `${n} nuclear warhead${n === 1 ? '' : 's'}` : '', what.fuel ? `${what.fuel} kg of weapon fuel` : ''].filter(Boolean).join(' and '); if (!got) return;
  notify('CRITICAL', to === me ? `We captured ${got}` : `${nationName(to)} captured ${got} of ours`, `In ${useWorldStore.getState().provinces.get(what.pid)?.name ?? 'a province'}.`);
}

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
  const R = NUCLEAR.response[stage], found = secret && stage === 4, open = !!useNuclearStore.getState().programmes[nation]?.open;
  if (R.opinion) d.applyDelta(obs, nation, (ally ? R.opinion / 2 : R.opinion) * (found ? NUCLEAR.secret.opinion : open ? 0.6 : 1)); // it told us itself: that angers less than a lie

  const ai = obs !== me;
  if (obs === me && stage <= 3) {
    notify('HIGH', `Our services detect ${nationName(nation)}'s weapons programme`, `${STAGES[stage].label}: ${STAGES[stage].about}`);
    letters.found(nation, stage);
  }
  if (ally) return; // allies grumble; they do not punish

  if ((stage === NUCLEAR.sanctionAtStage || found) && ai) {
    const band = stance(d.opinionOf(obs, nation)).id;
    if (band === 'COOL' || band === 'TENSE' || band === 'HOSTILE') {
      d.aiAct(obs, nation, 'sanctions', 'answering a nuclear weapons programme');
    }
  }
  // a neighbour that hates it and has the bombers does not wait
  if (ai && (stage === 2 || stage === 3) && !warheadsOf(nation) && (isRival(obs, nation) || d.opinionOf(obs, nation) <= -70) && roll(`raid|${obs}|${nation}|${stage}`) < 0.3 && canRaid(obs, nation)) raidPlant(obs, nation);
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

/* -- use ------------------------------------------------------------------------ */

/** Does it see a missile coming? Radar, a ground station for satellites, or the eyes in space of a great army. */
export const seesComing = (n: string): boolean => ground.built(n, 'MIL-05') + ground.built(n, 'NXT-10') > 0 || forcesOf(n).generation >= 4;
/** Is a blow of `by` against `on` an answer to one of theirs? */
export const answering = (by: string, on: string): boolean => useNuclearStore.getState().used.some((u) => u.by === on && u.on === by && now() - u.at <= DOCTRINE.answer * 7 * DAY);
/** Is the last of its land about to fall? */
export function lastStand(id: string): boolean {
  const { provinces } = useWorldStore.getState(), own = provincesOf(id).filter((p) => !provinces.get(p)!.isSea); if (!own.length) return false;
  const held = own.filter((p) => controllerOf(p) === id).length, cap = capitalProvinceOf(id);
  return held < own.length && (held / own.length <= DOCTRINE.lastLand || (cap !== null && controllerOf(cap) !== id));
}

/** One warhead leaves its carrier: `by` against `on`, at a zone. `back`: how many times this has gone to and fro. Says what came of it, in plain words. */
function fire(by: string, on: string, c: Carrier, zone: Zone, pk: string, answer: boolean, back = 0): string {
  const kind = c.load!.kind, me = playerActor(), where = zoneWords(zone), odds = arrives(c, zone);
  spend(c.id); reveal(by);
  if (c.what === 'bomber' && roll(`nuke|${c.id}|${zone.id}|${now()}|${useNuclearStore.getState().used.length}`) >= odds.chance) {
    useUnitStore.setState((s) => ({ units: s.units.flatMap((u) => (u.id !== c.id ? [u] : u.strength > 0.5 ? [{ ...u, strength: u.strength - 0.4 }] : [])), rev: s.rev + 1 }));
    const says = `${by === me ? 'Our bomber' : `A bomber of ${nationName(by)}`} with a nuclear weapon was shot down on the way to ${where}.`;
    if (by === me || on === me) notify('CRITICAL', by === me ? 'Our bomber did not get through' : 'We shot down a nuclear bomber', says);
    judge(by, on, kind, false, answer, 0.5);
    return says;
  }
  const blow: Incoming = { by, kind, zone: zone.id, pk, answer, carrier: c.what };
  if (on === me) {
    const all = !!useWarheads.getState().standing[on], sees = seesComing(on);
    if (sees && all) answerAll(on, by, blow, Infinity, back + 1);
    if (sees) { useNuclearStore.setState((s) => ({ incoming: [...s.incoming, blow], rev: s.rev + 1 })); return `It flies at ${where}.`; }
    land(blow, on);
    if (all) answerAll(on, by, blow, Infinity, back + 1);
    return '';
  }
  // whoever sees it coming fires before it lands; whoever does not has only what is left
  const sees = seesComing(on); if (sees) reply(by, on, blow, back);
  const says = land(blow, on); if (!sees) reply(by, on, blow, back);
  return says;
}
/** What the one who was hit does about it: as many back as came, everything when its towns burn, and its protector for it when it has none. */
function reply(by: string, on: string, blow: Incoming, back: number): void {
  if (back >= 3) return;
  const town = zoneById(blow.zone)?.g.includes('urban') && blow.kind !== 'TACTICAL';
  if (loadedOf(on).length) return answerAll(on, by, blow, town ? DOCTRINE.back : 1, back + 1);
  if (warheadsOf(on) > 0) return;
  const d = useDiplomacyStore.getState(), who = answererFor(by, on, tiesFrom(d)); if (!who || who === on || who === playerActor()) return;
  const war = d.wars[blow.pk]; if (!war) return;
  if (!sideOf(war, who)) d.joinWar(blow.pk, sideOf(war, by) === 'attacker' ? 'defender' : 'attacker', who, true, `honouring its nuclear guarantee to ${nationName(on)}`, now());
  notify('CRITICAL', `${nationName(who)} answers for ${nationName(on)}`, 'It has put its nuclear weapons at the service of its ally.');
  answerAll(who, by, blow, 1, back + 1);
}
/** `n` of `who`'s loaded weapons go back at `by`: at its silos, its capital, its towns. */
function answerAll(who: string, by: string, blow: Incoming, n: number, back = 1): void {
  const free = loadedOf(who).reduce((k, [, l]) => k + l.n, 0), most = Math.min(n, free); if (most < 1) return;
  const small = blow.kind === 'TACTICAL' && n === 1;
  const aims = aimsAt(who, by, small ? 'army' : 'answer', (z) => shooters(who, null, z).length > 0, most);
  if (!aims.length && small) return answerAll(who, by, { ...blow, kind: 'ATOMIC' }, n, back);
  for (let i = 0; i < most && aims.length; i++) { const z = aims[i % aims.length], c = shooters(who, small ? 'TACTICAL' : null, z)[0] ?? shooters(who, null, z)[0]; if (c) fire(who, by, c, z, blow.pk, true, back); }
}

/** It lands. */
function land(b: Incoming, on: string): string {
  const d = useDiplomacyStore.getState(), aim = zoneById(b.zone), at = now(), me = playerActor(); if (!aim) return '';
  const { by, kind } = b, { provinces } = useWorldStore.getState();
  const rings = blastRings(kind, aim), zones = rings.flat(), wind = downwind(kind, aim), town = zones.some((z) => z.g.includes('urban'));
  let killed = 0, theirs = 0;
  const fallout = { ...useNuclearStore.getState().fallout }, hit: number[] = [];
  const ash = (id: number, k: number, own: number[], blown: number[]) => {
    const was = fallout[id], keep = (l: number[] | undefined) => (l ?? []).filter((z) => hotTurns(id, z, at) > 0), weight = (x: StrikeKind) => KINDS.indexOf(x);
    fallout[id] = { kind: was && weight(was.kind) > weight(kind) && at - was.at < 360 * DAY ? was.kind : kind, at, by, killed: k + (was?.at === at ? was.killed : 0), zones: [...new Set([...keep(was?.zones), ...own])], wind: [...new Set([...keep(was?.wind), ...blown])] };
  };
  for (const [id, k] of applyBlast(by, kind, rings, at)) {
    const holder = provinces.get(id)?.nationId;
    killed += k; if (holder === on) theirs += k; hit.push(id);
    ash(id, k, zones.filter((z) => z.p === id).map((z) => z.id), wind.filter((z) => z.p === id).map((z) => z.id));
    // a country that has nothing to do with this war has been bombed too
    if (holder && holder !== on && holder !== by && !useDiplomacyStore.getState().wars[pairKey(by, holder)]) useDiplomacyStore.getState().applyDelta(holder, by, FIRST_USE.bystander);
  }
  for (const id of new Set(wind.map((z) => z.p))) if (!hit.includes(id)) ash(id, 0, [], wind.filter((z) => z.p === id).map((z) => z.id));
  recordStrike({ kind: 'nuke', side: by, against: on, targetPid: aim.p, targetZone: aim.id, zones: zones.map((z) => z.id), unitType: kind, at, outcome: 'hit', note: `${STRIKE_LABEL[kind]} on ${zoneWords(aim)}` });
  const war = d.wars[b.pk], side = war && sideOf(war, by); if (side) d.bendWar(b.pk, (w) => strikeWar(w, kind, side));
  // what it destroyed of the economy: the output of the people it killed, as a share of the country's
  const pop = getNationStat(on)?.population ?? 0, lost = pop > 0 ? Math.min(0.9, theirs / pop) : 0;
  useNuclearStore.setState((s) => ({
    used: [...s.used, { at, by, on, kind, town }], fallout, tradeShock: deepenTradeDrop(s.tradeShock, kind, at),
    scarHits: lost > 0 ? { ...s.scarHits, [on]: (s.scarHits[on] ?? 1) * (1 - lost) } : s.scarHits, rev: s.rev + 1,
  }));
  invalidateForces(); useNuclearStore.getState().publish();
  const where = hit.map((id) => provinces.get(id)?.name ?? '').filter(Boolean).slice(0, 4).join(', '), says = `${zoneWords(aim)}${hit.length > 1 ? ` (${where})` : ''}: about ${compact(killed)} dead.`;
  if (by === me) notify('CRITICAL', `We used ${kind === 'TACTICAL' ? 'a tactical nuclear weapon' : `${kind === 'ATOMIC' ? 'an atomic' : 'a hydrogen'} bomb`} against ${nationName(on)}`, says);
  else notify('CRITICAL', on === me ? `${nationName(by)} hit us with a nuclear weapon` : `${nationName(by)} used a nuclear weapon against ${nationName(on)}`, on === me ? `${says} Nothing can be built there for a long time.` : says);
  judge(by, on, kind, town, b.answer);
  if (by !== me && on !== me && !b.answer) letters.used(by, on, kind);
  // whoever has reason to fear the one who fired wants one of its own
  if (!b.answer) for (const id of ACTING_POWERS) if (id !== by && id !== on && isRival(id, by)) considerProgramme(id, { kind: 'RIVAL', other: by });
  return says;
}
function landIncoming(): void {
  const me = playerActor(), all = useNuclearStore.getState().incoming; if (!all.length) return;
  useNuclearStore.setState((s) => ({ incoming: [], rev: s.rev + 1 }));
  if (me) for (const b of all) land(b, me);
}

/** How much a country counts for in the world: 1 = the richest. */
const weightIn = (n: string): number => { const g = getNationStat(n)?.gdp ?? 0, top = Math.max(...ACTING_POWERS.map((x) => getNationStat(x)?.gdp ?? 0), 1); return Math.sqrt(g / top); };
export interface Verdict { who: string; anger: number; does: 'war' | 'embargo' | 'cold' }
/** What each government would do about it. The window before the order asks the same. */
export function verdicts(by: string, on: string, kind: StrikeKind, town: boolean, answer: boolean, part = 1): Verdict[] {
  const d = useDiplomacyStore.getState(), ties = tiesFrom(d), bad = part * howBad(kind, { town, answer, lastStand: lastStand(by) }), weight = weightIn(by), mine = new Set(sharersOf(by, ties)), theirs = new Set(sharersOf(on, ties));
  const reason = (id: string): boolean => sharesAnyBloc(id, on) || theirs.has(id) || landBorder(id, by) || landBorder(id, on) || forcesOf(id).warheads > 0;
  return ACTING_POWERS.filter((id) => id !== by && id !== on && isSovereign(id)).map((who): Verdict => {
    const anger = angerOf(bad, { regard: d.opinionOf(who, by), pact: mine.has(who), tied: theirs.has(who) || sharesAnyBloc(who, on), rival: isRival(who, by), weight });
    return { who, anger, does: anger >= JUDGED.war && reason(who) && !mine.has(who) ? 'war' : anger >= JUDGED.embargo ? 'embargo' : 'cold' };
  }).sort((a, b) => b.anger - a.anger || (a.who < b.who ? -1 : 1));
}
/** The world's answer: colder everywhere, embargoes that end by themselves, war from those with a reason, and two camps when enough of them come. */
function judge(by: string, on: string, kind: StrikeKind, town: boolean, answer: boolean, part = 1): void {
  const me = playerActor(), at = now(), again = useNuclearStore.getState().used.filter((u) => u.by === by && at - u.at < 7 * DAY).length > 1 ? 0.35 : 1;
  const all = verdicts(by, on, kind, town, answer, part * again), d = useDiplomacyStore.getState(), bad = howBad(kind, { town, answer, lastStand: lastStand(by) }) * part * again;
  if (by === me && !answer) for (const x of guests.broken(on)) { d.applyDelta(x, by, -40); notify('HIGH', `${nationName(x)} says we broke our word`, 'It helped us, and we promised never to use a weapon on its friends.'); }
  d.worldReaction(by, -Math.round(bad * 20)); statecraft().shame(by, WORLD.infamy.nuclear * bad);
  const bans: string[] = [], until: Record<string, number> = {};
  for (const v of all) {
    d.applyDelta(v.who, by, -v.anger * JUDGED.cold);
    if (v.who === me || v.does === 'cold') continue;
    if (!d.sanctions[`${v.who}>${by}`]?.includes('EMBARGO')) { d.aiAct(v.who, by, 'embargo', 'answering the use of a nuclear weapon'); bans.push(v.who); }
    until[`${v.who}>${by}`] = at + (JUDGED.turns + v.anger - JUDGED.embargo) * 7 * DAY;
  }
  useNuclearStore.setState((s) => ({ bans: { ...s.bans, ...until } }));
  if (bans.length && (by === me || on === me || bans.length >= 5)) notify('HIGH', `${bans.length === 1 ? `${nationName(bans[0])} stops` : `${bans.length} countries stop`} trading with ${by === me ? 'us' : nationName(by)}`, `Over the nuclear weapon${by === me ? '. The embargoes end by themselves as the anger fades' : ''}.`);
  const pk = pairKey(by, on), war = useDiplomacyStore.getState().wars[pk]; if (!war) return;
  const side = sideOf(war, by); if (!side) return;
  const against: Side = side === 'attacker' ? 'defender' : 'attacker', free = (id: string) => id !== me && !sideOf(war, id);
  const joined = all.filter((v) => v.does === 'war' && free(v.who)).slice(0, FIRST_USE.maxJoin).map((v) => v.who); if (!joined.length) return;
  useDiplomacyStore.getState().intervene(pk, against, joined);
  const names = (l: string[]) => `${l.slice(0, 6).map(nationName).join(', ')}${l.length > 6 ? ' and others' : ''}`;
  notify('CRITICAL', `${joined.length === 1 ? `${nationName(joined[0])} joins` : `${joined.length} countries join`} the war against ${by === me ? 'us' : nationName(by)}`, `${names(joined)}: they will not live beside whoever does this.`);
  if (joined.length < JUDGED.camps) return;
  const sworn = new Set(sharersOf(by, tiesFrom(useDiplomacyStore.getState()))), camp = ACTING_POWERS.filter((id) => free(id) && id !== on && !joined.includes(id) && isSovereign(id) && (sworn.has(id) || useDiplomacyStore.getState().opinionOf(id, by) >= 70) && useDiplomacyStore.getState().opinionOf(id, by) >= JUDGED.friend - 30).slice(0, FIRST_USE.maxJoin);
  if (camp.length) useDiplomacyStore.getState().intervene(pk, side, camp);
  notify('CRITICAL', 'A world war has begun', camp.length ? `${names(joined)} fight against ${by === me ? 'us' : nationName(by)}; ${names(camp)} fight beside ${by === me ? 'us' : 'it'}.` : `${names(joined)} fight against ${by === me ? 'us' : nationName(by)}. Nobody stands beside ${by === me ? 'us' : 'it'}.`);
}
/** The embargoes over it end as the anger fades. */
function fade(h: number): void {
  const { bans } = useNuclearStore.getState(), over = Object.keys(bans).filter((k) => bans[k] <= h); if (!over.length) return;
  for (const k of over) { const [a, b] = k.split('>'), d = useDiplomacyStore.getState(); if (d.sanctions[k]?.includes('EMBARGO') && !d.wars[pairKey(a, b)]) { d.aiAct(a, b, 'lift_embargo', 'letting the matter rest'); d.applyDelta(a, b, 15); } }
  useNuclearStore.setState((s) => ({ bans: Object.fromEntries(Object.entries(s.bans).filter(([k]) => !over.includes(k))) }));
}
const WINTER_SAYS = ['', 'The sky darkens', 'A nuclear winter begins', 'The world freezes'];
function winterTold(h: number): void {
  const w = winterNow(h), had = useNuclearStore.getState().winter; if (w.step === had) return;
  useNuclearStore.setState({ winter: w.step });
  if (w.step > had) notify('CRITICAL', WINTER_SAYS[w.step], `So many nuclear weapons have been used that ash hides the sun. Every harvest in the world is ${Math.round(w.loss * 100)}% smaller, and it takes about ${Math.round(w.years)} years to pass.`);
  else if (!w.step) notify('HIGH', 'The sky clears', 'The harvests of the world are as large as before.');
}

/* -- a raid on somebody's plants -------------------------------------------------- */

const raiders = (n: string) => useUnitStore.getState().units.filter((u) => u.nation === n && u.strength > 0.3 && (u.type === 'BOMBER' || u.type === 'STRIKE'));
/** Has it aircraft for it, and is there something to hit within reach? */
export const canRaid = (by: string, on: string): boolean => raiders(by).length > 0 && enrichers(on, true).length + warheadPlants(on, true).length > 0 && reachBetween(by, on) <= WAR_RULES.ai.reachLimit;
/** The chance that the bombs hit: less for every air defence in the province. */
export function raidOdds(on: string): { site: Site; chance: number } | null {
  const site = [...warheadPlants(on, true), ...enrichers(on, true)][0]; if (!site) return null;
  const guns = useUnitStore.getState().units.filter((u) => u.nation === on && u.location === site.pid && u.strength > 0 && (u.type.startsWith('SAM') || u.type === 'FIGHTER')).length + (useBuildingStore.getState().sites[site.pid] ?? []).filter((s) => s.code === 'MIL-04').length;
  return { site, chance: Math.max(0.15, 0.8 - 0.12 * guns) };
}
/** Bombers over another country's plant, without a war: the plant is gone or it is not, and the other has every reason to begin one. */
export function raidPlant(by: string, on: string): string {
  const o = raidOdds(on), me = playerActor(); if (!o) return 'There is nothing to hit';
  const hit = roll(`raid|${by}|${on}|${now()}`) < o.chance, d = useDiplomacyStore.getState(), what = BUILDING_BY_CODE.get(o.site.code)!.name.toLowerCase(), at = useWorldStore.getState().provinces.get(o.site.pid)?.name ?? '';
  if (hit) ruin(o.site.id, now()); else { const u = raiders(by)[0]; if (u) useUnitStore.setState((s) => ({ units: s.units.map((x) => (x.id === u.id ? { ...x, strength: Math.max(0.1, x.strength - 0.35) } : x)), rev: s.rev + 1 })); }
  d.applyDelta(on, by, -50); d.addCasusBelli(on, by, 'Bombed one of our plants', 'incident');
  recordStrike({ kind: 'air', side: by, against: on, targetPid: o.site.pid, targetZone: o.site.zone, unitType: 'BOMBER', at: now(), outcome: hit ? 'hit' : 'repelled', note: `A raid on the ${what} in ${at}` });
  const says = hit ? `The ${what} in ${at} is gone.` : `The bombers were driven off over ${at}.`;
  if (by === me || on === me || seenNuclear.open(on)) notify('HIGH', `${by === me ? 'We bombed' : `${nationName(by)} bombs`} ${on === me ? 'our nuclear works' : `the nuclear works of ${nationName(on)}`}`, `${says} ${on === me ? 'We have grounds for war.' : `${nationName(on)} has grounds for war.`}`);
  return says;
}

/* -- doctrine: when a state fires first ------------------------------------------- */

/** Daily, for every war with a nuclear country in it that is about to lose the last of its land. Once a war. */
function doctrinePass(h: number): void {
  const d = useDiplomacyStore.getState(), me = playerActor();
  for (const [pk, war] of Object.entries(d.wars)) {
    if (useNuclearStore.getState().fired[pk]) continue;
    const talks = d.peace[pk]; if (talks && talks.stage !== 'CONTACT') continue; // a ceasefire holds
    for (const id of [war.attacker, war.defender]) {
      if (id === me || !loadedOf(id).length || !lastStand(id)) continue;
      const foe = id === war.attacker ? war.defender : war.attacker;
      const aim = aimsAt(id, foe, 'army', (z) => shooters(id, null, z).length > 0)[0] ?? aimsAt(id, foe, 'answer', (z) => shooters(id, null, z).length > 0)[0]; if (!aim) continue;
      // we are told first; silence or a refusal is the answer
      if (foe === me) { const lapses = useNuclearStore.getState().warned[pk]; if (lapses === undefined) { warnPlayer(id, foe, pk, h); continue; } if (h < lapses) continue; }
      useNuclearStore.setState((st) => ({ fired: { ...st.fired, [pk]: true } }));
      const c = shooters(id, 'TACTICAL', aim)[0] ?? shooters(id, null, aim)[0]; if (c) fire(id, foe, c, aim, pk, answering(id, foe));
      break;
    }
  }
}

function warnPlayer(from: string, to: string, pk: string, at: number): void {
  const expires = at + DIALOGUE.expiryDays.ULTIMATUM * DAY;
  useNuclearStore.setState((s) => ({ warned: { ...s.warned, [pk]: expires } }));
  useDialogueStore.getState().open({
    id: crypto.randomUUID(), kind: 'ULTIMATUM', from, to, demand: 'HALT_ADVANCE', war: pk, at, expires,
    headline: `${nationName(from)} threatens to use nuclear weapons`,
    detail: `${nationName(from)} is about to lose the last of its land. Its government has told us, through every channel it has, that it will not go down alone.`,
    consequence: 'Comply and a ceasefire freezes the front where it stands. Refuse, or let the deadline pass, and they fire.',
  });
}

/* -- motive: why an AI state begins a programme ---------------------------------- */

/** MOTIVE's restraints, then the decision. True if it began one. */
function considerProgramme(id: string, motive: Motive): boolean {
  if (id === playerActor() || !isSovereign(id)) return false;
  const s = useNuclearStore.getState();
  if (s.programmes[id] || forcesOf(id).warheads > 0) return false;
  if (!holdsGround(id, NUCLEAR.needsUranium, false) && !friendSells(id)) return false;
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

/** Somebody who has uranium and is close to it. */
const friendSells = (id: string): boolean => { const d = useDiplomacyStore.getState(); return tiesFrom(d).treatyAllies(id).some((a) => holdsGround(a, NUCLEAR.needsUranium, false)); };
/** Has it the ground for a bomb, and nobody who would use his for it? */
export const couldSeekBomb = (id: string): boolean => !useNuclearStore.getState().programmes[id] && (holdsGround(id, NUCLEAR.needsUranium, false) || friendSells(id)) && !underUmbrella(id, tiesFrom(useDiplomacyStore.getState()));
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

