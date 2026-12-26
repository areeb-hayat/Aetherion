/**
 * ============================================================================
 *  AETHERION — FLAGS AND INSIGNIA  (docs/FLAGS_AND_FX_SPEC.md; pin P-008)
 * ============================================================================
 *  Which flag each nation flies, which insignia its vassals carry, and the
 *  price of changing them. Units carry `insigniaId` on the unit itself
 *  (useUnitStore.setInsignia; free). Here:
 *
 *    propose({ kind: 'nation' | 'vassal', target, flagId, change })
 *      change 0..1 is the size of the redesign (the UI measures how much of the
 *      flag moved; 1 = a new flag). Returns a plain-words answer:
 *        nation  decree (small, at once) / assembly (medium, 30 days) /
 *                referendum (large, 90 days); `bypass: true` decrees a bigger
 *                change anyway and pays for it in unrest.
 *        vassal  consents (autonomy-weighted) or refuses; `force: true` imposes
 *                it and the vassal's streets answer.
 *    result lists what happened (approved / rejected / imposed) with reasons.
 *
 *  Unrest follows the spec: change x (0.35 + 0.65 x tradition) x
 *  (0.5 + nationalism) x (1 - process relief), fading linearly over 18 months,
 *  published into every province's unrest through sim/regime (purge channel).
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { FLAGS, type FlagPath } from '@/config/flags';
import { AUTONOMY, DEPENDENCIES } from '@/config/autonomy';
import { cachedLegitimacy, familyOf, setFlagUnrest } from '@/sim/regime';
import { governmentFor } from '@/sim/economy';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useNotificationStore } from '@/store/notificationStore';
import { gameDate } from '@/lib/format';
import { soften } from '@/sim/moods';
import type { FlagDesign } from '@/config/flagParts';
import { flagKey, useMarks } from '@/store/marks';
import { useWorldStore } from '@/store/worldStore';

const MONTH_H = 30 * 24;

export type FlagTarget = 'nation' | 'vassal';
export interface FlagProposal {
  id: number;
  kind: FlagTarget;
  target: string;
  flagId: string;
  /** The drawing itself: what goes up the pole if it is approved. */
  design?: FlagDesign;
  change: number;
  path: FlagPath;
  bypassed: boolean;
  forced: boolean;
  resolveAt: number;
}
export interface FlagResult {
  id: number;
  kind: FlagTarget;
  target: string;
  flagId: string;
  path: FlagPath | 'CONSENT';
  outcome: 'APPROVED' | 'REJECTED' | 'IMPOSED';
  reason: string;
  at: number;
  unrest: number;
}
interface Impulse { nation: string; points: number; at: number }

export interface FlagQuote {
  ok: boolean;
  reason?: string;
  path?: FlagPath | 'CONSENT';
  days: number;
  /** Unrest points at the start, spread over every province, if it goes through. */
  unrest: number;
  /** Plain words: what the answer rests on. */
  why: string[];
}

interface State {
  /** Flag design id per nation, as set through approved proposals (absent = its real flag). */
  flags: Record<string, string>;
  pending: FlagProposal[];
  results: FlagResult[];
  impulses: Impulse[];
  seq: number;
  quote: (kind: FlagTarget, target: string, change: number, opts?: { bypass?: boolean; force?: boolean }) => FlagQuote;
  propose: (p: { kind: FlagTarget; target: string; flagId: string; design?: FlagDesign; change: number; bypass?: boolean; force?: boolean }) => { ok: boolean; reason?: string; path?: FlagPath | 'CONSENT'; days?: number; id?: number };
  tick: (gameHours: number) => void;
  publish: (gameHours: number) => void;
  reset: () => void;
}

/** Whose vassal a country is: store/release tells it (statecraft would close a ring of imports). */
let lordOf: (nation: string) => string | null = () => null;
export const setLordOf = (f: typeof lordOf): void => { lordOf = f; };
/** The flags of the real countries, of those that fly another now. */
const realFlag = new Map<string, string | null>();
function hoist(): void {
  const { flags } = useMarks.getState(), w = useWorldStore.getState();
  for (const id of new Set([...realFlag.keys(), ...Object.keys(flags)])) {
    const n = w.nations.get(id); if (!n) continue;
    if (flags[id]) { if (!realFlag.has(id)) realFlag.set(id, n.flag?.startsWith('own:') ? null : n.flag ?? null); w.dress(id, { flag: flagKey(id) }); }
    else { w.dress(id, { flag: realFlag.get(id) ?? null }); realFlag.delete(id); }
  }
}
useMarks.subscribe((s, was) => { if (s.flags !== was.flags) hoist(); });
export const flyFlag = (nation: string, design: FlagDesign): void => useMarks.setState((s) => ({ flags: { ...s.flags, [nation]: structuredClone(design) } }));
export const pathFor = (change: number): FlagPath => (change < FLAGS.decreeBelow ? 'DECREE' : change < FLAGS.assemblyBelow ? 'ASSEMBLY' : 'REFERENDUM');

export function nationalismOf(id: string): number {
  const wars = Object.values(useDiplomacyStore.getState().wars);
  const atWar = wars.some((w) => w.attacker === id || w.defender === id || w.attackerAllies?.includes(id) || w.defenderAllies?.includes(id));
  return Math.min(1, FLAGS.nationalism.base + (atWar ? FLAGS.nationalism.atWar : 0));
}
/** Unrest points pushed on a nation by anything that is not a flag (arming militias...): fades like a flag change. */
export function pushUnrest(nation: string, points: number): void {
  const now = useSimStore.getState().gameHours;
  useEmblemStore.setState((s) => ({ impulses: [...s.impulses, { nation, points, at: now }] }));
  useEmblemStore.getState().publish(now);
}
/** Many nations at once: one state change and one publish (the monthly building pass pushes ~100). */
export function pushUnrestMany(entries: [string, number][]): void {
  if (!entries.length) return;
  const now = useSimStore.getState().gameHours;
  useEmblemStore.setState((s) => ({ impulses: [...s.impulses, ...entries.map(([nation, points]) => ({ nation, points, at: now }))] }));
  useEmblemStore.getState().publish(now);
}
const tradition = (id: string) => FLAGS.tradition[governmentFor(id)] ?? 0.5;

/** Unrest points a change of size `change` costs `id`, after the process relief. */
export function flagUnrest(id: string, change: number, relief: number, mult = 1): number {
  return FLAGS.unrestMax * change * (0.35 + 0.65 * tradition(id)) * (0.5 + nationalismOf(id)) * (1 - relief) * mult;
}

const vassalWeight = (id: string) => (DEPENDENCIES[id] ? AUTONOMY[DEPENDENCIES[id].tier]?.independenceEase : undefined) ?? 0.5;

export const useEmblemStore = create<State>()(
  persist(
    (set, get) => ({
      flags: {},
      pending: [],
      results: [],
      impulses: [],
      seq: 0,

      quote: (kind, target, change, opts = {}) => {
        const me = playerActor();
        const c = Math.max(0, Math.min(1, change));
        const why: string[] = [];
        if (!me) return { ok: false, reason: 'No nation is ours', days: 0, unrest: 0, why };
        if (kind === 'vassal') {
          const dep = DEPENDENCIES[target];
          if (dep?.sovereign !== me && lordOf(target) !== me) return { ok: false, reason: 'Not a vassal of ours', days: 0, unrest: 0, why };
          const w = vassalWeight(target);
          const consents = c * w < FLAGS.vassalConsentBelow;
          why.push(consents ? 'It does not mind so small a change' : 'It does not want to give up its flag');
          if (consents) return { ok: true, path: 'CONSENT', days: 0, unrest: 0, why };
          if (!opts.force) return { ok: false, reason: 'It does not agree to a change this large', path: 'CONSENT', days: 0, unrest: flagUnrest(target, c, 0, FLAGS.vassalForcedMult), why };
          return { ok: true, path: 'CONSENT', days: 0, unrest: flagUnrest(target, c, 0, FLAGS.vassalForcedMult), why: [...why, 'We force it: its people are angry'] };
        }
        if (target !== me) return { ok: false, reason: 'Only our own flag can be changed here', days: 0, unrest: 0, why };
        const gov = governmentFor(me);
        const closed = familyOf(gov) === 'CLOSED';
        const need = pathFor(c);
        why.push(need === 'DECREE' || closed ? 'The government decides it at once' : need === 'ASSEMBLY' ? 'Parliament votes on a change this large' : 'The people vote on a change this large');
        const path: FlagPath = closed ? 'DECREE' : opts.bypass ? 'DECREE' : need;
        const bypassed = !closed && path === 'DECREE' && need !== 'DECREE';
        const relief = bypassed || closed ? 0 : FLAGS.relief[path];
        const unrest = flagUnrest(me, c, relief, bypassed ? FLAGS.bypassUnrestMult : 1);
        if (bypassed) why.splice(0, 1, `We skip the vote: ${Math.round((FLAGS.bypassUnrestMult - 1) * 100)}% more anger, and nothing eases it`);
        return { ok: true, path, days: FLAGS.days[path], unrest, why };
      },

      propose: ({ kind, target, flagId, design, change, bypass, force }) => {
        const q = get().quote(kind, target, change, { bypass, force });
        if (!q.ok || !q.path) return { ok: false, reason: q.reason };
        if (!flagId.trim()) return { ok: false, reason: 'No flag design given' };
        const now = useSimStore.getState().gameHours;
        const id = get().seq + 1;
        const c = Math.max(0, Math.min(1, change));
        if (q.path === 'DECREE' || q.path === 'CONSENT') {
          const forced = kind === 'vassal' && q.unrest > 0;
          const r: FlagResult = { id, kind, target, flagId, path: q.path, outcome: forced ? 'IMPOSED' : 'APPROVED', reason: q.why.join('. '), at: now, unrest: q.unrest };
          set((s) => ({
            seq: id,
            flags: { ...s.flags, [target]: flagId },
            results: [r, ...s.results].slice(0, FLAGS.keepResults),
            impulses: q.unrest > 0 ? [...s.impulses, { nation: target, points: q.unrest, at: now }] : s.impulses,
          }));
          if (design) flyFlag(target, design);
          get().publish(now);
          return { ok: true, path: q.path, days: 0, id };
        }
        set((s) => ({ seq: id, pending: [...s.pending, { id, kind, target, flagId, design, change: c, path: q.path as FlagPath, bypassed: false, forced: false, resolveAt: now + FLAGS.days[q.path as FlagPath] * 24 }] }));
        return { ok: true, path: q.path, days: FLAGS.days[q.path as FlagPath], id };
      },

      tick: (gameHours) => {
        const s = get();
        const due = s.pending.filter((p) => p.resolveAt <= gameHours);
        if (due.length) {
          const results: FlagResult[] = [];
          const flags = { ...s.flags };
          const impulses = [...s.impulses];
          for (const p of due) {
            const leg = cachedLegitimacy(p.target);
            const need = p.path === 'ASSEMBLY' ? FLAGS.assemblyBase + p.change * FLAGS.assemblyChangeCost : FLAGS.referendumBase + p.change * FLAGS.referendumChangeCost;
            const label = p.path === 'ASSEMBLY' ? 'Parliament' : 'The people';
            const pass = leg >= need;
            const unrest = pass ? flagUnrest(p.target, p.change, FLAGS.relief[p.path]) : 0;
            if (pass) {
              flags[p.target] = p.flagId;
              if (p.design) flyFlag(p.target, p.design);
              if (unrest > 0) impulses.push({ nation: p.target, points: unrest, at: gameHours });
            }
            const reason = pass
              ? `${label} said yes: the government stands at ${Math.round(leg)} of 100, and ${Math.round(need)} was enough.`
              : `${label} said no: the government stands at ${Math.round(leg)} of 100, and it took ${Math.round(need)}. The old flag stays.`;
            results.push({ id: p.id, kind: p.kind, target: p.target, flagId: p.flagId, path: p.path, outcome: pass ? 'APPROVED' : 'REJECTED', reason, at: gameHours, unrest });
            useNotificationStore.getState().push({ id: crypto.randomUUID(), gameDate: gameDate(gameHours), category: 'GLOBAL', severity: 'INFO', headline: pass ? 'The new flag is adopted' : 'The new flag is rejected', detail: reason });
          }
          set({ flags, impulses, pending: s.pending.filter((p) => p.resolveAt > gameHours), results: [...results, ...s.results].slice(0, FLAGS.keepResults) });
        }
        get().publish(gameHours);
      },

      /** Push what the flags are still costing into the unrest model, and drop what has faded. */
      publish: (gameHours) => {
        const span = FLAGS.decayMonths * MONTH_H;
        const live = get().impulses.filter((i) => gameHours - i.at < span);
        if (live.length !== get().impulses.length) set({ impulses: live });
        const by = new Map<string, number>();
        for (const i of live) by.set(i.nation, (by.get(i.nation) ?? 0) + i.points * (1 - (gameHours - i.at) / span));
        // the tenth bad week no longer counts like the first
        for (const [n, v] of by) by.set(n, Math.min(FLAGS.impulseSoft.most, soften(v, FLAGS.impulseSoft.knee, FLAGS.impulseSoft.share)));
        setFlagUnrest(by);
      },

      reset: () => {
        setFlagUnrest([]);
        set({ flags: {}, pending: [], results: [], impulses: [], seq: 0 });
      },
    }),
    {
      name: 'aetherion-emblems',
      version: 1,
      storage: deferredStorage(),
      partialize: (s) => ({ flags: s.flags, pending: s.pending, results: s.results, impulses: s.impulses, seq: s.seq }),
      onRehydrateStorage: () => (st) => st?.publish(useSimStore.getState().gameHours),
    },
  ),
);

/** The flag design a nation flies right now: its approved design, else undefined (the real flag). */
export const flagIdOf = (nation: string): string | undefined => useEmblemStore.getState().flags[nation];
