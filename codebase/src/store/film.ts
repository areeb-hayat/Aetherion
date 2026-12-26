/** The film of the map (docs/SPEC_REALISM.md 18.6): every change of borders, week by week, from the first day on. Kept with the campaign; the first map is kept by store/victories. */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { deferredStorage } from '@/lib/deferredStorage';
import { playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useTimeline } from '@/store/timeline';
import { ownersThen, useVictories } from '@/store/victories';
import { useWorldStore } from '@/store/worldStore';

/** `ch`: "province:new owner,…" of one week. */
interface Frame { h: number; ch: string }
interface State { frames: Frame[] }
const fresh = (): State => ({ frames: [] });
export const useFilm = create<State>()(persist(fresh, { name: 'aetherion-film', version: 1, storage: deferredStorage<State>() }));
export const resetFilm = (): void => useFilm.setState(fresh(), true);

const read = (f: Frame): [number, string][] => f.ch.split(',').map((x) => { const i = x.indexOf(':'); return [Number(x.slice(0, i)), x.slice(i + 1)]; });
/** Who owned what when last looked at; made anew from the record after a game is loaded or an order taken back. */
let seen: { then: string; frames: Frame[]; rev: number; of: Map<number, string> } | null = null;
export function filmWeek(h: number): void {
  const { then } = useVictories.getState(), { frames } = useFilm.getState(), w = useWorldStore.getState();
  if (!then) return;
  if (!seen || seen.then !== then || seen.frames !== frames) { const of = ownersThen(); for (const f of frames) for (const [pid, n] of read(f)) of.set(pid, n); seen = { then, frames, rev: -1, of }; }
  if (seen.rev === w.sovereigntyRev) return;
  seen.rev = w.sovereigntyRev;
  const ch: string[] = [];
  for (const [pid, was] of seen.of) { const now = w.provinces.get(pid)?.nationId ?? ''; if (now !== was) { ch.push(`${pid}:${now}`); seen.of.set(pid, now); } }
  if (ch.length) useFilm.setState({ frames: (seen.frames = [...frames, { h, ch: ch.join(',') }]) });
}

export interface Change { at: number; pid: number; from: string; to: string }
export interface Film { from: number; to: number; first: Map<number, string>; changes: Change[]; /** What was in the news, the great things only. */ says: { at: number; text: string }[] }
export function filmNow(): Film {
  filmWeek(useSimStore.getState().gameHours);
  const from = useVictories.getState().start?.at ?? 0, to = Math.max(from + 168, useSimStore.getState().gameHours), first = ownersThen(), own = new Map(first), changes: Change[] = [], me = playerActor() ?? '';
  for (const f of useFilm.getState().frames) for (const [pid, n] of read(f)) { changes.push({ at: f.h, pid, from: own.get(pid) ?? '', to: n }); own.set(pid, n); }
  const says = useTimeline.getState().entries.filter((e) => e.at >= from && (e.importance === 3 || (e.importance === 2 && e.nations.includes(me))) && e.record?.kind !== 'battle').sort((a, b) => a.at - b.at || b.importance - a.importance).map((e) => ({ at: e.at, text: e.name }));
  return { from, to, first, changes, says };
}
