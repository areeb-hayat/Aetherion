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
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { FIRST_USE, NUCLEAR, STAGES, type NuclearStage, type StrikeKind } from '@/config/nuclear';
import { DIALOGUE } from '@/config/dialogue';
import {
  advanceProgramme,
  knownStage,
  newProgramme,
  publishNuclear,
  strikeTargets,
  strikeWar,
  killedIn,
  deepenTradeDrop,
  type Programme,
  type Fallout,
  type TradeShock,
} from '@/sim/nuclear';
import { sideOf, type Side } from '@/sim/war';
import { pairKey } from '@/sim/diplomacy';
import { tiesFrom, sharersOf } from '@/sim/intelligence';
import { stance } from '@/sim/diplomacy';
import { forcesOf, invalidateForces } from '@/sim/military';
import { yearsElapsed } from '@/sim/growth';
import { isSovereign } from '@/sim/sovereignty';
import { ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { getNationStat } from '@/features/menu/nationStats';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useDialogueStore } from '@/store/dialogueStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';
import { spendTreasury } from '@/engine/engineSingleton';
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
  rev: number;

  /** Can the player begin one, and if not, why not. */
  canStart: () => { ok: boolean; reason?: string };
  start: () => { ok: boolean; reason?: string };
  setHalted: (halted: boolean) => void;
  /** Comply with GDD 17's ultimatum: the programme is dismantled. */
  dismantle: (nation: string) => void;
  /** What a programme costs its owner a year, $. */
  costPerYear: (nation: string) => number;
  /** Can the player fire on `foe`, and if not, why not. */
  canStrike: (kind: StrikeKind, foe: string) => { ok: boolean; reason?: string };
  /** GDD 17's first use. */
  strike: (kind: StrikeKind, foe: string) => { ok: boolean; reason?: string };
  takeScarHit: (id: string) => number | null;
  tickNuclear: (gameHours: number) => void;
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
  const yearsIn = 3.2;
  return {
    IRN: { nation: 'IRN', stage: 1, progress: yearsIn / STAGES[1].years, began: { 1: -yearsIn * 360 * DAY }, warheads: 0 },
  };
}

/** Last daily pass — outside persisted state for the same reason covert's is. */
let lastTick = -1;

export const useNuclearStore = create<NuclearState>()(
  persist(
    (set, get) => ({
      programmes: seeded(),
      responded: {},
      spent: {},
      fallout: {},
      tradeShock: null,
      scarHits: {},
      rev: 0,

      canStart: () => {
        const me = playerActor();
        if (!me) return { ok: false, reason: 'No nation' };
        if (!isSovereign(me)) return { ok: false, reason: 'Only a sovereign state can' };
        if (get().programmes[me]) return { ok: false, reason: 'A programme is already under way' };
        if (forcesOf(me).warheads > 0) return { ok: false, reason: 'We are already a nuclear power' };
        const uranium = getNationStat(me)?.resourceTotals?.[NUCLEAR.needsUranium] ?? 0;
        if (uranium <= 0) return { ok: false, reason: 'We have no uranium of our own to enrich' };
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

      dismantle: (nation) => {
        const p = get().programmes[nation];
        if (!p || p.stage >= 4) return;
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

      strike: (kind, foe) => {
        const c = get().canStrike(kind, foe);
        if (!c.ok) return c;
        release(playerActor()!, foe, kind, false);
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

      costPerYear: (nation) => NUCLEAR.costOfGdp * (getNationStat(nation)?.gdp ?? 0),

      tickNuclear: (gameHours) => {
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
          const { next, entered } = advanceProgramme(programmes[id], days, gameHours);
          if (next !== programmes[id]) {
            programmes[id] = next;
            changed = true;
          }
          for (const stage of entered) announce(id, stage, me);
        }
        // What it costs the player, while it runs.
        const mine = me ? programmes[me] : undefined;
        if (me && mine && !mine.halted && mine.stage <= 4 && days > 0) {
          spendTreasury((get().costPerYear(me) * days) / 360);
        }

        /* -- what the world has learned, and how it answers ------------------ */
        const d = useDiplomacyStore.getState();
        const ties = tiesFrom(d);
        const years = yearsElapsed(gameHours);
        const observers = new Set<string>(ACTING_POWERS);
        if (me) observers.add(me);
        const responded = { ...s.responded };
        let issuer: string | null = null;
        let issuerDeterrence = 0;

        for (const id of ids) {
          const p = programmes[id];
          const allies = new Set(sharersOf(id, ties));
          for (const obs of observers) {
            if (obs === id || !isSovereign(obs)) continue;
            const key = `${obs}>${id}`;
            const had = responded[key] ?? 0;
            if (had >= p.stage) continue;
            const knows = knownStage(obs, p, gameHours, years, ties);
            if (knows <= had) continue;
            responded[key] = knows;
            changed = true;
            for (let st = had + 1; st <= knows; st++) {
              respond(obs, id, st as NuclearStage, allies.has(obs), me);
              // GDD 17 stage 3: "superpower ultimata". The strongest nuclear
              // power that has learned of the player's missiles issues it.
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

        if (changed) set((st) => ({ programmes, responded, rev: st.rev + 1 }));
        get().publish();
      },

      publish: () => {
        const d = useDiplomacyStore.getState();
        const arsenal = new Map<string, number>();
        const isolated = new Set<string>();
        for (const p of Object.values(get().programmes)) {
          if (p.warheads > 0) arsenal.set(p.nation, p.warheads);
          if (p.stage >= 4) {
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
        set({ programmes: seeded(), responded: {}, spent: {}, fallout: {}, tradeShock: null, scarHits: {}, rev: 0 });
        lastTick = -1;
        get().publish();
      },
    }),
    {
      name: 'aetherion-nuclear',
      version: 2,
      storage: createJSONStorage(() => localStorage),
      // v1 had no first use: nothing fired, nothing to carry.
      migrate: (persisted, version) => {
        const p = persisted as Partial<NuclearState>;
        if (version < 2) return { ...p, spent: {}, fallout: {}, tradeShock: null, scarHits: {} };
        return p;
      },
      partialize: (s) => ({
        programmes: s.programmes,
        responded: s.responded,
        spent: s.spent,
        fallout: s.fallout,
        tradeShock: s.tradeShock,
        scarHits: s.scarHits,
      }),
      onRehydrateStorage: () => (state) => state?.publish(),
    },
  ),
);

/** A stage reached. The player hears of its own; the world hears of a test. */
function announce(id: string, stage: NuclearStage, me: string | null) {
  if (id === me) {
    notify(
      stage >= 4 ? 'CRITICAL' : 'HIGH',
      stage === 4 ? 'Our first nuclear test succeeds' : stage === 5 ? 'We have a nuclear deterrent' : `Our weapons programme reaches ${STAGES[stage].label.toLowerCase()}`,
      STAGES[stage].about,
    );
  } else if (stage === 4) {
    notify('CRITICAL', `${nationName(id)} tests a nuclear weapon`, 'Every seismograph on earth recorded it. The world will not trade with them the same way again.');
  }
}

/** `obs` has just learned `nation` reached `stage`. GDD 17's response column. */
function respond(obs: string, nation: string, stage: NuclearStage, ally: boolean, me: string | null) {
  const d = useDiplomacyStore.getState();
  const R = NUCLEAR.response[stage];
  if (R.opinion) d.applyDelta(obs, nation, ally ? R.opinion / 2 : R.opinion);

  const ai = obs !== me;
  if (obs === me && stage <= 3) {
    notify('HIGH', `Our services detect ${nationName(nation)}'s weapons programme`, `${STAGES[stage].label}: ${STAGES[stage].about}`);
  }
  if (ally) return; // allies grumble; they do not punish

  if (stage === NUCLEAR.sanctionAtStage && ai) {
    const band = stance(d.opinionOf(obs, nation)).id;
    if (band === 'COOL' || band === 'TENSE' || band === 'HOSTILE') {
      d.aiAct(obs, nation, 'sanctions', 'answering a nuclear weapons programme');
    }
  }
  if (stage === NUCLEAR.casusBelliAtStage && forcesOf(obs).deterrence > 0) {
    d.addCasusBelli(obs, nation, 'A nuclear weapons programme within reach of us');
  }
  if (stage === 4 && ai) {
    d.aiAct(obs, nation, 'embargo', 'isolating a state that has tested a nuclear weapon');
  }
}

/* -- first use ------------------------------------------------------------------ */

/** Warheads land: `by` fires `kind` on `victim`. `retaliation` is the answer
 *  in kind — it hurts as much, but it is not FIRST use, so the world does not
 *  turn on whoever gives it (GDD 17 names only the first). `pk` is the war it
 *  is fired in — an ally answering for a victim is not a principal of it. */
function release(by: string, victim: string, kind: StrikeKind, retaliation: boolean, pk = pairKey(by, victim)): void {
  const d = useDiplomacyStore.getState();
  const war = d.wars[pk];
  if (!war) return;
  const side = sideOf(war, by);
  if (!side) return;
  const at = now();
  const me = playerActor();
  const { provinces } = useWorldStore.getState();

  // Tactical warheads land on the front: the victim's ground nearest whoever
  // it is fighting there, which is the striker's principal.
  const facing = side === 'attacker' ? war.attacker : war.defender;
  const hit = strikeTargets(kind, victim, facing);
  let killed = 0;
  const fallout = { ...useNuclearStore.getState().fallout };
  for (const id of hit) {
    const k = killedIn(kind, provinces.get(id)?.data.population ?? 0);
    killed += k;
    fallout[id] = { kind, at, by, killed: k };
  }
  d.bendWar(pk, (w) => strikeWar(w, kind, side));

  // What it destroyed of the victim's economy: the output of the people it
  // killed, as a share of the country's. economyStore applies it to the scar,
  // and only the player's economy carries one.
  const pop = getNationStat(victim)?.population ?? 0;
  const lost = pop > 0 ? Math.min(0.9, killed / pop) : 0;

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
      `${kind === 'TACTICAL' ? 'Tactical warheads on' : 'A warhead on'} ${where}: about ${compact(killed)} dead. World trade is falling.`);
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

  // Opinion, everywhere. Our own allies feel half — and stay out.
  for (const id of ACTING_POWERS) {
    if (id === by || !isSovereign(id)) continue;
    d.applyDelta(id, by, mine.has(id) ? FIRST_USE.worldOpinion / 2 : FIRST_USE.worldOpinion);
  }

  // "Phase 5 international intervention": everyone else joins the war against
  // the striker. Quietly, one by one, then one dispatch for the lot.
  const war = useDiplomacyStore.getState().wars[pk];
  if (!war) return;
  const against: Side = sideOf(war, by) === 'attacker' ? 'defender' : 'attacker';
  const joined: string[] = [];
  for (const id of ACTING_POWERS) {
    if (id === by || mine.has(id) || !isSovereign(id)) continue;
    if (sideOf(useDiplomacyStore.getState().wars[pk] ?? war, id)) continue;
    useDiplomacyStore.getState().joinWar(pk, against, id, false, 'answering the use of nuclear weapons', at, true);
    joined.push(id);
  }
  if (joined.length) {
    const named = joined.slice(0, 6).map(nationName).join(', ');
    notify('CRITICAL', `${joined.length} nations join the war against ${nationName(by)}`,
      `No state may use nuclear weapons and keep its place in the world. ${named}${joined.length > 6 ? ' and the rest' : ''} are now at war with ${nationName(by)}.`);
  }

  // "All allied nuclear states mobilize their deterrent forces": the victim
  // strikes back in kind if it can; if it cannot, the strongest nuclear power
  // whose umbrella covers it does. A power that is ALSO the striker's ally is
  // not going to fire on it for them.
  const need = FIRST_USE.warheads[kind];
  const after = useDiplomacyStore.getState().wars[pk];
  if (!after) return;
  let answerer: string | null = forcesOf(victim).warheads >= need ? victim : null;
  if (!answerer) {
    let best = 0;
    for (const id of sharersOf(victim, ties)) {
      if (id === by || mine.has(id) || !sideOf(after, id)) continue;
      const f = forcesOf(id);
      if (f.warheads >= need && f.deterrence > best) {
        best = f.deterrence;
        answerer = id;
      }
    }
    if (answerer) {
      notify('CRITICAL', `Nuclear umbrella invoked: ${nationName(answerer)} answers for ${nationName(victim)}`,
        `${nationName(answerer)} has put its nuclear forces at the service of its ally.`);
    }
  }
  if (answerer) release(answerer, by, kind, true, pk);
}
