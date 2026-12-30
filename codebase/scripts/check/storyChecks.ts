/** Slice 12: crises and stories. Every way through every one of them ends; each is set off by the state of the world, and its end is remembered. */
import { STORIES, STORY_IDS, type StoryId } from '@/config/stories';
import { HOME } from '@/config/home';
import { optionChips } from '@/store/dilemmaChips';
import { choose, dilemmas, useDilemmas } from '@/store/dilemmas';
import { playerActor } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { useHome } from '@/store/home';
import { useSimStore } from '@/store/simStore';
import { nextStory, ripe, storiesWeek, storyNow, useStories } from '@/store/stories';
import { useTimeline } from '@/store/timeline';
import { begin } from '@/store/disasters';
import { provincesOf, useWorldStore } from '@/store/worldStore';

interface Kit { run: (name: string, fn: () => void) => void; ok: (cond: boolean, what: string) => void; freshCampaign: (n: string) => void; play: (years: number, onDay?: (d: number) => void) => void }
const WEEK = 168, nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n;
export function storyChecks({ run, ok, freshCampaign, play }: Kit): void {
  const S = () => useStories.getState(), hours = () => useSimStore.getState().gameHours, TEXT = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object|[{}]/;
  const next = (n: string) => (Array.isArray(n) ? [n[0], n[2]] : [n]) as string[];
  run('stories: 1. twelve of them, every way three to six questions long, and none without an end', () => {
    ok(STORY_IDS.length === 12, `${STORY_IDS.length} stories`); let all = 0;
    for (const id of STORY_IDS) {
      const D = STORIES[id], seen = new Set<string>(), ends = new Set<string>(), bad: string[] = []; let min = 99, max = 0, ways = 0;
      const go = (step: string, path: string[]) => {
        if (step.startsWith('end:')) { ends.add(step); min = Math.min(min, path.length); max = Math.max(max, path.length); ways++; return; }
        const s = D.steps[step]; if (!s || path.includes(step) || !s.options.some((o) => o.id === s.quiet) || s.options.length < 2 || s.options.length > 3) { bad.push([...path, step].join(' > ')); return; }
        seen.add(step); for (const o of s.options) for (const t of next(o.to as string)) go(t, [...path, step]);
      };
      go(D.first, []); all += ways;
      ok(!bad.length && min >= 3 && max <= 6 && ends.size === 3 && seen.size === Object.keys(D.steps).length, `${D.label}: ${ways} ways, ${min} to ${max} questions${bad.length ? `; broken: ${bad[0]}` : ''}`);
      const words = [D.label, ...Object.values(D.steps).flatMap((s) => [s.title, s.body, ...s.options.flatMap((o) => [o.label, o.says])]), ...Object.values(D.ends).flatMap((e) => [e.title, e.says])].map((x) => x.replace(/\{(place|capital|other|us)\}/g, 'Here'));
      ok(!words.some((x) => TEXT.test(x) || x.includes('—')), `${D.label}: plain words`);
    }
    ok(all > 500, `${all} ways in all`);
  });
  /** One story from its first question to its end, answering by `how`. */
  const tell = (id: StoryId, me: string, how: (n: number) => number): { n: number; most: number; bad: string[] } => {
    const r = ripe(id, me, hours()), bad: string[] = []; let n = 0, most = 0;
    useStories.setState({ live: { id, step: STORIES[id].first, pid: r?.pid ?? ripe('scandal', me, hours())!.pid, other: r?.other ?? 'NPL', from: hours(), next: hours(), path: [] }, after: hours() });
    for (let i = 0; i < 60 && S().live; i++) {
      useSimStore.setState({ gameHours: hours() + WEEK }); useEconomyStore.getState().recompute(); storiesWeek(hours());
      const d = dilemmas(me).find((x) => x.tpl.startsWith('story:')); most = Math.max(most, dilemmas(me).length); if (!d) continue;
      n++; if (TEXT.test([d.title, d.body, ...d.options.flatMap((o) => [o.label, o.says])].join(' '))) bad.push(d.body);
      for (const o of d.options) for (const c of optionChips(d, o.id)) if (TEXT.test(c.text)) bad.push(c.text);
      const k = how(n); if (k < 0) { useSimStore.setState({ gameHours: d.deadline }); useDilemmas.getState().tick(hours()); } else { const x = choose(d.id, d.options[k % d.options.length].id); if (!x.ok || TEXT.test(x.result ?? '')) bad.push(x.result ?? x.reason ?? '?'); }
    }
    return { n, most, bad };
  };
  run('stories: 2. each told to its end by its questions, answered and unanswered', () => {
    freshCampaign('IND'); const me = playerActor()!;
    for (const id of STORY_IDS) for (const [name, how] of [['first answers', () => 0], ['last answers', () => 2], ['no answer at all', () => -1]] as [string, (n: number) => number][]) {
      const had = S().past.length, chron = useTimeline.getState().entries.length, r = tell(id, me, how), p = S().past[0];
      ok(!S().live && S().past.length === Math.min(24, had + 1) && p.id === id && r.n >= 3 && r.n <= 6 && !r.bad.length, `${STORIES[id].label}, ${name}: ${r.n} questions, "${p?.title}"${r.bad.length ? `; ${r.bad[0]}` : ''}`);
      ok(useTimeline.getState().entries.length > chron && useTimeline.getState().entries.some((e) => e.name === p.title), `${p.title}: in the chronicle`);
    }
    ok(useHome.getState().past.length > 0, 'and people remember it');
    const at = S().past[0]; useStories.setState({ live: { id: at.id, step: STORIES[at.id].first, pid: ripe(at.id, me, hours())?.pid ?? 0, other: 'NPL', from: hours(), next: hours(), path: [] } }); useSimStore.setState({ gameHours: hours() + WEEK }); storiesWeek(hours());
    ok(dilemmas(me).some((d) => d.body.includes(at.title.toLowerCase())), `the next one recalls it: ${dilemmas(me)[0]?.body}`);
  });
  run('stories: 3. the state of the world decides which one', () => {
    for (const n of ['IND', 'EST', 'NGA', 'CHE', 'SAU', 'USA', 'BRA', 'JOR']) {
      freshCampaign(n); const can = STORY_IDS.filter((id) => (ripe(id, playerActor()!, hours())?.weight ?? 0) > 0), got = new Set<string>(); for (let i = 0; i < 200; i++) { const s = nextStory(playerActor()!, i * WEEK); if (s) got.add(s); }
      ok(can.length >= 4 && can.length < 12 && got.size >= 4, `${nm(n)}: ${can.map((x) => { const o = ripe(x, playerActor()!, hours())?.other; return `${STORIES[x].label}${o ? ` (${nm(o)})` : ''}`; }).join(', ')}`);
    }
    freshCampaign('SAU'); ok(!ripe('flood', 'SAU', 0) && !ripe('drought', 'SAU', 0), 'no flood and no drought is told of where there is none'); { const p = provincesOf('SAU').find((q) => !useWorldStore.getState().provinces.get(q)!.isSea)!; begin('drought', p, 0, 1, false); ok(ripe('drought', 'SAU', 0)?.pid === p, 'and it is told of where it is'); }
  });
  run('stories: 4. two years as they come: the first by turn 5, never two at once, never more than three questions', () => {
    freshCampaign('IND'); let first = 0, most = 0, told = 0; const ids = new Set<string>();
    play(2.5, (d) => { const l = storyNow(); if (l && !first) first = d / 7; most = Math.max(most, dilemmas().length); if (S().live) ids.add(`${S().live!.id}${S().live!.from}`); told = S().past.length; });
    ok(first > 0 && first <= 5.2, `the first came in turn ${first.toFixed(1)}`); ok(most <= HOME.atOnce, `${most} questions at once at most`);
    ok(told >= 3 && ids.size - told <= 1, `${told} stories ended in two and a half years without an answer from us: ${S().past.map((p) => p.title).join('; ')}`); ok(new Set(S().past.map((p) => p.id)).size === told, 'none came twice');
  });
}
