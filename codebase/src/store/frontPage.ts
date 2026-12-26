/** The world's front page (docs/SPEC_REALISM.md 18.4): now and then one full sheet, for what everybody will still speak of in ten years. A great move, a war between great countries, a giant that falls. */
import { capitalProvinceOf } from '@/sim/territory';
import { rankOf } from '@/store/aiTemper';
import { useFrontPage, type Page } from '@/store/moveState';
import { useSimStore } from '@/store/simStore';
import { useTimeline } from '@/store/timeline';
import type { PaintedName } from '@/ui/icons/Painted';

const WEEK = 168;
export const FRONT = {
  /** Turns between two pages, unless what happened weighs this much; what a country's place among the armies must be for its wars and falls to be the world's news. */
  apart: 8, heavy: 3, rank: 14, votes: 4, keep: 40, small: 3,
} as const;

/** What else happened these weeks, the weightiest first: small print beside the great news. */
function smallPrint(h: number, not: string, on: readonly string[]): string[] {
  return useTimeline.getState().entries.filter((e) => !on.every((n) => e.nations.includes(n)) && h - e.at < 6 * WEEK && e.at <= h && e.name !== not && e.importance >= 2 && e.summary && e.category !== 'people' && (!/ Election of | Coup of /.test(e.name) || rankOf(e.nations[0]) <= 25)).sort((a, b) => b.importance - a.importance || b.at - a.at).slice(0, FRONT.small).map((e) => e.name);
}
/** Put this on the front page. Refused when the last one is still fresh and this is not heavy enough. */
export function putOnFrontPage(p: Omit<Page, 'at' | 'also'>): boolean {
  const s = useFrontPage.getState(), h = useSimStore.getState().gameHours, last = s.pages[0];
  if (s.pages.some((x) => x.id === p.id) || (last && h - last.at < FRONT.apart * WEEK && (p.weight < FRONT.heavy || last.weight >= FRONT.heavy && h - last.at < WEEK))) return false;
  useFrontPage.setState({ pages: [{ ...p, at: h, also: smallPrint(h, p.title, p.nations) }, ...s.pages].slice(0, FRONT.keep), open: p.id });
  return true;
}
const ICON: Record<string, PaintedName> = { war: 'war', politics: 'council', diplomacy: 'pact', economy: 'money', disaster: 'flood', tech: 'research', people: 'people' };
/** Weekly: what the chronicle holds of the last week, if it concerns one of the great countries. */
export function frontPageWeek(h: number): void {
  const week = Math.floor(h / WEEK), s = useFrontPage.getState(); if (s.week === week) return;
  useFrontPage.setState({ week }); if (s.week < 0) return;
  const seen = useTimeline.getState().entries.filter((e) => e.at > h - 8 * 24 && e.at <= h && e.importance >= 3 && (e.category === 'war' || e.category === 'politics' || e.category === 'tech') && !/ begins$/.test(e.name) && !s.pages.some((p) => p.title === e.name || p.nations[0] === e.nations[0] && p.nations[1] === e.nations[1] && e.at - p.at < 26 * WEEK))
    .map((e) => ({ e, great: Math.min(...e.nations.map(rankOf), 999), both: e.nations.length > 1 && e.nations.slice(0, 2).every((n) => rankOf(n) <= 30) })).filter((x) => x.great <= (/ Election of /.test(x.e.name) ? FRONT.votes : FRONT.rank) && (x.both || x.e.category !== 'war')).sort((a, b) => a.great - b.great)[0];
  if (seen) putOnFrontPage({ id: `page:${seen.e.id}`, title: seen.e.name, says: seen.e.summary, icon: ICON[seen.e.category] ?? 'chronicle', nations: seen.e.nations.slice(0, 3), pid: seen.e.pid ?? capitalProvinceOf(seen.e.nations[1] ?? seen.e.nations[0]) ?? undefined, weight: seen.both ? 3 : 2 });
}
