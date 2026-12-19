/** Is this province another nation's ground? A dependency shares its lord's foreign policy, so it is not foreign to them. */
import { useWorldStore } from '@/store/worldStore';
import { useSessionStore } from '@/store/sessionStore';
import { effectiveForeignPolicyNation } from '@/sim/sovereignty';

export function isForeign(pid: number): boolean {
  const p = useWorldStore.getState().provinces.get(pid);
  const me = useSessionStore.getState().playerNation;
  return !!p && !p.isSea && !!p.nationId && !!me && effectiveForeignPolicyNation(p.nationId) !== effectiveForeignPolicyNation(me);
}
