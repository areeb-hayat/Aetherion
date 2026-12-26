/** Where the landmarks of a city stand: the first in its middle, the second beside it, each where the ground has room for it. */
import { insideZone } from './spill';
import type { Zone } from '@/sim/zones';
import { PIECES } from '../pieces';
import type { LandmarkModel, LandmarkPiece } from '../landmarks';
import { RADIUS } from './earth';

/** `at`: on the flat map; `r`: the ground it takes, `size`: how large it is drawn. */
export interface Mark { piece: LandmarkPiece; zone: number; at: readonly [number, number]; r: number; size: number }
/** Half the width a landmark needs, at full size. */
const feet = new Map<string, number>();
export function footOf(piece: LandmarkPiece): number { let r = feet.get(piece); if (r === undefined) { const b = PIECES[piece].geometry(1).boundingBox!; feet.set(piece, (r = Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z) * PIECES[piece].scale)); } return r; }
/** Ground smaller than this across is not furnished at all (world/yard): nothing can stand on it. */
export const TINY = 0.95;
/** It is never drawn smaller than this, however small the ground. */
const LEAST = 0.75;

/** `more`: ground next door, for a city that has none of its own to stand on; there it stands as near the city as it can. */
export function layMarks(all: readonly { model: LandmarkModel; own: Zone }[], zones: readonly Zone[], more: readonly Zone[] = []): Mark[] {
  const out: Mark[] = [];
  for (const { model, own } of all) {
    const piece: LandmarkPiece = `lm:${model}`, foot = footOf(piece); let best: { zone: number; at: [number, number]; score: number; room: number } | null = null;
    const mine = (zones.includes(own) ? zones : [own, ...zones]).filter((z) => z.r * RADIUS >= TINY), next = mine.length ? null : more.filter((z) => z.r * RADIUS >= TINY);
    for (const z of next ?? mine) {
      const spots: [number, number, number][] = [[z.c[0], z.c[1], z.r * RADIUS]]; // the middle of the roomiest circle, then points round it
      for (let i = 0; i < 24; i++) { const a = i * 2.4, d = (Math.sqrt((i + 1) / 24) * z.r * 1.6), x = z.c[0] + Math.cos(a) * d, y = z.c[1] + Math.sin(a) * d, e = insideZone(z, x, y); if (e > 0) spots.push([x, y, e * RADIUS]); }
      if (next) for (let i = 0; i < 160; i++) { const a = i * 2.4, d = (Math.sqrt((i + 1) / 160) * 22) / RADIUS, x = own.c[0] + Math.cos(a) * d, y = own.c[1] + Math.sin(a) * d, e = insideZone(z, x, y); if (e > 0) spots.push([x, y, e * RADIUS]); }
      for (const [x, y, edge] of spots) {
        const clear = Math.min(1e9, ...out.map((m) => Math.hypot(m.at[0] - x, m.at[1] - y) * RADIUS - m.r - 0.4)), room = Math.min(1, Math.min(edge * 1.15, clear) / foot), far = Math.hypot(x - own.c[0], y - own.c[1]) * RADIUS, score = room * 10 - far * 0.7;
        if (clear > 0 && (!best || score > best.score)) best = { zone: z.id, at: [x, y], score, room };
      }
    }
    if (!best) best = { zone: own.id, at: [own.c[0] + (foot * 1.4 * (out.length || 0)) / RADIUS, own.c[1]], score: 0, room: LEAST };
    const size = Math.max(LEAST, best.room); out.push({ piece, zone: best.zone, at: best.at, r: foot * size, size });
  }
  return out;
}
