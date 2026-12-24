/**
 * Map files that only the tools under scripts/ read. They live beside the others in public/data so that every tool finds them, and are taken out of the build
 * (vite.config.ts), so nobody downloads them. The check "ship:" holds this list against what the game really reads, both ways.
 */
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';

export const UNSHIPPED = [
  'data/map/elevation.jpg', // height of the land: steps, zones, terrain
  'data/map/terrain.jpg', // the old picture of the ground: sea tool
  'data/map/rivers2.bin', // the first rivers: the zones tool lays them along zone borders (rivers_zone.bin), and those are drawn (rivers_dry.bin)
  'data/map/rivers_zone.bin', 'data/map/lakes.bin', 'data/map/lakes_idx.bin', // what scripts/art/build-lakes.mjs works from
  'data/map/sea_fill.bin', 'data/map/sea_id.bin', 'data/map/sea_idx.bin', // the whole sea; the game draws the part that shows (sea_show_*)
  'data/map/sea.json', // counts and settings of the sea tool
  'data/flags.zip',
];

/** Vite: after the build, leave them out. */
export const leaveOut = () => ({
  name: 'leave-out-tool-files', apply: 'build',
  closeBundle() { for (const f of UNSHIPPED) { const p = join('dist', f); if (existsSync(p)) rmSync(p); } },
});
