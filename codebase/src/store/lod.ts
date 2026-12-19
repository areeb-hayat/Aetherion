/** Level of detail (SPEC 4.1, 4.3): which tier the camera is in, how strongly counters show, and label collision. */
import { LOD, DRAWINGS } from '@/config/mapArt';

export type Tier = 'far' | 'mid' | 'near';
export const tierOf = (alt: number): Tier => (alt > LOD.mid ? 'far' : alt > LOD.near ? 'mid' : 'near');

const ramp = (alt: number, edge: number) => Math.max(0, Math.min(1, (edge + LOD.fade - alt) / (2 * LOD.fade)));
/** 0..1: counters grow in as the camera drops through the far/mid edge (and stay through near). */
/** The round icon is for the far view only: close in, the unit's drawing stands on the ground instead (WorksLayer). */
export const counterAlpha = (alt: number, _worldCounters = true): number => Math.max(0, Math.min(1, (alt - DRAWINGS.full) / (DRAWINGS.far - DRAWINGS.full)));
/** 0..1: small town names appear from the mid tier. */
export const townAlpha = (alt: number): number => ramp(alt, LOD.mid);
/** Pixel distance under which two counters merge into one with a count. */
export const mergeRadius = (alt: number): number => LOD.mergePx[tierOf(alt)];

export interface Box { x: number; y: number; w: number; h: number }
const hit = (a: Box, b: Box) => Math.abs(a.x - b.x) * 2 < a.w + b.w && Math.abs(a.y - b.y) * 2 < a.h + b.h;

/** Greedy declutter: items are taken in priority order (lower first: capital, city, unit, resource) and dropped when they overlap one already kept or a protected box (the picked unit, panels). */
export function declutter<T extends Box & { priority: number }>(items: readonly T[], protectedBoxes: readonly Box[] = []): T[] {
  const kept: T[] = [];
  for (const it of [...items].sort((a, b) => a.priority - b.priority)) {
    if (protectedBoxes.some((p) => hit(it, p)) || kept.some((k) => hit(it, k))) continue;
    kept.push(it);
  }
  return kept;
}
