/**
 * J1: A COUP OR REVOLUTION NEVER ENDS THE GAME. When a nation's government
 * changes (the player's or anyone's) the world re-judges it: opinion shifts by
 * how far the new system is from each power's own, electoral states withhold
 * recognition of a coup, part of the ministry is replaced (new competence, new
 * strengths and weaknesses), and an instability burst decays over months.
 * `transitionView(nation)` gives the before/after. All hash-driven, persisted.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { TRANSITION as T } from '@/config/transition';
import { ROLES } from '@/config/people';
import { useDiplomacyStore } from '@/store/diplomacyStore';
import { useWorldStore } from '@/store/worldStore';
import { usePeopleStore, holderOf } from '@/store/peopleStore';
import { pushUnrest } from '@/store/emblemStore';
import { ACTING_POWERS } from '@/sim/aiForeignPolicy';
import { familyOf } from '@/sim/regime';
import { governmentFor } from '@/sim/economy';
import { unit } from '@/sim/people';

const nm = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
const MONTH_H = 720;

export interface MinisterSnap { slot: string; role: string; name: string; competence: number }
export interface Snap { opinion: number; ministers: MinisterSnap[]; government: string }
export interface Transition {
  id: string; nation: string; at: number; came: string; from: string; to: string;
  before: Snap; after: Snap; instability: number;
  recognition: Record<string, 'withheld' | 'restored'>; shifts: { nation: string; delta: number }[]; replaced: string[]; lastMonth: number; lapsed?: string[];
}

interface State { list: Transition[]; seq: number; tick: (h: number) => void; reset: () => void }

const watchers = () => T.watchers.filter((w) => ACTING_POWERS.includes(w));
function meanOpinion(nation: string): number {
  const d = useDiplomacyStore.getState();
  const w = watchers().filter((x) => x !== nation);
  return w.length ? w.reduce((t, x) => t + d.opinionOf(x, nation), 0) / w.length : 0;
}
function ministers(nation: string): MinisterSnap[] {
  return ROLES.filter((r) => r.rank >= 2 && r.cls !== 'opposition').map((r) => { const p = holderOf(nation, r.slot); return { slot: r.slot, role: r.label, name: p.name, competence: p.stats.competence }; });
}
const snap = (nation: string, government: string): Snap => ({ opinion: meanOpinion(nation), ministers: ministers(nation), government });

export const useTransition = create<State>()(
  persist(
    (set, get) => ({
      list: [], seq: 0,
      reset: () => set({ list: [], seq: 0 }),
      tick: (h) => {
        const now = Math.floor(h / MONTH_H);
        const list = get().list.map((t) => {
          if (now <= t.lastMonth) return t;
          let ins = t.instability;
          for (let m = t.lastMonth; m < Math.min(now, t.lastMonth + 12); m++) { ins *= T.decayPerMonth; if (ins >= 0.5) pushUnrest(t.nation, ins / 6); }
          const rec = { ...t.recognition };
          if (now - Math.floor(t.at / MONTH_H) >= T.recognitionMonths) for (const k of Object.keys(rec)) if (rec[k] === 'withheld') { rec[k] = 'restored'; useDiplomacyStore.getState().applyDelta(k, t.nation, 4); }
          return { ...t, instability: ins, recognition: rec, lastMonth: now };
        });
        if (list.some((t, i) => t !== get().list[i])) set({ list });
      },
    }),
    { name: 'aetherion-transitions', version: 1, storage: deferredStorage(), partialize: (s) => ({ list: s.list, seq: s.seq }) as never },
  ),
);

/** Called by the regime pass when a government changes. `came` is 'election' | 'coup' | 'consolidation'. */
export function onRegimeChange(nation: string, from: string, to: string, came: string, at: number) {
  const before = snap(nation, from);
  const d = useDiplomacyStore.getState();
  const coup = came === 'coup';
  const toFam = familyOf(to);
  const shifts: { nation: string; delta: number }[] = [];
  const recognition: Record<string, 'withheld' | 'restored'> = {};
  for (const w of watchers()) {
    if (w === nation) continue;
    const fam = familyOf(governmentFor(w));
    let delta: number = fam === toFam ? T.sameFamily : T.differentFamily;
    if (coup) {
      delta += fam === 'ELECTORAL' ? T.coupExtra : T.coupExtra / 3;
      if (fam === 'ELECTORAL') recognition[w] = 'withheld';
    }
    if (came === 'election' || came === 'struggle') delta = Math.abs(delta) < 4 ? delta : delta / 2;
    d.applyDelta(w, nation, delta);
    shifts.push({ nation: w, delta });
  }
  // ministers: part of the ministry changes, chosen by hash
  const share = coup ? T.purgeCoup : T.purgeOther;
  const replaced: string[] = [];
  for (const r of ROLES) {
    if (r.rank < 2 || r.cls === 'opposition' || r.slot === 'head') continue;
    if (unit(nation, r.slot, at, 'ministry') < share) { usePeopleStore.getState().vacate(nation, r.slot, 'dismissed', at, `${holderOf(nation, r.slot).name} is replaced by the new government.`); replaced.push(r.slot); }
  }
  // a coup or a lost election puts someone else at the head
  if (came === 'coup') { usePeopleStore.getState().vacate(nation, 'head', 'dismissed', at, `${holderOf(nation, 'head').name} is out; a new leader takes over.`); replaced.unshift('head'); }
  // a vote, or the struggle at the top, is won by whoever led the opposition
  if (came === 'election' || came === 'struggle') { usePeopleStore.getState().seizePower(nation, 'opp1', at, came); replaced.unshift('head'); }
  // A new government does not honour every old promise: some treaties lapse (a coup breaks more of them than an election).
  const lapsed: string[] = [];
  const keep = coup ? 0.6 : toFam !== familyOf(from) ? 0.75 : 1;
  if (keep < 1) {
    const treaties = { ...d.treaties };
    for (const [k, list] of Object.entries(treaties)) {
      const [a, b] = k.split('|');
      if (a !== nation && b !== nation) continue;
      const left = list.filter((t) => { const stays = unit(k, t, at, 'lapse') < keep; if (!stays) lapsed.push(`${t} ${a === nation ? b : a}`); return stays; });
      if (left.length !== list.length) { if (left.length) treaties[k] = left; else delete treaties[k]; }
    }
    if (lapsed.length) useDiplomacyStore.setState((st) => ({ treaties, rev: st.rev + 1 }));
  }
  const instability = coup ? T.instabilityCoup : came === 'election' || came === 'struggle' ? T.instabilityElection : T.instabilityRevolution;
  pushUnrest(nation, instability);
  const s = useTransition.getState();
  const t: Transition = { id: `X${s.seq + 1}`, nation, at, came, from, to, before, after: snap(nation, to), instability, recognition, shifts, replaced, lastMonth: Math.floor(at / MONTH_H), lapsed };
  useTransition.setState({ list: [t, ...s.list].slice(0, 60), seq: s.seq + 1 });
}

export interface TransitionView {
  nation: string; at: number; came: string; fromGovernment: string; toGovernment: string;
  before: Snap; after: Snap; opinionChange: number; instability: number; monthsSince: number;
  recognition: { nation: string; name: string; status: 'withheld' | 'restored' }[];
  ministersChanged: { role: string; before: string; after: string; competenceChange: number }[];
  strengths: string[]; weaknesses: string[]; says: string;
}
/** The latest change of government in `nation`, before and after. null: none yet. */
export function transitionView(nation: string): TransitionView | null {
  const t = useTransition.getState().list.find((x) => x.nation === nation);
  if (!t) return null;
  const afterNow = snap(nation, t.to);
  const changed = t.after.ministers.map((m) => ({ m, b: t.before.ministers.find((x) => x.slot === m.slot) })).filter(({ m, b }) => b && b.name !== m.name)
    .map(({ m, b }) => ({ role: m.role, before: b!.name, after: m.name, competenceChange: m.competence - b!.competence }));
  const ranked = [...afterNow.ministers].sort((a, b) => b.competence - a.competence);
  const strengths = ranked.slice(0, 2).filter((m) => m.competence > 0.6).map((m) => `${m.role}: ${m.name} is capable`);
  const weaknesses = ranked.slice(-2).filter((m) => m.competence < 0.4).map((m) => `${m.role}: ${m.name} is weak`);
  const monthsSince = Math.max(0, Math.floor(useTimeNow() / MONTH_H) - Math.floor(t.at / MONTH_H));
  const opinionChange = afterNow.opinion - t.before.opinion;
  return {
    nation, at: t.at, came: t.came, fromGovernment: t.from, toGovernment: t.to, before: t.before, after: afterNow, opinionChange, instability: t.instability, monthsSince,
    recognition: Object.entries(t.recognition).map(([n, status]) => ({ nation: n, name: nm(n), status })),
    ministersChanged: changed, strengths, weaknesses,
    says: `${nm(nation)} went from ${t.from} to ${t.to} (${t.came}). The world's opinion moved ${opinionChange >= 0 ? '+' : ''}${opinionChange.toFixed(0)}; ${changed.length} ministers changed; instability is ${t.instability.toFixed(1)} and fading turn by turn.`,
  };
}
import { useSimStore } from '@/store/simStore';
const useTimeNow = () => useSimStore.getState().gameHours;
