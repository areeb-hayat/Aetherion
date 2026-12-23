/** Captured ground, everywhere it matters: striped on the map in the holder's
 *  colour, said plainly on the province card, listed under Army. */
import { useEffect, useReducer } from 'react';
import { flushSync } from 'react-dom';
import { mapControl, onMapFrame } from '@/map/mapControl';
import { useUnitStore } from '@/store/unitStore';
import { useUIStore } from '@/store/uiStore';
import { useWorldStore } from '@/store/worldStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { playerActor } from '@/store/diplomacyStore';
import { Flag } from '@/ui/Flag';
import { Meter } from '@/ui/kit';
import { z } from '@/config/tokens';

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

const INK = '#231d18';

export function OccupationLayer() {
  const [, frame] = useReducer((n: number) => n + 1, 0);
  useUnitStore((s) => s.rev);
  usePoliticsStore((s) => s.breakaways);
  useEffect(() => {
    const id = setInterval(frame, 250);
    const off = onMapFrame(() => flushSync(frame));
    return () => { clearInterval(id); off(); };
  }, []);
  const ground = heldGround();
  if (!ground.length) return null;
  const { provinces, nations } = useWorldStore.getState();
  const p = { x: 0, y: 0 };
  const shapes = ground.flatMap((g) => {
    const c = provinces.get(g.pid)?.centroid;
    if (!c || !mapControl.project(c[0], c[1], p) || p.x < -80 || p.y < -80 || p.x > window.innerWidth + 80 || p.y > window.innerHeight + 80) return [];
    const at = { x: p.x, y: p.y };
    const d = mapControl.outline(g.pid).map((loop) => {
      const pts = loop.filter(([x, y]) => mapControl.project(x, y, p)).map(([x, y]) => (mapControl.project(x, y, p), `${p.x.toFixed(1)} ${p.y.toFixed(1)}`));
      return pts.length > 2 ? `M${pts.join('L')}Z` : '';
    }).join('');
    return d ? [{ ...g, d, at, colour: nations.get(g.by)?.color ?? '#b23b2e' }] : [];
  });
  const tags: { key: string; x: number; y: number; n: number; taking: number | null; colour: string; word: string }[] = [];
  for (const s of shapes) {
    const x = s.at.x, y = s.at.y + 26;
    const near = tags.find((t) => Math.abs(t.x - x) < 96 && Math.abs(t.y - y) < 40 && (t.word === 'REBELS') === (s.by === REBELS));
    if (near) near.n++;
    else tags.push({ key: `${s.pid}-${s.taking === null ? 'held' : 'taking'}`, x, y, n: 1, taking: s.taking, colour: s.colour, word: s.by === REBELS ? 'REBELS' : 'HELD' });
  }
  return (
    <>
    <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: z.globe }} aria-hidden>
      <defs>
        {[...new Set(shapes.map((s) => s.colour))].map((c) => (
          <pattern key={c} id={`held-${c.slice(1)}`} width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="12" fill={c} />
            <rect x="6" width="1.5" height="12" fill={INK} opacity="0.55" />
          </pattern>
        ))}
      </defs>
      {shapes.map((s) => (
        <g key={`${s.pid}-${s.taking === null ? 'held' : 'taking'}`}>
          <path d={s.d} fill={`url(#held-${s.colour.slice(1)})`} fillOpacity={s.taking === null ? 0.55 : 0.15 + 0.4 * s.taking} />
          <path d={s.d} fill="none" stroke={INK} strokeWidth={4.5} strokeDasharray={s.taking === null ? undefined : '10 6'} />
          <path d={s.d} fill="none" stroke={s.colour} strokeWidth={2.2} strokeDasharray={s.taking === null ? undefined : '10 6'} />
        </g>
      ))}
    </svg>
    {/* the words sit above the drawings, so a building never hides them; tags that would pile on each other become one ("4 HELD") */}
    <svg className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: z.mapLabels }} aria-hidden>
      {tags.map((t) => (
          <g key={t.key} transform={`translate(${t.x.toFixed(0)} ${t.y.toFixed(0)})`}>
            <rect x={-34} y={-10} width={68} height={20} fill="#fff6dc" stroke={INK} strokeWidth={1.8} />
            <rect x={-34} y={-10} width={9} height={20} fill={t.colour} stroke={INK} strokeWidth={1.8} />
            <text x={5} y={4} textAnchor="middle" fontSize={10} fontWeight={700} fill={INK}>{t.n > 1 ? `${t.n} ${t.word}` : t.taking === null ? t.word : `${Math.round(t.taking * 100)}%`}</text>
          </g>
      ))}
    </svg>
    </>
  );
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
          <div key={g.taking === null ? 'held' : 'taking'} className={`border-th border-th-ink p-1.5 text-th-label ${bad ? 'bg-th-chip-war-bg text-th-chip-war-text' : 'bg-th-header text-th-ink'}`}>
            {g.taking === null ? (
              <>
                <p className="text-th-row font-bold">{g.by === me ? 'Captured by us' : 'Occupied'}</p>
                <p>Held by <Nation id={g.by} />. By law it is <Nation id={g.owner} />.</p>
              </>
            ) : (
              <>
                <p className="text-th-row font-bold">{g.by === me ? 'We are taking it' : 'Being taken'}</p>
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
    ['Lost to them', all.filter((g) => g.owner === me && g.taking === null)],
    ['Under attack', all.filter((g) => g.owner === me && g.taking !== null)],
    ['We are taking', all.filter((g) => g.by === me && g.taking !== null)],
    ['We hold', all.filter((g) => g.by === me && g.taking === null)],
  ] as const;
  return (
    <>
      {groups.filter(([, list]) => list.length).map(([title, list]) => (
        <div key={title} className="mb-1">
          <p className="text-th-label font-semibold">{title} ({list.length})</p>
          {list.map((g) => (
            <button key={g.pid} className="flex min-h-9 w-full items-center gap-2 border-b border-th-hair text-left text-th-row hover:bg-th-header" onClick={() => onOpen(g.pid)}>
              <span className="min-w-0 flex-1 truncate">{provinces.get(g.pid)?.name}</span>
              <span className="text-th-label text-th-muted">{g.taking === null ? nationName(g.owner === me ? g.by : g.owner) : `${Math.round(g.taking * 100)}%`}</span>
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
