/**
 * ============================================================================
 *  AETHERION — THE ARMED FORCES ON THE MAP  (WAR_MODEL.md)
 * ============================================================================
 *  Every unit the player commands — and, from slice 3, every unit fighting it
 *  — with its name, place, strength, orders and history.
 *
 *  Scope (owner's decision): the player's forces exist from the first day; an
 *  enemy's are raised when it goes to war with the player. AI-vs-AI wars keep
 *  the abstract front.
 *
 *  What the player can do with a unit in slice 1: rename it, send it on an
 *  exercise (alone or with a partner's forces), and confer an award its record
 *  has EARNED. Nothing here makes a unit better except what it has done.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { AWARDS, EXERCISE, UNIT_TYPES, type AwardId } from '@/config/units';
import { ACTION_BY_ID } from '@/config/diplomacy';
import { buildOrbat } from '@/sim/orbat';
import { earnedAwards, unitName, domainOfType, powerDomain, type Unit } from '@/sim/units';
import { forcesOf } from '@/sim/military';
import { MILITARY } from '@/config/military';
import { stance } from '@/sim/diplomacy';
import { isSovereign } from '@/sim/sovereignty';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useWorldStore } from '@/store/worldStore';
import { useNotificationStore } from '@/store/notificationStore';
import { spendTreasury } from '@/engine/engineSingleton';
import { gameDate, money } from '@/lib/format';
import type { Severity } from '@/types';

interface UnitState {
  units: Unit[];
  rev: number;
  /** Raise `nation`'s order of battle if it has none on the map. */
  ensureOrbat: (nation: string) => void;
  rename: (id: string, name: string) => { ok: boolean; reason?: string };
  /** Confer an award the unit's record has earned. */
  confer: (id: string, award: AwardId) => { ok: boolean; reason?: string };
  /** Who would exercise with us: partners on good enough terms. */
  exercisePartners: () => string[];
  /** Send a unit on an exercise, alone or with `partner`'s forces. */
  exercise: (id: string, partner?: string) => { ok: boolean; reason?: string };
  /** What an exercise would cost this unit. */
  exerciseCost: (id: string) => number;
  tickUnits: (gameHours: number) => void;
  reset: () => void;
}

const DAY = 24;
const now = () => useSimStore.getState().gameHours;
const nationName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;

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

/** A partner trains with our forces if it regards us as friendly or better
 *  (config/diplomacy STANCE_BANDS) — the same bar an arms seller holds for
 *  its most sensitive kit (config/arms). */
const PARTNER_STANCES = new Set(['FRIENDLY', 'ALLY']);

let lastDay = -1;

export const useUnitStore = create<UnitState>()(
  persist(
    (set, get) => ({
      units: [],
      rev: 0,

      ensureOrbat: (nation) => {
        if (get().units.some((u) => u.nation === nation)) return;
        const fresh = buildOrbat(nation, now());
        if (fresh.length) set((s) => ({ units: [...s.units, ...fresh], rev: s.rev + 1 }));
      },

      rename: (id, name) => {
        const u = get().units.find((x) => x.id === id);
        if (!u || u.nation !== playerActor()) return { ok: false, reason: 'Not one of ours' };
        const clean = name.trim().slice(0, 48);
        set((s) => ({ units: s.units.map((x) => (x.id === id ? { ...x, customName: clean || undefined } : x)), rev: s.rev + 1 }));
        return { ok: true };
      },

      confer: (id, award) => {
        const u = get().units.find((x) => x.id === id);
        if (!u || u.nation !== playerActor()) return { ok: false, reason: 'Not one of ours' };
        if (u.awards.includes(award)) return { ok: false, reason: 'Already conferred' };
        if (!earnedAwards(u).includes(award)) return { ok: false, reason: `Not earned: needs ${AWARDS[award].criteria}` };
        set((s) => ({ units: s.units.map((x) => (x.id === id ? { ...x, awards: [...x.awards, award] } : x)), rev: s.rev + 1 }));
        notify('INFO', `${AWARDS[award].label} conferred on ${unitName(u)}`, `For ${AWARDS[award].criteria}.`);
        return { ok: true };
      },

      exercisePartners: () => {
        const me = playerActor();
        if (!me) return [];
        const d = useDiplomacyStore.getState();
        const out: string[] = [];
        useWorldStore.getState().nations.forEach((_n, id) => {
          if (id === me || !isSovereign(id) || d.pairMods(me, id).atWar) return;
          if (PARTNER_STANCES.has(stance(d.opinionOf(id, me)).id)) out.push(id);
        });
        return out.sort();
      },

      exerciseCost: (id) => {
        const u = get().units.find((x) => x.id === id);
        if (!u) return 0;
        // A unit's yearly running cost: its domain's budget share over the
        // units drawing on it.
        const dom = powerDomain(domainOfType(u.type));
        const peers = get().units.filter((x) => x.nation === u.nation && powerDomain(domainOfType(x.type)) === dom);
        const weight = peers.reduce((n, x) => n + UNIT_TYPES[x.type].weight, 0);
        const budget = forcesOf(u.nation).budget * MILITARY.domains[dom];
        return weight > 0 ? (budget * UNIT_TYPES[u.type].weight / weight) * EXERCISE.costShare : 0;
      },

      exercise: (id, partner) => {
        const u = get().units.find((x) => x.id === id);
        const me = playerActor();
        if (!u || u.nation !== me) return { ok: false, reason: 'Not one of ours' };
        if (u.order) return { ok: false, reason: 'Already under orders' };
        if (Object.keys(useDiplomacyStore.getState().wars).some((k) => k.split('|').includes(me!))) {
          return { ok: false, reason: 'Not while we are at war' };
        }
        if (partner && !get().exercisePartners().includes(partner)) return { ok: false, reason: 'They will not train with us' };
        const cost = get().exerciseCost(id);
        if (useSimStore.getState().treasury < cost) return { ok: false, reason: `Needs ${money(cost)} — treasury short` };
        spendTreasury(cost);
        const until = now() + EXERCISE.days * DAY;
        set((s) => ({ units: s.units.map((x) => (x.id === id ? { ...x, order: { kind: 'EXERCISE', until, partner } } : x)), rev: s.rev + 1 }));
        return { ok: true };
      },

      tickUnits: (gameHours) => {
        const day = Math.floor(gameHours / DAY);
        if (day === lastDay) return;
        lastDay = day;
        const done = get().units.filter((u) => u.order?.kind === 'EXERCISE' && gameHours >= u.order.until);
        if (done.length === 0) return;
        const me = playerActor();
        const improve = ACTION_BY_ID.get('improve')!.effect;
        const partners = new Set<string>();
        set((s) => ({
          units: s.units.map((u) => {
            if (!done.includes(u)) return u;
            const joint = !!u.order?.partner;
            if (joint) partners.add(u.order!.partner!);
            const record = { ...u.record, exercises: u.record.exercises + (joint ? 0 : 1), jointExercises: u.record.jointExercises + (joint ? 1 : 0) };
            return { ...u, order: undefined, record };
          }),
          rev: s.rev + 1,
        }));
        // A joint exercise is diplomacy done by soldiers: worth what an
        // "improve relations" mission is (config/diplomacy `improve`), once per
        // partner per day.
        const d = useDiplomacyStore.getState();
        for (const p of partners) {
          if (!me) break;
          if (improve.opinionThem) d.applyDelta(p, me, improve.opinionThem);
          if (improve.opinionSelf) d.applyDelta(me, p, improve.opinionSelf);
        }
        for (const u of done) {
          if (u.nation !== me) continue;
          notify('INFO', `${unitName(u)} completes ${u.order?.partner ? `a joint exercise with ${nationName(u.order.partner)}` : 'an exercise'}`);
        }
      },

      reset: () => {
        lastDay = -1;
        set({ units: [], rev: 0 });
        const me = playerActor();
        if (me) get().ensureOrbat(me);
      },
    }),
    {
      name: 'aetherion-units',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ units: s.units }),
    },
  ),
);
