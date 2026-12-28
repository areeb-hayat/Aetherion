/** Where a province's military bases stand on its zones: each base has a zone of its own, so it can be drawn there and clicked. */
import { zonesOf, zoneProvince } from '@/sim/zones';
import { depositsOf } from '@/store/deposits';
import { useUnitStore } from '@/store/unitStore';
import { freeZone, developmentsAt } from '@/store/buildings';
import type { InstallationKind } from '@/config/installations';
import { INSTALLATION_KIND } from '@/config/buildings';
import { landmarksIn, wonderOn } from '@/config/landmarks';
import { landmarkZone } from '@/store/landmarks';

/** With `all`, also the bases of countries whose units are not raised yet (store/worldBases): for the map. */
export function baseZones(pid: number, all?: readonly { kind: InstallationKind; nation: string }[]): { kind: InstallationKind; zone: number; nation: string }[] {
  const real = useUnitStore.getState().installations.filter((i) => i.province === pid), here: { kind: InstallationKind; nation: string; zone?: number }[] = [...real.filter((i) => !i.lease), ...(all ?? []).filter((b) => !real.some((i) => i.kind === b.kind))];
  if (!real.length && !here.length) return [];
  const zones = zonesOf(pid).filter((z) => !wonderOn(z.id));
  const devs = developmentsAt(pid);
  const taken = new Set<number>(devs.flatMap((d) => (d.zone === null ? [] : [d.zone])));
  const out: { kind: InstallationKind; zone: number; nation: string }[] = [];
  // foreign bases stand where their lease says (S7b)
  for (const i of real) if (i.lease && i.zone !== undefined) { taken.add(i.zone); out.push({ kind: i.kind, zone: i.zone, nation: i.nation }); }
  const marked = new Set(landmarksIn(pid).map(landmarkZone)); // a barracks does not go where a landmark stands while there is other ground
  const held = new Set(depositsOf(pid).map((d) => d.zone));
  // the yard first (it needs the shore), then the airfield, then the barracks
  for (const kind of ['NAVAL_YARD', 'AIR_BASE', 'ACADEMY'] as const) {
    const inst = here.find((i) => i.kind === kind);
    if (!inst) continue;
    // the air base lives on the airfield if there is one; a yard is its own place beside any port
    const own = kind !== 'AIR_BASE' ? undefined : devs.find((d) => d.kind === INSTALLATION_KIND[kind] && d.zone !== null && !out.some((o) => o.zone === d.zone))?.zone;
    const free = (z: { id: number }) => !taken.has(z.id);
    const coast = zones.find((z) => z.g.includes('coast') && !z.g.includes('urban') && free(z)) ?? zones.find((z) => z.g.includes('coast') && free(z));
    const fitting = freeZone(INSTALLATION_KIND[kind], pid).zone;
    const chosen = inst.zone !== undefined && zoneProvince(inst.zone) === pid && !taken.has(inst.zone) ? inst.zone : undefined;
    const pick = chosen ?? own ?? (kind === 'NAVAL_YARD' ? coast?.id : fitting && free(fitting) && !marked.has(fitting.id) ? fitting.id : undefined)
      ?? zones.filter(free).sort((a, b) => Number(marked.has(a.id)) - Number(marked.has(b.id)) || Number(a.g.includes('urban')) - Number(b.g.includes('urban')) || Number(held.has(a.id)) - Number(held.has(b.id)) || b.a - a.a || a.id - b.id)[0]?.id;
    if (pick === undefined) continue;
    taken.add(pick);
    out.push({ kind, zone: pick, nation: inst.nation });
  }
  return out;
}
