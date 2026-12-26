/** Said only where it is not the owner who earns: a zone with an enemy brigade on it, a province in other hands, waters another navy holds. */
import { useBuildingStore } from '@/store/buildings';
import { playerActor } from '@/store/diplomacyStore';
import { useSimStore } from '@/store/simStore';
import { useUnitStore } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { earnerOf, takenShare } from '@/store/zoneHold';

const shownName = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
export function WhoEarns({ pid, zone }: { pid: number; zone?: number }) {
  useUnitStore((s) => s.rev);
  useSimStore((s) => Math.floor(s.gameHours / 24));
  const p = useWorldStore.getState().provinces.get(pid), who = earnerOf(pid, zone), me = playerActor();
  if (!p?.nationId || !who || who === p.nationId || (p.isSea && !(useBuildingStore.getState().sites[pid] ?? []).length)) return null;
  const by = p.isSea ? 'warships' : 'troops', part = `${Math.round(takenShare(pid, who) * 100)}%`;
  return (
    <p className={`mt-1 text-th-label ${who === me ? 'text-th-good' : 'text-th-war'}`} data-testid="who-earns">
      {who === me ? `Our ${by} hold it: we earn ${part} of what it gives, and ${shownName(p.nationId)} nothing.` : p.nationId === me ? `${shownName(who)} holds it: what it gives goes there until its ${by} are gone.` : `${shownName(who)} holds it and earns from it.`}
    </p>
  );
}
