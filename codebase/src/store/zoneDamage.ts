/**
 * ============================================================================
 *  AETHERION — WEAR ON A ZONE  (strikes, shelling and missiles on developments)
 * ============================================================================
 *  A zone's developments are hurt by structure damage (sim/specFire ZONE): it piles up as wear, a development is knocked out every
 *  ZONE.step of it (the building store's own hurt/repair then takes over: output falls, repair is paid for or done by the AI), and the
 *  wear itself is patched a little every day it is left alone. Not saved: a reload forgets the wear, never a development already knocked out.
 */
import { addWear, mend } from '@/sim/specFire';
import { pillage } from '@/sim/buildingChannel';

const wear = new Map<number, { w: number; at: number }>();

export const wearOf = (pid: number): number => wear.get(pid)?.w ?? 0;
export const resetZoneWear = (): void => wear.clear();

/** `hp` of structure damage on a zone. Returns developments knocked out (at most three a day) and the wear now. */
export function hitZone(pid: number, hp: number, gameHours: number): { knocked: number; wear: number } {
  if (hp <= 0) return { knocked: 0, wear: wearOf(pid) };
  const r = addWear(wearOf(pid), hp);
  wear.set(pid, { w: r.wear, at: gameHours });
  let n = 0;
  for (let i = 0; i < Math.min(3, r.knocked); i++) { const hit = pillage(pid, 'strike', gameHours + i) || 0; if (!hit) break; n += hit; }
  return { knocked: n, wear: r.wear };
}

/** Daily: the works not hit in the last day are patched. */
export function mendZones(gameHours: number): void {
  for (const [pid, e] of wear) {
    if (gameHours - e.at < 24) continue;
    const m = mend(e.w);
    if (m <= 0) wear.delete(pid); else wear.set(pid, { w: m, at: e.at });
  }
}
