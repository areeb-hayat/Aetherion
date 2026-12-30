/** Slice 13i (docs/SPEC_DOMINATION.md 14E): every alert leads to its place. Registered from run.ts. */
import { gather } from '@/features/map/PingLayer';
import { noticeChoices } from '@/features/notifications/noticeChoices';
import { homeless } from '@/sim/homeless';
import { unitName } from '@/sim/units';
import { allZones, zoneName } from '@/sim/zones';
import { begin } from '@/store/disasters';
import { needs } from '@/store/needs';
import { useNotificationStore, WORLD_DESK, type Mark } from '@/store/notificationStore';
import { locate } from '@/store/nav';
import { useAsks } from '@/store/peoplesTurn';
import { piecesOf, placeOf } from '@/store/pings';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { provincesOf, useWorldStore } from '@/store/worldStore';
import type { GameEvent } from '@/types';

export function alertChecks({ run, ok, freshCampaign, play }: { run: (n: string, f: () => void) => void; ok: (c: boolean, m: string) => void; freshCampaign: (n: string) => void; play: (years: number) => void }) {
  const W = () => useWorldStore.getState().provinces, N = () => useNotificationStore.getState(), only = (n: string) => provincesOf(n).map((p) => W().get(p)!).filter((p) => !p.isSea && p.name.length > 5 && placeOf(`Trouble in ${p.name}`) === p.id);
  const say = (headline: string, detail = '', o: Partial<GameEvent> = {}) => N().push({ id: crypto.randomUUID(), gameDate: '1 Jan 2026', category: 'DOMESTIC', severity: 'HIGH', headline, detail, about: ['IND'], ...o });
  run('alerts: 1. a report finds its place by the province, the town or the unit it names, in its headline or its text; a word that only looks like a town is none', () => {
    freshCampaign('IND'); const l = only('IND'), p = l[3]; ok(l.length > 200, `${l.length} provinces known by name`); ok(placeOf('The bridge is down', `Nobody can cross at ${p.name}.`) === p.id, 'from the text'); ok(placeOf(`${p.name}'s people are hungry`) === p.id, 'also with an s behind it');
    const names = new Map<string, number>(); for (const z of allZones()) { const n = zoneName(z); if (n) names.set(n, (names.get(n) ?? 0) + 1); } const town = [...allZones()].find((z) => { const n = zoneName(z); return W().get(z.p)?.nationId === 'IND' && n && n.length > 6 && names.get(n) === 1 && ![...W().values()].some((q) => q.name === n); }); ok(!!town && placeOf(`Fire in ${zoneName(town)}`) === town.p, `the town of ${town && zoneName(town)}`);
    const u = useUnitStore.getState().units.find((x) => x.nation === 'IND' && x.strength > 0 && placeOf(unitName(x)) === x.location)!; ok(!!u, `${u && unitName(u)} leads to where it stands`); ok(placeOf('Most people are content') === undefined && placeOf('The budget is agreed') === undefined, 'plain words lead nowhere');
    const t = `Rain in ${p.name}, and in ${l[9].name}. No more.`, x = piecesOf(t); ok(x.map((y) => y.text).join('') === t && x.filter((y) => y.pid !== undefined).length === 2, 'and in a text every place can be clicked, not a letter lost');
  });
  run('alerts: 2. the place carries a sign until it is seen; one kind in one region is one sign, the gravest first', () => {
    freshCampaign('IND'); useNotificationStore.setState({ marks: [] }); const l = only('IND'); say(`Riot in ${l[0].name}`); say(`Riot in ${l[0].name}`); say(`Riot in ${l[1].name}`); say('A quiet word', '', { quiet: true, pid: l[2].id }); say(`A note from ${l[2].name}`, '', { severity: 'INFO' }); ok(N().marks.length === 2, `${N().marks.length} signs`); locate(l[0].id); ok(N().marks.length === 1 && N().marks[0].pid === l[1].id, 'what was looked at is gone'); for (let i = 0; i < 6; i++) N().age(); ok(!N().marks.length, 'and nothing stands for ever');
    const m = (id: string, pid: number, severity: Mark['severity'], kind: Mark['kind'] = 'home'): Mark => ({ id, pid, severity, kind, headline: id, left: 3 }), at = (pid: number) => (pid === 9 ? null : { x: pid * 20, y: 0 }), g = gather([m('a', 1, 'MEDIUM'), m('b', 2, 'CRITICAL'), m('c', 2, 'MEDIUM', 'war'), m('d', 30, 'HIGH'), m('e', 9, 'CRITICAL')], at); ok(g.length === 3 && g[0][0].id === 'b' && g[0].length === 2, g.map((x) => x.map((y) => y.id).join('')).join(' '));
  });
  run('alerts: 3. every alert about us that names a place has it, and a button that goes there; what waits stands on the map', () => {
    freshCampaign('IND'); play(0.35); const log = N().log.filter((e) => e.category !== 'GLOBAL' && !e.headline.startsWith('World desk') && e.detail !== WORLD_DESK), lost = log.filter((e) => e.pid === undefined && !e.report && piecesOf(`${e.headline}. ${e.detail ?? ''}`).some((x) => x.pid !== undefined)), dead = log.filter((e) => e.pid !== undefined && !e.report && !e.id.startsWith('decide:') && !noticeChoices(e).some((c) => c.label === 'Show on map')); ok(log.length > 10 && !lost.length && !dead.length, `${log.length} reports, ${log.filter((e) => e.pid !== undefined).length} with a place; ${lost.slice(0, 4).map((e) => `${e.headline} [${piecesOf(`${e.headline}. ${e.detail ?? ''}`).filter((x) => x.pid !== undefined).map((x) => x.text)}]`)} | ${dead.slice(0, 4).map((e) => `${e.headline} @${W().get(e.pid!)?.name}`)}`);
    const h = useSimStore.getState().gameHours, l = only('IND'), p = l[5].id; homeless.lost({ pid: p, n: 90_000, cause: 'dam' }); begin('quake', l[8].id, h, 0, false); useAsks.setState({ asks: { x: { nation: 'IND', c: 'KASHMIRI', pids: [l[12].id], since: h, stage: 'vote', at: h + 999 } } }); const n = needs(); ok(n.some((x) => x.pid === p && x.page?.kind === 'camps') && n.some((x) => x.page?.kind === 'disaster') && n.some((x) => /vote/.test(x.why)) && n.every((x) => W().get(x.pid)), n.map((x) => x.why).slice(0, 5).join(' / '));
  });
}
