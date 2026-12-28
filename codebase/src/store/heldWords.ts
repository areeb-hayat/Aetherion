/** WHOSE GROUND IT IS, in one line, the same everywhere: the name on the map, the card under the pointer, the card on the table (docs/SPEC_CLEAR_PLAY.md 6, rule 9). */
import { zonesOf } from '@/sim/zones';
import { playerActor } from '@/store/diplomacyStore';
import { usePoliticsStore } from '@/store/politicsStore';
import { controllerOf, mapEnemies } from '@/store/unitStore';
import { useWorldStore } from '@/store/worldStore';
import { heldZones, zoneHolder } from '@/store/zoneHold';

const nameOf = (id: string) => useWorldStore.getState().nations.get(id)?.name ?? id;
/** Where the zone under the pointer is known it speaks of the zone, else of the province. `lost`: an enemy has it, or part of it. */
export function heldWords(pid: number, zone?: number | null): { text: string; lost: boolean; by?: string } | null {
  const p = useWorldStore.getState().provinces.get(pid), me = playerActor(); if (!p || p.isSea || !p.nationId || !me) return null;
  const holder = controllerOf(pid), ours = p.nationId === me, whose = ours ? 'Ours' : nameOf(p.nationId);
  if (ours && usePoliticsStore.getState().breakaways[pid] && holder === me) return { text: 'Ours, held by rebels', lost: true };
  if (holder && holder !== p.nationId) return { text: `${whose}, held by ${holder === me ? 'us' : nameOf(holder)}`, lost: mapEnemies(holder, me), by: holder };
  if (zone != null) { const by = zoneHolder(zone); if (by !== holder) return { text: `${whose}, this zone held by ${by === me ? 'us' : nameOf(by)}`, lost: mapEnemies(by, me), by }; }
  const held = heldZones(), all = zonesOf(pid), taken = all.filter((z) => held.has(z.id)); if (!taken.length) return null;
  const by = held.get(taken[0].id)!; return { text: `${whose}. ${by === me ? 'We hold' : `${nameOf(by)} holds`} ${taken.length} of its ${all.length} zones`, lost: mapEnemies(by, me), by };
}
