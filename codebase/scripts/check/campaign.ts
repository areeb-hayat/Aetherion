/**
 * Whole campaigns played by a script (docs/SPEC_SHIP.md 10): an ordinary player with one plan, from the first turn to the last. It answers what is asked, studies,
 * builds what pays and works on its great works. The marks for winning are set from what it measures.
 * CAMP=IND:evening:wealth node --expose-gc scripts/check.mjs --only "campaign: played"      plans: war, idle, wealth, knowledge, friends, name
 */
import { TECHS } from '@/config/research';
import { GREAT_IDS, PROJECTS } from '@/config/projects';
import { VICTORIES, PACES, type PaceId } from '@/config/victories';
import { effectsOf } from '@/sim/buildingChannel';
import { growthFactor } from '@/sim/growth';
import { useBoosts } from '@/store/boosts';
import { unit } from '@/sim/people';
import { bindsToFight } from '@/config/diplomacy';
import { pairKey } from '@/sim/diplomacy';
import { useOrgStore } from '@/store/orgStore';
import { nationLedger } from '@/sim/nationLedger';
import { buildOptions, build, revenueOf, useBuildingStore } from '@/store/buildings';
import { choose, dilemmas } from '@/store/dilemmas';
import { useDiplomacyStore, playerActor } from '@/store/diplomacyStore';
import { useEconomyStore } from '@/store/economyStore';
import { usePrestige } from '@/store/prestige';
import { nextStage, offered, runsOf, stageOf, startProject, doneBy } from '@/store/projects';
import { startResearch, techTree, useResearchStore } from '@/store/research';
import { useSessionStore } from '@/store/sessionStore';
import { useSimStore } from '@/store/simStore';
import { useStories } from '@/store/stories';
import { useVictories, endAt } from '@/store/victories';
import { useWorldEvents } from '@/store/worldEvents';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import { coverFrontier, frontierWith, planOffensive } from '@/store/landWar';
import { launchAssault } from '@/store/assault';

type Run = (name: string, fn: () => void) => void;
type Plan = 'war' | 'idle' | 'wealth' | 'knowledge' | 'friends' | 'name';
const nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n;

export function campaignPlays(run: Run, ok: (v: boolean, says: string) => void, k: { freshCampaign: (id: string) => void; play: (years: number, onDay?: (day: number) => void) => unknown }): void {
  run('campaign: played', () => {
    const [id, pace, plan] = (process.env.CAMP ?? '').split(':') as [string, PaceId, Plan];
    if (!id) { ok(true, 'only with CAMP'); return; }
    k.freshCampaign(id); useSessionStore.setState((s) => ({ options: { ...s.options, pace } }));
    const turns = Number(process.env.CAMP_TURNS ?? PACES[pace].turns), money = () => useSimStore.getState().treasury, every = Math.max(1, Math.round(turns / 20)), seen: string[] = []; let built = 0, tries = 0, unis = 0; const noes = new Map<string, number>();
    const t0 = Date.now();
    const turnOf = (turn: number) => {
      const us = playerActor(); if (!us) return;
      if (plan !== 'idle') {
        for (const d of dilemmas(us)) choose(d.id, d.options[Math.floor(unit(`${d.id}:bot`) * d.options.length)].id);
        const tree = techTree(us), want = plan === 'knowledge' ? GREAT_IDS.map((g) => PROJECTS[g].tech!) : ['prefab', 'procurement'];
        if (!useResearchStore.getState().current[us]) { const next = tree.filter((t) => t.state === 'available').sort((a, b) => Number(want.includes(b.id)) - Number(want.includes(a.id)) || a.cost - b.cost)[0]; if (next) startResearch(next.id); }
        for (const r of runsOf(us)) if (r.waits !== undefined && money() > stageOf(us, r.what, 'safe').cost) nextStage(r.id, 'safe');
        if (plan === 'knowledge') for (const p of provincesOf(us).slice(0, 40)) { if ((unis ?? 0) >= 10) break; const o = buildOptions(p).find((x) => x.code === 'CIV-02'); if (o?.ok && o.cost < money() * 0.3 && build('CIV-02', p).ok) unis++; }
        const free = offered(us).filter((o) => !o.why && stageOf(us, o.what, 'safe').cost < money() * 0.5), great = (x: string) => Number(GREAT_IDS.includes(x as 'space'));
        const pick = free.sort((a, b) => (plan === 'knowledge' ? great(b.what) - great(a.what) : great(a.what) - great(b.what)) || (PROJECTS[b.what].growth?.[0] ?? 0) - (PROJECTS[a.what].growth?.[0] ?? 0))[0];
        if (pick && (plan !== 'knowledge' || great(pick.what) || runsOf(us).length < 1 || GREAT_IDS.every((g) => doneBy(us)[g] !== undefined))) startProject(pick.what, 'safe');
        // the best of what ten places offer, while there is money
        const own = [...provincesOf(us)].sort((a, b) => (useWorldStore.getState().provinces.get(b)?.data.population ?? 0) - (useWorldStore.getState().provinces.get(a)?.data.population ?? 0)), revenue = useEconomyStore.getState().ledger?.revenue.total ?? 0;
        const going = Object.values(useBuildingStore.getState().sites).flat().filter((s) => s.nation === us && s.doneAt > useSimStore.getState().gameHours).length;
        if (going < 4 && money() > revenue * (plan === 'friends' ? 0.08 : 0.01)) {
          const look = Array.from({ length: Math.min(6, own.length) }, (_, i) => own[(turn * 6 + i) % Math.min(own.length, 60)]);
          const best = look.flatMap((p) => buildOptions(p).filter((o) => o.ok && o.cost < money() * 0.4).map((o) => { const g = revenueOf(o.code, p, us); return { p, o, v: g.gdp / o.cost }; })).sort((a, b) => b.v - a.v)[0];
          tries++; if (best && best.v > 0.03 && build(best.o.code, best.p).ok) built++;
        }
        if ((plan === 'friends' || plan === 'name') && (plan === 'friends' || turn % 2 === 0)) {
          const D = useDiplomacyStore.getState(), sworn = (n: string) => bindsToFight(D.treaties[pairKey(us, n)] ?? []), smaller = (n: string) => (nationLedger(n)?.gdp ?? 1e15) < (nationLedger(us)?.gdp ?? 0), them = [...useWorldStore.getState().nations.keys()].filter((n) => n !== us && !sworn(n) && smaller(n) && D.opinionOf(n, us) > 5).sort((a, b) => D.opinionOf(b, us) - D.opinionOf(a, us)).slice(0, 8);
          for (const n of them) { const r = D.act(plan === 'friends' ? 'defence_pact' : 'trade_agreement', n); if (r.ok) { noes.set('SIGNED', (noes.get('SIGNED') ?? 0) + 1); break; } const w = (r as { reason?: string }).reason ?? '?'; noes.set(w, (noes.get(w) ?? 0) + 1); }
          if (plan === 'friends' && turn % 26 === 4) { const O = useOrgStore.getState(), all = [...useWorldStore.getState().nations.keys()].filter((n) => n !== us && smaller(n) && !sworn(n) && !O.custom.some((c) => c.founder === us && c.members.includes(n)) && D.opinionOf(n, us) >= 10), r = O.found(`Friends ${turn}`, 'POLITICAL', 'MAJORITY', [], all); noes.set('in clubs', (noes.get('in clubs') ?? 0) + r.accepted.length); }
          const inClub = new Set(useOrgStore.getState().custom.filter((c) => c.founder === us).flatMap((c) => c.members));
          const cool = [...useWorldStore.getState().nations.keys()].filter((n) => n !== us && !sworn(n) && smaller(n) && !(inClub.has(n) && D.opinionOf(n, us) > 35)).sort((a, b) => D.opinionOf(b, us) - D.opinionOf(a, us)).slice(0, 12); { let k = 0; for (const act of ['improve', 'exchange', 'gift', 'summit', 'envoy', 'trade_agreement', 'non_aggression']) for (const n of cool) if (k < (plan === 'friends' ? 6 : 3) && D.act(act, n).ok) { k++; noes.set(act, (noes.get(act) ?? 0) + 1); break; } }
        }
      }
      // the conqueror: one neighbour after the other, the weakest first, with everything that stands idle
      if (plan === 'war' && turn > 4) {
        const D = useDiplomacyStore.getState(), foes = Object.keys(D.wars).filter((x) => x.split('|').includes(us)).map((x) => x.split('|').find((n) => n !== us)!);
        if (!foes.length && turn % 4 === 0) { const next = [...useWorldStore.getState().nations.keys()].filter((n) => n !== us && !bindsToFight(D.treaties[pairKey(us, n)] ?? []) && (nationLedger(n)?.gdp ?? 1e15) < (nationLedger(us)?.gdp ?? 0) * 0.7 && provincesOf(n).length >= 10 && frontierWith(n, us).length > 0).sort((a, b) => (nationLedger(a)?.gdp ?? 0) - (nationLedger(b)?.gdp ?? 0)); for (const n of next.slice(0, 6)) { const r = D.act('attack', n); noes.set(r.ok ? 'WAR' : `war: ${(r as { reason?: string }).reason}`, (noes.get(r.ok ? 'WAR' : `war: ${(r as { reason?: string }).reason}`) ?? 0) + 1); if (r.ok) { console.log(`t${turn} war on ${nm(n)}`); break; } } }
        for (const f of foes) { coverFrontier(us, f, true); const plans = planOffensive(us, f); for (const t of plans) { const r = launchAssault(t.units, t.target); const w = r.ok ? 'assault' : `no assault: ${r.reason}`; noes.set(w, (noes.get(w) ?? 0) + 1); } if (!plans.length) noes.set('nothing to attack', (noes.get('nothing to attack') ?? 0) + 1); }
      }
      if (turn % every === 0) {
        const V = useVictories.getState(), l = useEconomyStore.getState().ledger;
        console.log(`t${turn} out ${((l?.gdp ?? 0) / 1e12).toFixed(2)}tn cash ${(money() / 1e9).toFixed(0)}bn built ${built} works ${Object.keys(doneBy(us)).length} name ${Math.round(usePrestige.getState().points ?? 0)} ${raw()} known ${TECHS.length && (useResearchStore.getState().done[us] ?? []).length} ${useWorldEvents.getState().past.map((e) => e.id).join(',')}`);
        if (V.won && !seen.length) seen.push(`${nm(V.won.nation)} ${VICTORIES[V.won.victory].won} in turn ${Math.round(V.won.at / 168)}`);
      }
    };
    const F = () => useVictories.getState().facts, best = (f: 'gdp' | 'taken' | 'votes' | 'fame' | 'great') => { const us = playerActor(), [n, x] = Object.entries(F()).filter(([k]) => k !== us).sort((a, b) => b[1][f] - a[1][f])[0]; return { n, v: x[f], us: us ? F()[us]?.[f] ?? 0 : 0 }; };
    const raw = () => { const g = best('gdp'), top = useVictories.getState().start?.top ?? 1, t = best('taken'), v = best('votes'), m = best('fame'), k = best('great'); return `| rich ${g.n} x${(g.v / top).toFixed(2)} us x${(g.us / top).toFixed(2)} | taken ${t.n} ${(t.v * 100).toFixed(1)}% us ${(t.us * 100).toFixed(1)} | votes ${v.n} ${(v.v * 100).toFixed(1)}% us ${(v.us * 100).toFixed(1)} | name ${m.n} ${Math.round(m.v)} | great ${k.n} ${Math.round(k.v * 100)} us ${Math.round(k.us * 100)} |`; };
    let over = 0;
    k.play((turns * 7) / 360, (day) => { if (day % 7 === 1) turnOf(Math.floor(day / 7)); const w = useVictories.getState().won; if (w && !over) { over = day; useVictories.setState({ on: true }); console.log(`WON ${id} ${pace} ${plan}: ${nm(w.nation)}, ${VICTORIES[w.victory].won}, turn ${Math.round(w.at / 168)} of ${turns}`); } });
    const V = useVictories.getState();
    console.log(`END ${id} ${pace} ${plan}: ${V.won ? `${nm(V.won.nation)} ${V.won.victory} turn ${Math.round(V.won.at / 168)}` : `nobody by turn ${turns} (end ${endAt() / 168})`}; races won ${V.past.filter((p) => p.end === 'won').length} of ${V.past.length}; stories ${useStories.getState().past.map((p) => p.end[0]).join('')}; events ${useWorldEvents.getState().past.map((e) => `${e.id}@${Math.round(e.from / 168)}`).join(' ')}; ${Math.round((Date.now() - t0) / 1000)} s, ${tries} looks`);
    { const us = playerActor(), sum = new Map<string, [number, number]>(); for (const b of useBoosts.getState().list) if (b.nation === us) { const e = sum.get(b.label) ?? [0, 0]; e[0]++; e[1] += b.perYear * b.years; sum.set(b.label, e); }
      const all = [...sum].sort((a, b) => Math.abs(b[1][1]) - Math.abs(a[1][1])); console.log(`BOOSTS ${(all.reduce((t, x) => t + x[1][1], 0) * 100).toFixed(0)}% in all: ${all.slice(0, 25).map(([l, [n, x]]) => `${l} ${n}x ${(x * 100).toFixed(1)}%`).join(', ')}`); console.log('EFFECTS', JSON.stringify(effectsOf(us!)), 'trend', growthFactor(id, turns * 7 / 365.25).toFixed(2)); }
    if (noes.size) { const D = useDiplomacyStore.getState(), us = playerActor()!, all = [...useWorldStore.getState().nations.keys()].filter((n) => n !== us), at = (x: number) => all.filter((n) => D.opinionOf(n, us) >= x).length; console.log(`LIKED by ${at(10)} from 10, ${at(20)} from 20, ${at(25)} from 25, ${at(45)} from 45; sworn ${all.filter((n) => bindsToFight(D.treaties[pairKey(us, n)] ?? [])).length}`); } if (noes.size) console.log('PACTS', JSON.stringify([...noes].sort((a, b) => b[1] - a[1]).slice(0, 8)));
    ok(true, 'played');
  });
}
