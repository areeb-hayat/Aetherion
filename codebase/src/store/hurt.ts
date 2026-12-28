/**
 * WHAT IS SEEN OF A BLOW, WHEN IT IS SEEN (docs/SPEC_CLEAR_PLAY.md 6, rule 7). The campaign takes the losses at once; the player sees the missile fly first. So the strength
 * that is shown waits for the hit on the map and then goes down with it, and a unit that is destroyed stands until then. Only the picture: nothing here is saved or read by
 * the war. Whoever shows a unit's strength asks `seen(u)`.
 */
import { create } from 'zustand';
import { useFxStore, type Fx } from '@/features/fx/fxStore';
import { battlesIn } from '@/store/landWar';
import { useUnitStore } from '@/store/unitStore';
import type { Unit } from '@/sim/units';

/** Milliseconds from the start of a picture to its first hit (the living map says it more exactly: `landed`), how long the strength then takes to go down, how long a loss waits for its picture, and how long a fight on the ground goes on before it tells. */
export const BLOW = { hit: { missile: 3400, nuclear: 3600, air: 2300, drone: 2600, artillery: 1900, naval: 1700, ground: 900, terror: 600, unrest: 0, coup: 0 } as Record<Fx['type'], number>, ease: 1300, waits: 2200, most: 80 };

interface Held { id: string; pid: number; /** What was seen when the blow fell in the campaign. */ from: number; /** When it was dealt. */ at: number; /** The picture it waits for. */ fx?: string; /** When it began to show. */ begins?: number; /** It is gone from the campaign: it stands until its picture is over. */ gone?: Unit }
const held = new Map<string, Held>(), lands = new Map<string, number>();
/** Changes while anything still waits or goes down. */
export const useHurt = create<{ n: number }>(() => ({ n: 0 }));
const clock = () => performance.now();
const calm = (): boolean => typeof requestAnimationFrame === 'undefined' || typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches || (typeof document !== 'undefined' && document.hidden);

/** The living map has written the picture `key`: its first hit comes in so many milliseconds. */
export function landed(key: string, ms: number): void { lands.set(key, clock() + ms); if (lands.size > 60) lands.delete(lands.keys().next().value!); }

/** When a loss may show: null while its picture has not come to the hit. */
function begins(h: Held, t: number): number | null {
  const { live } = useFxStore.getState(), fx = (h.fx !== undefined ? live.find((f) => f.key === h.fx) : undefined) ?? live.filter((f) => f.pid === h.pid && (f.loop ? f.type === 'ground' : f.start >= h.at - 400)).sort((a, b) => Number(!!a.loop) - Number(!!b.loop) || b.start - a.start)[0];
  if (fx) { h.fx = fx.key; return fx.loop ? Math.max(h.at, fx.start + BLOW.hit.ground) : lands.get(fx.key) ?? fx.start + BLOW.hit[fx.type]; }
  if (h.fx !== undefined) return lands.get(h.fx) ?? t; // its picture is over
  return t - h.at > BLOW.waits ? t : null; // nothing is shown of it at all
}
const doneOf = (h: Held, t: number): number => { if (h.begins === undefined) { const b = begins(h, t); if (b === null || b > t) return 0; h.begins = b; } return Math.max(0, Math.min(1, (t - h.begins) / BLOW.ease)); };

/** The strength of a unit as the player may see it now. */
export function seen(u: Pick<Unit, 'id' | 'strength'>): number {
  const h = held.get(u.id); if (!h) return u.strength;
  const to = h.gone ? 0 : u.strength, k = doneOf(h, clock());
  return h.from <= to ? to : h.from + (to - h.from) * k;
}
/** Units that are gone and whose end has not been seen yet. */
export const lastSeen = (): Unit[] => { if (!held.size) return []; const t = clock(); return [...held.values()].flatMap((h) => (h.gone && doneOf(h, t) < 1 ? [{ ...h.gone, strength: Math.max(0.05, seen(h.gone)) }] : [])); };
/** Is anything still waiting to be seen? */
export const waiting = (): boolean => held.size > 0;

let running = false;
function tick(): void {
  const t = clock(); for (const [id, h] of held) if (doneOf(h, t) >= 1 || t - h.at > 15000) held.delete(id);
  useHurt.setState((s) => ({ n: s.n + 1 }));
  if (held.size) setTimeout(tick, 80); else running = false;
}
/** Compare what stood with what stands: whoever lost strength is shown losing it when the map does. */
function look(before: readonly Unit[], after: readonly Unit[]): void {
  const same = before.length === after.length && before.every((u, i) => u.id === after[i].id), now = same ? null : new Map(after.map((u) => [u.id, u])), t = clock(), out: Held[] = [];
  for (let i = 0; i < before.length; i++) {
    const u = before[i], v = same ? after[i] : now!.get(u.id); if (u === v || u.strength <= 0) continue;
    if (!v || v.strength <= 0) out.push({ id: u.id, pid: u.location, from: seen(u), at: t, gone: u });
    else if (v.strength < u.strength - 0.002) out.push({ id: u.id, pid: u.location, from: seen(u), at: t });
    if (out.length > BLOW.most) return; // another campaign was opened, not a blow
  }
  if (!out.length) return;
  // the word of the strike comes in the same breath as the losses: look for it when both are said
  for (const h of out) { const old = held.get(h.id); held.set(h.id, old?.begins === undefined && old ? { ...h, at: old.at, fx: old.fx } : h); }
  queueMicrotask(() => {
    const { live } = useFxStore.getState();
    // one that left for another reason (sent home, merged) is simply gone
    for (const h of out) if (h.gone && !live.some((f) => f.pid === h.pid && (f.loop ? f.type === 'ground' : f.start >= h.at - 400)) && !battlesIn(h.pid).length) held.delete(h.id);
    if (held.size && !running) { running = true; tick(); }
  });
}
/** Begin to watch (once, by the page). Returns what stops it. */
export function watchHurt(): () => void {
  const off = useUnitStore.subscribe((s, p) => { if (s.units !== p.units && !calm()) look(p.units, s.units); });
  return () => { off(); held.clear(); };
}
