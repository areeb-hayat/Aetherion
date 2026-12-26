/**
 * Where the player is likely to look next: what is chosen, the last fighting, and the capital. The ground there is made while nothing else is going on
 * (features/living/world/world `ahead`), so that it stands ready on arrival.
 */
import { invEqualEarth } from '@/map/data/sphere';
import { capitalProvinceOf } from '@/sim/territory';
import { playerActor } from '@/store/diplomacyStore';
import { battlePids } from '@/store/landWar';
import { useUIStore } from '@/store/uiStore';
import { useUnitStore } from '@/store/unitStore';
import { getProvince } from '@/store/worldStore';

/** The figures of our provinces, reckoned before a paper asks for them. */
export { provinceBooks as foreseeBooks } from '@/store/provinceBooks';

/** Fighting, most recent last: a place stays likely for a while after it falls quiet. */
let fought: number[] = [];
export function likelyPlaces(): { lng: number; lat: number }[] {
  const me = playerActor(); if (!me) return [];
  const mine = new Set(useUnitStore.getState().units.filter((u) => u.nation === me).map((u) => u.location));
  for (const p of battlePids()) if (mine.has(p) || getProvince(p)?.nationId === me) fought = [...fought.filter((x) => x !== p), p].slice(-6);
  const chosen = useUIStore.getState().selectedProvinceId, pids = [chosen, ...fought.slice(-2).reverse(), capitalProvinceOf(me)];
  return [...new Set(pids)].flatMap((pid) => { const c = pid == null ? undefined : getProvince(pid)?.centroid; if (!c) return []; const [lng, lat] = invEqualEarth(c[0], c[1]); return [{ lng, lat }]; });
}
