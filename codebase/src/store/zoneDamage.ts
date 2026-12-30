/**
 * ============================================================================
 *  AETHERION — WEAR ON A ZONE  (strikes, shelling and missiles on developments)
 * ============================================================================
 *  A zone's developments are hurt by structure damage (sim/specFire ZONE): it piles up as wear, a development is knocked out every
 *  ZONE.step of it (the building store's own hurt/repair then takes over: output falls, repair is paid for or done by the AI), and the
 *  wear itself is patched a little every day it is left alone. Saved with the game (the building store's `wear`).
 */
import { addWear, mend } from '@/sim/specFire';
import { pillage } from '@/sim/buildingChannel';
import { siegeEffects } from '@/sim/siegeChannel';
import { SIEGE } from '@/config/combatDictionary';
import { useBuildingStore } from '@/store/buildings';
import { controllerOf, engineersAt } from '@/store/unitStore';

const read = () => useBuildingStore.getState().wear ?? {};
const write = (next: Record<number, { w: number; at: number }>) => useBuildingStore.setState({ wear: next });

export const wearOf = (pid: number): number => read()[pid]?.w ?? 0;
export const resetZoneWear = (): void => write({});

/** `hp` of structure damage on a zone. Returns developments knocked out (at most three a day) and the wear now. */
export function hitZone(pid: number, hp: number, gameHours: number): { knocked: number; wear: number } {
  if (hp <= 0) return { knocked: 0, wear: wearOf(pid) };
  const r = addWear(wearOf(pid), hp);
  write({ ...read(), [pid]: { w: r.wear, at: gameHours } });
  let n = 0;
  for (let i = 0; i < Math.min(3, r.knocked); i++) { const hit = pillage(pid, 'strike', gameHours + i) || 0; if (!hit) break; n += hit; }
  return { knocked: n, wear: r.wear };
}

/** Daily: the works not hit in the last day are patched. */
export function mendZones(gameHours: number): void {
  const cur = read();
  let next: Record<number, { w: number; at: number }> | null = null;
  for (const [k, e] of Object.entries(cur)) {
    if (gameHours - e.at <= 24) continue; // a zone hit yesterday (the daily strike) is not patched today
    next ??= { ...cur };
    // a city under siege can patch little of what the guns break
    const m = siegeEffects().has(Number(k)) ? e.w - (e.w - mend(e.w)) * SIEGE.patch : engineersAt(controllerOf(Number(k)), Number(k)) ? mend(mend(mend(e.w))) : mend(e.w);
    if (m <= 0) delete next[Number(k)]; else next[Number(k)] = { w: m, at: e.at };
  }
  if (next) write(next);
}
