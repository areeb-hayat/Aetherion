/** The first week shows the way (docs/SPEC_SHIP.md 11): five things light up in turn, a stock that runs low, a place to build, a factory, a neighbour to meet, End turn. Each is done by doing it, and never again after that. Two lessons more come the first time they matter: a finished unit, and a war. */
import { create } from 'zustand';
import { FIRST_STEPS, LESSONS, type LessonId } from '@/config/start';
import { STOCKS, type StockId } from '@/config/stockpiles';
import { playerActor, useDiplomacyStore } from '@/store/diplomacyStore';
import { showNation, showPlace } from '@/store/askOrder';
import { useAttack } from '@/store/attackOpen';
import { openFactory, openReady, useFactory } from '@/store/factoryOpen';
import { useMeeting } from '@/store/meeting';
import { readyList } from '@/store/placing';
import { plantView, plantsOf } from '@/store/plants';
import { useSettingsStore } from '@/store/settingsStore';
import { borderingNations } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { useBuildingStore } from '@/store/buildings';
import { chancesFor, type Chance } from '@/store/sources';
import { stockView } from '@/store/stockpiles';
import { useTurns } from '@/store/turns';
import { useUIStore } from '@/store/uiStore';

/** Which step is lit; null when there is nothing to show. */
export const useFirstSteps = create<{ at: number | null }>(() => ({ at: null }));
export const skipFirstSteps = (): void => useFirstSteps.setState({ at: null });
const next = (from: number): void => { if (useFirstSteps.getState().at !== null && litNow()?.step === from) useFirstSteps.setState({ at: from + 1 < FIRST_STEPS.length ? from + 1 : null }); };

let kept: { nation: string; stock: StockId; /** We make more than we use: it would be for sale. */ spare: boolean; chance: Chance | null } | null = null;
/** The stock that is nearest its end among those we can do something about, and the best place to do it: chosen once, at the start. */
function target(): typeof kept {
  const me = playerActor(); if (!me) return null;
  if (kept?.nation === me) return kept;
  // what runs out first; of the rest, what we make least of beside what we use
  const own = (r: { made: number; used: number }) => (r.used > 0 ? r.made / r.used : 9), rows = [...stockView(me)].sort((a, b) => (a.turnsLeft ?? 999) - (b.turnsLeft ?? 999) || own(a) - own(b)); let first: StockId | null = null;
  for (const r of rows) { first ??= r.id; const chance = chancesFor(r.id, 1, me)[0]; if (chance) return (kept = { nation: me, stock: r.id, spare: own(r) >= 1 && r.turnsLeft === null, chance }); }
  return first && rows.length ? (kept = { nation: me, stock: first, spare: false, chance: null }) : null;
}
export interface Mark { pid: number; icon: 'factory' | 'talk'; label: string; run: () => void }
export interface Lit { step: number; stock?: StockId; chance?: Chance; /** A place on the map to click. */ mark?: Mark; end?: true; text: string }
const biggest = (nation: string): number | undefined => { const w = useWorldStore.getState().provinces; return [...provincesOf(nation)].sort((a, b) => w.get(b)!.data.population - w.get(a)!.data.population || a - b)[0]; };
/** A factory of ours that works; one that rests first. */
function factoryMark(me: string): Mark | null {
  const id = plantsOf(me).map((s) => s.id).filter((x) => (plantView(x)?.level ?? 0) > 0).sort((a, b) => Number(plantView(b)!.rest === 'order') - Number(plantView(a)!.rest === 'order'))[0];
  return id ? { pid: plantView(id)!.pid, icon: 'factory', label: 'Open the factory', run: () => openFactory(id) } : null;
}
/** The neighbour who likes us best; whoever has none meets the country that does. */
function meetMark(me: string): Mark | null {
  const d = useDiplomacyStore.getState(), near = [...borderingNations(me)], all = near.length ? near : [...useWorldStore.getState().nations.keys()].filter((n) => n !== me && provincesOf(n).length > 0);
  const them = all.sort((a, b) => d.opinionOf(b, me) - d.opinionOf(a, me) || (a < b ? -1 : 1))[0], pid = them ? biggest(them) : undefined;
  return them && pid !== undefined ? { pid, icon: 'talk', label: `Meet ${useWorldStore.getState().nations.get(them)?.name ?? them}`, run: () => showNation(them) } : null;
}
let marks: { nation: string; step: number; mark: Mark | null } | null = null;
const markOf = (step: number): Mark | null => { const me = playerActor() ?? ''; if (marks?.nation !== me || marks.step !== step) marks = { nation: me, step, mark: step === 2 ? factoryMark(me) : meetMark(me) }; return marks.mark; };
/** What is lit now, with the one sentence that goes with it. */
export function litNow(): Lit | null {
  const at = useFirstSteps.getState().at, t = at === null ? null : target(); if (at === null || !t) return null;
  const word = STOCKS[t.stock].label;
  if (at === 0) return { step: 0, stock: t.stock, text: `${t.spare ? `More ${word.toLowerCase()} would sell well.` : `We need more ${word.toLowerCase()}.`} ${FIRST_STEPS[0].says}` };
  if (at === 1 && t.chance) return { step: 1, chance: t.chance, text: FIRST_STEPS[1].says };
  for (const step of [2, 3]) if (at <= step) { const mark = markOf(step); if (mark) return { step, mark, text: FIRST_STEPS[step].says }; }
  return { step: 4, end: true, text: FIRST_STEPS[4].says };
}
const ourSites = (): number => { const me = playerActor(); return Object.values(useBuildingStore.getState().sites).flat().filter((s) => s.nation === me).length; };
/** The lesson that lay on the table when the last turn ended. */
let toldAt: LessonId | null = null;
/** Listens for each step being done. */
export function watchFirstSteps(): () => void {
  let sites = ourSites();
  const off = [
    useFirstSteps.subscribe((s, p) => { if (s.at === 0 && p.at !== 0) kept = null; sites = ourSites(); }),
    useUIStore.subscribe((s, p) => { if (s.subject !== p.subject && s.subject?.kind === 'stock') next(0); }),
    useBuildingStore.subscribe(() => { const n = ourSites(); if (n > sites && litNow()?.step === 1) { next(1); useUIStore.setState({ subject: null }); } sites = n; }),
    useFactory.subscribe((s, p) => { if (p.at && !s.at) next(2); if (s.ready && !p.ready) learned('ready'); }),
    useMeeting.subscribe((s, p) => { if (p.them && !s.them) next(3); }),
    useAttack.subscribe((s) => { if (s.now) learned('war'); }),
    // it was read for a whole turn: said is said
    useTurns.subscribe((s, p) => { if (!s.running || p.running) return; const l = lessonNow(); if (useFirstSteps.getState().at !== null) skipFirstSteps(); else if (l && toldAt !== l) toldAt = l; else if (l) learned(l); }),
  ];
  return () => off.forEach((f) => f());
}

/* ---- the later lessons ------------------------------------------------------------------------------------------------- */

/** Said and done: never again. */
export function learned(id: LessonId): void { const s = useSettingsStore.getState(); if (!s.taught.includes(id)) s.set({ taught: [...s.taught, id] }); }
/** The one that matters now, or null. */
export function lessonNow(): LessonId | null {
  const s = useSettingsStore.getState(), me = playerActor(); if (!me || !s.showTutorial || useFirstSteps.getState().at !== null) return null;
  if (!s.taught.includes('war') && Object.values(useDiplomacyStore.getState().wars).some((w) => w.attacker === me || w.defender === me)) return 'war';
  return !s.taught.includes('ready') && readyList(me).some((r) => !r.kit) ? 'ready' : null;
}
/** What its button does. */
export function showLesson(id: LessonId): void {
  learned(id); if (id === 'ready') return openReady(true);
  const me = playerActor() ?? '', w = useWorldStore.getState().provinces, foes = Object.values(useDiplomacyStore.getState().wars).flatMap((x) => (x.attacker === me ? [x.defender] : x.defender === me ? [x.attacker] : [])), ours = provincesOf(me).map((p) => w.get(p)!.centroid);
  let best: number | null = null, far = Infinity;
  for (const f of foes) for (const p of provincesOf(f)) { const c = w.get(p)!.centroid; for (const o of ours) { const d = (c[0] - o[0]) ** 2 + (c[1] - o[1]) ** 2; if (d < far) { far = d; best = p; } } }
  if (best !== null) showPlace(best);
}
export const lessonSays = (id: LessonId): { says: string; button: string } => LESSONS[id];
