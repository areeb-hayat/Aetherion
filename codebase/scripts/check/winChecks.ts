/** Winning by domination (docs/SPEC_DOMINATION.md 15), and the national projects. */
import { PROJECT, PROJECTS } from '@/config/projects';
import { GAME } from '@/config/victories';
import { useBoosts } from '@/store/boosts';
import { useBuildingStore } from '@/store/buildings';
import { useEconomyStore } from '@/store/economyStore';
import { useNotificationStore } from '@/store/notificationStore';
import { playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { makeVassal, useStatecraft } from '@/store/statecraft';
import { useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import * as P from '@/store/projects';
import * as V from '@/store/victories';

type Run = (name: string, fn: () => void) => void;
type Ok = (cond: boolean, msg: string) => void;
const nm = (n: string) => useWorldStore.getState().nations.get(n)?.name ?? n;

export function winChecks(run: Run, ok: Ok, k: { freshCampaign: (id: string) => void; play: (years: number, onDay?: (day: number) => void) => unknown }): void {
  const WEEK = 168, hours = () => useSimStore.getState().gameHours, set = (h: number) => useSimStore.setState({ gameHours: h });
  const S = () => V.useVictories.getState(), rich = () => useSimStore.setState({ treasury: 5e13 });
  const week = (n = 1, each?: () => void) => { for (let i = 0; i < n && !(S().won && !S().on); i++) { set((Math.floor(hours() / WEEK) + 1) * WEEK); useEconomyStore.getState().recompute(); each?.(); P.projectsWeek(hours()); V.victoriesWeek(hours()); } };
  const begin = (id: string) => { k.freshCampaign(id); set(0); week(1); return playerActor()!; };
  const TEXT = /[A-Z]{2,}_[A-Z]+|\b[a-z]+[A-Z][a-z]+\b|undefined|NaN|Infinity|\[object/;
  /** Countries by people, the largest first, without ours. */
  const large = (me: string) => { const m = new Map<string, number>(); for (const p of useWorldStore.getState().provinces.values()) if (!p.isSea && p.nationId) m.set(p.nationId, (m.get(p.nationId) ?? 0) + p.data.population); return [...m].filter(([n]) => n !== me).sort((a, b) => b[1] - a[1]).map(([n]) => n); };

  run('win: 1. half of the land and half of the people, and not a province sooner', () => {
    const me = begin('IND'), w = useWorldStore.getState(); week(2); ok(!S().won && V.progressOf(me) < 0.2, `nobody has won on the third turn: ${V.standsOf(me)}`);
    let taken = 0; for (const n of large(me)) { if (S().won) break; w.transfer(provincesOf(n), me); taken++; week(1); const f = S().facts[me]; ok(!!S().won === (f.land >= GAME.land && f.people >= GAME.people), `${taken} countries: ${V.standsOf(me)}, ${S().won ? 'won' : 'not yet'}`); }
    ok(S().won?.nation === me && taken > 3, `won with ${taken} of the largest countries`);
    const then = V.ownersThen(); ok(provincesOf('IND').some((p) => then.get(p) !== me), 'the ending still knows who owned them on the first day');
    const at = S().week; V.playOn(); week(3); ok(S().week > at && !!S().won, 'and the game goes on when we choose to play on');
  });
  run('win: 2. vassals count in full, land that is only occupied counts half', () => {
    const me = begin('IND'), base = V.holdings().get(me)!, other = 'BRA', theirs = V.holdings().get(other)!;
    const pacts = useStatecraft.getState().pacts; makeVassal(other, me); const lorded = V.holdings(); ok(Math.abs(lorded.get(me)!.land - base.land - theirs.land) < 1e-9 && !lorded.has(other), `with Brazil as a vassal ${V.share(lorded.get(me)!.land)} of the land is ours`);
    useStatecraft.setState({ pacts });
    useUnitStore.setState((s) => ({ control: { ...s.control, ...Object.fromEntries(provincesOf(other).map((p) => [p, me])) } })); const held = V.holdings(); ok(Math.abs(held.get(me)!.land - base.land - theirs.land / 2) < 1e-9 && Math.abs(held.get(other)!.land - theirs.land / 2) < 1e-9, 'occupied, it counts half for us and half for them');
  });
  run('win: 3. somebody else can win, and we hear of it on the way', () => {
    const me = begin('EST'), w = useWorldStore.getState(); useNotificationStore.setState({ log: [], toasts: [] }); let told = 0;
    for (const n of large('CHN')) { if (S().won) break; if (n === me) continue; w.transfer(provincesOf(n), 'CHN'); week(1); told = useNotificationStore.getState().log.filter((e) => /way to rule/.test(e.headline)).length; }
    ok(S().won?.nation === 'CHN' && told >= 2, `China wins, and we were told ${told} times before`); ok(useNotificationStore.getState().log.every((e) => !TEXT.test(`${e.headline} ${e.detail}`)), 'in plain words');
    const t = V.table(); ok(t[0].nation === 'CHN' && t.some((x) => x.us) && t.length === 5, t.map((x) => `${nm(x.nation)} ${V.share(x.land)}`).join(', '));
  });
  run('win: 4. we are measured against four countries that fit us', () => {
    for (const id of ['IND', 'EST', 'BRA', 'CHN', 'NGA']) { begin(id); const r = S().rivals; ok(r.length === GAME.rivals && new Set(r).size === r.length && !r.includes(id), `${nm(id)}: ${r.map(nm).join(', ')}`); }
  });
  run('win: 5. national projects: where the land allows, on the map, and worth it', () => {
    const me = begin('IND'); rich(); const all = P.offered(me); ok(all.length === 17, `India is offered all ${all.length}`); begin('CHE'); ok(!P.offered('CHE').some((o) => o.what === 'port' || o.what === 'sun'), 'Switzerland is offered no great port and no field of mirrors'); begin('IND'); rich();
    const id = 'learning', count = () => Object.values(useBuildingStore.getState().sites).flat().filter((x) => x.nation === me && x.code === 'CIV-02' && !x.seed).length, had = count();
    ok(P.startProject(id, 'safe').ok, 'begun'); week(90, () => { rich(); for (const r of P.runsOf(me)) if (r.waits !== undefined) P.nextStage(r.id, 'safe'); });
    ok(P.doneBy(me)[id] !== undefined && count() - had === 3, `finished, and ${count() - had} universities stand`); ok(useBoosts.getState().list.some((b) => b.nation === me && b.label === PROJECTS[id].label), 'growth follows');
    begin('IND'); rich(); P.startProject('homes', 'safe'); week(13 + PROJECT.waits + 3, rich); ok(P.runsOf(me)[0]?.stage === 1 && P.runsOf(me)[0]?.waits === undefined, 'left without a word, it goes on by itself');
    const t = useSimStore.getState().treasury; P.dropProject(P.runsOf(me)[0].id); ok(useSimStore.getState().treasury > t && !P.runsOf(me).length, 'given up, a part of the money comes back');
    for (const d of Object.values(PROJECTS)) ok(d.stages.length >= 4 && d.stages.length <= 6 && !TEXT.test([d.label, d.says, ...d.stages].join(' ')), `${d.label}: ${d.stages.length} stages`);
  });
}
