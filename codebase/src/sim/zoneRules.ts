/**
 * Terrain and water rules asked of a ZONE (P-042). The same BUILD_RULES table
 * (config/buildings) and the water needs (coast / river / lake tags), now
 * checked against the zone the thing would stand on, not the province.
 */
import { BUILDING_BY_NAME, groundReason } from '@/config/buildings';
import { TERRAIN_NAMES } from '@/config/terrain';
import { LAKES, TOWN, waterNeed } from '@/config/zones';
import { wonderOn } from '@/config/landmarks';
import { lineOfKind } from '@/config/levels';
import { damAtWall, damWork } from '@/sim/dams';
import { isLake, isTown, zoneName, type Zone } from '@/sim/zones';

const DAM = 'Dam';
/** Towns that lie in ruins (store/raze): a village or a suburb can rise there again. */
export const ruins = { on: (_zone: number): boolean => false };
const RISES = ['Village', 'Suburb'];

export function zoneWhyNot(kind: string, z: Zone): string | null {
  const wonder = wonderOn(z.id);
  if (wonder) return `${wonder.name}: nobody builds here`;
  // a city's zone is the city's: only what belongs in a town is raised in it, on any ground the town itself stands on
  if (z.g.includes('urban') && ruins.on(z.id)) return RISES.includes(kind) ? null : 'The town lies in ruins: found it anew first';
  if (isTown(z)) return TOWN.kinds.includes(kind) || lineOfKind(kind) || (TOWN.shore.includes(kind) && z.g.includes('coast')) ? null : `${zoneName(z) ?? 'The city'} stands here`;
  if (isLake(z)) return LAKES.builds.includes(kind) ? null : `${kind} cannot be built on a lake`;
  // the places for a dam are fixed: a river between high ground, with a valley above it
  if (kind === DAM) return damAtWall(z.id) ? damWork.whyNot(z.id) : 'No dam can stand here: it needs a river between high ground, and a valley above it to fill';
  const g = TOWN.shore.includes(kind) ? null : groundReason(kind, z.t, TERRAIN_NAMES);
  if (g) return g;
  const need = waterNeed(kind, BUILDING_BY_NAME.get(kind));
  if (need === 'coast' && !z.g.includes('coast')) return `${kind} needs a zone on the coast`;
  if ((need === 'river' || need === 'bank') && !z.g.includes('river')) return `${kind} needs a zone on a river`;
  if (need === 'water' && !z.g.some((t) => t === 'coast' || t === 'river' || t === 'lake')) return `${kind} needs a zone on a coast, river or lake`;
  return null;
}

/** Why no zone of the province can take the kind: the reason the biggest zone gives, or null when one can. */
export function provinceZoneBlock(kind: string, zones: readonly Zone[]): string | null {
  const open = zones.filter((z) => !isTown(z) || TOWN.kinds.includes(kind) || (TOWN.shore.includes(kind) && z.g.includes('coast')));
  if (!open.length) return null;
  let first: string | null = null;
  for (const z of open.sort((a, b) => b.a - a.a)) {
    const w = zoneWhyNot(kind, z);
    if (!w) return null;
    first ??= w;
  }
  return `${first} (no zone here can take it)`;
}
