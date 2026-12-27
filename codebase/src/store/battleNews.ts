/** The report of a fight our units were in, made up when it is over (S10): what store/landWar kept day by day (Battle.tale), told by sim/battleReport, kept in the
 *  chronicle and put on the battle card. */
import { battleReport, seaReport, wonAtSea, type Side } from '@/sim/battleReport';
import { useBlockades } from '@/store/blockades';
import type { Battle } from '@/store/landBattles';
import { recordBattle, type TimelineEntry } from '@/store/timeline';
import { developmentsAt, useBuildingStore } from '@/store/buildings';
import { useNotificationStore } from '@/store/notificationStore';
import { useWorldStore } from '@/store/worldStore';
import { useUnitStore } from '@/store/unitStore';
import { crimeWords } from '@/store/warfare';
import { TIMELINE } from '@/config/timeline';
import { straitAt } from '@/config/straits';
import { gameDate } from '@/lib/format';
import type { ReportSection } from '@/types';

/** Which side of the fight we were on, or null if we had no part in it. */
export const ourSide = (b: Battle, me: string | null): Side | null =>
  !me || !b.tale ? null : b.attacker === me ? 'a' : b.defender === me ? 'd' : Object.values(b.tale.units).find((u) => u.nation === me)?.side ?? null;

/** Soldiers each side lost, by the units' own count. */
export const menLost = (b: Battle, s: Side): number => Math.round(Object.values(b.tale!.units).reduce((n, u) => n + (u.side === s ? u.lost : 0), 0) * TIMELINE.menPerBrigade);

export function reportOf(b: Battle, pid: number, us: Side, x: { won: boolean; days: number; civilians: number; leaders: Record<Side, string | undefined>; after: string }): ReportSection[] {
  const world = useWorldStore.getState(), hurt = useBuildingStore.getState().hurt;
  return battleReport(b.tale!, {
    ...x, us, since: b.since, men: TIMELINE.menPerBrigade, place: world.provinces.get(pid)?.name ?? 'the front', them: world.nations.get(us === 'a' ? b.defender : b.attacker)?.name ?? 'the enemy',
    crimes: crimeWords(us === 'a' ? b.attacker : b.defender, us === 'a' ? b.defender : b.attacker),
    works: developmentsAt(pid).filter((v) => (hurt[v.id]?.since ?? -1) >= b.since).map((v) => v.kind),
  });
}

/** Battles at sea of ours that are over, told and put away (`over`: the keys "place|one side|the other" that are fought no more). */
export function closeSeaBattles(over: readonly string[], me: string | null, since: Record<string, number>, at: number): void {
  const tales = { ...useBlockades.getState().tales }, world = useWorldStore.getState();
  for (const key of over) {
    const t = tales[key], [cell, a, d] = key.split('|');
    if (!t) continue;
    delete tales[key];
    // sunk or driven off by a strike and not by the battle itself: it is not there any more all the same
    const now = new Map(useUnitStore.getState().units.map((u) => [u.id, u]));
    for (const [id, u] of Object.entries(t.units)) { const x = now.get(id); if (!x) u.gone = true; else if (x.location !== Number(cell)) u.fled = true; }
    const best = wonAtSea(t), us: Side = a === me ? 'a' : 'd';
    if (!best) continue; // they passed each other in the dark
    const won = best === us, pid = Number(cell), days = Math.max(1, t.days), of = (s: Side) => Object.values(t.units).filter((u) => u.side === s).length, place = straitAt(pid)?.name ?? world.provinces.get(pid)?.name ?? 'the open sea';
    const report = seaReport(t, { us, won, place, them: world.nations.get(us === 'a' ? d : a)?.name ?? 'the enemy', since: since[key] ?? at - days * 24, days });
    const entry = recordBattle({ at, pid, attacker: a, defender: d, attackers: of('a'), defenders: of('d'), commanders: {}, days, casualties: { attackerMilitary: 0, defenderMilitary: 0, civilian: 0 }, sea: true,
      resolution: `${world.nations.get(best === 'a' ? a : d)?.name ?? 'One side'} had the better of it at sea`, districtChanged: false, report });
    tellBattle(entry, pid, `${won ? 'Victory' : 'Defeat'} at ${place}`, !won, report, at);
  }
  useBlockades.setState({ tales });
}

/** Put the report before the player. */
export function tellBattle(entry: TimelineEntry, pid: number, headline: string, grave: boolean, report: ReportSection[], at: number): void {
  useNotificationStore.getState().push({
    id: `battle:${entry.id}`, gameDate: gameDate(at), category: 'MILITARY', kind: 'battle', severity: grave ? 'CRITICAL' : 'HIGH', headline, pid, report,
    detail: report.map((s) => `${s.title}: ${s.lines.join(' ')}`).join('\n'),
  });
}
