import { DAM } from '@/config/dams';
import { zoneProvince } from '@/config/zones';
import { turnsText } from '@/lib/turnText';
import { damAtWall, damOfBasin, mudUntil } from '@/sim/dams';
import { damName, damNow, damWords, floodIf } from '@/store/dams';
import { useDams } from '@/store/damState';
import { openPage } from '@/store/pages';
import { useSimStore } from '@/store/simStore';

/** The dam this zone belongs to: its wall, its lake, or ground a lake has left. */
export function DamLines({ zone, foreign }: { zone: number; foreign?: boolean }) {
  useDams((s) => s.dams);
  const wall = damAtWall(zone), p = wall ?? damOfBasin(zone), d = p && damNow(p.id), mud = Math.ceil((mudUntil(zone) - useSimStore.getState().gameHours) / 168);
  if (mud > 0) return <p className="mt-1 text-th-label text-th-muted">Mud left by a lake. It can be used again in {turnsText(mud)}.</p>;
  if (!p) return null;
  const f = d && wall && d.phase !== 'raising' ? floodIf(zone) : null, ask = () => openPage({ kind: 'build', pid: zoneProvince(p.wall), code: DAM.code, zone: p.wall });
  return (
    <div data-testid="zone-dam" className="mt-1 text-th-label">
      <p>{d ? <><b>{damName(p)}{wall ? '' : ', its valley'}.</b> {damWords(d)}</> : wall ? <><b>A dam can stand here.</b> {p.gw} GW, and {p.basin.length === 1 ? 'one zone goes' : `${p.basin.length} zones go`} under water.</> : <>This valley would go under water if the {damName(p)} were built.</>}</p>
      {f && f.people > 0 && <p className="text-th-muted">If it breaks, the flood reaches {f.zones.length} zone{f.zones.length === 1 ? '' : 's'} below, where {f.people.toLocaleString('en-US')} people live.</p>}
      {!d && !foreign && <button data-noorder data-plain className="head-more" onClick={ask}>See the dam</button>}
    </div>
  );
}

