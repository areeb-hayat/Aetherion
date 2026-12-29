/** Everything we are building, and what has been finished: developments,
 *  repairs, roads and rail, units forming. Read from the stores that run them. */
import { turnWord } from '@/lib/turnText';
import { Button, Meter } from '@/ui/kit';
import { useSimStore } from '@/store/simStore';
import { useBuildingStore } from '@/store/buildings';
import { brokenAll } from '@/store/damage';
import { useEconomyStore } from '@/store/economyStore';
import { useRoadStore } from '@/store/roadStore';
import { useUnitStore } from '@/store/unitStore';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { playerActor } from '@/store/diplomacyStore';
import { BUILDING_BY_CODE } from '@/config/buildings';
import { DEV_SLOTS } from '@/config/infrastructure';
import { LINKS } from '@/config/roads';
import { unitName } from '@/sim/units';
import { jobOf, pausedSays, turnsFor, useWorks as useTill } from '@/store/works';
import { mapControl } from '@/map/mapControl';
import { gameDate, money } from '@/lib/format';

export interface Work { key: string; name: string; pid: number; from?: number; to: number; cancel?: () => void }
const DAY = 24;

/** All of our works, finished ones included (`to` in the past). */
export function useOurWorks(): { now: number; going: Work[]; done: Work[] } {
  const now = useSimStore((s) => Math.floor(s.gameHours / DAY) * DAY);
  const sites = useBuildingStore((s) => s.sites);
  useBuildingStore((s) => s.hurt); useBuildingStore((s) => s.ground);
  const projects = useEconomyStore((s) => s.projects);
  const ramping = useEconomyStore((s) => s.ramping);
  const laying = useRoadStore((s) => s.projects);
  const links = useRoadStore((s) => s.links);
  useUnitStore((s) => s.rev);
  const me = playerActor();
  if (!me) return { now, going: [], done: [] };
  const name = (pid: number) => useWorldStore.getState().provinces.get(pid)?.name ?? '?';
  const all: Work[] = [];
  for (const list of Object.values(sites)) for (const s of list) if (s.nation === me && s.doneAt > s.since) all.push({ key: s.id, name: BUILDING_BY_CODE.get(s.code)?.name ?? s.code, pid: s.pid, from: s.since, to: s.doneAt });
  for (const b of brokenAll()) if (b.mending) all.push({ key: b.job, name: `Repair: ${b.name.toLowerCase()}`, pid: b.pid, to: now + b.mending.turns * 7 * DAY, from: now + (b.mending.turns - b.price.turns) * 7 * DAY });
  for (const p of projects) all.push({ key: `slot:${p.provinceId}:${p.slotId}`, name: DEV_SLOTS[p.slotId].name, pid: p.provinceId, from: p.startedAt, to: p.completesAt, cancel: () => useEconomyStore.getState().cancelProject(p.provinceId, p.slotId) });
  for (const r of ramping) all.push({ key: `ramp:${r.provinceId}:${r.slotId}:${r.completedAt}`, name: DEV_SLOTS[r.slotId].name, pid: r.provinceId, to: r.completedAt });
  for (const p of laying) if (p.nation === me) all.push({ key: `road:${p.key}`, name: `${LINKS[p.tier].label} to ${name(p.b)}`, pid: p.a, from: p.startedAt, to: p.completesAt });
  for (const [key, l] of Object.entries(links)) if (l.nation === me && l.since > 0) {
    const [a, b] = key.split('|').map(Number);
    all.push({ key: `link:${key}`, name: `${LINKS[l.tier].label} to ${name(b)}`, pid: a, to: l.since });
  }
  for (const u of useUnitStore.getState().units) if (u.nation === me && u.order?.kind === 'FORMING' && !u.order.rest) all.push({ key: u.id, name: unitName(u), pid: u.location, to: u.order.until });
  const hours = useSimStore.getState().gameHours;
  return {
    now,
    going: all.filter((w) => w.to > hours).sort((a, b) => a.to - b.to),
    done: all.filter((w) => w.to <= hours).sort((a, b) => b.to - a.to).slice(0, 30),
  };
}

function show(pid: number) {
  const c = useWorldStore.getState().provinces.get(pid)?.centroid;
  useUIStore.getState().select(pid);
  if (c) mapControl.focus(c[0], c[1]);
}

/** What it still asks a turn. */
const costs = (id: string): string => { const j = jobOf(id); return j && j.cost > 0 ? `, ${money(j.cost / turnsFor(j.days))} a turn` : ''; };
export function Construction({ done }: { done?: boolean }) {
  const works = useOurWorks(), waits = useTill((s) => s.waits);
  const rows = done ? works.done : works.going;
  const provinces = useWorldStore.getState().provinces;
  if (!rows.length) return <p className="text-th-row text-th-muted">{done ? 'Nothing finished yet.' : 'Nothing under way. To build, click one of our provinces, then Build.'}</p>;
  return (
    <>
      {rows.map((w) => (
        <div key={w.key} className="border-b border-th-hair py-1 last:border-b-0">
          <button className="block min-h-9 w-full text-left hover:bg-th-header" title="Show on the map" onClick={() => show(w.pid)}>
            <span className="block truncate text-th-row font-semibold">{w.name}</span>
            <span className="block text-th-label text-th-muted">
              {provinces.get(w.pid)?.name} · {done ? `finished ${gameDate(w.to)}` : `${turnWord((w.to - works.now) / DAY)} left${costs(w.key)}${waits[w.key] ? `, ${pausedSays(w.key)!.toLowerCase().replace(/\.$/, '')}` : ''}`}
            </span>
          </button>
          {!done && w.from !== undefined && <Meter value={Math.max(0, Math.min(1, (works.now - w.from) / Math.max(1, w.to - w.from)))} />}
          {w.cancel && !done && <Button onClick={w.cancel}>Cancel</Button>}
        </div>
      ))}
    </>
  );
}
