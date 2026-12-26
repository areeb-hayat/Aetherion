/** What passes at a place (spec 2 and 5): a canal or strait and who may use it, a tunnel or bridge and whether it stands, and the wall of mountains beside it. Orders for whoever holds it. */
import { useState } from 'react';
import { REBUILD, WALLS } from '@/config/crossings';
import { turnWord } from '@/lib/turnText';
import { useSimStore } from '@/store/simStore';
import { playerActor } from '@/store/diplomacyStore';
import { showPlace } from '@/store/askOrder';
import { blowUp, blowWhyNot, crossingsAt, crossingState, doorAt, holderOf, setDoor, useWays } from '@/store/ways';
import { controllerOf, useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { Button } from '@/ui/kit';

const big = (s: string) => s[0].toUpperCase() + s.slice(1);
const place = (p: number) => useWorldStore.getState().provinces.get(p)?.name ?? '';
export function WaysHere({ pid }: { pid: number }) {
  useWays((s) => s.shut); useWays((s) => s.down); useUnitStore((s) => s.rev);
  const [sure, setSure] = useState<string | null>(null), me = playerActor() ?? '', door = doorAt(pid), spans = crossingsAt(pid), hours = useSimStore((s) => Math.floor(s.gameHours / 24) * 24);
  const passes = WALLS.flatMap((w) => w.passes.filter((p) => p.a === pid || p.b === pid).map((p) => ({ ...p, wall: w.name })));
  if (!door && !spans.length && !passes.length) return null;
  const shut = !!door && useWays.getState().shut[door.id] === holderOf(door);
  return (
    <div className="space-y-2 border-b border-th-hair py-2 text-th-row" data-testid="ways-here">
      {door && (
        <div>
          <p><b>{big(door.name)}</b>: {shut ? 'shut to foreign warships' : holderOf(door) === me ? 'open to every warship but our enemies’' : 'open to warships at peace with its holder'}</p>
          {(door.id === 'kiel' || door.id === 'panama') && <p className="text-th-label text-th-muted">{door.id === 'kiel' ? 'Frigates and destroyers only. Trade does not use it.' : 'A supercarrier does not fit. Trade ships pass by the same leave.'}</p>}
          {holderOf(door) === me && <Button className="mt-1 w-full" onClick={() => setDoor(door.id, !shut, me)}>{shut ? 'Open it to foreign warships' : 'Shut it to foreign warships'}</Button>}
        </div>
      )}
      {spans.map((c) => {
        const state = crossingState(c), far = c.a === pid ? c.b : c.a, until = useWays.getState().down[c.id]?.until ?? 0;
        return (
          <div key={c.id}>
            <p className="flex items-baseline gap-2"><span className="min-w-0 flex-1"><b>{big(c.name)}</b>: {state === 'stands' ? `armies cross to ${place(far)}` : state === 'struck' ? 'out of use until the railway here is mended' : until > hours ? `down, built again in ${turnWord(Math.ceil((until - hours) / 24))}` : 'down, and not rebuilt while it is fought over'}</span><button className="shrink-0 text-th-label underline" onClick={() => showPlace(far)}>Other end</button></p>
            {state === 'stands' && blowWhyNot(c.id, me) === null && (sure === c.id
              ? <div className="mt-1 flex gap-2"><Button kind="danger" className="flex-1" onClick={() => { blowUp(c.id, me); setSure(null); }}>Blow it up</Button><Button className="flex-1" onClick={() => setSure(null)}>Leave it</Button></div>
              : <Button className="mt-1 w-full" title={`It takes ${REBUILD.weeks} weeks to build again once nobody fights over it`} onClick={() => setSure(c.id)}>Blow it up{controllerOf(far) !== me ? '' : ', both ends are ours'}</Button>)}
          </div>
        );
      })}
      {passes.map((p) => <p key={p.name}><b>{big(p.name)}</b>: {p.road ? `a road through ${p.wall}. Vehicles cross here.` : `a pass through ${p.wall}. Men on foot only.`}</p>)}
    </div>
  );
}
