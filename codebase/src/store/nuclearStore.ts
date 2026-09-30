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
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { NUCLEAR, STAGES, type NuclearStage } from '@/config/nuclear';
import { DIALOGUE } from '@/config/dialogue';
import {
  advanceProgramme,
  knownStage,
  newProgramme,
  publishNuclear,
  type Programme,
} from '@/sim/nuclear';
import { tiesFrom, sharersOf } from '@/sim/intelligence';
import { stance } from '@/sim/diplomacy';
import { forcesOf } from '@/sim/military';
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
import { gameDate } from '@/lib/format';
import type { Severity } from '@/types';

interface NuclearState {
  programmes: Record<string, Programme>;
  /** `${observer}>${nation}` → the last stage that observer has answered. */
  responded: Record<string, number>;
  rev: number;

  /** Can the player begin one, and if not, why not. */
  canStart: () => { ok: boolean; reason?: string };
  start: () => { ok: boolean; reason?: string };
  setHalted: (halted: boolean) => void;
  /** Comply with GDD 17's ultimatum: the programme is dismantled. */
  dismantle: (nation: string) => void;
  /** What a programme costs its owner a year, $. */
  costPerYear: (nation: string) => number;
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
        publishNuclear(arsenal, isolated);
      },

      reset: () => {
        set({ programmes: seeded(), responded: {}, rev: 0 });
        lastTick = -1;
        get().publish();
      },
    }),
    {
      name: 'aetherion-nuclear',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ programmes: s.programmes, responded: s.responded }),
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
