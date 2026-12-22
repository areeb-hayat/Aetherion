/** Which countries share a land border (worked out once per map of who owns what). */
import { neighbours } from '@/sim/graph';
import { provincesOf, useWorldStore } from '@/store/worldStore';

let key = '';
const memo = new Map<string, Set<string>>();
export function borderNations(a: string): Set<string> {
  const w = useWorldStore.getState(), k = `${w.provinceCount}:${w.sovereigntyRev}`;
  if (k !== key) { memo.clear(); key = k; }
  let hit = memo.get(a);
  if (hit) return hit;
  hit = new Set();
  for (const pid of provincesOf(a)) for (const n of neighbours(pid)) {
    const q = w.provinces.get(n);
    if (q && !q.isSea && q.nationId && q.nationId !== a) hit.add(q.nationId);
  }
  memo.set(a, hit);
  return hit;
}
