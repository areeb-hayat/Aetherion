/** Captured ground, everywhere it matters: said plainly on the province card, listed under Army (the map stripes it in both colours). */
import { useOccupation } from '@/store/occupation';
import { Painted } from '@/ui/icons/Painted';
import { Country } from '@/ui/Country';
import { mapControl } from '@/map/mapControl';
import { useUnitStore } from '@/store/unitStore';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { playerActor } from '@/store/diplomacyStore';
import { Flag } from '@/ui/Flag';
import { Meter } from '@/ui/kit';

/** Not a country: the name the map gives to rebels. */
const REBELS = 'rebels';
interface Held { pid: number; owner: string; by: string; taking: number | null }

/** Provinces held by someone else, and those being taken now (`taking` 0..1). */
function heldGround(): Held[] {
  const { control, contest } = useUnitStore.getState();
  const provinces = useWorldStore.getState().provinces;
  const out: Held[] = [];
  for (const [id, by] of Object.entries(control)) {
    const owner = provinces.get(Number(id))?.nationId;
    if (owner && owner !== by) out.push({ pid: Number(id), owner, by, taking: null });
  }
  // our own provinces that rebels hold: gone from us until we win them back
  const me = playerActor();
  for (const id of Object.keys(usePoliticsStore.getState().breakaways)) if (provinces.get(Number(id))?.nationId === me && control[Number(id)] === undefined) out.push({ pid: Number(id), owner: me!, by: REBELS, taking: null });
  for (const [id, c] of Object.entries(contest)) {
    const owner = provinces.get(Number(id))?.nationId;
    if (owner && c.p > 0) out.push({ pid: Number(id), owner, by: c.by, taking: c.p });
  }
  return out;
}

const nationName = (id: string) => (id === REBELS ? 'Rebels' : undefined) ?? useWorldStore.getState().nations.get(id)?.name ?? id;
const Nation = ({ id }: { id: string }) => (
  <span className="inline-flex items-center gap-1 font-semibold">
    <Flag iso2={useWorldStore.getState().nations.get(id)?.flag ?? null} className="h-3" />
    {nationName(id)}
  </span>
);

/** Top of the province card: whose it is by law, who holds it, who is taking it. */
export function TerritoryBanner({ pid }: { pid: number }) {
  useUnitStore((s) => s.control);
  useUnitStore((s) => s.contest);
  const mine = heldGround().filter((g) => g.pid === pid && g.by !== REBELS); // (the province card has its own words for rebels)
  if (!mine.length) return null;
  const me = playerActor();
  return (
    <div role="status" className="mb-1 space-y-1">
      {mine.map((g) => {
        const bad = g.owner === me || (g.by !== me && g.taking !== null);
        return (
          <div key={g.taking === null ? 'held' : 'taking'} className={`rounded-th border border-th-hair p-2 text-th-label ${bad ? 'bg-th-chip-war-bg text-th-chip-war-text' : 'bg-th-header text-th-ink'}`}>
            {g.taking === null ? (
              <>
                <p className="text-th-row font-semibold">{g.by === me ? 'Captured by us' : 'Occupied'}</p>
                <p>Held by <Nation id={g.by} />. By law it is <Nation id={g.owner} />.</p>
              </>
            ) : (
              <>
                <p className="text-th-row font-semibold">{g.by === me ? 'We are taking it' : 'Being taken'}</p>
                <p><Nation id={g.by} />, {Math.round(g.taking * 100)}% of the way</p>
                <Meter value={g.taking} />
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Under Army: our ground lost and theirs taken, one click from each. */
export function TerritoryList({ onOpen }: { onOpen: (pid: number) => void }) {
  useUnitStore((s) => s.control);
  useUnitStore((s) => s.contest);
  const me = playerActor();
  const provinces = useWorldStore.getState().provinces;
  const all = heldGround().filter((g) => g.owner === me || g.by === me);
  if (!all.length) return <p className="text-th-row text-th-muted">No ground of ours is lost, and we hold none of anyone's.</p>;
  const groups = [
    ['Out of our hands', all.filter((g) => g.owner === me && g.taking === null)],
    ['Under attack', all.filter((g) => g.owner === me && g.taking !== null)],
    ['We are taking', all.filter((g) => g.by === me && g.taking !== null)],
    // what we govern is listed above with its anger (OccupiedLand); only the rest is named here
    ['We hold', all.filter((g) => g.by === me && g.taking === null && !useOccupation.getState().land[g.pid])],
  ] as const;
  return (
    <>
      {groups.filter(([, list]) => list.length).map(([title, list]) => (
        <div key={title} className="mb-1">
          <p className="text-th-label font-semibold">{title} ({list.length})</p>
          {list.map((g) => (
            <button key={g.pid} className="flex min-h-9 w-full items-center gap-2 border-b border-th-hair text-left text-th-row hover:bg-th-header" onClick={() => onOpen(g.pid)}>
              {(g.owner === me ? g.by : g.owner) === REBELS && <Painted name="revolt" size={20} />}
              <span className="min-w-0 flex-1 truncate">{(g.owner === me ? g.by : g.owner) === REBELS ? provinces.get(g.pid)?.name : <Country id={g.owner === me ? g.by : g.owner}>{provinces.get(g.pid)?.name}</Country>}</span>
              {g.taking === null ? <span className="text-th-label text-th-muted">{nationName(g.owner === me ? g.by : g.owner)}</span> : <span className="w-32 shrink-0"><Meter value={g.taking} tone={g.owner === me ? 'war' : 'good'} /></span>}
            </button>
          ))}
        </div>
      ))}
    </>
  );
}

/** Select it and go there. */
export function goTo(pid: number) {
  const c = useWorldStore.getState().provinces.get(pid)?.centroid;
  useUIStore.setState({ topic: null, thing: null });
  useUIStore.getState().select(pid);
  if (c) mapControl.focus(c[0], c[1]);
}
